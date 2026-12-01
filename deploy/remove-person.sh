#!/bin/bash
# Removes a person (by id or phone) and deletes their WhatsApp login and data from this server.
#   remove-person.sh sara
APP=/opt/whatsapp-bot
cd "$APP"
node -e '
const fs = require("fs"); const key = process.argv[1];
const users = JSON.parse(fs.readFileSync("data/users.json", "utf8"));
const u = users.find((x) => x.id === key || x.phone === key.replace(/\D/g, ""));
if (!u) { console.log("NOT FOUND: " + key); process.exit(1); }
if (u.owner) { console.log("Refusing to remove the owner."); process.exit(1); }
fs.writeFileSync("data/users.json", JSON.stringify(users.filter((x) => x !== u), null, 2));
fs.rmSync("data/users/" + u.id, { recursive: true, force: true });
console.log("REMOVED: " + u.name + " (+" + u.phone + ")");
' "$1"
