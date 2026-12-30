-- Trendy Finds (FSD2) Database Initialization Script
-- Works with both MySQL 8.0 (Docker) and MariaDB / XAMPP

-- ============================================================
-- AUTH DATABASE
-- ============================================================
CREATE DATABASE IF NOT EXISTS authdb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE authdb;

CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Default seeded accounts (passwords: Admin@123 and User@123)
INSERT IGNORE INTO users (user_id, name, email, phone, password_hash, role) VALUES
  (1, 'Trendy Finds Admin', 'admin@trendyfinds.com', '9000000001', '$2b$10$rn9wEwy9AziK2VG1hzeYBuHC9a1e1KoXhvX9jEEb0QyFIEjTZyAEm', 'admin'),
  (2, 'Demo Customer', 'user@trendyfinds.com', '9000000002', '$2b$10$AHb.DgkhcCbPqM3tEGSl9uwXrCXp.a9srcUM1lUWQMwTnzUAM0hMK', 'user');

-- ============================================================
-- SHOP DATABASE
-- ============================================================
CREATE DATABASE IF NOT EXISTS shopdb
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE shopdb;

CREATE TABLE IF NOT EXISTS products (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(180) NOT NULL,
  description TEXT NULL,
  price DECIMAL(10, 2) NOT NULL,
  original_price DECIMAL(10, 2) NULL,
  discount_percent INT NULL,
  stock INT NOT NULL DEFAULT 0,
  image VARCHAR(255) NOT NULL,
  category ENUM('men', 'women', 'footwear', 'accessories') NOT NULL,
  views INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_products_category (category),
  INDEX idx_products_active (is_active)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cart_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_cart_user_product (user_id, product_id),
  CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wishlist_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  target_price DECIMAL(10, 2) NULL,
  remind_month TINYINT NULL,
  alert_type VARCHAR(30) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_wishlist_user_product (user_id, product_id),
  CONSTRAINT fk_wishlist_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  recipient_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  flat_line VARCHAR(255) NOT NULL,
  landmark VARCHAR(180) NULL,
  city VARCHAR(100) NOT NULL,
  pincode VARCHAR(20) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_addresses_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('pending', 'packed', 'shipped', 'delivered', 'cancelled') NOT NULL DEFAULT 'pending',
  payment_method VARCHAR(30) NOT NULL DEFAULT 'cod',
  packing_video VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_orders_user (user_id),
  INDEX idx_orders_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  price DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  recipient_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  flat_line VARCHAR(255) NOT NULL,
  landmark VARCHAR(180) NULL,
  city VARCHAR(100) NOT NULL,
  pincode VARCHAR(20) NOT NULL,
  CONSTRAINT fk_order_addresses_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Sample catalog products (uses real images in frontend/images/)
INSERT IGNORE INTO products (product_id, user_id, name, description, price, original_price, discount_percent, stock, image, category, views, is_active) VALUES
  (1,  1, 'Classic Cotton Shirt',       'Breathable slim-fit cotton shirt ideal for everyday wear.',           1299.00, 1599.00, 19, 25, 'img1.jpeg',  'men',         42, 1),
  (2,  1, 'Urban Denim Jacket',         'Rugged washed denim jacket with button chest pockets.',               2499.00, 2999.00, 17, 15, 'img2.jpeg',  'men',         37, 1),
  (3,  1, 'Tailored Chino Trousers',    'Stretch-cotton tapered chinos built for comfort and style.',          1599.00, NULL,    NULL, 20, 'img3.jpeg', 'men',       28, 1),
  (4,  1, 'Oversized Graphic Hoodie',   'Heavyweight fleece hoodie with soft brushed interior.',               1899.00, NULL,    NULL, 18, 'img4.jpeg', 'men',       31, 1),
  (5,  1, 'Floral Midi Dress',          'Lightweight summer midi dress with flattering flared silhouette.',    1799.00, 2199.00, 18, 22, 'img5.jpeg',  'women',       54, 1),
  (6,  1, 'Silk Blend Kurta Set',       'Elegant festive kurta set with delicate border detailing.',           2699.00, NULL,    NULL, 14, 'img6.jpeg', 'women',     48, 1),
  (7,  1, 'High-Rise Relaxed Jeans',    'Vintage-wash denim jeans with relaxed straight leg fit.',             1699.00, NULL,    NULL, 30, 'img7.jpeg', 'women',     39, 1),
  (8,  1, 'Knitted Cardigan',           'Cozy open-front cardigan crafted from soft cotton knit.',             1499.00, 1899.00, 21, 16, 'img8.jpeg',  'women',       25, 1),
  (9,  1, 'Cloud Runner Sneakers',      'Responsive cushioned sneakers engineered for all-day movement.',      2999.00, 3499.00, 14, 20, 'img9.png',   'footwear',    63, 1),
  (10, 1, 'Leather Chelsea Boots',      'Sleek slip-on ankle boots with durable rubber outsole.',              3499.00, NULL,    NULL, 10, 'img10.jpeg', 'footwear',  33, 1),
  (11, 1, 'Minimalist White Trainers',  'Versatile low-top trainers crafted with crisp faux leather.',         1999.00, NULL,    NULL, 24, 'img11.jpeg', 'footwear',  45, 1),
  (12, 1, 'Everyday Slip-On Loafers',   'Comfortable cushioned loafers suitable for smart-casual looks.',      2199.00, NULL,    NULL, 17, 'img12.jpeg', 'footwear',  19, 1),
  (13, 1, 'Polarized Aviator Shades',   'UV400 protective metal-frame aviator sunglasses with hard case.',     1199.00, 1499.00, 20, 35, 'img13.jpeg', 'accessories', 29, 1),
  (14, 1, 'Classic Chronograph Watch',  'Minimalist stainless steel timepiece with leather strap.',            3299.00, NULL,    NULL, 12, 'img14.jpeg', 'accessories', 51, 1),
  (15, 1, 'Canvas Crossbody Bag',       'Compact everyday sling bag with zippered organizer pockets.',         1399.00, NULL,    NULL, 28, 'img15.png',  'accessories', 27, 1),
  (16, 1, 'RFID Leather Wallet',        'Slim bifold genuine leather wallet with RFID card protection.',        899.00, 1199.00, 25, 40, 'img16.jpeg', 'accessories', 36, 1);
