
const express = require("express");
const { Pool } = require("pg");
const jwt = require("jsonwebtoken");

const router = express.Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

// Verify login token
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "Access denied" });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

// Check session access
const checkSessionAccess = async (sessionId, userId) => {
  const result = await pool.query(
    `SELECT id FROM sessions
     WHERE id = $1
     AND (mentor_id = $2 OR student_id = $2)`,
    [sessionId, userId]
  );

  return result.rows.length > 0;
};

// Get session messages
router.get("/:sessionId", verifyToken, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const hasAccess = await checkSessionAccess(
      sessionId,
      req.user.id
    );

    if (!hasAccess) {
      return res.status(403).json({
        message: "Session access denied",
      });
    }

    const result = await pool.query(
      `SELECT id, session_id, sender_id, message, created_at
       FROM session_messages
       WHERE session_id = $1
       ORDER BY created_at ASC`,
      [sessionId]
    );

    res.json({
      message: "Messages fetched successfully",
      messages: result.rows,
    });
  } catch (error) {
    console.error("Fetch messages error:", error.message);
    res.status(500).json({
      message: "Failed to fetch messages",
    });
  }
});

// Send and save message
router.post("/:sessionId", verifyToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const message = req.body.message;

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.trim().length > 5000
    ) {
      return res.status(400).json({
        message: "Message must contain 1 to 5000 characters",
      });
    }

    const hasAccess = await checkSessionAccess(
      sessionId,
      req.user.id
    );

    if (!hasAccess) {
      return res.status(403).json({
        message: "Session access denied",
      });
    }

    const result = await pool.query(
      `INSERT INTO session_messages
       (session_id, sender_id, message)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [sessionId, req.user.id, message.trim()]
    );

    res.status(201).json({
      message: "Message sent successfully",
      chatMessage: result.rows[0],
    });
  } catch (error) {
    console.error("Send message error:", error.message);
    res.status(500).json({
      message: "Failed to send message",
    });
  }
});

module.exports = router;
