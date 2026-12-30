const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const env = require("../backend/config/env");

async function initDatabase() {
  const sqlPath = path.resolve(__dirname, "..", "database", "init.sql");
  let sql = fs.readFileSync(sqlPath, "utf8");

  // Respect custom DB names if configured via .env
  if (env.AUTH_DB_NAME !== "authdb") {
    sql = sql.replace(/\bauthdb\b/g, env.AUTH_DB_NAME);
  }
  if (env.SHOP_DB_NAME !== "shopdb") {
    sql = sql.replace(/\bshopdb\b/g, env.SHOP_DB_NAME);
  }

  let connection;
  try {
    connection = await mysql.createConnection({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      multipleStatements: true,
    });

    await connection.query(sql);
    console.log(
      `Database initialized successfully (${env.AUTH_DB_NAME}, ${env.SHOP_DB_NAME}).`
    );
  } catch (err) {
    console.error("Database initialization failed:", err.message);
    process.exitCode = 1;
  } finally {
    if (connection) await connection.end();
  }
}

initDatabase();
