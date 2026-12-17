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

// Get all sessions
router.get("/", verifyToken, async (req, res) => {
  try {
    let result;

    if (req.user.role === "mentor") {
      result = await pool.query(
        `SELECT *, duration_minutes AS duration
         FROM sessions
         WHERE mentor_id = $1
         ORDER BY scheduled_at DESC`,
        [req.user.id]
      );
    } else if (req.user.role === "student") {
      result = await pool.query(
        `SELECT *, duration_minutes AS duration
         FROM sessions
         WHERE student_id = $1
         ORDER BY scheduled_at DESC`,
        [req.user.id]
      );
    } else {
      return res.status(403).json({ message: "Access denied" });
    }

    res.status(200).json({
      message: "Sessions fetched successfully",
      sessions: result.rows,
    });
  } catch (error) {
    console.error("Fetch sessions error:", error);
    res.status(500).json({ message: "Failed to fetch sessions" });
  }
});

// Schedule a session
router.post("/", verifyToken, async (req, res) => {
  try {
    if (req.user.role !== "mentor") {
      return res.status(403).json({
        message: "Only mentors can schedule sessions",
      });
    }

    const {
      student_id,
      title,
      session_link,
      scheduled_at,
    } = req.body;

    const duration = Number(
      req.body.duration_minutes ?? req.body.duration
    );

    if (
      !student_id ||
      !title ||
      !session_link ||
      !scheduled_at ||
      (req.body.duration_minutes == null && req.body.duration == null)
    ) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }

    if (
      isNaN(Date.parse(scheduled_at)) ||
      Date.parse(scheduled_at) <= Date.now()
    ) {
      return res.status(400).json({
        message: "Choose a future session date",
      });
    }

    if (!Number.isInteger(duration) || duration <= 0) {
      return res.status(400).json({
        message: "Invalid session duration",
      });
    }

    const student = await pool.query(
      "SELECT id FROM users WHERE id = $1 AND role = 'student'",
      [student_id]
    );

    if (student.rows.length === 0) {
      return res.status(404).json({
        message: "Student not found",
      });
    }

    const result = await pool.query(
      `INSERT INTO sessions
      (mentor_id, student_id, title, session_link, scheduled_at, duration_minutes)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *, duration_minutes AS duration`,
      [
        req.user.id,
        student_id,
        title,
        session_link,
        scheduled_at,
        duration,
      ]
    );

    console.log("Session scheduled successfully!");

    res.status(201).json({
      message: "Session scheduled successfully",
      session: result.rows[0],
    });
  } catch (error) {
    console.error("Session scheduling error:", error);

    res.status(500).json({
      message: "Failed to schedule session",
      error: error.message,
    });
  }
});

// Join a session
router.post("/:id/join", verifyToken, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT *, duration_minutes AS duration
       FROM sessions
       WHERE id = $1
       AND (mentor_id = $2 OR student_id = $2)`,
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Session not found or access denied",
      });
    }

    const session = result.rows[0];

    if (session.status === "cancelled") {
      return res.status(403).json({
        message: "This session has been cancelled",
      });
    }

    if (session.status === "completed") {
      return res.status(403).json({
        message: "This session has already been completed",
      });
    }

    const startTime = new Date(session.scheduled_at).getTime();
    const endTime =
      startTime + Number(session.duration_minutes) * 60 * 1000;

    if (Date.now() < startTime) {
      return res.status(403).json({
        message: "Session has not started yet",
      });
    }

    if (Date.now() >= endTime) {
      return res.status(403).json({
        message: "Session has already ended",
      });
    }

    res.status(200).json({
      message: "You can join the session",
      session_link: session.session_link,
      session,
    });
  } catch (error) {
    console.error("Join session error:", error);

    res.status(500).json({
      message: "Failed to join session",
    });
  }
});

// Update session status
router.patch("/:id/status", verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (req.user.role !== "mentor") {
      return res.status(403).json({
        message: "Only mentors can update session status",
      });
    }

    const allowedStatuses = [
      "scheduled",
      "ongoing",
      "completed",
      "cancelled",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: "Invalid session status",
      });
    }

    const result = await pool.query(
      `UPDATE sessions
       SET status = $1
       WHERE id = $2 AND mentor_id = $3
       RETURNING *, duration_minutes AS duration`,
      [status, id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Session not found or access denied",
      });
    }

    res.status(200).json({
      message: "Session status updated successfully",
      session: result.rows[0],
    });
  } catch (error) {
    console.error("Update session status error:", error);

    res.status(500).json({
      message: "Failed to update session status",
    });
  }
});

module.exports = router;
