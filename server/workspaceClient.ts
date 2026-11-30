import type {
  AcceptanceBucket,
  CalendarEvent,
  CalendarInfo,
  DailyEmailMetric,
  EmailMessage,
  EmailThread,
  FreeSlot,
  SpeedBucket,
  WorkspaceAnalytics,
} from '../src/types.ts';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3';

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

interface GmailMessageRaw {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    mimeType?: string;
    headers?: GmailHeader[];
    body?: { data?: string };
    parts?: GmailPart[];
  };
}

function decodeBase64Url(data?: string): string {
  if (!data) return '';
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4;
    const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractBodyText(payload?: GmailMessageRaw['payload']): string {
  if (!payload) return '';

  let plainText = '';
  let htmlText = '';

  const walk = (part: GmailPart) => {
    if (part.mimeType === 'text/plain' && part.body?.data && !plainText) {
      plainText = decodeBase64Url(part.body.data);
    } else if (part.mimeType === 'text/html' && part.body?.data && !htmlText) {
      htmlText = decodeBase64Url(part.body.data);
    }
    if (part.parts) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);

  if (plainText.trim()) {
    return plainText.trim();
  }
  if (htmlText.trim()) {
    return stripHtmlToText(htmlText);
  }
  return '';
}

function parseAddress(raw: string): { name: string; email: string } {
  const match = raw.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || match[2]).trim(),
      email: match[2].trim(),
    };
  }
  const clean = raw.trim();
  return { name: clean, email: clean };
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const found = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return found?.value ?? '';
}

function parseGmailMessage(raw: GmailMessageRaw): EmailMessage {
  const headers = raw.payload?.headers;
  const fromRaw = getHeader(headers, 'From');
  const parsedFrom = parseAddress(fromRaw);
  const subject = getHeader(headers, 'Subject') || '(No subject)';
  const to = getHeader(headers, 'To');
  const date = getHeader(headers, 'Date');
  const messageIdHeader = getHeader(headers, 'Message-ID') || getHeader(headers, 'Message-Id');
  const labelIds = raw.labelIds ?? [];
  const bodyText = extractBodyText(raw.payload) || raw.snippet || '';
  const timestamp = raw.internalDate ? Number(raw.internalDate) : Date.parse(date) || Date.now();

  return {
    id: raw.id,
    threadId: raw.threadId,
    subject,
    from: fromRaw,
    fromName: parsedFrom.name,
    fromEmail: parsedFrom.email,
    to,
    date: date || new Date(timestamp).toISOString(),
    timestamp,
    snippet: raw.snippet ?? '',
    bodyText,
    isUnread: labelIds.includes('UNREAD'),
    labelIds,
    messageIdHeader: messageIdHeader || undefined,
  };
}

async function googleFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    const err = new Error(
      `Google Workspace API error (${res.status}): ${errBody || res.statusText}`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as T;
}

export async function fetchRecentEmails(
  accessToken: string,
  query = 'in:inbox',
  maxResults = 15
): Promise<EmailMessage[]> {
  const params = new URLSearchParams({
    maxResults: String(Math.min(maxResults, 25)),
    q: query,
  });

  const listData = await googleFetch<{ messages?: { id: string; threadId: string }[] }>(
    `${GMAIL_BASE}/messages?${params.toString()}`,
    accessToken
  );

  const ids = listData.messages ?? [];
  if (ids.length === 0) return [];

  const detailed = await Promise.all(
    ids.map((item) =>
      googleFetch<GmailMessageRaw>(`${GMAIL_BASE}/messages/${item.id}?format=full`, accessToken)
    )
  );

  return detailed.map(parseGmailMessage).sort((a, b) => b.timestamp - a.timestamp);
}

export async function fetchEmailThread(
  accessToken: string,
  threadId: string
): Promise<EmailThread> {
  const data = await googleFetch<{ id: string; messages?: GmailMessageRaw[] }>(
    `${GMAIL_BASE}/threads/${threadId}?format=full`,
    accessToken
  );

  const messages = (data.messages ?? [])
    .map(parseGmailMessage)
    .sort((a, b) => a.timestamp - b.timestamp);

  const last = messages[messages.length - 1];
  const participants = Array.from(
    new Set(messages.map((m) => m.fromName || m.fromEmail).filter(Boolean))
  );

  return {
    id: data.id,
    subject: messages[0]?.subject ?? '(No subject)',
    snippet: last?.snippet ?? '',
    messages,
    lastMessageDate: last?.date ?? new Date().toISOString(),
    lastTimestamp: last?.timestamp ?? Date.now(),
    isUnread: messages.some((m) => m.isUnread),
    participants,
  };
}

export async function fetchCalendars(accessToken: string): Promise<CalendarInfo[]> {
  const data = await googleFetch<{ items?: CalendarInfo[] }>(
    `${CALENDAR_BASE}/users/me/calendarList`,
    accessToken
  );
  return data.items ?? [];
}

interface RawCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: {
    email: string;
    displayName?: string;
    responseStatus?: string;
    self?: boolean;
  }[];
  hangoutLink?: string;
  htmlLink?: string;
  status?: string;
}

export async function fetchCalendarEvents(
  accessToken: string,
  timeMinIso: string,
  timeMaxIso: string,
  calendarId = 'primary'
): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '100',
  });

  const data = await googleFetch<{ items?: RawCalendarEvent[] }>(
    `${CALENDAR_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
    accessToken
  );

  return (data.items ?? [])
    .filter((ev) => ev.status !== 'cancelled')
    .map((ev) => {
      const start = ev.start?.dateTime ?? ev.start?.date ?? '';
      const end = ev.end?.dateTime ?? ev.end?.date ?? '';
      const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
      return {
        id: ev.id,
        calendarId,
        summary: ev.summary ?? '(Untitled event)',
        description: ev.description,
        location: ev.location,
        start,
        end,
        isAllDay,
        attendees: ev.attendees ?? [],
        hangoutLink: ev.hangoutLink,
        htmlLink: ev.htmlLink,
        status: ev.status,
      };
    });
}

export function computeFreeSlots(
  events: CalendarEvent[],
  startDateIso: string,
  daysAhead = 5,
  durationMinutes = 30,
  workStartHour = 9,
  workEndHour = 17
): FreeSlot[] {
  const slots: FreeSlot[] = [];
  const baseDate = new Date(startDateIso);
  const now = new Date();

  const busyRanges = events
    .filter((ev) => !ev.isAllDay && ev.start && ev.end)
    .map((ev) => ({
      start: new Date(ev.start).getTime(),
      end: new Date(ev.end).getTime(),
    }))
    .sort((a, b) => a.start - b.start);

  for (let d = 0; d < daysAhead; d++) {
    const day = new Date(baseDate);
    day.setDate(baseDate.getDate() + d);
    const dayOfWeek = day.getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue; // skip weekends by default

    const windowStart = new Date(day);
    windowStart.setHours(workStartHour, 0, 0, 0);
    const windowEnd = new Date(day);
    windowEnd.setHours(workEndHour, 0, 0, 0);

    let cursor = Math.max(windowStart.getTime(), now.getTime() + 15 * 60 * 1000);
    // Align cursor up to next 30-min boundary
    const thirtyMin = 30 * 60 * 1000;
    cursor = Math.ceil(cursor / thirtyMin) * thirtyMin;

    const dayEnd = windowEnd.getTime();
    if (cursor >= dayEnd) continue;

    for (const busy of busyRanges) {
      if (busy.end <= cursor) continue;
      if (busy.start >= dayEnd) break;

      if (busy.start - cursor >= durationMinutes * 60 * 1000) {
        const slotEnd = Math.min(busy.start, cursor + durationMinutes * 60 * 1000);
        slots.push({
          start: new Date(cursor).toISOString(),
          end: new Date(slotEnd).toISOString(),
          durationMinutes,
          label: formatSlotLabel(cursor, slotEnd),
        });
      }
      cursor = Math.max(cursor, busy.end);
    }

    if (dayEnd - cursor >= durationMinutes * 60 * 1000) {
      const slotEnd = Math.min(dayEnd, cursor + durationMinutes * 60 * 1000);
      slots.push({
        start: new Date(cursor).toISOString(),
        end: new Date(slotEnd).toISOString(),
        durationMinutes,
        label: formatSlotLabel(cursor, slotEnd),
      });
    }

    if (slots.length >= 10) break;
  }

  return slots.slice(0, 10);
}

function formatSlotLabel(startMs: number, endMs: number): string {
  const s = new Date(startMs);
  const e = new Date(endMs);
  const dayStr = s.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const startStr = s.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const endStr = e.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${dayStr} · ${startStr} – ${endStr}`;
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function fetchWorkspaceAnalytics(
  accessToken: string,
  userEmail: string,
  days = 30
): Promise<WorkspaceAnalytics> {
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(now.getDate() - (days - 1));
  startDate.setHours(0, 0, 0, 0);

  const afterEpoch = Math.floor(startDate.getTime() / 1000);
  const gmailParams = new URLSearchParams({
    maxResults: '100',
    q: `after:${afterEpoch}`,
  });

  const calParams = new URLSearchParams({
    timeMin: startDate.toISOString(),
    timeMax: now.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  });

  const [gmailList, calData] = await Promise.all([
    googleFetch<{ messages?: { id: string; threadId: string }[] }>(
      `${GMAIL_BASE}/messages?${gmailParams.toString()}`,
      accessToken
    ),
    googleFetch<{ items?: RawCalendarEvent[] }>(
      `${CALENDAR_BASE}/calendars/primary/events?${calParams.toString()}`,
      accessToken
    ),
  ]);

  const msgIds = gmailList.messages ?? [];
  const rawMessages: GmailMessageRaw[] = [];
  // Fetch metadata in batches of 20 to avoid burst throttling
  for (let i = 0; i < msgIds.length; i += 20) {
    const batch = msgIds.slice(i, i + 20);
    const results = await Promise.all(
      batch.map((m) =>
        googleFetch<GmailMessageRaw>(
          `${GMAIL_BASE}/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Date`,
          accessToken
        ).catch(() => null)
      )
    );
    for (const r of results) {
      if (r) rawMessages.push(r);
    }
  }

  // Initialize 30-day buckets
  const dayMap = new Map<string, DailyEmailMetric>();
  const speedMap = new Map<string, { totalHours: number; count: number; label: string }>();

  for (let i = 0; i < days; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const key = toDayKey(d);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dayMap.set(key, {
      date: key,
      label,
      received: 0,
      sent: 0,
      unread: 0,
    });
    speedMap.set(key, { totalHours: 0, count: 0, label });
  }

  let totalReceived = 0;
  let totalSent = 0;
  let totalUnread = 0;

  const threadMessages = new Map<
    string,
    Array<{ ts: number; isSent: boolean; dayKey: string }>
  >();

  for (const msg of rawMessages) {
    const ts = msg.internalDate ? Number(msg.internalDate) : Date.now();
    const key = toDayKey(new Date(ts));
    const labels = msg.labelIds ?? [];
    const isSent = labels.includes('SENT');
    const isUnread = labels.includes('UNREAD');

    const bucket = dayMap.get(key);
    if (bucket) {
      if (isSent) {
        bucket.sent += 1;
        totalSent += 1;
      } else {
        bucket.received += 1;
        totalReceived += 1;
        if (isUnread) {
          bucket.unread += 1;
          totalUnread += 1;
        }
      }
    }

    const tArr = threadMessages.get(msg.threadId) ?? [];
    tArr.push({ ts, isSent, dayKey: key });
    threadMessages.set(msg.threadId, tArr);
  }

  // Compute reply resolution speed from threads with incoming -> sent reply
  let resolvedThreadsCount = 0;
  let totalReplyHoursSum = 0;

  for (const msgs of threadMessages.values()) {
    msgs.sort((a, b) => a.ts - b.ts);
    const firstIncoming = msgs.find((m) => !m.isSent);
    if (!firstIncoming) continue;
    const reply = msgs.find((m) => m.isSent && m.ts > firstIncoming.ts);
    if (!reply) continue;

    const hours = Math.max(0.1, (reply.ts - firstIncoming.ts) / (1000 * 60 * 60));
    resolvedThreadsCount += 1;
    totalReplyHoursSum += hours;

    const sp = speedMap.get(reply.dayKey);
    if (sp) {
      sp.totalHours += hours;
      sp.count += 1;
    }
  }

  const dailyEmails = Array.from(dayMap.values());
  const dailyReplySpeed: SpeedBucket[] = Array.from(speedMap.entries()).map(([date, v]) => ({
    date,
    label: v.label,
    completedCount: v.count,
    avgHours: v.count > 0 ? Number((v.totalHours / v.count).toFixed(1)) : 0,
  }));

  // Calendar acceptance rate over 30 days (grouped into 5 six-day windows)
  const rawEvents = (calData.items ?? []).filter((ev) => ev.status !== 'cancelled');
  const normalizedUser = userEmail.toLowerCase();

  let acceptedCount = 0;
  let tentativeCount = 0;
  let declinedCount = 0;
  let pendingCount = 0;

  const bucketSize = 6;
  const numBuckets = Math.ceil(days / bucketSize);
  const buckets: AcceptanceBucket[] = [];

  for (let b = 0; b < numBuckets; b++) {
    const bStart = new Date(startDate);
    bStart.setDate(startDate.getDate() + b * bucketSize);
    const bEnd = new Date(bStart);
    bEnd.setDate(bStart.getDate() + bucketSize - 1);
    if (bEnd > now) bEnd.setTime(now.getTime());
    const period = `${bStart.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })} – ${bEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    buckets.push({
      period,
      accepted: 0,
      tentative: 0,
      declined: 0,
      needsAction: 0,
      total: 0,
      acceptanceRate: 0,
    });
  }

  for (const ev of rawEvents) {
    const startIso = ev.start?.dateTime ?? ev.start?.date;
    if (!startIso) continue;
    const evMs = new Date(startIso).getTime();
    const diffDays = Math.floor((evMs - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const bucketIdx = Math.min(numBuckets - 1, Math.max(0, Math.floor(diffDays / bucketSize)));
    const bucket = buckets[bucketIdx];

    const attendees = ev.attendees ?? [];
    const selfAttendee = attendees.find(
      (a) => a.self || (normalizedUser && a.email.toLowerCase() === normalizedUser)
    );
    const status = selfAttendee?.responseStatus ?? 'accepted';

    bucket.total += 1;
    if (status === 'accepted') {
      acceptedCount += 1;
      bucket.accepted += 1;
    } else if (status === 'tentative') {
      tentativeCount += 1;
      bucket.tentative += 1;
    } else if (status === 'declined') {
      declinedCount += 1;
      bucket.declined += 1;
    } else {
      pendingCount += 1;
      bucket.needsAction += 1;
    }
  }

  for (const b of buckets) {
    b.acceptanceRate = b.total > 0 ? Math.round((b.accepted / b.total) * 100) : 0;
  }

  const totalEvents = rawEvents.length;
  const acceptanceRate =
    totalEvents > 0 ? Math.round((acceptedCount / totalEvents) * 100) : 0;

  return {
    generatedAt: now.toISOString(),
    days,
    emailSummary: {
      totalReceived,
      totalSent,
      totalUnread,
      dailyAvg: Number(((totalReceived + totalSent) / days).toFixed(1)),
    },
    dailyEmails,
    meetingSummary: {
      totalEvents,
      acceptedCount,
      tentativeCount,
      declinedCount,
      pendingCount,
      acceptanceRate,
    },
    acceptanceTrend: buckets,
    speedSummary: {
      resolvedThreadsCount,
      avgReplyHours:
        resolvedThreadsCount > 0
          ? Number((totalReplyHoursSum / resolvedThreadsCount).toFixed(1))
          : 0,
    },
    dailyReplySpeed,
  };
}

