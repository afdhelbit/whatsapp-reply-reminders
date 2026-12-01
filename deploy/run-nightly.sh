#!/bin/bash
# Runs at every boot of the Azure VM (systemd: whatsapp-bot.service).
# If the VM was started by the nightly schedule (20:00-22:59 India time): send the reply reminders,
# then switch the VM off (deallocate) so it stops costing money.
# Started at any other time (maintenance), or with STAY_ON present: do nothing and stay on.
# FORCE=1 runs the nightly flow at any time (for testing).
set -u
APP=/opt/whatsapp-bot
cd "$APP"
log() { echo "[$(date '+%d/%m/%Y, %H:%M:%S')] $*" >> "$APP/bot.log"; }

if [ -f "$APP/STAY_ON" ]; then
  log "STAY_ON present: maintenance mode, not sending and not switching off."
  exit 0
fi
HOUR=$(date +%H)
if [ "${FORCE:-0}" != "1" ] && { [ "$HOUR" -lt 20 ] || [ "$HOUR" -gt 22 ]; }; then
  log "Started outside the nightly window (manual start?): not sending, staying on."
  exit 0
fi

log "Nightly run starting."
sleep 15 # let networking settle after boot
timeout 25m node src/index.js --now >> "$APP/bot.log" 2>&1
log "Bot finished (exit $?). Switching the VM off."
sleep 5

TOKEN=$(curl -s -H Metadata:true \
  "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://management.azure.com/" \
  | sed -E 's/.*"access_token":"([^"]+)".*/\1/')
VMID=$(curl -s -H Metadata:true \
  "http://169.254.169.254/metadata/instance/compute/resourceId?api-version=2021-02-01&format=text")
curl -s -o /dev/null -w "deallocate request: HTTP %{http_code}\n" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Length: 0" \
  "https://management.azure.com${VMID}/deallocate?api-version=2024-07-01" >> "$APP/bot.log" 2>&1
