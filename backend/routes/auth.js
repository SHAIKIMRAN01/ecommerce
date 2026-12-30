const express = require("express");
const bcrypt = require("bcrypt");
const router = express.Router();
const authDB = require("../config/auth-db");

/* ======================
   SIGNUP
====================== */
router.post("/signup", async (req, res) => {
  const { name, email, phone, password } = req.body || {};

  if (!name || !email || !phone || !password) {
    return res.status(400).json({ success: false, message: "All fields are required" });
  }

  if (String(password).length < 6) {
    return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
  }

  try {
    const normalizedEmail = String(email).trim().toLowerCase();
    const hash = await bcrypt.hash(String(password), 10);

    authDB.query(
      `INSERT INTO users (name, email, phone, password_hash, role)
       VALUES (?, ?, ?, ?, 'user')`,
      [String(name).trim(), normalizedEmail, String(phone).trim(), hash],
      (err, result) => {
        if (err) {
          if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ success: false, message: "Email already registered" });
          }
          console.error("SIGNUP ERROR:", err);
          return res.status(500).json({ success: false, message: "Signup failed" });
        }
        return res.status(201).json({
          success: true,
          user_id: result && result.insertId ? result.insertId : undefined,
        });
      }
    );
  } catch (err) {
    console.error("SIGNUP ERROR:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

/* ======================
   LOGIN (ROLE CHECK)
====================== */
router.post("/login", (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required" });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  authDB.query(
    `SELECT user_id, name, email, password_hash, role
     FROM users
     WHERE email = ?`,
    [normalizedEmail],
    async (err, rows) => {
      if (err) {
        console.error("LOGIN DB ERROR:", err);
        return res.status(500).json({ success: false, message: "Server error" });
      }

      if (!rows || rows.length === 0) {
        return res.status(401).json({ success: false, message: "Invalid email or password" });
      }

      const user = rows[0];

      const ok = await bcrypt.compare(String(password), user.password_hash);
      if (!ok) {
        return res.status(401).json({ success: false, message: "Invalid email or password" });
      }

      req.session.user_id = user.user_id;
      req.session.role = user.role;

      const redirect = user.role === "admin" ? "/admin/dashboard.html" : "/home.html";
      return res.json({
        success: true,
        role: user.role,
        redirect,
      });
    }
  );
});

/* ======================
   FORGOT PASSWORD (RESET BY EMAIL)
====================== */
router.post("/forgot-password", async (req, res) => {
  const { email, newPassword } = req.body || {};

  if (!email || !newPassword) {
    return res.status(400).json({ success: false, message: "Email and new password are required" });
  }

  if (String(newPassword).length < 6) {
    return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
  }

  try {
    const normalizedEmail = String(email).trim().toLowerCase();
    const hash = await bcrypt.hash(String(newPassword), 10);

    authDB.query(
      "UPDATE users SET password_hash = ? WHERE email = ?",
      [hash, normalizedEmail],
      (err, result) => {
        if (err) {
          console.error("FORGOT PASSWORD ERROR:", err);
          return res.status(500).json({ success: false, message: "Server error" });
        }
        if (!result || result.affectedRows === 0) {
          return res.status(404).json({ success: false, message: "No account found with that email" });
        }
        return res.json({ success: true, message: "Password updated successfully" });
      }
    );
  } catch (err) {
    console.error("FORGOT PASSWORD ERROR:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

/* ======================
   LOGOUT
====================== */
router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("fsd2.sid");
    res.json({ success: true });
  });
});

/* ======================
   SESSION CHECK
====================== */
router.get("/check", (req, res) => {
  res.json({
    loggedIn: !!(req.session && req.session.user_id),
    user_id: (req.session && req.session.user_id) || null,
    role: (req.session && req.session.role) || null,
  });
});

module.exports = router;
