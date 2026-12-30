const express = require("express");
const router = express.Router();
const shopDB = require("../config/shop-db");
const sessionAuth = require("../middleware/sessionAuth");

/* ADD / UPDATE WISHLIST ITEM */
router.post("/wishlist/add", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const { product_id, target_price = null, remind_month = null } = req.body || {};
  const productId = Number(product_id);

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product_id" });
  }

  const parsedTarget =
    target_price !== null && target_price !== "" ? Number(target_price) : null;
  const parsedMonth =
    remind_month !== null && remind_month !== "" ? Number(remind_month) : null;

  const sql = `
    INSERT INTO wishlist_items (user_id, product_id, target_price, remind_month)
    VALUES (?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      target_price = VALUES(target_price),
      remind_month = VALUES(remind_month)
  `;

  shopDB.query(sql, [userId, productId, parsedTarget, parsedMonth], (err) => {
    if (err) {
      console.error("WISHLIST ADD ERROR:", err);
      return res.status(500).json({ success: false });
    }
    res.json({ success: true });
  });
});

/* GET USER WISHLIST */
router.get("/wishlist", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const currentMonth = new Date().getMonth() + 1;

  shopDB.query(
    `
    SELECT
      p.product_id AS id,
      p.name,
      p.price,
      p.image,
      w.target_price,
      w.remind_month,
      CASE
        WHEN w.alert_type IS NOT NULL THEN w.alert_type
        WHEN w.target_price IS NOT NULL AND p.price <= w.target_price THEN 'PRICE_DROP'
        WHEN w.remind_month = ? THEN 'REMINDER'
        ELSE NULL
      END AS alert_type
    FROM wishlist_items w
    JOIN products p ON w.product_id = p.product_id
    WHERE w.user_id = ?
    `,
    [currentMonth, userId],
    (err, rows) => {
      if (err) {
        console.error("WISHLIST FETCH ERROR:", err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* REMOVE WISHLIST ITEM */
router.post("/wishlist/remove", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const productId = Number(req.body && req.body.product_id);

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product_id" });
  }

  shopDB.query(
    `DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?`,
    [userId, productId],
    (err) => {
      if (err) {
        console.error("WISHLIST REMOVE ERROR:", err);
        return res.status(500).json({ success: false });
      }
      res.json({ success: true });
    }
  );
});

/* MARK ALERTS AS SEEN */
router.post("/wishlist/alerts/seen", sessionAuth, (req, res) => {
  const userId = req.session.user_id;

  shopDB.query(
    `UPDATE wishlist_items SET alert_type = NULL WHERE user_id = ?`,
    [userId],
    (err) => {
      if (err) {
        console.error("WISHLIST ALERT CLEAR ERROR:", err);
        return res.status(500).json({ success: false });
      }
      res.json({ success: true });
    }
  );
});

module.exports = router;
