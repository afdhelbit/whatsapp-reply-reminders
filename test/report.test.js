import assert from 'node:assert/strict';
import { classify, formatReport, transcript } from '../src/report.js';

const now = 1_800_000_000;
const h = (n) => now - n * 3600;
const since = h(24);

const chats = [
  { id: 'a', name: 'Ali', isGroup: false, messages: [
    { fromMe: true, body: 'Are we meeting tomorrow?', ts: h(30) },
    { fromMe: false, body: 'Yes, 10am at the office', ts: h(5) },
  ] },
  { id: 'b', name: 'Sara', isGroup: false, messages: [
    { fromMe: false, body: 'Can you send the invoice?', ts: h(6) },
    { fromMe: false, body: 'Please, it is urgent', ts: h(2) },
  ] },
  { id: 'c', name: 'Bilal', isGroup: false, messages: [
    { fromMe: true, body: 'Sent you the file', ts: h(50) },
  ] },
  { id: 'd', name: 'Old friend', isGroup: false, messages: [
    { fromMe: true, body: 'hey', ts: h(24 * 30) },
  ] },
  { id: 'p', name: '+31 970 580', isGroup: false, isSaved: false, messages: [
    { fromMe: false, body: 'Black Friday deals!', ts: h(1) },
  ] },
  { id: 'v', name: 'Hashim', isGroup: false, messages: [
    { fromMe: false, body: '', type: 'ptt', ts: h(30) },
  ] },
  { id: 'g', name: 'Family', isGroup: true, messages: [
    { fromMe: false, body: 'Dinner at 8', ts: h(3), sender: 'Mum' },
    { fromMe: false, body: '@me bring dessert', ts: h(2), sender: 'Dad', mentionsMe: true },
  ] },
];

const b = classify(chats, { since, now, waitLookbackDays: 7, savedOnly: true });
// most recent first; Ali replied so it's your turn too; the unsaved promo number is left out
assert.deepEqual(b.needsYourReply.map((x) => x.chat.name), ['Sara', 'Ali', 'Hashim']);
assert.equal(b.needsYourReply[0].pendingCount, 2);
assert.equal(b.skippedCount, 1);
assert.deepEqual(b.noReplyYet.map((x) => x.chat.name), ['Bilal']); // Old friend is outside the 7-day window
assert.deepEqual(b.repliedToYou.map((x) => x.chat.name), ['Ali']);
assert.equal(b.groups[0].mentions.length, 1);
assert.equal(b.received, 6);

const text = formatReport(b, { now, dateLabel: 'Tue 1 Dec 2026', aiSection: null });
assert.match(text, /\*Sara\* – 2h ago \(2 msgs\)/);
assert.match(text, /\*Hashim\* – 1d ago: "🎤 voice note"/);
assert.match(text, /\+ 1 chats from unsaved or business numbers/);
assert.match(text, /you were @mentioned 1x/);
assert.match(formatReport(b, { now, dateLabel: 'x', maxItems: 1 }), /…and 2 more/);
assert.match(transcript(chats, since), /Dad: @me bring dessert/);

console.log(text);
console.log('\nAll report tests passed.');
