const mysql = require("mysql2");
const env = require("./env");

/* AUTH DATABASE CONNECTION */
const authDB = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.AUTH_DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

module.exports = authDB;
