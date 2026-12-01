#!/bin/bash
# Runs at every boot of the Azure VM (systemd: whatsapp-bot.service).
# If the VM was started by the daily schedule (around SUMMARY_TIME, India time): send everyone in
# data/users.json their reply reminders, one person at a time, then switch the VM off.
# Started at any other time (e.g. to add a person), or with STAY_ON present: do nothing here.
# FORCE=1 runs the daily flow at any time (for testing).
set -u
APP=/opt/whatsapp-bot
cd "$APP"
log() { echo "[$(date '+%d/%m/%Y, %H:%M:%S')] $*" >> "$APP/bot.log"; }

if [ -f "$APP/STAY_ON" ]; then
  log "STAY_ON present: maintenance mode, not sending and not switching off."
  exit 0
fi
# Only run when started around SUMMARY_TIME (from .env, default 09:00): within 1 hour either side.
SUMMARY=$(grep -E '^SUMMARY_TIME=' "$APP/.env" | cut -d= -f2 | tr -d '\r ')
WANT=$((10#${SUMMARY%%:*}))
HOUR=$((10#$(date +%H)))
DIFF=$(( (HOUR - WANT + 24) % 24 ))
if [ "${FORCE:-0}" != "1" ] && [ "$DIFF" -gt 1 ] && [ "$DIFF" -lt 23 ]; then
  log "Started outside the scheduled window (manual start, e.g. adding a person): not sending."
  exit 0
fi

TODAY=$(date +%F)
if [ "${FORCE:-0}" != "1" ] && [ "$(cat "$APP/data/last-daily-run" 2>/dev/null)" = "$TODAY" ]; then
  log "Already sent today: not sending again."
  exit 0
fi
echo "$TODAY" > "$APP/data/last-daily-run"
log "Daily run starting."
sleep 15 # let networking settle after boot
if [ -f data/users.json ]; then
  for ID in $(node -e "for (const u of require('./data/users.json')) console.log(u.id)"); do
    log "Sending reminders for $ID"
    timeout 15m node src/index.js --now --user "$ID" >> "$APP/bot.log" 2>&1
    log "Done for $ID (exit $?)."
  done
else
  timeout 25m node src/index.js --now >> "$APP/bot.log" 2>&1
fi

# Don't switch off in the middle of someone being added.
for _ in $(seq 1 30); do
  pgrep -f '[a]dd-person.js' >/dev/null || break
  sleep 60
done
"$APP/deploy/deallocate.sh"
