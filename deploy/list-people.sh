#!/bin/bash
# Lists everyone served by this bot.
cd /opt/whatsapp-bot
node -e '
const users = require("./data/users.json");
for (const u of users) console.log(`${u.owner ? "(owner) " : ""}${u.name}  +${u.phone}  id=${u.id}`);
console.log(`${users.length} people in total.`);
'
