// "Reply reminders": the few important messages from the last week that you haven't answered.
// Pure logic (no WhatsApp/network), so it's testable with fake data.
import { ago, snippet } from './report.js';

const DAY = 24 * 3600;

// Messages that are never worth a reminder on their own.
const SMALL_TALK = /^(hi+|hello|hey|ok(ay)?|k|thanks?|thank you|thx|good (morning|night|evening|afternoon)|gm|gn|👍|🙏|❤️|😂|salaam|salam|assalamu.*|السلام.*|السَّلَامُ.*|jazakallah.*|welcome|yes|no|hmm+|ha+)[\s!.🙏👍❤️😊]*$/i;
const AD_HINTS = /(unsubscribe|reply stop|% off|discount|cashback|promo code|coupon|limited time|book now|shop now|click here|black friday)/i;
const IMPORTANT_HINTS = /(\?|urgent|asap|please|pls|plz|call me|call back|meeting|payment|pay|invoice|bill|amount|transfer|confirm|send|share|need|when|deadline|tomorrow|today|document|report|update|help)/i;

const MEDIA_TYPES = ['ptt', 'image', 'document', 'video', 'audio'];
const isNoise = (m) => {
  const text = MEDIA_TYPES.includes(m.type) ? '' : (m.body || '').trim();
  if (m.isForwarded || m.type === 'sticker') return true;
  if (!text) return !MEDIA_TYPES.includes(m.type);
  const linkOnly = /^https?:\/\/\S+$/i.test(text); // shared reels/posts with no words
  return linkOnly || SMALL_TALK.test(text) || AD_HINTS.test(text);
};

/**
 * Chats where the other side spoke last (in the last `days`) and you haven't answered,
 * ignoring forwards, ads, unsaved/business numbers and small talk.
 * Groups only count when someone @mentioned you after your last message there.
 */
export function findUnanswered(chats, { now, days = 7 }) {
  const from = now - days * DAY;
  const out = [];
  for (const chat of chats) {
    const msgs = chat.messages || [];
    if (!msgs.length) continue;
    if (!chat.isGroup && chat.isSaved === false) continue;

    let i = msgs.length - 1;
    while (i >= 0 && !msgs[i].fromMe) i--;
    let pending = msgs.slice(i + 1).filter((m) => m.ts >= from);
    if (chat.isGroup) pending = pending.filter((m) => m.mentionsMe);
    const real = pending.filter((m) => !isNoise(m));
    if (!real.length) continue;

    out.push({
      chat,
      pending: real,
      last: real[real.length - 1],
      read: !chat.unreadCount, // you've opened it but not replied
    });
  }
  return out;
}

/** Simple importance score, used when no AI key is set (and to pre-sort for the AI). */
export function score(item, now) {
  let s = 0;
  for (const m of item.pending) {
    if (IMPORTANT_HINTS.test(m.body || '')) s += 3;
    if ((m.body || '').length > 40) s += 1;
    if (['ptt', 'document'].includes(m.type)) s += 2; // voice notes & documents usually need action
  }
  s += Math.min(item.pending.length, 4);
  if (item.read) s += 2; // read and forgotten: the main thing to catch
  if (item.chat.isGroup) s += 2; // you were @mentioned
  const ageDays = (now - item.last.ts) / DAY;
  s -= Math.max(0, ageDays - 2) * 0.5; // older things slowly drop down
  return s;
}

export function rankByScore(items, now) {
  return [...items].sort((a, b) => score(b, now) - score(a, now));
}

/** Short WhatsApp message: at most `max` one-line items, most important first. */
export function formatReminders(lines, { dateLabel }) {
  const out = [`📋 *Reply reminders – ${dateLabel}*`];
  if (!lines.length) out.push('Nothing important unanswered ✅');
  lines.forEach((l, n) => out.push(`${n + 1}. ${l}`));
  return out.join('\n');
}

const shortName = (name, max = 18) => (name.length > max ? name.slice(0, max - 1) + '…' : name);

/** One short line per item without AI: name, age, a few words of the latest message. */
export function plainLines(items, now, max) {
  return items.slice(0, max).map(({ chat, last }) => {
    const who = chat.isGroup ? `${shortName(chat.name, 14)} @you` : shortName(chat.name);
    return `*${who}* (${ago(last.ts, now)}) ${snippet(last, 30)}`;
  });
}

/** Text given to Claude to pick and rank the items. */
export function candidatesForAI(items, now) {
  return items
    .map((it, n) => {
      const head = `#${n + 1} ${it.chat.isGroup ? `Group "${it.chat.name}" (they @mentioned me)` : it.chat.name} – last ${ago(it.last.ts, now)} ago, ${it.read ? 'I READ it but did not reply' : 'unread'}`;
      const body = it.pending.slice(-5).map((m) => `  ${it.chat.isGroup ? (m.sender || '?') + ': ' : ''}${snippet(m, 300)}`);
      return [head, ...body].join('\n');
    })
    .join('\n\n');
}
