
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

// Get saved code
router.get("/:sessionId", verifyToken, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const hasAccess = await checkSessionAccess(sessionId, req.user.id);

    if (!hasAccess) {
      return res.status(403).json({ message: "Session access denied" });
    }

    const result = await pool.query(
      "SELECT * FROM code_documents WHERE session_id = $1",
      [sessionId]
    );

    res.json({
      message: "Code fetched successfully",
      document: result.rows[0] || null,
    });
  } catch (error) {
    console.error("Fetch code error:", error.message);
    res.status(500).json({ message: "Failed to fetch code" });
  }
});

// Save or update code
router.post("/:sessionId", verifyToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { language, code } = req.body;

    if (!["javascript", "python"].includes(language)) {
      return res.status(400).json({ message: "Invalid language" });
    }

    if (typeof code !== "string") {
      return res.status(400).json({ message: "Code must be text" });
    }

    const hasAccess = await checkSessionAccess(sessionId, req.user.id);

    if (!hasAccess) {
      return res.status(403).json({ message: "Session access denied" });
    }

    const result = await pool.query(
      `INSERT INTO code_documents (session_id, language, code, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (session_id)
       DO UPDATE SET
         language = EXCLUDED.language,
         code = EXCLUDED.code,
         updated_at = NOW()
       RETURNING *`,
      [sessionId, language, code]
    );

    res.json({
      message: "Code saved successfully",
      document: result.rows[0],
    });
  } catch (error) {
    console.error("Save code error:", error.message);
    res.status(500).json({ message: "Failed to save code" });
  }
});

module.exports = router;
