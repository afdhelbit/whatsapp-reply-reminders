// WhatsApp daily digest bot.
//   npm start        -> stays running, sends the summary every day at SUMMARY_TIME
//   npm run now      -> sends one summary right now, then exits (used by the nightly server)
//   node src/index.js --link  -> link WhatsApp with a phone code (LINK_PHONE in .env), then exit
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cron from 'node-cron';
import qrcode from 'qrcode-terminal';
import QRCode from 'qrcode';
import { exec, execSync } from 'node:child_process';
import wweb from 'whatsapp-web.js';
import { classify, formatReport } from './report.js';
import { findUnanswered, rankByScore, plainLines, candidatesForAI, formatReminders } from './reminders.js';
import { aiRankReminders } from './ai.js';

const { Client, LocalAuth } = wweb;

// Timestamp every log line (they go to bot.log).
for (const level of ['log', 'warn', 'error']) {
  const original = console[level].bind(console);
  console[level] = (...args) => original(`[${new Date().toLocaleString('en-GB')}]`, ...args);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'data');
const stateFile = path.join(dataDir, 'state.json');
fs.mkdirSync(dataDir, { recursive: true });

const cfg = {
  time: process.env.SUMMARY_TIME || '09:00',
  waitLookbackDays: Number(process.env.WAIT_LOOKBACK_DAYS || 7),
  includeMuted: process.env.INCLUDE_MUTED === 'true',
  savedOnly: process.env.SAVED_CONTACTS_ONLY !== 'false',
  maxItems: Number(process.env.MAX_ITEMS || 7),
  saveNotes: process.env.SAVE_NOTES !== 'false',
  runNow: process.argv.includes('--now'),
  link: process.argv.includes('--link'),
  linkPhone: (process.env.LINK_PHONE || '').replace(/\D/g, ''),
};
const isWindows = process.platform === 'win32';

// Only one copy may run: two copies sharing one login make WhatsApp log the bot out.
const lockFile = path.join(dataDir, 'bot.pid');
try {
  const otherPid = Number(fs.readFileSync(lockFile, 'utf8'));
  if (otherPid && otherPid !== process.pid) {
    // Is that PID still a running node process? (PIDs get reused by other programs.)
    if (isWindows) {
      const running = execSync(`tasklist /FI "PID eq ${otherPid}" /NH`, { encoding: 'utf8' });
      if (!/node\.exe/i.test(running)) throw new Error('stale lock');
    } else {
      const cmd = fs.readFileSync(`/proc/${otherPid}/cmdline`, 'utf8'); // throws if gone
      if (!cmd.includes('node')) throw new Error('stale lock');
    }
    console.log(`Another copy of the bot is already running (pid ${otherPid}). Exiting.`);
    process.exit(3);
  }
} catch { /* no lock or stale lock */ }
fs.writeFileSync(lockFile, String(process.pid));
process.on('exit', () => {
  try { if (fs.readFileSync(lockFile, 'utf8') === String(process.pid)) fs.rmSync(lockFile); } catch {}
});

const readState = () => {
  try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; }
};
const writeState = (s) => fs.writeFileSync(stateFile, JSON.stringify(s, null, 2));

// Use the Chrome or Edge already installed on this machine (they update themselves).
const browserPath = [
  process.env.BROWSER_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => p && fs.existsSync(p));

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(dataDir, 'session') }),
  // On a server there's no screen for a QR code: link by typing a code on the phone instead.
  ...(cfg.link && cfg.linkPhone ? { pairWithPhoneNumber: { phoneNumber: cfg.linkPhone, showNotification: true } } : {}),
  puppeteer: {
    headless: true,
    executablePath: browserPath, // undefined -> puppeteer's own browser, if installed
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  },
});

client.on('code', (code) => {
  const pretty = `${code.slice(0, 4)}-${code.slice(4)}`;
  console.log(`PAIRING CODE: ${pretty}  (WhatsApp > Linked devices > Link a device > Link with phone number instead)`);
  fs.writeFileSync(path.join(dataDir, 'pairing-code.txt'), pretty);
});

// The QR code is also written to data/qr.html and opened in your normal browser,
// because the console window may be minimised or hidden.
const qrPage = path.join(dataDir, 'qr.html');
let qrPageOpened = false;
const writeQrPage = (inner) => fs.writeFileSync(qrPage, `<!doctype html><html><head><meta charset="utf-8">
<title>WhatsApp bot – link</title><meta http-equiv="refresh" content="5">
<style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px;background:#fff;color:#111}
img{width:320px;height:320px;image-rendering:pixelated}</style></head><body>${inner}</body></html>`);

client.on('qr', async (qr) => {
  if (!isWindows && cfg.runNow) {
    // Nightly server run but not linked: don't wait (that would keep the server on and cost money).
    console.error('NOT LINKED: WhatsApp needs to be linked again (run with --link). Stopping.');
    process.exit(4);
  }
  if (!isWindows) {
    console.log('Scan this QR code with WhatsApp (or set LINK_PHONE and use --link for a phone code):');
    qrcode.generate(qr, { small: true });
    return;
  }
  console.log('\nScan this QR code with WhatsApp on your phone (also opened in your browser):');
  console.log('WhatsApp > Settings > Linked devices > Link a device\n');
  qrcode.generate(qr, { small: true });
  const img = await QRCode.toDataURL(qr, { margin: 2, width: 320 });
  writeQrPage(`<h2>Link the WhatsApp summary bot</h2>
<p>On your phone: <b>WhatsApp → Settings → Linked devices → Link a device</b>, then scan:</p>
<img src="${img}" alt="WhatsApp QR code"><p style="color:#666">This code refreshes automatically.</p>`);
  if (!qrPageOpened) {
    qrPageOpened = true;
    exec(`start "" "${qrPage}"`);
  }
});
client.on('authenticated', () => {
  console.log('Linked to WhatsApp.');
  if (qrPageOpened) writeQrPage('<h2>✅ Linked!</h2><p>You can close this page. Your daily summary will arrive in your own WhatsApp chat.</p>');
});
client.on('auth_failure', (m) => console.error('Login failed:', m, '- delete the data/session folder and try again.'));
client.on('disconnected', async (reason) => {
  console.error('Disconnected from WhatsApp:', reason);
  if (reason === 'LOGOUT') {
    // The saved login is no longer valid: clear it so the next start shows a fresh QR page.
    try { await client.destroy(); } catch {}
    try {
      fs.rmSync(path.join(dataDir, 'session'), { recursive: true, force: true });
      console.error('Old login cleared. WhatsApp must be linked again.');
    } catch (e) {
      console.error('Could not clear old login:', e.message);
    }
  }
  process.exit(1);
});

const withTimeout = (promise, ms, what) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000}s`)), ms)),
  ]);

async function collectChats(myId, oldest) {
  const chats = await withTimeout(client.getChats(), 120000, 'Loading chat list');
  const recent = chats.filter((c) => c.timestamp && c.timestamp >= oldest);
  console.log(`Found ${chats.length} chats, ${recent.length} with recent activity.`);
  const out = [];
  for (const chat of recent) {
    const id = chat.id._serialized;
    if (id === myId || chat.id.user === client.info.wid.user || id === 'status@broadcast' || chat.isReadOnly) continue;
    if (!chat.timestamp || chat.timestamp < oldest) continue; // nothing recent
    if (chat.isMuted && !cfg.includeMuted) continue;

    let raw = [];
    try {
      raw = await withTimeout(chat.fetchMessages({ limit: 60 }), 20000, 'Reading messages');
    } catch (e) {
      console.warn(`Could not read "${chat.name}": ${e.message}`);
      continue;
    }
    const messages = raw
      .filter((m) => !['e2e_notification', 'notification_template', 'gp2', 'call_log', 'revoked'].includes(m.type))
      .filter((m) => !/^📋 \*(Daily WhatsApp summary|Reply reminders)/.test(m.body || '')) // the bot's own reports
      .map((m) => ({
        fromMe: m.fromMe,
        body: m.body,
        ts: m.timestamp,
        type: m.type,
        sender: chat.isGroup ? (m._data?.notifyName || (m.author || '').split('@')[0]) : chat.name,
        mentionsMe: (m.mentionedIds || []).some((x) => {
          const sid = String(x?._serialized || x);
          return sid === myId || sid.split('@')[0] === client.info.wid.user;
        }),
        isForwarded: Boolean(m.isForwarded),
      }))
      .sort((a, b) => a.ts - b.ts);
    let isSaved = true;
    if (!chat.isGroup) {
      try {
        const contact = await withTimeout(chat.getContact(), 10000, 'Reading contact');
        if (contact.isMe || contact.number === client.info.wid.user) continue; // your own "You" chat
        isSaved = Boolean(contact.isMyContact);
      } catch { /* keep it in the lists if unsure */ }
    }
    out.push({
      id,
      name: chat.name || id.split('@')[0],
      isSaved,
      isGroup: chat.isGroup,
      isMuted: chat.isMuted,
      unreadCount: chat.unreadCount,
      messages,
    });
  }
  return out;
}

async function sendSummary() {
  const now = Math.floor(Date.now() / 1000);
  const state = readState();
  // "Today" = the last 24 hours.
  const since = now - 24 * 3600;
  const myId = client.info.wid._serialized;

  console.log('Reading chats…');
  const oldest = Math.min(since, now - cfg.waitLookbackDays * 24 * 3600);
  const chats = await collectChats(myId, oldest);
  console.log(`Read ${chats.length} chats. Building summary…`);

  const d = new Date();
  const dateLabel = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  // 1) Short WhatsApp message: important unanswered messages from the last week, ranked.
  const unanswered = rankByScore(findUnanswered(chats, { now, days: cfg.waitLookbackDays }), now);
  const top = unanswered.slice(0, 40); // best candidates for the AI to judge
  const lines =
    (await aiRankReminders(candidatesForAI(top, now), cfg.maxItems)) ||
    plainLines(unanswered, now, cfg.maxItems);
  const text = formatReminders(lines.slice(0, cfg.maxItems), { dateLabel });
  await client.sendMessage(myId, text);
  console.log(`Reply reminders sent to your own chat (${lines.length} items, ${unanswered.length} candidates).`);

  // 2) Full detailed report, kept on this PC only as a backup.
  if (cfg.saveNotes) {
    const buckets = classify(chats, { since, now, waitLookbackDays: cfg.waitLookbackDays, savedOnly: cfg.savedOnly });
    const full = formatReport(buckets, { now, dateLabel, aiSection: null, maxItems: 1000 });
    const notesDir = path.join(root, 'notes');
    fs.mkdirSync(notesDir, { recursive: true });
    const day = d.toLocaleDateString('sv-SE'); // YYYY-MM-DD
    fs.writeFileSync(path.join(notesDir, `${day}.md`), `${text}\n\n---\n\n${full}\n`);
  }
  writeState({ ...state, lastRun: now });
}

client.on('ready', async () => {
  console.log(`Ready as ${client.info.pushname} (+${client.info.wid.user}).`);
  if (cfg.link) {
    console.log('LINKED OK. Letting WhatsApp finish syncing, then exiting…');
    await new Promise((r) => setTimeout(r, 60000));
    await client.destroy();
    process.exit(0);
  }
  if (cfg.runNow) {
    try { await sendSummary(); } catch (e) { console.error('Failed:', e); }
    await new Promise((r) => setTimeout(r, 3000)); // let the message go out
    await client.destroy();
    process.exit(0);
  }
  // send-now.bat creates data/send-now; the running bot then sends a summary immediately.
  const trigger = path.join(dataDir, 'send-now');
  setInterval(() => {
    if (!fs.existsSync(trigger)) return;
    fs.rmSync(trigger, { force: true });
    console.log('Send-now requested.');
    sendSummary().catch((e) => console.error('Failed:', e));
  }, 5000);

  const [hh, mm] = cfg.time.split(':').map(Number);
  cron.schedule(`${mm} ${hh} * * *`, () => sendSummary().catch((e) => console.error('Failed:', e)));
  console.log(`Daily summary scheduled for ${cfg.time}. Keep this window open (or minimised).`);
});

console.log('Starting WhatsApp… (first start downloads a browser and can take a minute)');
client.initialize();
