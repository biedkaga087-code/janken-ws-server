const http = require('http');
const WebSocket = require('ws');

const PORT = process.env.PORT || 10000;
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('OK');
});

const wss = new WebSocket.Server({ server });
const lobbies = new Map();

function sendJson(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function joinLobby(ws, lobbyName) {
  const name = String(lobbyName || 'default').trim() || 'default';
  if (ws.lobbyName && ws.lobbyName !== name) {
    leaveLobby(ws);
  }
  ws.lobbyName = name;
  let set = lobbies.get(name);
  if (!set) {
    set = new Set();
    lobbies.set(name, set);
  }
  set.add(ws);
}

function leaveLobby(ws) {
  const name = ws.lobbyName;
  ws.lobbyName = null;
  if (!name) return;
  const set = lobbies.get(name);
  if (!set) return;
  set.delete(ws);
  for (const peer of set) {
    sendJson(peer, { type: 'peer_left', lobby: name });
  }
  if (set.size === 0) {
    lobbies.delete(name);
  }
}

wss.on('connection', (ws) => {
  ws.lobbyName = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (e) {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'ping') {
      sendJson(ws, { type: 'pong' });
      return;
    }

    const lobbyKey = String(msg.lobby || msg.room || '').trim();
    if (lobbyKey) {
      joinLobby(ws, lobbyKey);
    }

    if (msg.type === 'leave_room') {
      leaveLobby(ws);
      return;
    }

    if (ws.lobbyName) {
      const set = lobbies.get(ws.lobbyName);
      if (!set) return;
      for (const peer of set) {
        if (peer !== ws) {
          sendJson(peer, msg);
        }
      }
    }
  });

  ws.on('close', () => {
    leaveLobby(ws);
  });

  ws.on('error', () => {
    leaveLobby(ws);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Janken WS Server listening on port', PORT);
});
