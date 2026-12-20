
const express = require("express");
const mineflayer = require("mineflayer");

const app = express();
app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.PORT || 3000;
const HOST = process.env.MC_HOST || "66.206.27.50";
const MC_PORT = Number(process.env.MC_PORT || 7856);
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";

const BOT_COUNT = 20;
const JOIN_DELAY = 5000;
const CHAT_DELAY = 5000;

const bots = new Map();
const logs = [];
const usedNames = new Set();

let joining = false;
let chatTimer = null;
let chatIndex = 0;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function log(message) {
  const entry = {
    time: new Date().toLocaleTimeString(),
    message
  };

  logs.unshift(entry);
  if (logs.length > 100) logs.pop();

  console.log(`[${entry.time}] ${message}`);
}

function randomUsername() {
  const letters =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const chars =
    letters + "0123456789";

  let name;

  do {
    const length = Math.floor(Math.random() * 6) + 8;

    name = letters[Math.floor(Math.random() * letters.length)];

    while (name.length < length) {
      name += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (usedNames.has(name));

  usedNames.add(name);
  return name;
}

function createBot(name) {
  if (bots.has(name)) return;

  const bot = mineflayer.createBot({
    host: HOST,
    port: MC_PORT,
    username: name,
    auth: "offline"
  });

  const info = {
    name,
    status: "Connecting",
    bot
  };

  bots.set(name, info);
  log(`${name} connecting...`);

  bot.once("login", () => {
    info.status = "Online";
    log(`${name} logged in`);

    if (process.env.AUTO_REGISTER === "true") {
      const password = process.env.REGISTER_PASSWORD;

      if (password) {
        setTimeout(() => {
          if (bot.player) {
            bot.chat(`/register ${password} ${password}`);
            log(`${name} sent registration command`);
          }
        }, 2500);
      }
    }
  });

  bot.on("end", () => {
    info.status = "Disconnected";
    log(`${name} disconnected`);
  });

  bot.on("kicked", reason => {
    info.status = "Kicked";
    log(`${name} kicked: ${String(reason)}`);
  });

  bot.on("error", error => {
    info.status = "Error";
    log(`${name}: ${error.message}`);
  });
}

async function joinBots() {
  if (joining) return;

  joining = true;
  log("Starting controlled test connections");

  for (let i = 0; i < BOT_COUNT; i++) {
    const active = [...bots.values()]
      .filter(b => b.status !== "Disconnected" &&
                   b.status !== "Kicked" &&
                   b.status !== "Error");

    if (active.length >= BOT_COUNT) break;

    createBot(randomUsername());

    if (i < BOT_COUNT - 1) {
      await sleep(JOIN_DELAY);
    }
  }

  joining = false;
  log("Join sequence completed");
}

function leaveBots() {
  stopChat();

  for (const info of bots.values()) {
    try {
      info.bot.quit("Test finished");
    } catch {}
  }

  bots.clear();
  usedNames.clear();

  log("All bots disconnected");
}

function startChat() {
  if (chatTimer) return;

  const message = "This Fucking Server Is FUCKING NIGGA ASD NIGGGER SEX PORN";

  chatTimer = setInterval(() => {
    const online = [...bots.values()]
      .filter(b => b.status === "Online");

    if (!online.length) return;

    const selected = online[chatIndex % online.length];
    chatIndex++;

    selected.bot.chat(message);
    log(`${selected.name} sent test message`);
  }, CHAT_DELAY);

  log("Controlled chat test started");
}

function stopChat() {
  if (chatTimer) {
    clearInterval(chatTimer);
    chatTimer = null;
  }

  log("Chat test stopped");
}

app.use("/api", (req, res, next) => {
  if (!ADMIN_TOKEN ||
      req.headers.authorization !== `Bearer ${ADMIN_TOKEN}`) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  next();
});

app.get("/api/status", (req, res) => {
  res.json({
    host: HOST,
    port: MC_PORT,
    joining,
    chatRunning: Boolean(chatTimer),
    bots: [...bots.values()].map(b => ({
      name: b.name,
      status: b.status
    })),
    logs
  });
});

app.post("/api/join", async (req, res) => {
  if (joining) {
    return res.status(409).json({
      error: "Already joining"
    });
  }

  joinBots();

  res.json({
    message: "Join sequence started"
  });
});

app.post("/api/leave", (req, res) => {
  leaveBots();

  res.json({
    message: "Bots disconnected"
  });
});

app.post("/api/chat/start", (req, res) => {
  startChat();

  res.json({
    message: "Controlled chat test started"
  });
});

app.post("/api/chat/stop", (req, res) => {
  stopChat();

  res.json({
    message: "Chat test stopped"
  });
});

app.listen(PORT, () => {
  console.log(`Dashboard running on port ${PORT}`);
});
