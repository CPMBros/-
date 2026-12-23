import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SignalingRoomManager,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseClientMessage,
} from './signaling';

test('generateRoomCode creates valid 6-character codes', () => {
  for (let i = 0; i < 10; i += 1) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.equal(isValidRoomCode(code), true);
  }
});

test('parseClientMessage validates shape and rejects malformed inputs', () => {
  assert.equal(parseClientMessage('not-json'), null);
  assert.equal(parseClientMessage('{"type":"unknown"}'), null);
  assert.equal(parseClientMessage('{"type":"room:join"}'), null);
  const valid = parseClientMessage('{"type":"room:join","roomCode":"ab1-cd2","name":"Ahmed"}');
  assert.deepEqual(valid, { type: 'room:join', roomCode: 'ab1-cd2', name: 'Ahmed' });
});

test('room lifecycle: create, join, stream state, relay, and host disconnect', () => {
  const manager = new SignalingRoomManager({ maxViewersPerRoom: 2 });

  const created = manager.createRoom('host-1', 'a7k-9m2', 'لابتوب المكتب');
  assert.equal(created.length, 1);
  assert.equal(created[0].message.type, 'room:created');
  const roomCode = normalizeRoomCode('a7k-9m2');
  assert.equal(manager.activeRoomCount, 1);

  const joined = manager.joinRoom('viewer-1', 'a7k-9m2', 'هاتف');
  assert.equal(joined.length, 2);
  assert.equal(joined[0].targetPeerId, 'viewer-1');
  assert.equal(joined[0].message.type, 'room:joined');
  assert.equal(joined[1].targetPeerId, 'host-1');
  assert.equal(joined[1].message.type, 'peer:joined');

  const sharing = manager.updateStreamState('host-1', true);
  assert.equal(sharing.length, 1);
  assert.deepEqual(sharing[0], {
    targetPeerId: 'viewer-1',
    message: { type: 'stream:state', sharing: true },
  });

  // Viewer cannot relay directly to another viewer
  manager.joinRoom('viewer-2', roomCode, 'تابلت');
  const blocked = manager.relaySignal('viewer-1', {
    type: 'signal:offer',
    targetId: 'viewer-2',
    sdp: { type: 'offer', sdp: 'v=0' },
  });
  assert.equal(blocked[0].message.type, 'error');

  // Host can relay to viewer
  const allowed = manager.relaySignal('host-1', {
    type: 'signal:offer',
    targetId: 'viewer-1',
    sdp: { type: 'offer', sdp: 'v=0' },
  });
  assert.equal(allowed[0].targetPeerId, 'viewer-1');
  assert.equal(allowed[0].message.type, 'signal:offer');

  // Max viewer enforcement
  const full = manager.joinRoom('viewer-3', roomCode);
  assert.equal(full[0].message.type, 'error');
  if (full[0].message.type === 'error') {
    assert.equal(full[0].message.code, 'ROOM_FULL');
  }

  // Host disconnecting closes room and notifies all viewers
  const closed = manager.disconnectPeer('host-1');
  assert.equal(closed.length, 2);
  assert.equal(closed[0].message.type, 'room:closed');
  assert.equal(manager.activeRoomCount, 0);
  assert.equal(manager.activePeerCount, 0);
});
