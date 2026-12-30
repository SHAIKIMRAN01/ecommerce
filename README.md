# Trendy Finds (FSD2)

Full-stack e-commerce web application built with **Node.js, Express 5, MySQL, and Vanilla HTML/CSS/JS**.

The Express server serves both the **REST API** and the **Frontend UI** from a single port (`http://localhost:4000`).

---

## Features

- **Customer Storefront**: Signup, Login, Password Reset, Product Catalog, Live Search Suggestions, Category Filtering, Infinite Scroll, Product Details (with view tracking), Wishlist (with target price & reminder month alerts), Shopping Cart (add/update/remove/checkout), Saved Addresses (create/list/delete), Buy Now, Order History, Order Tracking, Order Cancellation (restores stock).
- **Admin Dashboard**: Role-protected dashboard with Total Revenue, Total Orders, 7-day Revenue chart, Top Viewed Products chart, Product Management (Add with image upload, Activate/Deactivate, Delete), Discounts (percentage or flat price, automatically triggers wishlist price-drop alerts), and Order Management (status updates & packing video tracking).

---

## Default Seed Accounts

| Role     | Email                    | Password    |
| -------- | ------------------------ | ----------- |
| Admin    | `admin@trendyfinds.com`  | `Admin@123` |
| Customer | `user@trendyfinds.com`   | `User@123`  |

---

## Run Normally (Single Command)

### Windows
Double-click **`start.bat`** or run:
```powershell
.\start.bat
```
(Or directly in PowerShell: `.\start.ps1`.)

### macOS / Linux
```bash
chmod +x start.sh
./start.sh
```

The single command automatically:
1. Creates `.env` from `.env.example` if missing.
2. Installs `node_modules` if missing.
3. On Windows, starts XAMPP MySQL automatically if `localhost:3306` is stopped.
4. Initializes `authdb` and `shopdb` with tables and seed data (`scripts/init-db.js`).
5. Launches both backend API and frontend UI at **`http://localhost:4000`**.

---

## Run with Docker

```bash
docker compose up --build
```

- App (Backend + Frontend): `http://localhost:4000`
- MySQL 8.0 Database: `localhost:3307` (mapped to container port `3306` to avoid conflicting with local XAMPP/MySQL)
- Schema & seed data load automatically from `database/init.sql` on first startup.

To stop and remove containers:
```bash
docker compose down
```

---

## Run Tests

Automated tests use Node's built-in test runner (`node --test`) and require **no running database** or extra test dependencies:

```bash
npm test
```

Tests run automatically on every push and pull request via GitHub Actions (`.github/workflows/ci.yml`).
