import "dotenv/config";
import express from "express";
import { createServer as createViteServer } from "vite";
import { Telegraf } from "telegraf";
import Database from "better-sqlite3";

// Initialize Database
const db = new Database("chat.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chatId TEXT NOT NULL,
    username TEXT,
    text TEXT NOT NULL,
    sender TEXT NOT NULL, -- 'user' | 'bot'
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware to parse JSON bodies
  app.use(express.json());

  // Initialize Telegram Bot
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  let bot: Telegraf | null = null;

  if (botToken) {
    bot = new Telegraf(botToken);

    // Handle incoming messages
    bot.on("text", async (ctx) => {
      const chatId = ctx.chat.id.toString();
      const username = ctx.from.username || "Unknown";
      const userText = ctx.message.text;

      console.log(`Received message from ${username} (Chat ID: ${chatId}): ${userText}`);

      // Save user message to DB
      db.prepare("INSERT INTO messages (chatId, username, text, sender) VALUES (?, ?, ?, ?)").run(chatId, username, userText, "user");
      
      // Optional: Send a receipt confirmation?
      // For now, we just listen silently so the operator can reply manually.
    });

    // API route to send a message manually
    app.post("/api/send-message", async (req, res) => {
      const { chatId, message } = req.body;
      if (!chatId || !message) {
        return res.status(400).json({ error: "Missing chatId or message" });
      }
      
      try {
        await bot!.telegram.sendMessage(chatId, message);
        // Save manual bot message to DB
        db.prepare("INSERT INTO messages (chatId, username, text, sender) VALUES (?, ?, ?, ?)").run(chatId, "Operator", message, "bot");
        res.json({ success: true });
      } catch (error) {
        console.error("Failed to send message:", error);
        res.status(500).json({ error: "Failed to send message. Make sure the Chat ID is correct and the user has started the bot." });
      }
    });

    // API route to get chat history
    app.get("/api/messages", (req, res) => {
      try {
        const messages = db.prepare("SELECT * FROM messages ORDER BY timestamp ASC").all();
        res.json(messages);
      } catch (error) {
        console.error("Failed to fetch messages:", error);
        res.status(500).json({ error: "Failed to fetch messages" });
      }
    });

    // Set up webhook
    const appUrl = process.env.APP_URL;
    if (appUrl) {
      const webhookPath = "/api/telegram-webhook";
      const webhookUrl = `${appUrl}${webhookPath}`;
      
      // Tell Telegram to send updates to this URL
      try {
        await bot.telegram.setWebhook(webhookUrl);
        console.log(`Webhook set to ${webhookUrl}`);
      } catch (err) {
        console.error("Failed to set webhook:", err);
      }

      // Register the webhook callback with Express
      // Using explicit route handler to avoid middleware path stripping issues
      app.post(webhookPath, (req, res) => {
        bot?.handleUpdate(req.body, res);
      });
    } else {
      console.warn("APP_URL is not set. Webhook cannot be configured automatically.");
    }
  } else {
    console.warn("TELEGRAM_BOT_TOKEN is not set. Bot is not initialized.");
  }

  // API route for health check
  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      botConnected: !!bot
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve static files from dist
    // (Assuming build output is in dist, but for this environment we might just rely on Vite dev server for preview 
    // or if we were deploying, we'd serve static. 
    // For the AI Studio preview, we usually run in dev mode with 'tsx server.ts' which uses Vite middleware.
    // So this block might not be strictly reached in the preview if we always run 'dev'.
    // But good to have for completeness if we were to run 'start'.)
    const path = await import("path");
    const serveStatic = (await import("serve-static")).default;
    app.use(serveStatic(path.resolve("dist")));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
