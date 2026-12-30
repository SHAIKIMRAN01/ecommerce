const mysql = require("mysql2");
const env = require("./env");

/* SHOP DATABASE CONNECTION */
const shopDB = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.SHOP_DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

module.exports = shopDB;
