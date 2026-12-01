// Pure logic: turns plain chat data into the daily WhatsApp summary text.
// No WhatsApp or network code here, so it can be tested with fake data.
//
// Chat shape:
//   { id, name, isGroup, isMuted, unreadCount,
//     messages: [{ fromMe, body, ts (unix seconds), sender, type, mentionsMe }] }  // oldest -> newest

const HOUR = 3600;

export function ago(ts, now) {
  const s = Math.max(0, now - ts);
  if (s < HOUR) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 24 * HOUR) return `${Math.round(s / HOUR)}h`;
  return `${Math.round(s / (24 * HOUR))}d`;
}

const MEDIA = {
  ptt: '🎤 voice note', audio: '🎵 audio', image: '📷 photo', video: '🎬 video',
  document: '📄 document', sticker: '🙂 sticker', location: '📍 location',
  vcard: '👤 contact', multi_vcard: '👤 contacts', poll_creation: '📊 poll',
};

export function snippet(msg, max = 60) {
  // For media, the body can be raw data rather than a caption, so show just a label.
  let text = MEDIA[msg.type] || (msg.body || '').replace(/\s+/g, ' ').trim();
  if (!text) text = '[message]';
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/**
 * Sort chats into the summary buckets.
 * @param {object[]} chats
 * @param {{ since: number, now: number, waitLookbackDays: number }} opts
 */
export function classify(chats, { since, now, waitLookbackDays, savedOnly = false }) {
  const waitFrom = now - waitLookbackDays * 24 * HOUR;
  const skipped = new Set(); // unsaved / business chats left out of the lists
  const needsYourReply = [];
  const noReplyYet = [];
  const repliedToYou = [];
  const groups = [];
  let received = 0;
  let sent = 0;

  for (const chat of chats) {
    const msgs = chat.messages || [];
    if (!msgs.length) continue;
    const inWindow = msgs.filter((m) => m.ts >= since);
    for (const m of inWindow) (m.fromMe ? sent++ : received++);
    const last = msgs[msgs.length - 1];

    if (chat.isGroup) {
      const incoming = inWindow.filter((m) => !m.fromMe);
      if (!incoming.length) continue;
      const mentions = incoming.filter((m) => m.mentionsMe);
      groups.push({ chat, count: incoming.length, mentions, last });
      continue;
    }

    // 1:1 chats
    if (savedOnly && chat.isSaved === false) {
      if (last.ts >= waitFrom) skipped.add(chat.id);
      continue;
    }
    if (last.ts >= waitFrom) {
      if (last.fromMe) {
        noReplyYet.push({ chat, last });
      } else {
        // all their messages since your last one
        let i = msgs.length - 1;
        while (i >= 0 && !msgs[i].fromMe) i--;
        const pending = msgs.slice(i + 1);
        needsYourReply.push({ chat, last, pendingCount: pending.length, firstPendingTs: pending[0].ts });
      }
    }

    // replied today: one of your messages was followed by a reply from them, inside the window
    let sawMine = false;
    let reply = null;
    for (const m of msgs) {
      if (m.fromMe) sawMine = true;
      else if (sawMine && m.ts >= since) reply = m;
    }
    if (reply) repliedToYou.push({ chat, reply });
  }

  needsYourReply.sort((a, b) => b.last.ts - a.last.ts); // most recent first
  noReplyYet.sort((a, b) => b.last.ts - a.last.ts);
  repliedToYou.sort((a, b) => b.reply.ts - a.reply.ts);
  groups.sort((a, b) => b.mentions.length - a.mentions.length || b.count - a.count);

  return { needsYourReply, noReplyYet, repliedToYou, groups, received, sent, skippedCount: skipped.size };
}

/** Builds the WhatsApp-formatted message (*bold*, _italic_). */
export function formatReport(buckets, { now, dateLabel, aiSection, maxItems = 15 }) {
  const { needsYourReply, noReplyYet, repliedToYou, groups, received, sent, skippedCount = 0 } = buckets;
  const capped = (list) => list.slice(0, maxItems);
  const more = (list) => (list.length > maxItems ? [`…and ${list.length - maxItems} more`] : []);
  const lines = [];
  lines.push(`📋 *Daily WhatsApp summary – ${dateLabel}*`);
  lines.push(`_${received} received · ${sent} sent_`);

  if (aiSection) {
    lines.push('', '✨ *Highlights & to-dos*', aiSection.trim());
  }

  lines.push('', `⏳ *Waiting for YOUR reply (${needsYourReply.length})*`);
  if (!needsYourReply.length) lines.push('Nobody – you’re all caught up 🎉');
  for (const { chat, last, pendingCount } of capped(needsYourReply)) {
    const extra = pendingCount > 1 ? ` (${pendingCount} msgs)` : '';
    lines.push(`• *${chat.name}* – ${ago(last.ts, now)} ago${extra}: "${snippet(last)}"`);
  }
  lines.push(...more(needsYourReply));

  lines.push('', `📭 *You messaged, no reply yet (${noReplyYet.length})*`);
  if (!noReplyYet.length) lines.push('None');
  for (const { chat, last } of capped(noReplyYet)) {
    lines.push(`• *${chat.name}* – sent ${ago(last.ts, now)} ago: "${snippet(last)}"`);
  }
  lines.push(...more(noReplyYet));

  lines.push('', `✅ *Replied to you today (${repliedToYou.length})*`);
  if (!repliedToYou.length) lines.push('None');
  for (const { chat, reply } of capped(repliedToYou)) {
    lines.push(`• *${chat.name}*: "${snippet(reply)}"`);
  }
  lines.push(...more(repliedToYou));

  if (skippedCount) {
    lines.push('', `_+ ${skippedCount} chats from unsaved or business numbers not listed_`);
  }

  if (groups.length) {
    lines.push('', `👥 *Groups (${groups.length} active)*`);
    for (const { chat, count, mentions } of groups.slice(0, 10)) {
      const at = mentions.length ? ` – *you were @mentioned ${mentions.length}x*` : '';
      lines.push(`• ${chat.name}: ${count} msgs${at}`);
    }
    if (groups.length > 10) lines.push(`…and ${groups.length - 10} more`);
  }

  return lines.join('\n');
}

/** Plain-text transcript of the window, used as input for the AI section. */
export function transcript(chats, since, maxPerChat = 40) {
  const parts = [];
  for (const chat of chats) {
    const msgs = (chat.messages || []).filter((m) => m.ts >= since).slice(-maxPerChat);
    if (!msgs.length) continue;
    const head = `### ${chat.isGroup ? 'Group' : 'Chat'}: ${chat.name}`;
    const body = msgs.map((m) => {
      const who = m.fromMe ? 'Me' : m.sender || chat.name;
      const t = new Date(m.ts * 1000).toTimeString().slice(0, 5);
      return `[${t}] ${who}: ${snippet(m, 500)}`;
    });
    parts.push([head, ...body].join('\n'));
  }
  return parts.join('\n\n');
}
