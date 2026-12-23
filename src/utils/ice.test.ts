import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBitrateKbps,
  formatBitrate,
  parseIceCandidateLine,
  summarizeNetworkProbe,
} from './ice';

test('parseIceCandidateLine parses host, srflx, and relay candidates', () => {
  const srflx = parseIceCandidateLine(
    'candidate:842163049 1 udp 1686052607 203.0.113.42 54321 typ srflx raddr 192.168.1.5 rport 54321',
  );
  assert.ok(srflx);
  assert.equal(srflx.type, 'srflx');
  assert.equal(srflx.protocol, 'UDP');
  assert.equal(srflx.address, '203.0.113.42');
  assert.equal(srflx.port, 54321);

  const mdns = parseIceCandidateLine(
    'candidate:111 1 udp 2122260223 abcdef.local 49152 typ host',
  );
  assert.ok(mdns);
  assert.equal(mdns.address, 'عنوان محلي (mDNS)');
});

test('summarizeNetworkProbe classifies STUN+TURN, STUN-only, and host-only networks', () => {
  const host = parseIceCandidateLine('candidate:1 1 udp 1 192.168.1.2 5000 typ host')!;
  const stun = parseIceCandidateLine('candidate:2 1 udp 1 203.0.113.10 5001 typ srflx')!;
  const turn = parseIceCandidateLine('candidate:3 1 udp 1 198.51.100.20 3478 typ relay')!;

  assert.equal(summarizeNetworkProbe([host, stun, turn]).level, 'good');
  assert.equal(summarizeNetworkProbe([host, stun]).level, 'partial');
  assert.equal(summarizeNetworkProbe([host]).level, 'limited');
});

test('computeBitrateKbps and formatBitrate calculate accurate rates', () => {
  assert.equal(computeBitrateKbps(1000, 1000 + 250_000, 1000), 2000);
  assert.equal(formatBitrate(2000), '2.0 Mbps');
  assert.equal(formatBitrate(450), '450 kbps');
  assert.equal(formatBitrate(0), '—');
});
