const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const FRONTEND = path.join(ROOT, "frontend");

function getHtmlFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...getHtmlFiles(full));
    } else if (entry.name.endsWith(".html")) {
      results.push(full);
    }
  }
  return results;
}

test("All HTML files are valid (no stray markdown fences) and local asset links exist", () => {
  const files = getHtmlFiles(FRONTEND);
  assert.ok(files.length >= 10, "Expected frontend HTML pages");

  for (const file of files) {
    const rel = path.relative(FRONTEND, file);
    const content = fs.readFileSync(file, "utf8");

    assert.ok(
      content.trimStart().toLowerCase().startsWith("<!doctype html>"),
      `${rel} must start with <!DOCTYPE html>`
    );
    assert.ok(!content.includes("```"), `${rel} must not contain markdown code fences`);

    // Check local script src & stylesheet href & internal page links
    const localRefRe = /(?:src|href)=["'](\/(?!\/)[^"'?#]+)["']/g;
    let match;
    while ((match = localRefRe.exec(content)) !== null) {
      const refPath = match[1];
      if (refPath === "/images/" || refPath.includes("${")) continue;
      const diskPath = path.join(FRONTEND, refPath.replace(/^\//, ""));
      assert.ok(fs.existsSync(diskPath), `${rel} references missing asset: ${refPath}`);
    }
  }
});

test("frontend/src/orders.js contains browser client code, not Express server code", () => {
  const ordersJs = fs.readFileSync(path.join(FRONTEND, "src", "orders.js"), "utf8");
  assert.ok(!ordersJs.includes("require("), "frontend/src/orders.js must not use require()");
  assert.ok(
    !ordersJs.includes("module.exports"),
    "frontend/src/orders.js must not use module.exports"
  );
  assert.ok(ordersJs.includes("export function"), "frontend/src/orders.js must export functions");
});

test("All seed product images in database/init.sql exist in frontend/images/", () => {
  const sql = fs.readFileSync(path.join(ROOT, "database", "init.sql"), "utf8");
  const imgMatches = [...sql.matchAll(/'(img\d+\.(?:jpeg|jpg|png|webp))'/g)].map((m) => m[1]);
  assert.ok(imgMatches.length >= 10, "Expected seeded product images in init.sql");

  for (const img of imgMatches) {
    const full = path.join(FRONTEND, "images", img);
    assert.ok(fs.existsSync(full), `Missing seed image in frontend/images/: ${img}`);
  }
});
