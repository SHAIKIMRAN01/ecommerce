const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const http = require("node:http");
const bcrypt = require("bcrypt");

/* ============================================================
   IN-MEMORY MOCK DB (injected into require.cache before app)
============================================================ */
function createMockState() {
  return {
    nextUserId: 3,
    nextProductId: 3,
    nextAddressId: 1,
    nextOrderId: 1,
    users: [
      {
        user_id: 1,
        name: "Admin",
        email: "admin@trendyfinds.com",
        phone: "9000000001",
        password_hash: bcrypt.hashSync("Admin@123", 4),
        role: "admin",
      },
      {
        user_id: 2,
        name: "Customer",
        email: "user@trendyfinds.com",
        phone: "9000000002",
        password_hash: bcrypt.hashSync("User@123", 4),
        role: "user",
      },
    ],
    products: [
      {
        product_id: 1,
        user_id: 1,
        name: "Classic Cotton Shirt",
        description: "Breathable cotton shirt",
        price: 1000,
        original_price: null,
        discount_percent: null,
        stock: 10,
        image: "img1.jpeg",
        category: "men",
        views: 5,
        is_active: 1,
        created_at: new Date().toISOString(),
      },
      {
        product_id: 2,
        user_id: 1,
        name: "Cloud Runner Sneakers",
        description: "Cushioned sneakers",
        price: 2000,
        original_price: null,
        discount_percent: null,
        stock: 5,
        image: "img9.png",
        category: "footwear",
        views: 12,
        is_active: 1,
        created_at: new Date().toISOString(),
      },
    ],
    cart: [],
    wishlist: [],
    addresses: [],
    orders: [],
    orderItems: [],
    orderAddresses: [],
  };
}

let state = createMockState();

function norm(sql) {
  return sql.replace(/\s+/g, " ").trim();
}

const mockAuthDB = {
  query(sql, params, cb) {
    if (typeof params === "function") {
      cb = params;
      params = [];
    }
    const q = norm(sql);

    if (q.startsWith("SELECT role FROM users WHERE user_id")) {
      const u = state.users.find((x) => x.user_id === Number(params[0]));
      return cb(null, u ? [{ role: u.role }] : []);
    }

    if (q.startsWith("SELECT user_id, name, email, password_hash, role FROM users WHERE email")) {
      const u = state.users.find((x) => x.email === params[0]);
      return cb(null, u ? [u] : []);
    }

    if (q.startsWith("INSERT INTO users")) {
      const [name, email, phone, password_hash] = params;
      if (state.users.some((x) => x.email === email)) {
        const err = new Error("Duplicate entry");
        err.code = "ER_DUP_ENTRY";
        return cb(err);
      }
      const user_id = state.nextUserId++;
      state.users.push({ user_id, name, email, phone, password_hash, role: "user" });
      return cb(null, { insertId: user_id, affectedRows: 1 });
    }

    if (q.startsWith("UPDATE users SET password_hash = ? WHERE email = ?")) {
      const [hash, email] = params;
      const u = state.users.find((x) => x.email === email);
      if (!u) return cb(null, { affectedRows: 0 });
      u.password_hash = hash;
      return cb(null, { affectedRows: 1 });
    }

    return cb(new Error("Unhandled authDB query: " + q));
  },
};

const mockShopDB = {
  query(sql, params, cb) {
    if (typeof params === "function") {
      cb = params;
      params = [];
    }
    const q = norm(sql);

    // Products list
    if (q.includes("FROM products") && q.includes("LIMIT ? OFFSET ?")) {
      let rows = state.products.filter((p) => p.is_active === 1 && p.stock > 0);
      let idx = 0;
      if (q.includes("name LIKE ?")) {
        const term = String(params[idx++]).replace(/%/g, "").toLowerCase();
        rows = rows.filter((p) => p.name.toLowerCase().includes(term));
      }
      if (q.includes("category = ?")) {
        const cat = params[idx++];
        rows = rows.filter((p) => p.category === cat);
      }
      const limit = Number(params[idx++]);
      const offset = Number(params[idx++]);
      return cb(null, rows.slice(offset, offset + limit));
    }

    // Suggest
    if (q.startsWith("SELECT product_id, name FROM products")) {
      const term = String(params[0]).replace(/%/g, "").toLowerCase();
      return cb(
        null,
        state.products
          .filter((p) => p.is_active === 1 && p.name.toLowerCase().includes(term))
          .slice(0, 6)
          .map((p) => ({ product_id: p.product_id, name: p.name }))
      );
    }

    // Single product
    if (q.includes("FROM products WHERE product_id = ? AND is_active = 1")) {
      const p = state.products.find(
        (x) => x.product_id === Number(params[0]) && x.is_active === 1
      );
      return cb(null, p ? [p] : []);
    }

    if (q.startsWith("UPDATE products SET views = views + 1")) {
      const p = state.products.find((x) => x.product_id === Number(params[0]));
      if (p) p.views += 1;
      return cb(null, { affectedRows: p ? 1 : 0 });
    }

    // Cart
    if (q.startsWith("INSERT INTO cart_items")) {
      const [user_id, product_id] = params.map(Number);
      const existing = state.cart.find(
        (c) => c.user_id === user_id && c.product_id === product_id
      );
      if (existing) existing.quantity += 1;
      else state.cart.push({ user_id, product_id, quantity: 1 });
      return cb(null, { affectedRows: 1 });
    }

    if (q.includes("FROM cart_items c JOIN products p")) {
      const userId = Number(params[0]);
      const rows = state.cart
        .filter((c) => c.user_id === userId)
        .map((c) => {
          const p = state.products.find((x) => x.product_id === c.product_id);
          return {
            id: p.product_id,
            product_id: p.product_id,
            name: p.name,
            price: p.price,
            image: p.image,
            stock: p.stock,
            quantity: c.quantity,
          };
        });
      return cb(null, rows);
    }

    if (q.startsWith("UPDATE cart_items SET quantity = quantity + 1")) {
      const [userId, productId] = params.map(Number);
      const c = state.cart.find((x) => x.user_id === userId && x.product_id === productId);
      if (c) c.quantity += 1;
      return cb(null, { affectedRows: c ? 1 : 0 });
    }

    if (q.startsWith("UPDATE cart_items SET quantity = GREATEST")) {
      const [userId, productId] = params.map(Number);
      const c = state.cart.find((x) => x.user_id === userId && x.product_id === productId);
      if (c) c.quantity = Math.max(c.quantity - 1, 1);
      return cb(null, { affectedRows: c ? 1 : 0 });
    }

    if (q.startsWith("DELETE FROM cart_items WHERE user_id=? AND product_id=?")) {
      const [userId, productId] = params.map(Number);
      state.cart = state.cart.filter(
        (x) => !(x.user_id === userId && x.product_id === productId)
      );
      return cb(null, { affectedRows: 1 });
    }

    if (q.startsWith("DELETE FROM cart_items WHERE user_id = ?")) {
      const userId = Number(params[0]);
      state.cart = state.cart.filter((x) => x.user_id !== userId);
      return cb(null, { affectedRows: 1 });
    }

    // Wishlist
    if (q.startsWith("INSERT INTO wishlist_items")) {
      const [user_id, product_id, target_price, remind_month] = params;
      const existing = state.wishlist.find(
        (w) => w.user_id === Number(user_id) && w.product_id === Number(product_id)
      );
      if (existing) {
        existing.target_price = target_price;
        existing.remind_month = remind_month;
      } else {
        state.wishlist.push({
          user_id: Number(user_id),
          product_id: Number(product_id),
          target_price,
          remind_month,
          alert_type: null,
        });
      }
      return cb(null, { affectedRows: 1 });
    }

    if (q.includes("FROM wishlist_items w JOIN products p")) {
      const [currentMonth, userId] = params.map(Number);
      const rows = state.wishlist
        .filter((w) => w.user_id === userId)
        .map((w) => {
          const p = state.products.find((x) => x.product_id === w.product_id);
          let alert = w.alert_type;
          if (!alert && w.target_price !== null && p.price <= Number(w.target_price)) {
            alert = "PRICE_DROP";
          } else if (!alert && Number(w.remind_month) === currentMonth) {
            alert = "REMINDER";
          }
          return {
            id: p.product_id,
            name: p.name,
            price: p.price,
            image: p.image,
            target_price: w.target_price,
            remind_month: w.remind_month,
            alert_type: alert,
          };
        });
      return cb(null, rows);
    }

    if (q.startsWith("DELETE FROM wishlist_items")) {
      const [userId, productId] = params.map(Number);
      state.wishlist = state.wishlist.filter(
        (w) => !(w.user_id === userId && w.product_id === productId)
      );
      return cb(null, { affectedRows: 1 });
    }

    if (q.startsWith("UPDATE wishlist_items SET alert_type = NULL")) {
      const userId = Number(params[0]);
      state.wishlist.forEach((w) => {
        if (w.user_id === userId) w.alert_type = null;
      });
      return cb(null, { affectedRows: 1 });
    }

    if (q.startsWith("UPDATE wishlist_items w JOIN products p")) {
      const ids = params[0].map(Number);
      state.wishlist.forEach((w) => {
        if (ids.includes(w.product_id)) {
          const p = state.products.find((x) => x.product_id === w.product_id);
          if (w.target_price !== null && p && p.price <= Number(w.target_price)) {
            w.alert_type = "PRICE_DROP";
          }
        }
      });
      return cb(null, { affectedRows: 1 });
    }

    // Addresses
    if (q.startsWith("INSERT INTO user_addresses")) {
      const [user_id, recipient_name, phone, flat_line, landmark, city, pincode] = params;
      const id = state.nextAddressId++;
      state.addresses.push({ id, user_id, recipient_name, phone, flat_line, landmark, city, pincode });
      return cb(null, { insertId: id, affectedRows: 1 });
    }

    if (q.startsWith("SELECT id, recipient_name") && q.includes("FROM user_addresses")) {
      const userId = Number(params[0]);
      return cb(null, state.addresses.filter((a) => a.user_id === userId));
    }

    if (q.startsWith("SELECT * FROM user_addresses WHERE id=? AND user_id=?")) {
      const [id, userId] = params.map(Number);
      const a = state.addresses.find((x) => x.id === id && x.user_id === userId);
      return cb(null, a ? [a] : []);
    }

    if (q.startsWith("DELETE FROM user_addresses")) {
      const [id, userId] = params.map(Number);
      const before = state.addresses.length;
      state.addresses = state.addresses.filter((a) => !(a.id === id && a.user_id === userId));
      return cb(null, { affectedRows: before - state.addresses.length });
    }

    // Orders
    if (q.startsWith("SELECT price, stock FROM products WHERE product_id=?")) {
      const p = state.products.find(
        (x) => x.product_id === Number(params[0]) && x.is_active === 1
      );
      return cb(null, p ? [{ price: p.price, stock: p.stock }] : []);
    }

    if (q.startsWith("INSERT INTO orders")) {
      const [user_id, total_amount] = params;
      const id = state.nextOrderId++;
      state.orders.push({
        id,
        user_id: Number(user_id),
        total_amount: Number(total_amount),
        status: "pending",
        payment_method: "cod",
        packing_video: null,
        created_at: new Date().toISOString(),
      });
      return cb(null, { insertId: id, affectedRows: 1 });
    }

    if (q.startsWith("INSERT INTO order_items")) {
      const [order_id, product_id, quantity, price] = params;
      state.orderItems.push({
        order_id: Number(order_id),
        product_id: Number(product_id),
        quantity: Number(quantity),
        price: Number(price),
      });
      return cb(null, { affectedRows: 1 });
    }

    if (q.startsWith("UPDATE products SET stock = GREATEST(stock -")) {
      const hasQty = params.length === 2;
      const qty = hasQty ? Number(params[0]) : 1;
      const productId = Number(hasQty ? params[1] : params[0]);
      const p = state.products.find((x) => x.product_id === productId);
      if (p) p.stock = Math.max(p.stock - qty, 0);
      return cb(null, { affectedRows: p ? 1 : 0 });
    }

    if (q.startsWith("UPDATE products SET stock = stock + ?")) {
      const [qty, productId] = params.map(Number);
      const p = state.products.find((x) => x.product_id === productId);
      if (p) p.stock += qty;
      return cb(null, { affectedRows: p ? 1 : 0 });
    }

    if (q.startsWith("INSERT INTO order_addresses")) {
      const [order_id, recipient_name, phone, flat_line, landmark, city, pincode] = params;
      state.orderAddresses.push({
        order_id: Number(order_id),
        recipient_name,
        phone,
        flat_line,
        landmark,
        city,
        pincode,
      });
      return cb(null, { affectedRows: 1 });
    }

    if (q.includes("FROM orders o JOIN order_items oi ON o.id = oi.order_id JOIN products p ON oi.product_id = p.product_id WHERE o.user_id = ?")) {
      const userId = Number(params[0]);
      const rows = [];
      for (const o of state.orders.filter((x) => x.user_id === userId)) {
        for (const oi of state.orderItems.filter((x) => x.order_id === o.id)) {
          const p = state.products.find((x) => x.product_id === oi.product_id);
          rows.push({
            order_id: o.id,
            product_name: p.name,
            image: p.image,
            price: oi.price,
            quantity: oi.quantity,
            status: o.status,
            created_at: o.created_at,
          });
        }
      }
      return cb(null, rows);
    }

    if (q.includes("JOIN order_addresses oa ON o.id = oa.order_id")) {
      const [orderId, userId] = params.map(Number);
      const o = state.orders.find((x) => x.id === orderId && x.user_id === userId);
      if (!o) return cb(null, []);
      const oi = state.orderItems.find((x) => x.order_id === o.id);
      const p = state.products.find((x) => x.product_id === oi.product_id);
      const oa = state.orderAddresses.find((x) => x.order_id === o.id);
      return cb(null, [
        {
          order_id: o.id,
          total_amount: o.total_amount,
          status: o.status,
          created_at: o.created_at,
          packing_video: o.packing_video,
          product_id: p.product_id,
          name: p.name,
          description: p.description,
          price: p.price,
          image: p.image,
          recipient_name: oa.recipient_name,
          phone: oa.phone,
          flat_line: oa.flat_line,
          landmark: oa.landmark,
          city: oa.city,
          pincode: oa.pincode,
        },
      ]);
    }

    if (q.startsWith("SELECT o.status, oi.product_id, oi.quantity FROM orders o")) {
      const [orderId, userId] = params.map(Number);
      const o = state.orders.find((x) => x.id === orderId && x.user_id === userId);
      if (!o) return cb(null, []);
      return cb(
        null,
        state.orderItems
          .filter((oi) => oi.order_id === orderId)
          .map((oi) => ({ status: o.status, product_id: oi.product_id, quantity: oi.quantity }))
      );
    }

    if (q.startsWith("DELETE FROM order_items")) {
      state.orderItems = state.orderItems.filter((x) => x.order_id !== Number(params[0]));
      return cb(null, { affectedRows: 1 });
    }
    if (q.startsWith("DELETE FROM order_addresses")) {
      state.orderAddresses = state.orderAddresses.filter((x) => x.order_id !== Number(params[0]));
      return cb(null, { affectedRows: 1 });
    }
    if (q.startsWith("DELETE FROM orders")) {
      state.orders = state.orders.filter((x) => x.id !== Number(params[0]));
      return cb(null, { affectedRows: 1 });
    }

    // Admin
    if (q.includes("IFNULL(SUM(total_amount), 0) AS totalRevenue")) {
      const valid = state.orders.filter((o) => o.status !== "cancelled");
      return cb(null, [
        {
          totalRevenue: valid.reduce((s, o) => s + o.total_amount, 0),
          totalOrders: valid.length,
        },
      ]);
    }

    if (q.includes("DATE(created_at) AS date")) {
      return cb(null, []);
    }

    if (q.startsWith("SELECT name, views FROM products")) {
      return cb(
        null,
        [...state.products]
          .sort((a, b) => b.views - a.views)
          .slice(0, 5)
          .map((p) => ({ name: p.name, views: p.views }))
      );
    }

    if (q.startsWith("SELECT product_id, name, price, stock, category, image, is_active FROM products")) {
      return cb(null, state.products);
    }

    if (q.startsWith("INSERT INTO products")) {
      const [user_id, name, description, price, stock, image, category, is_active] = params;
      const product_id = state.nextProductId++;
      state.products.push({
        product_id,
        user_id,
        name,
        description,
        price: Number(price),
        original_price: null,
        discount_percent: null,
        stock: Number(stock),
        image,
        category,
        views: 0,
        is_active: Number(is_active),
        created_at: new Date().toISOString(),
      });
      return cb(null, { insertId: product_id, affectedRows: 1 });
    }

    if (q.startsWith("UPDATE products SET") && q.includes("WHERE product_id = ?")) {
      const productId = Number(params[params.length - 1]);
      const p = state.products.find((x) => x.product_id === productId);
      if (!p) return cb(null, { affectedRows: 0 });
      let idx = 0;
      if (q.includes("price = ?")) p.price = Number(params[idx++]);
      if (q.includes("stock = ?")) p.stock = Number(params[idx++]);
      if (q.includes("is_active = ?")) p.is_active = Number(params[idx++]);
      return cb(null, { affectedRows: 1 });
    }

    if (q.startsWith("DELETE FROM products WHERE product_id = ?")) {
      const id = Number(params[0]);
      const before = state.products.length;
      state.products = state.products.filter((p) => p.product_id !== id);
      return cb(null, { affectedRows: before - state.products.length });
    }

    if (q.includes("UPDATE products SET original_price = IFNULL(original_price, price)")) {
      if (q.includes("discount_percent = NULL")) {
        const [newPrice, ids] = params;
        state.products.forEach((p) => {
          if (ids.map(Number).includes(p.product_id)) {
            p.original_price = p.original_price ?? p.price;
            p.price = Number(newPrice);
            p.discount_percent = null;
          }
        });
      } else {
        const [pct1, pct2, ids] = params;
        state.products.forEach((p) => {
          if (ids.map(Number).includes(p.product_id)) {
            p.original_price = p.original_price ?? p.price;
            p.price = Math.round(p.price - (p.price * Number(pct1)) / 100);
            p.discount_percent = Number(pct2);
          }
        });
      }
      return cb(null, { affectedRows: 1 });
    }

    if (q.includes(".users u ON o.user_id = u.user_id")) {
      const rows = [];
      for (const o of state.orders) {
        const u = state.users.find((x) => x.user_id === o.user_id);
        for (const oi of state.orderItems.filter((x) => x.order_id === o.id)) {
          const p = state.products.find((x) => x.product_id === oi.product_id);
          rows.push({
            order_id: o.id,
            email: u ? u.email : "",
            product_name: p.name,
            total_amount: o.total_amount,
            status: o.status,
            created_at: o.created_at,
            packing_video: o.packing_video,
          });
        }
      }
      return cb(null, rows);
    }

    if (q.startsWith("UPDATE orders SET status=? WHERE id=?")) {
      const [status, id] = params;
      const o = state.orders.find((x) => x.id === Number(id));
      if (!o) return cb(null, { affectedRows: 0 });
      o.status = status;
      return cb(null, { affectedRows: 1 });
    }

    if (q.startsWith("UPDATE orders SET packing_video=? WHERE id=?")) {
      const [video, id] = params;
      const o = state.orders.find((x) => x.id === Number(id));
      if (o) o.packing_video = video;
      return cb(null, { affectedRows: o ? 1 : 0 });
    }

    return cb(new Error("Unhandled shopDB query: " + q));
  },
};

// Inject mocks into require cache BEFORE requiring backend/index.js
require.cache[path.resolve(__dirname, "..", "backend", "config", "auth-db.js")] = {
  id: "mock-auth-db",
  filename: "mock-auth-db",
  loaded: true,
  exports: mockAuthDB,
};
require.cache[path.resolve(__dirname, "..", "backend", "config", "shop-db.js")] = {
  id: "mock-shop-db",
  filename: "mock-shop-db",
  loaded: true,
  exports: mockShopDB,
};

const app = require("../backend/index.js");

let server;
let baseUrl;

async function req(urlPath, { method = "GET", body, cookie, redirect = "manual" } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers["Cookie"] = cookie;

  const res = await fetch(baseUrl + urlPath, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect,
  });

  const setCookie = res.headers.get("set-cookie");
  const nextCookie = setCookie ? setCookie.split(";")[0] : cookie;
  let data = null;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    data = await res.json();
  } else {
    data = await res.text();
  }
  return { status: res.status, headers: res.headers, data, cookie: nextCookie };
}

test.before(async () => {
  state = createMockState();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("Health check and root redirect work", async () => {
  const health = await req("/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.status, "ok");

  const root = await req("/");
  assert.equal(root.status, 302);
  assert.equal(root.headers.get("location"), "/login.html");
});

test("Auth lifecycle: signup, duplicate guard, login, check, forgot-password, logout", async () => {
  const missing = await req("/signup", { method: "POST", body: { email: "a@b.com" } });
  assert.equal(missing.status, 400);

  const weak = await req("/signup", {
    method: "POST",
    body: { name: "New", email: "new@test.com", phone: "1234567890", password: "123" },
  });
  assert.equal(weak.status, 400);

  const created = await req("/signup", {
    method: "POST",
    body: { name: "New User", email: "new@test.com", phone: "1234567890", password: "Password@1" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.success, true);

  const dup = await req("/signup", {
    method: "POST",
    body: { name: "New User", email: "new@test.com", phone: "1234567890", password: "Password@1" },
  });
  assert.equal(dup.status, 409);

  const badLogin = await req("/login", {
    method: "POST",
    body: { email: "new@test.com", password: "wrong" },
  });
  assert.equal(badLogin.status, 401);

  const login = await req("/login", {
    method: "POST",
    body: { email: "new@test.com", password: "Password@1" },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.success, true);
  assert.equal(login.data.redirect, "/home.html");
  assert.ok(login.cookie);

  const check = await req("/check", { cookie: login.cookie });
  assert.equal(check.data.loggedIn, true);
  assert.equal(check.data.role, "user");

  const reset = await req("/forgot-password", {
    method: "POST",
    body: { email: "new@test.com", newPassword: "NewPassword@2" },
  });
  assert.equal(reset.status, 200);
  assert.equal(reset.data.success, true);

  const logout = await req("/logout", { method: "POST", cookie: login.cookie });
  assert.equal(logout.status, 200);

  const afterLogout = await req("/check", { cookie: login.cookie });
  assert.equal(afterLogout.data.loggedIn, false);
});

test("Products endpoints: list, search, category, suggest, single product view increment", async () => {
  const list = await req("/products?page=1&limit=10");
  assert.equal(list.status, 200);
  assert.equal(list.data.length, 2);

  const search = await req("/products?search=Shirt");
  assert.equal(search.data.length, 1);
  assert.equal(search.data[0].name, "Classic Cotton Shirt");

  const cat = await req("/products?category=footwear");
  assert.equal(cat.data.length, 1);
  assert.equal(cat.data[0].category, "footwear");

  const suggest = await req("/products/suggest?q=Cl");
  assert.equal(suggest.data.length, 2);

  const badId = await req("/products/abc");
  assert.equal(badId.status, 400);

  const missing = await req("/products/999");
  assert.equal(missing.status, 404);

  const beforeViews = state.products[0].views;
  const single = await req("/products/1");
  assert.equal(single.status, 200);
  assert.equal(single.data.product_id, 1);
  assert.equal(state.products[0].views, beforeViews + 1);
});

test("Cart, Address, Buy Now, Checkout, and Cancel Order flows", async () => {
  // Unauthenticated guards
  assert.equal((await req("/cart")).status, 401);
  assert.equal((await req("/cart/add", { method: "POST", body: { product_id: 1 } })).status, 401);
  assert.equal((await req("/orders/buy", { method: "POST", body: { product_id: 1 } })).status, 401);

  const login = await req("/login", {
    method: "POST",
    body: { email: "user@trendyfinds.com", password: "User@123" },
  });
  const cookie = login.cookie;

  // Cart add/update/get
  assert.equal((await req("/cart/add", { method: "POST", cookie, body: { product_id: 1 } })).status, 200);
  assert.equal((await req("/cart/update", { method: "POST", cookie, body: { product_id: 1, action: "increase" } })).status, 200);
  const badAction = await req("/cart/update", { method: "POST", cookie, body: { product_id: 1, action: "oops" } });
  assert.equal(badAction.status, 400);

  const cart = await req("/cart", { cookie });
  assert.equal(cart.data.length, 1);
  assert.equal(cart.data[0].quantity, 2);

  // Need address on buy now
  const needAddr = await req("/orders/buy", { method: "POST", cookie, body: { product_id: 1 } });
  assert.equal(needAddr.data.needAddress, true);

  // Save address
  const addr = await req("/address/save", {
    method: "POST",
    cookie,
    body: {
      recipient_name: "Test User",
      phone: "9999999999",
      flat_line: "123 Main St",
      city: "Hyderabad",
      pincode: "500001",
    },
  });
  assert.equal(addr.status, 201);
  assert.ok(addr.data.id);

  // Cart checkout decrements stock and clears cart
  const stockBefore = state.products[0].stock;
  const checkout = await req("/cart/checkout", {
    method: "POST",
    cookie,
    body: { address_id: addr.data.id },
  });
  assert.equal(checkout.data.success, true);
  assert.equal(state.products[0].stock, stockBefore - 2);
  assert.equal((await req("/cart", { cookie })).data.length, 0);

  // Order details
  const detail = await req(`/orders/${checkout.data.order_id}`, { cookie });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.city, "Hyderabad");

  // Cancel order restores stock
  const cancel = await req("/orders/cancel", {
    method: "POST",
    cookie,
    body: { order_id: checkout.data.order_id },
  });
  assert.equal(cancel.data.success, true);
  assert.equal(state.products[0].stock, stockBefore);

  // Delete address
  const delAddr = await req(`/address/${addr.data.id}`, { method: "DELETE", cookie });
  assert.equal(delAddr.data.success, true);
});

test("Wishlist alerts and Admin role-protected endpoints", async () => {
  // Unauth and non-admin guards
  assert.equal((await req("/admin/stats")).status, 401);

  const userLogin = await req("/login", {
    method: "POST",
    body: { email: "user@trendyfinds.com", password: "User@123" },
  });
  const userCookie = userLogin.cookie;
  assert.equal((await req("/admin/stats", { cookie: userCookie })).status, 403);
  assert.equal((await req("/admin/check", { cookie: userCookie })).status, 403);

  // Customer adds product 2 (price 2000) to wishlist with target_price 1600
  await req("/wishlist/add", {
    method: "POST",
    cookie: userCookie,
    body: { product_id: 2, target_price: 1600 },
  });

  // Admin login
  const adminLogin = await req("/login", {
    method: "POST",
    body: { email: "admin@trendyfinds.com", password: "Admin@123" },
  });
  assert.equal(adminLogin.data.redirect, "/admin/dashboard.html");
  const adminCookie = adminLogin.cookie;

  assert.equal((await req("/admin/check", { cookie: adminCookie })).status, 200);

  // Admin adds product
  const newProd = await req("/admin/products/add", {
    method: "POST",
    cookie: adminCookie,
    body: {
      name: "Leather Wallet",
      description: "RFID wallet",
      price: 900,
      stock: 15,
      category: "accessories",
      image: "img16.jpeg",
      is_active: true,
    },
  });
  assert.equal(newProd.status, 201);
  assert.ok(newProd.data.product_id);

  // Admin toggles product inactive
  const upd = await req(`/admin/products/${newProd.data.product_id}`, {
    method: "PUT",
    cookie: adminCookie,
    body: { is_active: false },
  });
  assert.equal(upd.data.success, true);

  // Admin applies 25% discount on product 2 (2000 -> 1500 <= target 1600)
  const disc = await req("/admin/products/discount", {
    method: "POST",
    cookie: adminCookie,
    body: { productIds: [2], discount: 25 },
  });
  assert.equal(disc.data.success, true);

  // Customer sees PRICE_DROP alert in wishlist
  const wish = await req("/wishlist", { cookie: userCookie });
  assert.equal(wish.data.length, 1);
  assert.equal(wish.data[0].alert_type, "PRICE_DROP");

  // Admin deletes added product
  const del = await req(`/admin/products/${newProd.data.product_id}`, {
    method: "DELETE",
    cookie: adminCookie,
  });
  assert.equal(del.data.success, true);

  // Admin stats & top-products respond
  assert.equal((await req("/admin/stats", { cookie: adminCookie })).status, 200);
  const top = await req("/admin/top-products", { cookie: adminCookie });
  assert.equal(top.status, 200);
  assert.ok(top.data.length > 0);
});

test("Admin order status update and packing video upload", async () => {
  const userLogin = await req("/login", {
    method: "POST",
    body: { email: "user@trendyfinds.com", password: "User@123" },
  });
  const userCookie = userLogin.cookie;

  const addr = await req("/address/save", {
    method: "POST",
    cookie: userCookie,
    body: {
      recipient_name: "Video Test User",
      phone: "9888888888",
      flat_line: "42 Park Rd",
      city: "Hyderabad",
      pincode: "500002",
    },
  });
  const order = await req("/orders/buy", {
    method: "POST",
    cookie: userCookie,
    body: { product_id: 1, address_id: addr.data.id },
  });
  assert.equal(order.data.success, true);
  const orderId = order.data.order_id;

  // Non-admin blocked
  assert.equal(
    (
      await req("/orders/admin/orders/update", {
        method: "POST",
        cookie: userCookie,
        body: { order_id: orderId, status: "shipped" },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await req("/orders/admin/orders/video", {
        method: "POST",
        cookie: userCookie,
        body: { order_id: orderId, packing_video: "test.mp4" },
      })
    ).status,
    403
  );

  // Admin login
  const adminLogin = await req("/login", {
    method: "POST",
    body: { email: "admin@trendyfinds.com", password: "Admin@123" },
  });
  const adminCookie = adminLogin.cookie;

  // Status update returns confirmation message for popup notification
  const statusRes = await req("/orders/admin/orders/update", {
    method: "POST",
    cookie: adminCookie,
    body: { order_id: orderId, status: "shipped" },
  });
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.success, true);
  assert.equal(statusRes.data.status, "shipped");
  assert.match(statusRes.data.message, /shipped/i);

  // Reject invalid non-video file upload
  const badForm = new FormData();
  badForm.append("order_id", String(orderId));
  badForm.append("video", new Blob(["not a video"], { type: "text/plain" }), "notes.txt");
  const badUpload = await fetch(baseUrl + "/orders/admin/orders/video", {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: badForm,
  });
  assert.equal(badUpload.status, 400);

  // Upload valid video file via multipart/form-data
  const goodForm = new FormData();
  goodForm.append("order_id", String(orderId));
  goodForm.append("video", new Blob(["fake-mp4-bytes"], { type: "video/mp4" }), "packing.mp4");
  const uploadRes = await fetch(baseUrl + "/orders/admin/orders/video", {
    method: "POST",
    headers: { Cookie: adminCookie },
    body: goodForm,
  });
  const uploadData = await uploadRes.json();
  assert.equal(uploadRes.status, 200);
  assert.equal(uploadData.success, true);
  assert.ok(uploadData.packing_video.endsWith(".mp4"));
  assert.equal(uploadData.video_url, `/videos/${uploadData.packing_video}`);

  const savedPath = path.resolve(
    __dirname,
    "..",
    "frontend",
    "videos",
    uploadData.packing_video
  );
  try {
    assert.ok(fs.existsSync(savedPath), "Uploaded video file must exist on disk");
    const servedRes = await fetch(baseUrl + uploadData.video_url);
    assert.equal(servedRes.status, 200);
  } finally {
    if (fs.existsSync(savedPath)) fs.unlinkSync(savedPath);
  }

  // JSON update still supported
  const jsonRes = await req("/orders/admin/orders/video", {
    method: "POST",
    cookie: adminCookie,
    body: { order_id: orderId, packing_video: "legacy-clip.mp4" },
  });
  assert.equal(jsonRes.status, 200);
  assert.equal(jsonRes.data.packing_video, "legacy-clip.mp4");

  // Invalid order ID returns 400
  const invalidIdRes = await req("/orders/admin/orders/video", {
    method: "POST",
    cookie: adminCookie,
    body: { order_id: "bad", packing_video: "clip.mp4" },
  });
  assert.equal(invalidIdRes.status, 400);
});
