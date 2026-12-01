# Run it in the cloud (Azure), for advanced users

Instead of keeping your PC on, the bot can run on a small Linux VM that **switches itself on shortly before `SUMMARY_TIME`, sends the list, and switches itself off**. You only pay for about an hour a day of the VM plus a small disk: **roughly US$2–4/month**, depending on size and region.

## How it works

- `whatsapp-bot.service` (systemd) runs `run-nightly.sh` at every boot.
- `run-nightly.sh` checks it was started around `SUMMARY_TIME`, runs `node src/index.js --now` (send once, then exit), and then **deallocates the VM** through its managed identity, so compute billing stops.
- A daily schedule starts the VM 10 minutes before `SUMMARY_TIME`. For example, an Azure Logic App with a Recurrence trigger and an HTTP `POST .../virtualMachines/<vm>/start` action, using a managed identity with **Virtual Machine Contributor** on the VM.
- Maintenance: create `/opt/whatsapp-bot/STAY_ON` to stop the VM from running the bot or switching itself off. A start outside the scheduled window also leaves it running and doing nothing, so **deallocate it yourself when you're done**.

## Setup outline

1. Create an Ubuntu 24.04 VM (2 GB+ RAM, e.g. `Standard_B1ms` or `Standard_B2als_v2`) with a **system-assigned managed identity**. Give that identity **Virtual Machine Contributor** on the VM or its resource group.
2. Copy the project, including your `.env` with `LINK_PHONE` set, to the VM as `/tmp/bot.tgz` (e.g. `tar czf bot.tgz --exclude node_modules --exclude data .` then `scp`), and run `sudo bash deploy/setup-vm.sh`. This installs Node.js, Google Chrome, swap and the systemd service, and turns on maintenance mode (`STAY_ON`).
3. Link WhatsApp with a phone code instead of a QR code:
   `cd /opt/whatsapp-bot && node src/index.js --link`
   It prints `PAIRING CODE: ABCD-EFGH`. On your phone, go to **WhatsApp → Linked devices → Link a device → Link with phone number instead** and type the code.
4. Test: `FORCE=1 /opt/whatsapp-bot/deploy/run-nightly.sh`. It should send the list and then switch the VM off.
5. Remove `STAY_ON` and create the daily start schedule.

## Hosting friends and family on the same server

One VM can serve several people. Each person links their own WhatsApp to your server, and every morning it goes through `data/users.json` one person at a time, then switches off. Each extra person adds about 1–2 minutes of VM time a day.

From your Windows PC (Azure CLI signed in with `az login`), in the project folder:

| Command | What it does |
|---|---|
| `.\admin\add-person.ps1 -Name "Sara" -Phone "+91 98123 45678"` | Wakes the server and sends Sara a WhatsApp message **from your account** with a link code and instructions (a fresh code every ~3 minutes). When she links, she gets a welcome message and you get "✅ Sara is connected". Gives up after 20 minutes. |
| `.\admin\list-people.ps1` | Shows everyone on the server |
| `.\admin\remove-person.ps1 -Who sara` | Removes a person and deletes their WhatsApp login and data from the server |
| `.\admin\send-now.ps1` | Sends everyone their list right now |

These use `az vm run-command`, so the VM needs **no public IP and no open ports**. The owner entry in `data/users.json` (`"owner": true`) is the account that sends the link codes.

**Privacy:** hosted people's chats are read on your server, and if you set an API key, their unanswered messages are sent to Anthropic under your key. Detailed reports are only kept for people with `"saveNotes": true` (normally just the owner). Only host people who are OK with that.

Don't run the bot on your PC and the VM at the same time with the same WhatsApp account. Each one is linked as its own device, and you'd get two lists a day.
