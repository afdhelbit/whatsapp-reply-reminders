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

Don't run the bot on your PC and the VM at the same time with the same WhatsApp account. Each one is linked as its own device, and you'd get two lists a day.
