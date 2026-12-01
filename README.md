# WhatsApp Reply Reminders 📋

Never forget to reply on WhatsApp again.

Every morning, this little bot reads your WhatsApp chats from the last week and sends **you** (in your own "Message yourself" chat) a short list of the **7 most important messages you haven't replied to**, most important first:

```
📋 Reply reminders – Tue 1 Dec
1. Sara (2d) needs invoice, urgent
2. Imran (3h) interview tomorrow, confirm time
3. Dad (1d) asked about Saturday dinner
4. Office team @you (5h) share the report today
…
```

It skips ads, promotions, forwards, greetings, stickers, shared links and numbers that aren't in your contacts. In groups it only counts messages where someone @mentioned you.

Everything runs **on your own computer**. Your messages are not uploaded anywhere, except to the AI service if you choose to add an AI key (see below).

---

## Setup on a Windows PC (about 5 minutes)

**You need:** a Windows 10 or 11 PC with Google Chrome or Microsoft Edge, and WhatsApp on your phone.

1. **Download:** **[click here to download the ZIP](https://github.com/afdhelbit/whatsapp-reply-reminders/archive/refs/heads/main.zip)**, or on this page click the green **Code** button → **Download ZIP**. Unzip it somewhere permanent, e.g. `Documents\whatsapp-reminders`.
2. **Install:** open the folder and double-click **`install.bat`**. If Windows warns you, click **More info → Run anyway**.
3. **Settings:** Notepad opens with your settings. You can leave everything as it is and just **save and close**. To change the time the list arrives, edit `SUMMARY_TIME` (default `09:00`).
4. **Link WhatsApp:** a page with a QR code opens in your browser. On your phone, go to **WhatsApp → Settings → Linked devices → Link a device** and scan it. The page then says **✅ Linked!**

That's it. Your first list arrives at 09:00. To get one right away, double-click **`send-now.bat`**.

The bot starts by itself whenever you log in to Windows. Your PC needs to be **on (not asleep)** at the summary time.

---

## Optional: smarter ranking with AI

Without AI, the bot ranks messages with simple rules (questions, "urgent", payments, documents and so on). With an **Anthropic API key**, Claude reads the candidates, picks what really needs a reply, and writes each line in a few words ("needs invoice, urgent").

1. Create a key at **console.anthropic.com → API Keys** and add a little credit under **Billing**. Daily use costs very little.
2. Open the `.env` file in the bot folder with Notepad and paste the key after `ANTHROPIC_API_KEY=`, then save.
3. Restart the PC, or close the bot's window and double-click `start-bot.bat`.

Privacy: with a key, the text of your unanswered messages from the last week is sent to Anthropic's API to write the list.

---

## Settings (`.env`)

| Setting | What it does | Default |
|---|---|---|
| `SUMMARY_TIME` | When the list is sent (24h clock) | `09:00` |
| `MAX_ITEMS` | Maximum number of reminders | `7` |
| `WAIT_LOOKBACK_DAYS` | How many days back to look | `7` |
| `SAVED_CONTACTS_ONLY` | Ignore numbers not in your contacts | `true` |
| `INCLUDE_MUTED` | Include muted chats and groups | `false` |
| `SAVE_NOTES` | Keep a detailed report in the `notes` folder on your PC | `true` |
| `ANTHROPIC_API_KEY` | Optional AI key (see above) | empty |

Restart the bot after changing settings.

---

## Good to know

- **Unofficial:** this works like WhatsApp Web, using the open-source [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) library. WhatsApp doesn't officially support bots on personal accounts. The bot only reads your chats and sends one message a day to yourself, so the risk is low, but it isn't zero. Use it at your own risk.
- **Keep your phone online:** WhatsApp logs out linked devices if your phone is offline for about 14 days. If that happens, a new QR page opens. Just scan again.
- **Only one copy:** don't run the bot on two computers with the same WhatsApp account at once.
- **Stop or remove it:** close the bot window. To stop it from starting at login, open PowerShell and run:
  `Unregister-ScheduledTask -TaskName 'WhatsApp daily summary bot' -Confirm:$false`
  Then remove the device under **WhatsApp → Linked devices**, and delete the folder.
- **Problems?** Look at `bot.log` in the bot folder. If the QR code keeps coming back, delete the `data\session` folder and start again.

---

## Advanced: run it in the cloud (Azure)

The `deploy/` folder has scripts to run the bot on a small Linux VM that **switches itself on at 08:50, sends the list, and switches itself off**. This costs about US$3/month and means your PC doesn't need to be on. See [`deploy/README.md`](deploy/README.md).

## For developers

- `src/reminders.js`: picks and scores unanswered messages
- `src/ai.js`: optional ranking with Claude
- `src/report.js`: the detailed report saved to `notes/`
- `src/index.js`: WhatsApp connection, scheduling, and server mode (`--now`, `--link`)
- Tests: `npm test`
