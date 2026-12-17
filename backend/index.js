// @ts-nocheck
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const http = require("http");
const { Server } = require("socket.io");
const { Pool } = require("pg");
const jwt = require("jsonwebtoken");

dotenv.config();

const authRoutes = require("./routes/auth");
const sessionRoutes = require("./routes/sessions");
const codeRoutes = require("./routes/code");
const messageRoutes = require("./routes/messages");

const app = express();
const server = http.createServer(app);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

const allowedOrigins = [
  "https://mentor-student-platform-git-master-nishitatrivedi.vercel.app",
  "https://mentor-student-platform-kuwdmxcjt-nishitatrivedi.vercel.app",
  "https://mentor-student-platform-pk49rpx5k-nishitatrivedi.vercel.app",
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.options(/.*/, cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/code", codeRoutes);
app.use("/api/messages", messageRoutes);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST"],
  },
});

app.get("/", (req, res) => {
  res.send("MentorSpace Backend is running!");
});

app.get("/api/db-check", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      message: "PostgreSQL connected successfully!",
      time: result.rows[0].now,
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    res.status(500).json({
      message: "Database connection failed",
    });
  }
});

// Validate session participant and session timing
async function validateSession(sessionId, userId) {
  const result = await pool.query(
    `SELECT id, scheduled_at, duration_minutes, status
     FROM sessions
     WHERE id = $1
     AND (mentor_id = $2 OR student_id = $2)`,
    [sessionId, userId]
  );

  if (result.rows.length === 0) {
    return {
      success: false,
      message: "Session access denied",
    };
  }

  const session = result.rows[0];

  if (
    session.status === "cancelled" ||
    session.status === "completed"
  ) {
    return {
      success: false,
      message: "This session is no longer available",
    };
  }

  const startTime = new Date(session.scheduled_at).getTime();
  const endTime =
    startTime + Number(session.duration_minutes) * 60 * 1000;

  const now = Date.now();

  if (now < startTime) {
    return {
      success: false,
      message: "Session has not started yet",
    };
  }

  if (now >= endTime) {
    return {
      success: false,
      message: "Session has already ended",
    };
  }

  return {
    success: true,
    session,
  };
}

// Socket authentication
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    socket.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    next(new Error("Invalid token"));
  }
});

// Socket events
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.data.videoSessions = new Set();

  // Join normal session room for chat and code editor
  socket.on("join-session", async (sessionId, callback) => {
    try {
      const result = await validateSession(
        sessionId,
        socket.user.id
      );

      if (!result.success) {
        if (typeof callback === "function") {
          callback(result);
        }
        return;
      }

      socket.join(sessionId);

      if (typeof callback === "function") {
        callback({
          success: true,
          message: "Joined session successfully",
        });
      }

      console.log("User joined session:", sessionId);
    } catch (error) {
      console.error("Join session error:", error.message);

      if (typeof callback === "function") {
        callback({
          success: false,
          message: "Failed to join session",
        });
      }
    }
  });

  // Join separate video room
  socket.on("join-video-session", async (sessionId, callback) => {
    try {
      const result = await validateSession(
        sessionId,
        socket.user.id
      );

      if (!result.success) {
        if (typeof callback === "function") {
          callback(result);
        }
        return;
      }

      const videoRoom = `video:${sessionId}`;

      if (!socket.data.videoSessions.has(sessionId)) {
        socket.join(videoRoom);
        socket.data.videoSessions.add(sessionId);

        socket.to(videoRoom).emit("video-peer-joined", {
          userId: socket.user.id,
          socketId: socket.id,
        });
      }

      if (typeof callback === "function") {
        callback({
          success: true,
          message: "Joined video session successfully",
        });
      }

      console.log("User joined video session:", sessionId);
    } catch (error) {
      console.error("Video join error:", error.message);

      if (typeof callback === "function") {
        callback({
          success: false,
          message: "Failed to join video session",
        });
      }
    }
  });

  // Send and save chat message
  socket.on("send-message", async (data, callback) => {
    try {
      if (
        !data ||
        typeof data.sessionId !== "string" ||
        typeof data.message !== "string" ||
        !data.message.trim() ||
        data.message.trim().length > 5000
      ) {
        if (typeof callback === "function") {
          callback({
            success: false,
            message: "Invalid message",
          });
        }
        return;
      }

      if (!socket.rooms.has(data.sessionId)) {
        if (typeof callback === "function") {
          callback({
            success: false,
            message: "Join the session before sending messages",
          });
        }
        return;
      }

      const result = await pool.query(
        `INSERT INTO session_messages
         (session_id, sender_id, message)
         VALUES ($1, $2, $3)
         RETURNING id, session_id, sender_id, message, created_at`,
        [data.sessionId, socket.user.id, data.message.trim()]
      );

      const savedMessage = result.rows[0];

      io.to(data.sessionId).emit("new-message", savedMessage);

      if (typeof callback === "function") {
        callback({
          success: true,
          message: "Message sent successfully",
          chatMessage: savedMessage,
        });
      }
    } catch (error) {
      console.error("Send message error:", error.message);

      if (typeof callback === "function") {
        callback({
          success: false,
          message: "Failed to send message",
        });
      }
    }
  });

  // Real-time code synchronization
  socket.on("code-change", (data) => {
    if (
      !data ||
      typeof data.sessionId !== "string" ||
      typeof data.code !== "string" ||
      !socket.rooms.has(data.sessionId)
    ) {
      return;
    }

    socket.to(data.sessionId).emit("code-update", {
      code: data.code,
      userId: socket.user.id,
    });
  });

  // Language synchronization
  socket.on("language-change", (data) => {
    if (
      !data ||
      typeof data.sessionId !== "string" ||
      !["javascript", "python"].includes(data.language) ||
      !socket.rooms.has(data.sessionId)
    ) {
      return;
    }

    socket.to(data.sessionId).emit("language-update", {
      language: data.language,
      userId: socket.user.id,
    });
  });

  // Cursor synchronization
  socket.on("cursor-change", (data) => {
    if (
      !data ||
      typeof data.sessionId !== "string" ||
      !data.position ||
      !socket.rooms.has(data.sessionId)
    ) {
      return;
    }

    socket.to(data.sessionId).emit("cursor-update", {
      position: data.position,
      userId: socket.user.id,
    });
  });

  // Check video room membership
  const isVideoParticipant = (sessionId) => {
    return (
      typeof sessionId === "string" &&
      socket.data.videoSessions.has(sessionId)
    );
  };

  // Video call offer
  socket.on("video-offer", (data) => {
    if (
      !data ||
      !data.offer ||
      !isVideoParticipant(data.sessionId)
    ) {
      return;
    }

    socket.to(`video:${data.sessionId}`).emit("video-offer", {
      offer: data.offer,
      senderId: socket.id,
      userId: socket.user.id,
    });
  });

  // Video call answer
  socket.on("video-answer", (data) => {
    if (
      !data ||
      !data.answer ||
      !isVideoParticipant(data.sessionId)
    ) {
      return;
    }

    socket.to(`video:${data.sessionId}`).emit("video-answer", {
      answer: data.answer,
      senderId: socket.id,
      userId: socket.user.id,
    });
  });

  // ICE candidate exchange
  socket.on("ice-candidate", (data) => {
    if (
      !data ||
      !data.candidate ||
      !isVideoParticipant(data.sessionId)
    ) {
      return;
    }

    socket.to(`video:${data.sessionId}`).emit("ice-candidate", {
      candidate: data.candidate,
      senderId: socket.id,
    });
  });

  // Notify video partners when someone disconnects
  socket.on("disconnecting", () => {
    for (const sessionId of socket.data.videoSessions) {
      socket.to(`video:${sessionId}`).emit("video-peer-left", {
        socketId: socket.id,
        userId: socket.user.id,
      });
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});