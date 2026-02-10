#!/bin/bash
# Daily health check for the Golf Tee Time Booker server.
# Verifies Node.js, Chromium, xvfb, and disk space.

set -euo pipefail

PROJECT_DIR="/opt/golf-booker"
STATUS="OK"
ISSUES=""

echo "=== Golf Booker Health Check ==="
echo "Date: $(date)"
echo ""

# Check Node.js
if command -v node &> /dev/null; then
  echo "[OK] Node.js: $(node --version)"
else
  STATUS="FAIL"
  ISSUES="${ISSUES}\n- Node.js not found"
  echo "[FAIL] Node.js not found"
fi

# Check Chromium
if command -v chromium-browser &> /dev/null || command -v chromium &> /dev/null; then
  echo "[OK] Chromium installed"
else
  STATUS="FAIL"
  ISSUES="${ISSUES}\n- Chromium not found"
  echo "[FAIL] Chromium not found"
fi

# Check xvfb
if command -v xvfb-run &> /dev/null; then
  echo "[OK] xvfb-run available"
else
  STATUS="FAIL"
  ISSUES="${ISSUES}\n- xvfb-run not found"
  echo "[FAIL] xvfb-run not found"
fi

# Check project directory
if [ -f "${PROJECT_DIR}/dist/index.js" ]; then
  echo "[OK] Built project at ${PROJECT_DIR}/dist/index.js"
else
  STATUS="FAIL"
  ISSUES="${ISSUES}\n- Built project not found at ${PROJECT_DIR}/dist/index.js"
  echo "[FAIL] Built project not found"
fi

# Check .env
if [ -f "${PROJECT_DIR}/.env" ]; then
  echo "[OK] .env file present"
else
  STATUS="FAIL"
  ISSUES="${ISSUES}\n- .env file missing"
  echo "[FAIL] .env file missing"
fi

# Check disk space (warn if < 1GB free)
DISK_FREE=$(df -BG / | tail -1 | awk '{print $4}' | tr -d 'G')
if [ "$DISK_FREE" -gt 1 ]; then
  echo "[OK] Disk space: ${DISK_FREE}GB free"
else
  STATUS="WARN"
  ISSUES="${ISSUES}\n- Low disk space: ${DISK_FREE}GB"
  echo "[WARN] Low disk space: ${DISK_FREE}GB free"
fi

# Check cron jobs
CRON_COUNT=$(crontab -l 2>/dev/null | grep -c "golf-booker\|Golf Tee Time" || true)
if [ "$CRON_COUNT" -gt 0 ]; then
  echo "[OK] ${CRON_COUNT} cron entries found"
else
  STATUS="WARN"
  ISSUES="${ISSUES}\n- No cron jobs found"
  echo "[WARN] No cron jobs found"
fi

echo ""
echo "Overall status: ${STATUS}"

if [ "$STATUS" != "OK" ]; then
  echo -e "Issues:${ISSUES}"
  exit 1
fi
