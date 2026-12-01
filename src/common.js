// Shared helpers: paths, the people list (users.json) and browser settings.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const usersFile = path.join(root, 'data', 'users.json');

/** People served by this bot: [{ id, name, phone, owner?, saveNotes? }] */
export function loadUsers() {
  try { return JSON.parse(fs.readFileSync(usersFile, 'utf8')); } catch { return []; }
}
export function saveUsers(users) {
  fs.mkdirSync(path.dirname(usersFile), { recursive: true });
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
}
export const userDir = (id) => path.join(root, 'data', 'users', id);

// Use the Chrome or Edge already installed on this machine (they update themselves).
export const browserPath = [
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

export const puppeteerOptions = {
  headless: true,
  executablePath: browserPath, // undefined -> puppeteer's own browser, if installed
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
};

export const withTimeout = (promise, ms, what) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000}s`)), ms)),
  ]);

/** Prefix every log line with the time (and who it's for). */
export function timestampLogs(tag = '') {
  for (const level of ['log', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => original(`[${new Date().toLocaleString('en-GB')}]${tag ? ` [${tag}]` : ''}`, ...args);
  }
}
