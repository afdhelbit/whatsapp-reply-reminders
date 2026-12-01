import assert from 'node:assert/strict';
import { findUnanswered, rankByScore, plainLines, formatReminders, candidatesForAI } from '../src/reminders.js';

const now = 1_800_000_000;
const h = (n) => now - n * 3600;

const chats = [
  { id: 'sara', name: 'Sara', unreadCount: 0, messages: [
    { fromMe: true, body: 'Will send it', ts: h(60) },
    { fromMe: false, body: 'Can you send the invoice?', ts: h(30) },
    { fromMe: false, body: 'Please, it is urgent', ts: h(20) },
  ] },
  { id: 'fwd', name: 'Uncle', unreadCount: 0, messages: [
    { fromMe: false, body: 'Must watch!! amazing video', isForwarded: true, ts: h(3) },
  ] },
  { id: 'gm', name: 'Javed', unreadCount: 1, messages: [
    { fromMe: false, body: 'Good morning 🙏', ts: h(2) },
  ] },
  { id: 'ad', name: 'Shop', unreadCount: 1, isSaved: false, messages: [
    { fromMe: false, body: 'Black Friday 50% off', ts: h(1) },
  ] },
  { id: 'old', name: 'Old', unreadCount: 0, messages: [
    { fromMe: false, body: 'Are you coming?', ts: h(24 * 10) },
  ] },
  { id: 'done', name: 'Ali', unreadCount: 0, messages: [
    { fromMe: false, body: 'Meeting at 10?', ts: h(5) },
    { fromMe: true, body: 'Yes', ts: h(4) },
  ] },
  { id: 'voice', name: 'Hashim', unreadCount: 2, messages: [
    { fromMe: false, body: '', type: 'ptt', ts: h(6) },
  ] },
  { id: 'grp', name: 'Office team', isGroup: true, unreadCount: 0, messages: [
    { fromMe: false, body: 'lunch?', sender: 'Riz', ts: h(8) },
    { fromMe: false, body: '@me please share the report today', sender: 'Boss', mentionsMe: true, ts: h(7) },
  ] },
];

const found = findUnanswered(chats, { now, days: 7 });
const names = found.map((x) => x.chat.name).sort();
// forwards, greetings, ads, >7 days old, and answered chats are all dropped
assert.deepEqual(names, ['Hashim', 'Office team', 'Sara']);
assert.equal(found.find((x) => x.chat.name === 'Office team').pending.length, 1); // only the @mention

const ranked = rankByScore(found, now);
assert.equal(ranked[0].chat.name, 'Sara'); // read, asked a question, "urgent"

const lines = plainLines(ranked, now, 7);
const text = formatReminders(lines, { dateLabel: 'Tue 1 Dec' });
assert.ok(text.split('\n').length <= 8); // title + at most 7 items
assert.match(text, /1\. \*Sara\* \(20h\) Please, it is urgent/);
for (const l of lines) assert.ok(l.length <= 60, `line too long: ${l}`);
assert.match(candidatesForAI(ranked, now), /I READ it but did not reply/);
assert.match(formatReminders([], { dateLabel: 'x', totalFound: 0 }), /Nothing important/);

console.log(text);
console.log('\nAll reminder tests passed.');
