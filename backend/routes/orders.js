const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const router = express.Router();
const shopDB = require("../config/shop-db");
const env = require("../config/env");
const sessionAuth = require("../middleware/sessionAuth");
const adminOnly = require("../middleware/adminOnly");

const VALID_STATUSES = ["pending", "packed", "shipped", "delivered", "cancelled"];
const ALLOWED_VIDEO_EXTS = [".mp4", ".webm", ".ogg", ".mov", ".m4v", ".avi", ".mkv"];
const VIDEOS_DIR = path.resolve(__dirname, "..", "..", "frontend", "videos");

const videoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      fs.mkdirSync(VIDEOS_DIR, { recursive: true });
      cb(null, VIDEOS_DIR);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_VIDEO_EXTS.includes(ext) ? ext : ".mp4";
    const uniqueName = `vid-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;
    cb(null, uniqueName);
  },
});

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_VIDEO_EXTS.includes(ext)) {
      return cb(
        new Error(
          "Only video files (.mp4, .webm, .ogg, .mov, .m4v, .avi, .mkv) are allowed"
        )
      );
    }
    if (file.mimetype && !file.mimetype.startsWith("video/") && file.mimetype !== "application/octet-stream") {
      return cb(new Error("Invalid video file type"));
    }
    cb(null, true);
  },
});

function removeFileQuietly(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, () => {});
}

/* =====================================================
   BUY NOW
===================================================== */
router.post("/buy", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const productId = Number(req.body && req.body.product_id);
  const addressId = req.body && req.body.address_id ? Number(req.body.address_id) : null;

  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product_id" });
  }

  if (!addressId) {
    return res.json({ success: false, needAddress: true });
  }

  shopDB.query(
    "SELECT * FROM user_addresses WHERE id=? AND user_id=?",
    [addressId, userId],
    (err, addrRows) => {
      if (err || !addrRows || addrRows.length === 0) {
        return res.status(403).json({ success: false, message: "Invalid address" });
      }

      const address = addrRows[0];

      shopDB.query(
        "SELECT price, stock FROM products WHERE product_id=? AND is_active=1",
        [productId],
        (err, prodRows) => {
          if (err || !prodRows || prodRows.length === 0) {
            return res.status(400).json({ success: false, message: "Product not found" });
          }

          if (prodRows[0].stock <= 0) {
            return res.status(400).json({ success: false, message: "Product out of stock" });
          }

          const total_amount = prodRows[0].price;

          shopDB.query(
            `
            INSERT INTO orders (user_id, total_amount, status, payment_method)
            VALUES (?, ?, 'pending', 'cod')
            `,
            [userId, total_amount],
            (err, orderResult) => {
              if (err) return res.status(500).json({ success: false });

              const orderId = orderResult.insertId;

              shopDB.query(
                `
                INSERT INTO order_items (order_id, product_id, quantity, price)
                VALUES (?, ?, 1, ?)
                `,
                [orderId, productId, total_amount],
                (err) => {
                  if (err) return res.status(500).json({ success: false });

                  shopDB.query(
                    "UPDATE products SET stock = GREATEST(stock - 1, 0) WHERE product_id = ?",
                    [productId],
                    () => {
                      shopDB.query(
                        `
                        INSERT INTO order_addresses
                        (order_id, recipient_name, phone, flat_line, landmark, city, pincode)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        `,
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
                          if (err) return res.status(500).json({ success: false });
                          res.json({ success: true, order_id: orderId });
                        }
                      );
                    }
                  );
                }
              );
            }
          );
        }
      );
    }
  );
});

/* =====================================================
   USER ORDERS (CARD UI)
   URL: GET /orders/user
===================================================== */
router.get("/user", sessionAuth, (req, res) => {
  const userId = req.session.user_id;

  shopDB.query(
    `
    SELECT
      o.id AS order_id,
      p.name AS product_name,
      p.image,
      oi.price,
      oi.quantity,
      o.status,
      o.created_at
    FROM orders o
    JOIN order_items oi ON o.id = oi.order_id
    JOIN products p ON oi.product_id = p.product_id
    WHERE o.user_id = ?
    ORDER BY o.created_at DESC, o.id DESC
    `,
    [userId],
    (err, rows) => {
      if (err) {
        console.error("USER ORDERS ERROR:", err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* =====================================================
   ADMIN ORDERS
===================================================== */
router.get("/admin/orders", adminOnly, (req, res) => {
  shopDB.query(
    `
    SELECT
      o.id AS order_id,
      u.email,
      p.name AS product_name,
      o.total_amount,
      o.status,
      o.created_at,
      o.packing_video
    FROM orders o
    JOIN order_items oi ON o.id = oi.order_id
    JOIN products p ON oi.product_id = p.product_id
    JOIN \`${env.AUTH_DB_NAME}\`.users u ON o.user_id = u.user_id
    ORDER BY o.created_at DESC, o.id DESC
    `,
    (err, rows) => {
      if (err) {
        console.error("ADMIN ORDERS ERROR:", err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* =====================================================
   ADMIN UPDATE STATUS
===================================================== */
router.post("/admin/orders/update", adminOnly, (req, res) => {
  const orderId = Number(req.body && req.body.order_id);
  const status = String((req.body && req.body.status) || "").trim().toLowerCase();

  if (!Number.isInteger(orderId) || orderId <= 0 || !VALID_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid order ID or status" });
  }

  shopDB.query(
    "UPDATE orders SET status=? WHERE id=?",
    [status, orderId],
    (err, result) => {
      if (err) {
        console.error("ORDER STATUS UPDATE ERROR:", err);
        return res.status(500).json({ success: false });
      }
      if (!result || result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: "Order not found" });
      }
      res.json({
        success: true,
        order_id: orderId,
        status,
        message: `Order #${orderId} status updated to ${status}`,
      });
    }
  );
});

/* =====================================================
   ADMIN: UPDATE PACKING VIDEO (supports multipart upload OR JSON filename)
===================================================== */
router.post(
  "/admin/orders/video",
  adminOnly,
  (req, res, next) => {
    const contentType = req.headers["content-type"] || "";
    if (contentType.includes("multipart/form-data")) {
      return uploadVideo.single("video")(req, res, (err) => {
        if (err) {
          return res.status(400).json({ success: false, message: err.message });
        }
        next();
      });
    }
    next();
  },
  (req, res) => {
    const orderId = Number(req.body && req.body.order_id);
    const isMultipart = (req.headers["content-type"] || "").includes("multipart/form-data");

    if (!Number.isInteger(orderId) || orderId <= 0) {
      if (req.file) removeFileQuietly(req.file.path);
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    if (isMultipart && !req.file) {
      return res.status(400).json({ success: false, message: "Please select a video file" });
    }

    const packing_video = req.file
      ? req.file.filename
      : req.body && typeof req.body.packing_video === "string"
        ? req.body.packing_video.trim()
        : "";

    shopDB.query(
      "UPDATE orders SET packing_video=? WHERE id=?",
      [packing_video || null, orderId],
      (err, result) => {
        if (err) {
          if (req.file) removeFileQuietly(req.file.path);
          console.error("ORDER VIDEO UPDATE ERROR:", err);
          return res.status(500).json({ success: false, message: "Failed to save video" });
        }
        if (!result || result.affectedRows === 0) {
          if (req.file) removeFileQuietly(req.file.path);
          return res.status(404).json({ success: false, message: "Order not found" });
        }
        res.json({
          success: true,
          order_id: orderId,
          packing_video: packing_video || null,
          video_url: packing_video ? `/videos/${encodeURIComponent(packing_video)}` : null,
          message: packing_video
            ? `Packing video updated for Order #${orderId}`
            : `Packing video cleared for Order #${orderId}`,
        });
      }
    );
  }
);

/* =====================================================
   USER: CANCEL ORDER (only if status = pending)
===================================================== */
router.post("/cancel", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const orderId = Number(req.body && req.body.order_id);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid order ID" });
  }

  shopDB.query(
    `
    SELECT o.status, oi.product_id, oi.quantity
    FROM orders o
    JOIN order_items oi ON o.id = oi.order_id
    WHERE o.id = ? AND o.user_id = ?
    `,
    [orderId, userId],
    (err, rows) => {
      if (err || !rows || rows.length === 0) {
        return res.status(403).json({ success: false, message: "Order not found" });
      }

      if (rows[0].status !== "pending") {
        return res.status(400).json({
          success: false,
          message: "Order cannot be cancelled",
        });
      }

      const restoreNext = (idx) => {
        if (idx >= rows.length) {
          shopDB.query("DELETE FROM order_items WHERE order_id = ?", [orderId], () => {
            shopDB.query("DELETE FROM order_addresses WHERE order_id = ?", [orderId], () => {
              shopDB.query("DELETE FROM orders WHERE id = ?", [orderId], (err) => {
                if (err) return res.status(500).json({ success: false });
                res.json({ success: true });
              });
            });
          });
          return;
        }

        const { product_id, quantity } = rows[idx];
        shopDB.query(
          "UPDATE products SET stock = stock + ? WHERE product_id = ?",
          [quantity, product_id],
          (err) => {
            if (err) return res.status(500).json({ success: false });
            restoreNext(idx + 1);
          }
        );
      };

      restoreNext(0);
    }
  );
});

/* =====================================================
   USER: SINGLE ORDER DETAILS
===================================================== */
router.get("/:orderId", sessionAuth, (req, res) => {
  const userId = req.session.user_id;
  const orderId = Number(req.params.orderId);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid order ID" });
  }

  shopDB.query(
    `
    SELECT
      o.id AS order_id,
      o.total_amount,
      o.status,
      o.created_at,
      o.packing_video,

      p.product_id,
      p.name,
      p.description,
      p.price,
      p.image,

      oa.recipient_name,
      oa.phone,
      oa.flat_line,
      oa.landmark,
      oa.city,
      oa.pincode

    FROM orders o
    JOIN order_items oi ON o.id = oi.order_id
    JOIN products p ON oi.product_id = p.product_id
    JOIN order_addresses oa ON o.id = oa.order_id
    WHERE o.id = ? AND o.user_id = ?
    `,
    [orderId, userId],
    (err, rows) => {
      if (err || !rows || rows.length === 0) {
        return res.status(404).json({ success: false, message: "Order not found" });
      }
      res.json(rows[0]);
    }
  );
});

module.exports = router;
