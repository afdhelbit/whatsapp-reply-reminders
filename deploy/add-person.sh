#!/bin/bash
# Adds a person, then switches the VM off again if nothing else is running.
#   add-person.sh "Sara" 919812345678
APP=/opt/whatsapp-bot
cd "$APP"
node src/add-person.js --name "$1" --phone "$2" >> "$APP/bot.log" 2>&1
sleep 5
# Leave it on if the daily run (or another add) is still going.
if pgrep -f '[r]un-nightly.sh' >/dev/null || pgrep -f '[a]dd-person.js' >/dev/null; then
  exit 0
fi
"$APP/deploy/deallocate.sh"
