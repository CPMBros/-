import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIceConfig,
  isValidMeteredDomain,
  isValidTurnUrl,
  resolveServerIceConfig,
  sanitizeIceServerList,
} from './iceConfig';

test('isValidMeteredDomain only allows metered.live subdomains', () => {
  assert.equal(isValidMeteredDomain('myapp.metered.live'), true);
  assert.equal(isValidMeteredDomain('demo-123.metered.live'), true);
  assert.equal(isValidMeteredDomain('https://myapp.metered.live'), false);
  assert.equal(isValidMeteredDomain('localhost:3000'), false);
  assert.equal(isValidMeteredDomain('169.254.169.254'), false);
  assert.equal(isValidMeteredDomain('evil.com/api.metered.live'), false);
});

test('isValidTurnUrl validates turn and turns schemes', () => {
  assert.equal(isValidTurnUrl('turn:openrelay.metered.ca:80'), true);
  assert.equal(isValidTurnUrl('turns:global.relay.metered.ca:443?transport=tcp'), true);
  assert.equal(isValidTurnUrl('http://example.com:80'), false);
  assert.equal(isValidTurnUrl('javascript:alert(1)'), false);
});

test('sanitizeIceServerList filters invalid URLs and preserves credentials', () => {
  const cleaned = sanitizeIceServerList([
    { urls: 'stun:stun.relay.metered.ca:80' },
    { urls: 'turn:global.relay.metered.ca:80', username: 'u1', credential: 'p1' },
    { urls: 'http://bad.example.com' },
    null,
  ]);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[1].username, 'u1');
});

test('buildIceConfig defaults to free Google STUN when no TURN vars are set', () => {
  const cfg = buildIceConfig({});
  assert.equal(cfg.mode, 'stun-only');
  assert.equal(cfg.turnConfigured, false);
  assert.equal(cfg.turnProvider, 'none');
  assert.equal(cfg.stunCount, 3);
  assert.equal(cfg.turnCount, 0);
});

test('buildIceConfig activates static TURN when env vars are valid', () => {
  const cfg = buildIceConfig({
    TURN_URL: 'turn:openrelay.metered.ca:80',
    TURN_USERNAME: 'openrelayproject',
    TURN_CREDENTIAL: 'demo-cred',
  });
  assert.equal(cfg.mode, 'stun-and-turn');
  assert.equal(cfg.turnConfigured, true);
  assert.equal(cfg.turnProvider, 'custom-turn');
  assert.equal(cfg.turnCount, 1);
});

test('resolveServerIceConfig gracefully falls back to STUN if Metered domain is invalid', async () => {
  const cfg = await resolveServerIceConfig({
    METERED_DOMAIN: '127.0.0.1:8080',
    METERED_API_KEY: 'secret',
  });
  assert.equal(cfg.mode, 'stun-only');
  assert.ok(cfg.warning);
});

test('resolveServerIceConfig loads Metered Open Relay TURN credentials when configured', async () => {
  const mockFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify([
        { urls: 'stun:stun.relay.metered.ca:80' },
        {
          urls: 'turn:global.relay.metered.ca:443?transport=tcp',
          username: 'ephemeral-user',
          credential: 'ephemeral-pass',
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

  const cfg = await resolveServerIceConfig(
    {
      METERED_DOMAIN: 'unit-test-app.metered.live',
      METERED_API_KEY: 'fake-key',
    },
    mockFetch,
  );
  assert.equal(cfg.mode, 'stun-and-turn');
  assert.equal(cfg.turnProvider, 'metered-open-relay');
  assert.equal(cfg.turnCount, 1);
  assert.equal(cfg.stunCount, 4);
});
