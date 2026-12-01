// Adds a friend or family member to the hosted bot.
//   node src/add-person.js --name "Sara" --phone 919812345678
// Runs the owner's WhatsApp and the new person's link at the same time:
//  - ONE link code is sent to the person from the OWNER's WhatsApp, with instructions
//  - when they've linked: they get a welcome message, the owner gets a confirmation
//  - if the code expires (~3 minutes): their half-finished setup is removed, the owner is told
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import wweb from 'whatsapp-web.js';
import { loadUsers, saveUsers, userDir, puppeteerOptions, timestampLogs } from './common.js';

const { Client, LocalAuth } = wweb;
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

const name = (arg('name') || '').trim();
const phone = (arg('phone') || '').replace(/\D/g, '');
const id = (arg('id') || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || phone;
timestampLogs(`add ${id}`);

if (!name || phone.length < 10) {
  console.error('Usage: node src/add-person.js --name "Sara" --phone 919812345678  (country code + number)');
  process.exit(2);
}

const users = loadUsers();
const owner = users.find((u) => u.owner);
if (!owner) {
  console.error('No owner in data/users.json – link the owner first.');
  process.exit(2);
}
const existing = users.find((u) => u.id === id || u.phone === phone);
if (existing) {
  console.error(`"${existing.name}" (${existing.id}) is already set up with this name or number.`);
  process.exit(2);
}

const TIMEOUT_MIN = 6; // one code lasts ~3 minutes; this is just a safety net
const time = process.env.SUMMARY_TIME || '09:00';

const ownerClient = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(userDir(owner.id), 'session') }),
  puppeteer: puppeteerOptions,
});
const personClient = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(userDir(id), 'session') }),
  pairWithPhoneNumber: { phoneNumber: phone, showNotification: true },
  puppeteer: puppeteerOptions,
});

let ownerChat; // owner's own "You" chat
let personChat; // owner -> person chat
const tellOwner = (text) => ownerClient.sendMessage(ownerChat, text).catch((e) => console.error('Could not message owner:', e.message));

async function finish(code, cleanup) {
  try { await personClient.destroy(); } catch {}
  if (cleanup) fs.rmSync(userDir(id), { recursive: true, force: true });
  await new Promise((r) => setTimeout(r, 3000)); // let last messages go out
  try { await ownerClient.destroy(); } catch {}
  process.exit(code);
}

// Only ONE code is ever sent: repeated automated messages to another number look like spam to WhatsApp.
let codesSent = 0;
personClient.on('code', async (code) => {
  const pretty = `${code.slice(0, 4)}-${code.slice(4)}`;
  codesSent++;
  if (codesSent > 1) {
    // WhatsApp issued a new code because the first one expired: stop instead of sending another.
    console.log(`${name} didn't enter the code in time. Stopping (no second code is sent).`);
    await tellOwner(`⌛ *${name}* didn't enter the code in time, so I stopped. Run "add person" again when they're ready.`);
    return finish(1, true);
  }
  console.log(`Link code for ${name}: ${pretty}`);
  const text = `Hi ${name}! 👋 Here's your code to join the *WhatsApp Reply Reminders* (a short daily list of important messages you haven't replied to).

*Your code: ${pretty}*

On your phone, within 3 minutes:
1. WhatsApp → ⋮ / Settings → *Linked devices*
2. Tap *Link a device*
3. At the bottom of the camera screen, tap *Link with phone number instead*
4. Type the code above

ℹ️ This links a small private server to your WhatsApp to read your chats once a day. It's unofficial (not made by WhatsApp). You can remove it any time under Linked devices.`;
  await ownerClient.sendMessage(personChat, text).catch((e) => console.error('Could not send code:', e.message));
});

personClient.on('ready', async () => {
  console.log(`${name} linked as +${personClient.info.wid.user}.`);
  const all = loadUsers();
  all.push({ id, name, phone, addedAt: new Date().toISOString() });
  saveUsers(all);
  await personClient
    .sendMessage(personClient.info.wid._serialized, `✅ *You're all set, ${name}!*

Every day at ${time} you'll get a short list here (in your "Message yourself" chat) of the most important messages you haven't replied to in the last week – no ads, forwards or small talk.

To stop: WhatsApp → Linked devices → tap the device → Log out.`)
    .catch(() => {});
  await tellOwner(`✅ *${name}* (+${phone}) is now connected. Their first list arrives tomorrow at ${time}.`);
  await new Promise((r) => setTimeout(r, 60000)); // let WhatsApp finish syncing their chats
  finish(0, false);
});

ownerClient.on('ready', async () => {
  ownerChat = ownerClient.info.wid._serialized;
  const numberId = await ownerClient.getNumberId(phone).catch(() => null);
  if (!numberId) {
    console.error(`+${phone} is not on WhatsApp.`);
    await tellOwner(`⚠️ Couldn't add *${name}*: +${phone} doesn't seem to be on WhatsApp. Check the number (country code + number).`);
    return finish(1, true);
  }
  personChat = numberId._serialized;
  console.log(`Owner ready. Starting link for ${name} (+${phone})…`);
  personClient.initialize();
});

setTimeout(async () => {
  console.error(`${name} did not link within ${TIMEOUT_MIN} minutes.`);
  await tellOwner(`⌛ *${name}* didn't link within ${TIMEOUT_MIN} minutes, so I stopped. Run "add person" again when they're ready.`);
  finish(1, true);
}, TIMEOUT_MIN * 60 * 1000);

ownerClient.on('qr', () => {
  console.error('The owner WhatsApp is not linked on this server – cannot send codes.');
  process.exit(4);
});

console.log(`Adding ${name} (+${phone}) as "${id}"…`);
ownerClient.initialize();
