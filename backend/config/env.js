const fs = require("fs");
const path = require("path");

function loadEnv() {
  const envPath = path.resolve(__dirname, "..", "..", ".env");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnv();

const AUTH_DB_NAME = process.env.AUTH_DB_NAME || "authdb";
const SHOP_DB_NAME = process.env.SHOP_DB_NAME || "shopdb";

// Guard against SQL identifier injection for cross-DB joins
const SAFE_DB_NAME_RE = /^[a-zA-Z0-9_]+$/;
if (!SAFE_DB_NAME_RE.test(AUTH_DB_NAME) || !SAFE_DB_NAME_RE.test(SHOP_DB_NAME)) {
  throw new Error("Invalid database name in environment configuration");
}

module.exports = {
  PORT: Number(process.env.PORT || 4000),
  SESSION_SECRET: process.env.SESSION_SECRET || "trendyfinds-dev-secret-key",
  CORS_ORIGINS: (
    process.env.CORS_ORIGIN ||
    "http://localhost:4000,http://127.0.0.1:4000,http://localhost:5173"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  DB_HOST: process.env.DB_HOST || "localhost",
  DB_PORT: Number(process.env.DB_PORT || 3306),
  DB_USER: process.env.DB_USER || "root",
  DB_PASSWORD: process.env.DB_PASSWORD ?? "",
  AUTH_DB_NAME,
  SHOP_DB_NAME,
};
