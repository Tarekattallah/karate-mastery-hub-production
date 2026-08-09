require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { MongoClient, ObjectId } = require("mongodb");
const cors = require("cors");

const app = express();
app.use(express.json());

// Strict CORS based on env var for the HTTP server (webhook mostly)
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
  }),
);

const server = http.createServer(app);

// Socket.IO configuration with strict CORS
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// MongoDB connection
let db;
async function connectDB() {
  try {
    const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/karate-mastery-hub";
    const client = new MongoClient(uri);
    await client.connect();
    // Default db name from uri, or 'test'
    db = client.db();
    console.log("Connected to MongoDB successfully.");
  } catch (err) {
    console.error("Failed to connect to MongoDB", err);
    process.exit(1);
  }
}
connectDB();

// ─── Socket.IO Connection ───────────────────────────────────────────────────

io.on("connection", (socket) => {
  const userId = socket.handshake.query.userId;

  if (!userId) {
    console.warn("Client attempted to connect without userId, disconnecting...");
    socket.disconnect();
    return;
  }

  // Join the user-specific room for authenticated delivery
  const userRoom = `user_${userId}`;
  socket.join(userRoom);
  console.log(`Socket ${socket.id} connected and joined room: ${userRoom}`);

  // Handle typing events directly from client
  socket.on("typing_start", async (data) => {
    const { chatId, userName } = data;
    if (!chatId || !userName) return;

    try {
      // Security check: verify this user is actually in the chat
      const chat = await db.collection("chats").findOne({
        _id: new ObjectId(chatId),
        participants: new ObjectId(userId),
      });

      if (chat && chat.participants) {
        // Broadcast to all other participants' user rooms
        chat.participants.forEach((pId) => {
          const pidStr = pId.toString();
          if (pidStr !== userId) {
            io.to(`user_${pidStr}`).emit("typing_start", { chatId, userName });
          }
        });
      }
    } catch (err) {
      console.error("Error in typing_start:", err);
    }
  });

  socket.on("typing_stop", async (data) => {
    const { chatId } = data;
    if (!chatId) return;

    try {
      const chat = await db.collection("chats").findOne({
        _id: new ObjectId(chatId),
        participants: new ObjectId(userId),
      });

      if (chat && chat.participants) {
        chat.participants.forEach((pId) => {
          const pidStr = pId.toString();
          if (pidStr !== userId) {
            // Note: useRealtime uses user's name for typing_stop filtering, we can pass it if we have it,
            // but the hook filters by userName. Wait, the frontend emits typing_stop without userName!
            // Let's look up the user to send their name.
            db.collection("users")
              .findOne({ _id: new ObjectId(userId) })
              .then((user) => {
                if (user) {
                  io.to(`user_${pidStr}`).emit("typing_stop", { chatId, userName: user.fullName });
                }
              });
          }
        });
      }
    } catch (err) {
      console.error("Error in typing_stop:", err);
    }
  });

  socket.on("disconnect", () => {
    console.log(`Socket ${socket.id} disconnected.`);
  });
});

// ─── Webhook Endpoint ───────────────────────────────────────────────────────

app.post("/webhook", async (req, res) => {
  // Verify webhook secret
  const authHeader = req.headers.authorization;
  const expectedSecret = process.env.REALTIME_WEBHOOK_SECRET;

  if (expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
    console.warn("Unauthorized webhook attempt");
    return res.status(401).json({ error: "Unauthorized" });
  }

  const event = req.body;
  if (!event || !event.type) {
    return res.status(400).json({ error: "Missing event type" });
  }

  try {
    switch (event.type) {
      case "new_message":
        if (!event.chatId || !event.message) break;

        // Find chat participants
        const chat = await db.collection("chats").findOne({ _id: new ObjectId(event.chatId) });
        if (chat && chat.participants) {
          // Send to all participants
          chat.participants.forEach((pId) => {
            const userRoom = `user_${pId.toString()}`;
            io.to(userRoom).emit("new_message", {
              chatId: event.chatId,
              message: event.message,
            });
          });
        }
        break;

      case "chat_request_accepted":
      case "chat_request_received":
        if (!event.userId) break;
        // Emit directly to target user
        io.to(`user_${event.userId}`).emit(event.type);
        break;

      default:
        console.log("Ignored unhandled webhook event:", event.type);
        break;
    }

    res.status(200).json({ success: true });
  } catch (err) {
    console.error("Error handling webhook:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Realtime Socket.IO server running on port ${PORT}`);
});
