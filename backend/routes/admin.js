const express = require("express");
const path = require("path");
const multer = require("multer");
const router = express.Router();
const shopDB = require("../config/shop-db");
const adminOnly = require("../middleware/adminMiddleware");

const ALLOWED_IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
const IMAGES_DIR = path.resolve(__dirname, "..", "..", "frontend", "images");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, IMAGES_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_IMAGE_EXTS.includes(ext) ? ext : ".jpeg";
    const uniqueName = `prod-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.includes(ext)) {
      return cb(new Error("Only image files (.jpg, .jpeg, .png, .webp, .gif) are allowed"));
    }
    cb(null, true);
  },
});

/* ADMIN ACCESS CHECK */
router.get("/check", adminOnly, (req, res) => {
  res.json({ success: true, role: "admin" });
});

/* DASHBOARD STATS */
router.get("/stats", adminOnly, (req, res) => {
  shopDB.query(
    `
    SELECT
      IFNULL(SUM(total_amount), 0) AS totalRevenue,
      COUNT(*) AS totalOrders
    FROM orders
    WHERE status != 'cancelled'
    `,
    (err, totals) => {
      if (err || !totals || !totals.length) {
        console.error(err);
        return res.json({
          totalRevenue: 0,
          totalOrders: 0,
          revenueByDay: [],
        });
      }

      shopDB.query(
        `
        SELECT
          DATE(created_at) AS date,
          SUM(total_amount) AS amount
        FROM orders
        WHERE status != 'cancelled'
          AND created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
        GROUP BY DATE(created_at)
        ORDER BY DATE(created_at)
        `,
        (err, daily) => {
          if (err) {
            console.error(err);
            return res.json({
              totalRevenue: totals[0].totalRevenue,
              totalOrders: totals[0].totalOrders,
              revenueByDay: [],
            });
          }

          res.json({
            totalRevenue: totals[0].totalRevenue,
            totalOrders: totals[0].totalOrders,
            revenueByDay: daily || [],
          });
        }
      );
    }
  );
});

/* TOP VIEWED PRODUCTS */
router.get("/top-products", adminOnly, (req, res) => {
  shopDB.query(
    `
    SELECT name, views
    FROM products
    ORDER BY views DESC
    LIMIT 5
    `,
    (err, rows) => {
      if (err) {
        console.error("Top products SQL error:", err);
        return res.status(500).json({ message: "Failed to load top products" });
      }
      res.json(rows || []);
    }
  );
});

/* ADMIN: ALL PRODUCTS */
router.get("/products", adminOnly, (req, res) => {
  shopDB.query(
    `SELECT product_id, name, price, stock, category, image, is_active
     FROM products
     ORDER BY created_at DESC, product_id DESC`,
    (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* ADD PRODUCT (supports multipart file upload OR JSON image filename) */
router.post("/products/add", adminOnly, (req, res, next) => {
  const contentType = req.headers["content-type"] || "";
  if (contentType.includes("multipart/form-data")) {
    return upload.single("image")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  }
  next();
}, (req, res) => {
  const { name, description, price, stock, category, is_active } = req.body || {};
  const image = req.file ? req.file.filename : req.body && req.body.image;

  if (!name || price === undefined || stock === undefined || !category || !image) {
    return res.status(400).json({ success: false, message: "Missing required product fields" });
  }

  const user_id = req.session.user_id;
  const activeFlag =
    is_active === true || is_active === 1 || is_active === "1" || is_active === "on" || is_active === "true"
      ? 1
      : 0;

  shopDB.query(
    `
    INSERT INTO products
    (user_id, name, description, price, stock, image, category, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      user_id,
      String(name).trim(),
      description ? String(description).trim() : null,
      Number(price),
      Number(stock),
      String(image).trim(),
      String(category).trim().toLowerCase(),
      activeFlag,
    ],
    (err, result) => {
      if (err) {
        console.error("ADD PRODUCT ERROR:", err);
        return res.status(500).json({ success: false, message: "Failed to add product" });
      }
      res.status(201).json({
        success: true,
        product_id: result && result.insertId ? result.insertId : undefined,
        image,
      });
    }
  );
});

/* UPDATE PRODUCT STATUS / STOCK / PRICE */
router.put("/products/:id", adminOnly, (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product ID" });
  }

  const { price, stock, is_active } = req.body || {};
  const updates = [];
  const params = [];

  if (price !== undefined && price !== "") {
    updates.push("price = ?");
    params.push(Number(price));
  }
  if (stock !== undefined && stock !== "") {
    updates.push("stock = ?");
    params.push(Number(stock));
  }
  if (is_active !== undefined) {
    updates.push("is_active = ?");
    params.push(is_active ? 1 : 0);
  }

  if (!updates.length) {
    return res.status(400).json({ success: false, message: "No fields to update" });
  }

  params.push(productId);
  shopDB.query(
    `UPDATE products SET ${updates.join(", ")} WHERE product_id = ?`,
    params,
    (err, result) => {
      if (err) {
        console.error("UPDATE PRODUCT ERROR:", err);
        return res.status(500).json({ success: false });
      }
      if (!result || result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: "Product not found" });
      }
      res.json({ success: true });
    }
  );
});

/* DELETE PRODUCT */
router.delete("/products/:id", adminOnly, (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid product ID" });
  }

  shopDB.query(
    "DELETE FROM products WHERE product_id = ?",
    [productId],
    (err, result) => {
      if (err) {
        console.error("DELETE PRODUCT ERROR:", err);
        return res.status(409).json({
          success: false,
          message: "Cannot delete product linked to existing orders; deactivate it instead",
        });
      }
      if (!result || result.affectedRows === 0) {
        return res.status(404).json({ success: false, message: "Product not found" });
      }
      res.json({ success: true });
    }
  );
});

/* APPLY DISCOUNT (+ trigger wishlist PRICE_DROP alerts) */
router.post("/products/discount", adminOnly, (req, res) => {
  const { productIds, discount, newPrice } = req.body || {};

  if (!Array.isArray(productIds) || productIds.length === 0) {
    return res.status(400).json({ success: false, message: "Select at least one product" });
  }

  const ids = productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) {
    return res.status(400).json({ success: false, message: "Invalid product IDs" });
  }

  let query = "";
  let params = [];

  if (newPrice !== undefined && newPrice !== "" && Number(newPrice) > 0) {
    query = `
      UPDATE products
      SET
        original_price = IFNULL(original_price, price),
        price = ?,
        discount_percent = NULL
      WHERE product_id IN (?)
    `;
    params = [Number(newPrice), ids];
  } else {
    const pct = Number(discount);
    if (!pct || pct <= 0 || pct >= 100) {
      return res.status(400).json({ success: false, message: "Enter a discount between 1 and 99" });
    }
    query = `
      UPDATE products
      SET
        original_price = IFNULL(original_price, price),
        price = ROUND(price - (price * ? / 100)),
        discount_percent = ?
      WHERE product_id IN (?)
    `;
    params = [pct, pct, ids];
  }

  shopDB.query(query, params, (err) => {
    if (err) {
      console.error("DISCOUNT ERROR:", err);
      return res.status(500).json({ success: false });
    }

    // Trigger PRICE_DROP alerts for matching wishlist entries
    shopDB.query(
      `
      UPDATE wishlist_items w
      JOIN products p ON w.product_id = p.product_id
      SET w.alert_type = 'PRICE_DROP'
      WHERE w.product_id IN (?)
        AND w.target_price IS NOT NULL
        AND p.price <= w.target_price
      `,
      [ids],
      () => res.json({ success: true })
    );
  });
});

module.exports = router;
