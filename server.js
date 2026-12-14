const http = require('http');
const WebSocket = require('ws');

const PORT = process.env.PORT || 10000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('OK');
});

const wss = new WebSocket.Server({ server });
const rooms = new Map();

function sendJson(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function leaveRoom(ws) {
  const code = ws.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  ws.roomCode = null;
  if (!room) return;

  room.clients.delete(ws);
  for (const peer of room.clients) {
    sendJson(peer, { type: 'peer_left', room: code });
  }
  if (room.clients.size === 0) {
    rooms.delete(code);
  }
}

wss.on('connection', (ws) => {
  ws.roomCode = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (e) {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping') {
      sendJson(ws, { type: 'pong' });
      return;
    }

    if (msg.type === 'create_room' || msg.type === 'join_room') {
      const code = String(msg.room || '').trim();
      if (!code) {
        sendJson(ws, { type: 'error', message: '合言葉が空です' });
        return;
      }
      leaveRoom(ws);

      let room = rooms.get(code);
      if (!room) {
        room = { clients: new Set() };
        rooms.set(code, room);
      }

      if (room.clients.size >= 2) {
        sendJson(ws, { type: 'room_full', room: code });
        return;
      }

      room.clients.add(ws);
      ws.roomCode = code;

      sendJson(ws, {
        type: msg.type === 'create_room' ? 'room_created' : 'room_joined',
        room: code,
        players: room.clients.size
      });

      if (room.clients.size === 2) {
        for (const client of room.clients) {
          sendJson(client, { type: 'match_ready', room: code });
        }
      }
      return;
    }

    if (msg.type === 'leave_room') {
      leaveRoom(ws);
      return;
    }

    if (ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      const out = Object.assign({}, msg, { room: ws.roomCode });
      for (const peer of room.clients) {
        if (peer !== ws) {
          sendJson(peer, out);
        }
      }
    }
  });

  ws.on('close', () => {
    leaveRoom(ws);
  });

  ws.on('error', () => {
    leaveRoom(ws);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Janken WS Server listening on port', PORT);
});
