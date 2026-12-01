#!/bin/bash
# Switches this Azure VM off (deallocate = no compute billing), using the VM's managed identity.
APP=/opt/whatsapp-bot
log() { echo "[$(date '+%d/%m/%Y, %H:%M:%S')] $*" >> "$APP/bot.log"; }

if [ -f "$APP/STAY_ON" ]; then
  log "STAY_ON present: not switching off."
  exit 0
fi
log "Switching the VM off."
TOKEN=$(curl -s -H Metadata:true \
  "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://management.azure.com/" \
  | sed -E 's/.*"access_token":"([^"]+)".*/\1/')
VMID=$(curl -s -H Metadata:true \
  "http://169.254.169.254/metadata/instance/compute/resourceId?api-version=2021-02-01&format=text")
curl -s -o /dev/null -w "deallocate request: HTTP %{http_code}\n" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Content-Length: 0" \
  "https://management.azure.com${VMID}/deallocate?api-version=2024-07-01" >> "$APP/bot.log" 2>&1
