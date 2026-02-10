#!/bin/bash
# Setup cron jobs for automated tee time booking
# Run this script on your DigitalOcean Droplet after deploying the code.
#
# Schedule:
#   Thursday 5:58 AM Pacific → book Saturday (Thu + 9 = Sat)
#   Friday 5:58 AM Pacific → book Sunday (Fri + 9 = Sun)

set -euo pipefail

PROJECT_DIR="/opt/golf-booker"
NODE_BIN=$(which node)
LOG_DIR="${PROJECT_DIR}/logs"

echo "Setting up Golf Tee Time Booker cron jobs..."

# Ensure log directory exists
mkdir -p "$LOG_DIR"

# Set timezone to Pacific
sudo timedatectl set-timezone America/Los_Angeles

# Create cron entries
CRON_ENTRIES=$(cat <<EOF
# Golf Tee Time Booker - Automated Saturday booking (runs Thursday 5:58 AM PT)
58 5 * * 4 cd ${PROJECT_DIR} && xvfb-run --auto-servernum ${NODE_BIN} dist/index.js --day saturday >> ${LOG_DIR}/saturday-\$(date +\%Y\%m\%d).log 2>&1

# Golf Tee Time Booker - Automated Sunday booking (runs Friday 5:58 AM PT)
58 5 * * 5 cd ${PROJECT_DIR} && xvfb-run --auto-servernum ${NODE_BIN} dist/index.js --day sunday >> ${LOG_DIR}/sunday-\$(date +\%Y\%m\%d).log 2>&1

# Clean up old logs (keep 30 days)
0 3 * * 0 find ${LOG_DIR} -name "*.log" -mtime +30 -delete 2>/dev/null

# Clean up old screenshots (keep 14 days)
0 3 * * 0 find ${PROJECT_DIR}/screenshots -name "*.png" -mtime +14 -delete 2>/dev/null
EOF
)

# Install cron (merge with existing, avoid duplicates)
(crontab -l 2>/dev/null | grep -v "golf-booker\|Golf Tee Time"; echo "$CRON_ENTRIES") | crontab -

echo "Cron jobs installed:"
crontab -l | grep -A1 "Golf Tee Time"
echo ""
echo "Done! Verify with: crontab -l"
