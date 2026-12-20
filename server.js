
const express = require('express');
const mineflayer = require('mineflayer');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;
const HOST = process.env.MC_HOST || 'localhost';
const MC_PORT = Number(process.env.MC_PORT || 25565);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;

const BOT_COUNT = 20;
const CHAT_MESSAGE = 'THIS FUCKING SERVER IS ASS NIGGA';
const CHAT_INTERVAL = 3000;

if (!ADMIN_TOKEN) {
  throw new Error('ADMIN_TOKEN is required');
}

const bots = new Map();
const logs = [];

let chatTimer = null;

function log(message) {
  logs.unshift({
    time: new Date().toISOString(),
    message
  });

  if (logs.length > 200) logs.pop();

  console.log(message);
}

function auth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token || token !== ADMIN_TOKEN) {
    return res.status(401).json({
      error: 'Unauthorized'
    });
  }

  next();
}

function randomUsername(i) {
  return `Test${i}_${crypto.randomBytes(3).toString('hex')}`;
}

function createBot(i) {
  const username = randomUsername(i);

  const entry = {
    index: i,
    username,
    status: 'connecting',
    client: null
  };

  bots.set(i, entry);

  try {
    const client = mineflayer.createBot({
      host: HOST,
      port: MC_PORT,
      username
    });

    entry.client = client;

    client.once('spawn', () => {
      entry.status = 'online';
      log(`${username} joined`);
    });

    client.on('kicked', reason => {
      entry.status = 'kicked';
      log(`${username} kicked: ${JSON.stringify(reason)}`);
    });

    client.on('error', error => {
      entry.status = 'error';
      log(`${username}: ${error.message}`);
    });

    client.on('end', () => {
      entry.status = 'offline';
      log(`${username} disconnected`);
    });

  } catch (error) {
    entry.status = 'error';
    log(error.message);
  }
}

function stopChat() {
  if (chatTimer) {
    clearInterval(chatTimer);
    chatTimer = null;
    log('Chat test stopped');
  }
}

app.get('/api/status', auth, (req, res) => {
  res.json({
    server: `${HOST}:${MC_PORT}`,
    chatTest: Boolean(chatTimer),
    bots: [...bots.values()].map(b => ({
      index: b.index,
      username: b.username,
      status: b.status
    })),
    logs
  });
});

app.post('/api/join', auth, (req, res) => {
  if (bots.size) {
    return res.status(409).json({
      error: 'Bots already exist'
    });
  }

  for (let i = 1; i <= BOT_COUNT; i++) {
    createBot(i);
  }

  log('Started bot connection batch');

  res.json({
    success: true,
    count: BOT_COUNT
  });
});

// Private test environment only.
app.post('/api/chat/start', auth, (req, res) => {
  if (process.env.PRIVATE_TEST_MODE !== 'true') {
    return res.status(403).json({
      error: 'Chat testing is disabled outside private test mode'
    });
  }

  if (chatTimer) {
    return res.status(409).json({
      error: 'Chat test already running'
    });
  }

  chatTimer = setInterval(() => {
    for (const bot of bots.values()) {
      if (bot.status === 'online') {
        bot.client?.chat(CHAT_MESSAGE);
      }
    }
  }, CHAT_INTERVAL);

  log('Private chat test started');

  res.json({ success: true });
});

app.post('/api/chat/stop', auth, (req, res) => {
  stopChat();
  res.json({ success: true });
});

app.post('/api/leave', auth, (req, res) => {
  stopChat();

  for (const bot of bots.values()) {
    try {
      bot.client?.quit('Dashboard disconnect');
    } catch (error) {
      log(error.message);
    }
  }

  bots.clear();

  log('All bots disconnected');

  res.json({ success: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Dashboard running on port ${PORT}`);
});
