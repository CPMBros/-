import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { resolveServerIceConfig } from './server/iceConfig.ts';
import {
  SignalingRoomManager,
  parseClientMessage,
  isValidRoomCode,
  type ServerMessage,
} from './server/signaling.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '64kb' }));

const roomManager = new SignalingRoomManager({
  maxViewersPerRoom: 8,
  maxRooms: 200,
});

const sockets = new Map<string, WebSocket>();
const rateState = new Map<string, { count: number; windowStart: number }>();

const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX_MESSAGES = 80;

function checkRateLimit(peerId: string): boolean {
  const now = Date.now();
  const current = rateState.get(peerId);
  if (!current || now - current.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateState.set(peerId, { count: 1, windowStart: now });
    return true;
  }
  current.count += 1;
  return current.count <= RATE_LIMIT_MAX_MESSAGES;
}

function sendJson(peerId: string, payload: ServerMessage): void {
  const ws = sockets.get(peerId);
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function isAllowedOrigin(originHeader: string | undefined, hostHeader: string | undefined): boolean {
  if (!originHeader) return true;
  if (!hostHeader) return true;
  try {
    const parsedOrigin = new URL(originHeader);
    const originHost = parsedOrigin.host.toLowerCase();
    const expectedHost = hostHeader.split(',')[0].trim().toLowerCase();
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    signaling: 'ws',
    path: '/ws/signaling',
    activeRooms: roomManager.activeRoomCount,
    activePeers: roomManager.activePeerCount,
  });
});

app.get('/api/ice-servers', async (_req, res) => {
  const config = await resolveServerIceConfig(process.env);
  res.setHeader('Cache-Control', 'no-store');
  res.json(config);
});

app.get('/api/rooms/:code', (req, res) => {
  const code = req.params.code;
  if (!isValidRoomCode(code)) {
    res.status(400).json({ error: 'رمز الغرفة غير صالح.' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json(roomManager.getRoomSummary(code));
});

const server = http.createServer(app);

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 64 * 1024,
});

server.on('upgrade', (request, socket, head) => {
  const reqUrl = new URL(request.url ?? '/', 'http://localhost');
  if (reqUrl.pathname !== '/ws/signaling') {
    return;
  }

  const forwardedHost = request.headers['x-forwarded-host'];
  const hostHeader =
    (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) ?? request.headers.host;

  if (!isAllowedOrigin(request.headers.origin, hostHeader)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit('connection', ws, request);
  });
});

interface AliveWebSocket extends WebSocket {
  isAlive?: boolean;
  peerId?: string;
}

wss.on('connection', (rawWs) => {
  const ws = rawWs as AliveWebSocket;
  const peerId = crypto.randomUUID();
  ws.peerId = peerId;
  ws.isAlive = true;
  sockets.set(peerId, ws);

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (data) => {
    if (!checkRateLimit(peerId)) {
      sendJson(peerId, {
        type: 'error',
        code: 'RATE_LIMITED',
        message: 'تم تجاوز معدل الرسائل المسموح به. انتظر لحظة.',
      });
      return;
    }

    const text = typeof data === 'string' ? data : data.toString('utf8');
    const message = parseClientMessage(text);
    if (!message) {
      sendJson(peerId, {
        type: 'error',
        code: 'BAD_MESSAGE',
        message: 'تنسيق رسالة الإشارة غير صالح.',
      });
      return;
    }

    const deliveries = roomManager.handleMessage(peerId, message);
    for (const delivery of deliveries) {
      sendJson(delivery.targetPeerId, delivery.message);
    }
  });

  ws.on('close', () => {
    sockets.delete(peerId);
    rateState.delete(peerId);
    const deliveries = roomManager.disconnectPeer(peerId);
    for (const delivery of deliveries) {
      sendJson(delivery.targetPeerId, delivery.message);
    }
  });

  ws.on('error', () => {
    sockets.delete(peerId);
    rateState.delete(peerId);
    const deliveries = roomManager.disconnectPeer(peerId);
    for (const delivery of deliveries) {
      sendJson(delivery.targetPeerId, delivery.message);
    }
  });
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    const ws = client as AliveWebSocket;
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Screen Mirror server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
