import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSignalingWsUrl,
  buildViewerShareUrl,
  formatRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseInitialRoomParams,
  validateJoinCode,
} from './room';

test('normalizeRoomCode and formatRoomCode format 6-char codes cleanly', () => {
  assert.equal(normalizeRoomCode('a7k-9m2!'), 'A7K9M2');
  assert.equal(formatRoomCode('A7K9M2'), 'A7K-9M2');
  assert.equal(isValidRoomCode('a7k-9m2'), true);
  assert.equal(isValidRoomCode('123'), false);
});

test('validateJoinCode rejects empty and short codes with Arabic messages', () => {
  assert.ok(validateJoinCode(''));
  assert.ok(validateJoinCode('AB12'));
  assert.equal(validateJoinCode('AB1-2CD'), null);
});

test('buildViewerShareUrl and parseInitialRoomParams round-trip cleanly', () => {
  const shareUrl = buildViewerShareUrl('https://mirror.example.com', 'a7k-9m2');
  assert.equal(shareUrl, 'https://mirror.example.com/?room=A7K9M2&role=viewer');
  const parsed = parseInitialRoomParams('?room=A7K9M2&role=viewer');
  assert.deepEqual(parsed, { roomCode: 'A7K9M2', role: 'viewer' });
});

test('buildSignalingWsUrl matches http and https schemes', () => {
  assert.equal(
    buildSignalingWsUrl({ protocol: 'http:', host: 'localhost:3000' }),
    'ws://localhost:3000/ws/signaling',
  );
  assert.equal(
    buildSignalingWsUrl({ protocol: 'https:', host: 'app.example.com' }),
    'wss://app.example.com/ws/signaling',
  );
});
