/* ===== CORE DEPENDENCIES ===== */
const express = require("express");
const session = require("express-session");
const cors = require("cors");
const path = require("path");
const env = require("./config/env");

/* ===== ROUTES ===== */
const authRoutes = require("./routes/auth");
const productRoutes = require("./routes/products");
const cartRoutes = require("./routes/cart");
const wishlistRoutes = require("./routes/wishlist");
const orderRoutes = require("./routes/orders");
const addressRoutes = require("./routes/address");
const adminRoutes = require("./routes/admin");

/* ===== APP INIT ===== */
const app = express();

/* ===== CORS ===== */
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / curl / server-to-server requests with no Origin header
      if (!origin || env.CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

/* ===== BODY PARSERS ===== */
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/* ===== SESSION ===== */
app.use(
  session({
    name: "fsd2.sid",
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      sameSite: "lax",
      httpOnly: true,
    },
  })
);

/* ===== HEALTH CHECK ===== */
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "trendy-finds" });
});

/* =====================================================
   API ROUTES (MUST COME BEFORE STATIC FILES)
===================================================== */
app.use(authRoutes);
app.use("/products", productRoutes);
app.use(cartRoutes);
app.use(wishlistRoutes);
app.use("/orders", orderRoutes);
app.use(addressRoutes);
app.use("/admin", adminRoutes);

/* =====================================================
   STATIC FRONTEND FILES (LAST)
===================================================== */
const FRONTEND_PATH = path.resolve(__dirname, "..", "frontend");

app.use(express.static(FRONTEND_PATH));
app.use("/src", express.static(path.join(FRONTEND_PATH, "src")));
app.use("/images", express.static(path.join(FRONTEND_PATH, "images")));
app.use("/videos", express.static(path.join(FRONTEND_PATH, "videos")));
app.use("/css", express.static(path.join(FRONTEND_PATH, "css")));

/* ===== ROOT ===== */
app.get("/", (req, res) => {
  res.redirect("/login.html");
});

/* ===== SERVER ===== */
if (require.main === module) {
  app.listen(env.PORT, "0.0.0.0", () => {
    console.log(`Trendy Finds running at http://localhost:${env.PORT}`);
  });
}

module.exports = app;
