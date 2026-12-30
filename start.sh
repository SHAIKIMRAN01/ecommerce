#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")"

echo "=== Trendy Finds (FSD2) Launcher ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is not installed. Please install Node.js 20+ and retry." >&2
  exit 1
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

echo "Initializing database (authdb & shopdb)..."
node scripts/init-db.js || echo "Warning: Database init failed. Ensure MySQL is running and .env is configured."

echo ""
echo "Starting Trendy Finds (Backend API + Frontend UI)..."
echo "Open:  http://localhost:4000"
echo "Admin: admin@trendyfinds.com / Admin@123"
echo "User:  user@trendyfinds.com / User@123"
echo "Press Ctrl+C to stop."
echo ""

exec node backend/index.js
