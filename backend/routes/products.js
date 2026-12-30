const express = require("express");
const router = express.Router();
const shopDB = require("../config/shop-db");

/* =====================================
   GET PRODUCTS (HOME + SEARCH + CATEGORY)
   /products?page=1&limit=10&search=term&category=men
===================================== */
router.get("/", (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 10) || 10));
  const search = String(req.query.search || "").trim();
  const category = String(req.query.category || "").trim();
  const offset = (page - 1) * limit;

  const params = [];
  let where = "WHERE is_active = 1 AND stock > 0";

  if (search) {
    where += " AND name LIKE ?";
    params.push(`%${search}%`);
  }

  if (category) {
    where += " AND category = ?";
    params.push(category);
  }

  params.push(limit, offset);

  shopDB.query(
    `
    SELECT
      product_id,
      name,
      price,
      original_price,
      discount_percent,
      stock,
      category,
      image
    FROM products
    ${where}
    ORDER BY created_at DESC, product_id DESC
    LIMIT ? OFFSET ?
    `,
    params,
    (err, rows) => {
      if (err) {
        console.error("PRODUCT FETCH ERROR:", err);
        return res.status(500).json([]);
      }
      res.json(rows || []);
    }
  );
});

/* =====================================
   SEARCH SUGGESTIONS
===================================== */
router.get("/suggest", (req, res) => {
  const q = String(req.query.q || "").trim();
  if (!q || q.length < 2) return res.json([]);

  shopDB.query(
    `
    SELECT product_id, name
    FROM products
    WHERE is_active = 1 AND name LIKE ?
    ORDER BY name ASC
    LIMIT 6
    `,
    [`%${q}%`],
    (err, rows) => {
      if (err) return res.json([]);
      res.json(rows || []);
    }
  );
});

/* =====================================
   SINGLE PRODUCT (increments view count)
===================================== */
router.get("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: "Invalid product ID" });
  }

  shopDB.query(
    `
    SELECT
      product_id,
      name,
      description,
      price,
      original_price,
      discount_percent,
      stock,
      category,
      views,
      image
    FROM products
    WHERE product_id = ?
      AND is_active = 1
    `,
    [id],
    (err, rows) => {
      if (err) {
        console.error("SINGLE PRODUCT ERROR:", err);
        return res.status(500).json({});
      }
      if (!rows || rows.length === 0) {
        return res.status(404).json({});
      }

      // Track view count for admin analytics (fire-and-forget)
      shopDB.query(
        "UPDATE products SET views = views + 1 WHERE product_id = ?",
        [id],
        () => {}
      );

      res.json(rows[0]);
    }
  );
});

module.exports = router;
