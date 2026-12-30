const express = require("express");
const router = express.Router();
const shopDB = require("../config/shop-db");
const sessionAuth = require("../middleware/sessionAuth");

/* =========================
   ADD TO CART
========================= */
router.post("/cart/add", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const productId = Number(req.body && req.body.product_id);

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product_id" });
  }

  shopDB.query(
    `
    INSERT INTO cart_items (user_id, product_id, quantity)
    VALUES (?, ?, 1)
    ON DUPLICATE KEY UPDATE quantity = quantity + 1
    `,
    [userId, productId],
    (err) => {
      if (err) {
        console.error("ADD TO CART ERROR:", err);
        return res.status(500).json({ success: false });
      }
      res.json({ success: true });
    }
  );
});

/* =========================
   GET CART
========================= */
router.get("/cart", sessionAuth, (req, res) => {
  const userId = req.session.user_id;

  shopDB.query(
    `
    SELECT
      p.product_id AS id,
      p.name,
      p.price,
      p.image,
      p.stock,
      c.quantity
    FROM cart_items c
    JOIN products p ON c.product_id = p.product_id
    WHERE c.user_id = ?
    `,
    [userId],
    (err, rows) => {
      if (err) {
        console.error("GET CART ERROR:", err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* =========================
   UPDATE QUANTITY
========================= */
router.post("/cart/update", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const productId = Number(req.body && req.body.product_id);
  const action = req.body && req.body.action;

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product_id" });
  }

  if (action !== "increase" && action !== "decrease") {
    return res.status(400).json({ success: false, message: "Invalid action" });
  }

  const sql =
    action === "increase"
      ? `UPDATE cart_items SET quantity = quantity + 1 WHERE user_id=? AND product_id=?`
      : `UPDATE cart_items SET quantity = GREATEST(quantity - 1, 1) WHERE user_id=? AND product_id=?`;

  shopDB.query(sql, [userId, productId], (err) => {
    if (err) {
      console.error("UPDATE CART ERROR:", err);
      return res.status(500).json({ success: false });
    }
    res.json({ success: true });
  });
});

/* =========================
   REMOVE FROM CART
========================= */
router.post("/cart/remove", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const productId = Number(req.body && req.body.product_id);

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product_id" });
  }

  shopDB.query(
    `DELETE FROM cart_items WHERE user_id=? AND product_id=?`,
    [userId, productId],
    (err) => {
      if (err) {
        console.error("REMOVE CART ERROR:", err);
        return res.status(500).json({ success: false });
      }
      res.json({ success: true });
    }
  );
});

/* =========================
   CHECKOUT ENTIRE CART
========================= */
router.post("/cart/checkout", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const addressId = Number(req.body && req.body.address_id);

  if (!addressId) {
    return res.json({ success: false, needAddress: true });
  }

  shopDB.query(
    "SELECT * FROM user_addresses WHERE id=? AND user_id=?",
    [addressId, userId],
    (err, addrRows) => {
      if (err || !addrRows || addrRows.length === 0) {
        return res.status(403).json({ success: false, message: "Address not found" });
      }

      const address = addrRows[0];

      shopDB.query(
        `
        SELECT c.product_id, c.quantity, p.price, p.stock, p.name
        FROM cart_items c
        JOIN products p ON c.product_id = p.product_id
        WHERE c.user_id = ?
        `,
        [userId],
        (err, items) => {
          if (err) {
            console.error("CART CHECKOUT FETCH ERROR:", err);
            return res.status(500).json({ success: false });
          }

          if (!items || items.length === 0) {
            return res.status(400).json({ success: false, message: "Your cart is empty" });
          }

          for (const item of items) {
            if (item.stock < item.quantity) {
              return res.status(400).json({
                success: false,
                message: `Insufficient stock for ${item.name}`,
              });
            }
          }

          const totalAmount = items.reduce(
            (sum, item) => sum + Number(item.price) * Number(item.quantity),
            0
          );

          shopDB.query(
            `INSERT INTO orders (user_id, total_amount, status, payment_method)
             VALUES (?, ?, 'pending', 'cod')`,
            [userId, totalAmount],
            (err, orderResult) => {
              if (err) {
                console.error("CART CHECKOUT ORDER ERROR:", err);
                return res.status(500).json({ success: false });
              }

              const orderId = orderResult.insertId;
              const insertNextItem = (idx) => {
                if (idx >= items.length) {
                  shopDB.query(
                    `INSERT INTO order_addresses
                     (order_id, recipient_name, phone, flat_line, landmark, city, pincode)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                      orderId,
                      address.recipient_name,
                      address.phone,
                      address.flat_line,
                      address.landmark || null,
                      address.city,
                      address.pincode,
                    ],
                    (err) => {
                      if (err) {
                        console.error("CART CHECKOUT ADDR ERROR:", err);
                        return res.status(500).json({ success: false });
                      }
                      shopDB.query(
                        "DELETE FROM cart_items WHERE user_id = ?",
                        [userId],
                        () => res.json({ success: true, order_id: orderId })
                      );
                    }
                  );
                  return;
                }

                const item = items[idx];
                shopDB.query(
                  `INSERT INTO order_items (order_id, product_id, quantity, price)
                   VALUES (?, ?, ?, ?)`,
                  [orderId, item.product_id, item.quantity, item.price],
                  (err) => {
                    if (err) {
                      console.error("CART CHECKOUT ITEM ERROR:", err);
                      return res.status(500).json({ success: false });
                    }
                    shopDB.query(
                      "UPDATE products SET stock = GREATEST(stock - ?, 0) WHERE product_id = ?",
                      [item.quantity, item.product_id],
                      () => insertNextItem(idx + 1)
                    );
                  }
                );
              };

              insertNextItem(0);
            }
          );
        }
      );
    }
  );
});

module.exports = router;
