const express = require("express");
const router = express.Router();
const shopDB = require("../config/shop-db");
const sessionAuth = require("../middleware/sessionAuth");

/* ================================
   SAVE ADDRESS
================================ */
router.post("/address/save", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const {
    recipient_name,
    phone,
    flat_line,
    landmark,
    city,
    pincode,
  } = req.body || {};

  if (!recipient_name || !phone || !flat_line || !city || !pincode) {
    return res.status(400).json({ success: false, message: "Please fill all required fields" });
  }

  shopDB.query(
    `
    INSERT INTO user_addresses
      (user_id, recipient_name, phone, flat_line, landmark, city, pincode)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      userId,
      String(recipient_name).trim(),
      String(phone).trim(),
      String(flat_line).trim(),
      landmark ? String(landmark).trim() : null,
      String(city).trim(),
      String(pincode).trim(),
    ],
    (err, result) => {
      if (err) {
        console.error("ADDRESS SAVE ERROR:", err);
        return res.status(500).json({ success: false, message: "Failed to save address" });
      }

      res.status(201).json({
        success: true,
        id: result && result.insertId ? result.insertId : undefined,
      });
    }
  );
});

/* ================================
   GET USER ADDRESSES
================================ */
router.get("/address/list", sessionAuth, (req, res) => {
  const userId = req.session.user_id;

  shopDB.query(
    "SELECT id, recipient_name, phone, flat_line, landmark, city, pincode FROM user_addresses WHERE user_id = ? ORDER BY id DESC",
    [userId],
    (err, rows) => {
      if (err) {
        console.error("ADDRESS LIST ERROR:", err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* ================================
   DELETE ADDRESS
================================ */
router.delete("/address/:id", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const addressId = Number(req.params.id);

  if (!Number.isInteger(addressId) || addressId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid address ID" });
  }

  shopDB.query(
    "DELETE FROM user_addresses WHERE id = ? AND user_id = ?",
    [addressId, userId],
    (err, result) => {
      if (err) {
        console.error("ADDRESS DELETE ERROR:", err);
        return res.status(500).json({ success: false });
      }
      if (!result || result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: "Address not found" });
      }
      res.json({ success: true });
    }
  );
});

module.exports = router;
