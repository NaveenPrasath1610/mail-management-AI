import type {
  AcceptanceBucket,
  CalendarEvent,
  CalendarInfo,
  DailyEmailMetric,
  EmailMessage,
  EmailThread,
  FollowUpItem,
  FreeSlot,
  SpeedBucket,
  WorkspaceAnalytics,
} from '../types';

function daysFromNow(days: number, hour = 9, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEMO_USER_EMAIL = 'alex.mercer@workspace-demo.example';
export const DEMO_USER_NAME = 'Alex Mercer (Demo)';

export function createDemoWorkspaceState(): {
  emails: EmailMessage[];
  threads: Record<string, EmailThread>;
  calendars: CalendarInfo[];
  events: CalendarEvent[];
  followUps: FollowUpItem[];
  analytics: WorkspaceAnalytics;
} {
  const now = new Date();

  const msg1Time = Date.now() - 42 * 60 * 1000;
  const msg2Time = Date.now() - 2.5 * 60 * 60 * 1000;
  const msg3Time = Date.now() - 5 * 60 * 60 * 1000;
  const msg4Time = Date.now() - 19 * 60 * 60 * 1000;
  const msg5Time = Date.now() - 26 * 60 * 60 * 1000;
  const msg6Time = Date.now() - 38 * 60 * 60 * 1000;
  const msg7Time = Date.now() - 52 * 60 * 60 * 1000;

  const emails: EmailMessage[] = [
    {
      id: 'demo_msg_1',
      threadId: 'demo_thread_1',
      subject: 'Q4 Architecture Review — Thursday afternoon availability?',
      from: 'Maya Lin <maya.lin@northstarlabs.io>',
      fromName: 'Maya Lin',
      fromEmail: 'maya.lin@northstarlabs.io',
      to: DEMO_USER_EMAIL,
      date: new Date(msg1Time).toISOString(),
      timestamp: msg1Time,
      snippet:
        'Hi Alex, could we lock in a 45-minute architecture review this Thursday afternoon to finalize the API rollout before Friday?',
      bodyText:
        'Hi Alex,\n\nWe wrapped up the load benchmarks for the ingestion pipeline this morning. Could we lock in a 45-minute architecture review this Thursday afternoon to finalize the Q4 API rollout before Friday’s freeze?\n\nLet me know which window works best on your calendar and I will loop in Sam from Infrastructure.\n\nBest,\nMaya',
      isUnread: true,
      labelIds: ['INBOX', 'UNREAD'],
      messageIdHeader: '<demo-1@northstarlabs.io>',
    },
    {
      id: 'demo_msg_2',
      threadId: 'demo_thread_2',
      subject: 'URGENT: Board Deck Metrics & Final Sign-off',
      from: 'David Park <david.park@meridianvc.com>',
      fromName: 'David Park',
      fromEmail: 'david.park@meridianvc.com',
      to: DEMO_USER_EMAIL,
      date: new Date(msg2Time).toISOString(),
      timestamp: msg2Time,
      snippet:
        'Need your confirmation on slide 11 (net retention and Q4 pipeline forecast) by tomorrow at 4:00 PM so we can lock the board packet.',
      bodyText:
        'Hey Alex,\n\nThe board packet goes out to directors tomorrow evening. Could you review slide 11 (net dollar retention and Q4 pipeline forecast) and confirm the revised ARR figures by tomorrow at 4:00 PM?\n\nIf anything looks off, reply with the updated numbers and I will update the deck right away.\n\nThanks,\nDavid',
      isUnread: true,
      labelIds: ['INBOX', 'UNREAD'],
      messageIdHeader: '<demo-2@meridianvc.com>',
    },
    {
      id: 'demo_msg_3',
      threadId: 'demo_thread_3',
      subject: 'Re: Brand Refresh Deliverables & Invoice #408',
      from: 'Elena Rostova <elena@studioforma.design>',
      fromName: 'Elena Rostova',
      fromEmail: 'elena@studioforma.design',
      to: DEMO_USER_EMAIL,
      date: new Date(msg3Time).toISOString(),
      timestamp: msg3Time,
      snippet:
        'Checking in on the revised typography specs we shared last week and whether Finance received Invoice #408.',
      bodyText:
        'Hi Alex,\n\nJust following up on the revised typography and design system specs we uploaded last Tuesday. Have you had a chance to sign off on the dark-slate palette?\n\nAlso wanted to confirm Finance received Invoice #408 for milestone two.\n\nWarmly,\nElena',
      isUnread: true,
      labelIds: ['INBOX', 'UNREAD'],
      messageIdHeader: '<demo-3@studioforma.design>',
    },
    {
      id: 'demo_msg_4',
      threadId: 'demo_thread_4',
      subject: 'Moving tomorrow’s Infrastructure Sync?',
      from: 'Marcus Vance <marcus@cloudscale.dev>',
      fromName: 'Marcus Vance',
      fromEmail: 'marcus@cloudscale.dev',
      to: DEMO_USER_EMAIL,
      date: new Date(msg4Time).toISOString(),
      timestamp: msg4Time,
      snippet:
        'A customer incident review overlapped with our morning slot. Can we push our 30-min Infrastructure Sync to later in the day?',
      bodyText:
        'Hi Alex,\n\nAn unexpected customer incident review just got booked over our morning slot. Would you be open to moving our 30-minute Infrastructure Sync to an open window later in the afternoon?\n\nThanks for the flexibility,\nMarcus',
      isUnread: false,
      labelIds: ['INBOX'],
      messageIdHeader: '<demo-4@cloudscale.dev>',
    },
    {
      id: 'demo_msg_5',
      threadId: 'demo_thread_5',
      subject: 'Acme Health Kickoff Agenda & Security Questionnaire',
      from: 'Priya Nair <priya.nair@acmehealth.com>',
      fromName: 'Priya Nair',
      fromEmail: 'priya.nair@acmehealth.com',
      to: DEMO_USER_EMAIL,
      date: new Date(msg5Time).toISOString(),
      timestamp: msg5Time,
      snippet:
        'Excited to kick off the pilot! Attached is our vendor security checklist and proposed topics for next week’s 30-min kickoff call.',
      bodyText:
        'Hi Alex,\n\nOur team is excited to kick off the enterprise pilot with you next week. Could you share two 30-minute windows early next week for our kickoff call, and let us know when your security lead can return the SOC2 questionnaire?\n\nBest regards,\nPriya Nair',
      isUnread: false,
      labelIds: ['INBOX'],
      messageIdHeader: '<demo-5@acmehealth.com>',
    },
    {
      id: 'demo_msg_6',
      threadId: 'demo_thread_6',
      subject: 'Weekly Product Telemetry Digest — Nov W4',
      from: 'Telemetry Bot <digest@metrics-internal.io>',
      fromName: 'Telemetry Bot',
      fromEmail: 'digest@metrics-internal.io',
      to: DEMO_USER_EMAIL,
      date: new Date(msg6Time).toISOString(),
      timestamp: msg6Time,
      snippet:
        'Weekly summary: Active workspaces +12.4%, API p95 latency 142ms, 0 P1 incidents.',
      bodyText:
        'Weekly Product Telemetry Summary:\n- Weekly Active Workspaces: +12.4% WoW\n- API p95 Latency: 142ms\n- Uptime: 99.98%\nNo action required.',
      isUnread: false,
      labelIds: ['INBOX'],
      messageIdHeader: '<demo-6@metrics-internal.io>',
    },
    {
      id: 'demo_msg_7',
      threadId: 'demo_thread_7',
      subject: 'Receipt for November Cloud Compute Usage',
      from: 'Billing <billing@cloudprovider.example>',
      fromName: 'Cloud Billing',
      fromEmail: 'billing@cloudprovider.example',
      to: DEMO_USER_EMAIL,
      date: new Date(msg7Time).toISOString(),
      timestamp: msg7Time,
      snippet:
        'Your monthly invoice #INV-99214 ($418.20) has been paid automatically.',
      bodyText:
        'Thank you for your payment.\nInvoice #INV-99214 for $418.20 has been settled via corporate card ending in 4412.',
      isUnread: false,
      labelIds: ['INBOX'],
      messageIdHeader: '<demo-7@cloudprovider.example>',
    },
  ];

  const threads: Record<string, EmailThread> = {};
  for (const em of emails) {
    threads[em.threadId] = {
      id: em.threadId,
      subject: em.subject,
      snippet: em.snippet,
      messages: [em],
      lastMessageDate: em.date,
      lastTimestamp: em.timestamp,
      isUnread: em.isUnread,
      participants: [em.fromName, 'Alex Mercer'],
    };
  }

  const calendars: CalendarInfo[] = [
    {
      id: 'primary',
      summary: DEMO_USER_EMAIL,
      primary: true,
      backgroundColor: '#1D4ED8',
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      accessRole: 'owner',
    },
    {
      id: 'team-ops@workspace-demo.example',
      summary: 'Engineering & Leadership',
      primary: false,
      backgroundColor: '#0F172A',
      accessRole: 'reader',
    },
  ];

  const events: CalendarEvent[] = [
    {
      id: 'demo_ev_1',
      calendarId: 'primary',
      summary: 'Executive Standup',
      description: 'Daily 30-min priorities alignment across engineering and product.',
      start: daysFromNow(0, 9, 30).toISOString(),
      end: daysFromNow(0, 10, 0).toISOString(),
      isAllDay: false,
      attendees: [
        { email: DEMO_USER_EMAIL, displayName: 'Alex Mercer', responseStatus: 'accepted', self: true },
        { email: 'maya.lin@northstarlabs.io', displayName: 'Maya Lin', responseStatus: 'accepted' },
      ],
      hangoutLink: 'https://meet.google.com/demo-standup',
      status: 'confirmed',
    },
    {
      id: 'demo_ev_2',
      calendarId: 'primary',
      summary: 'Infrastructure Sync with Marcus',
      description: 'Review Kubernetes autoscaling thresholds and Q4 reliability targets.',
      start: daysFromNow(1, 10, 30).toISOString(),
      end: daysFromNow(1, 11, 0).toISOString(),
      isAllDay: false,
      attendees: [
        { email: DEMO_USER_EMAIL, displayName: 'Alex Mercer', responseStatus: 'accepted', self: true },
        { email: 'marcus@cloudscale.dev', displayName: 'Marcus Vance', responseStatus: 'accepted' },
      ],
      hangoutLink: 'https://meet.google.com/demo-infra',
      status: 'confirmed',
    },
    {
      id: 'demo_ev_3',
      calendarId: 'primary',
      summary: 'Board Packet Prep & Finance Review',
      description: 'Final dry run with David on retention and pipeline slides.',
      start: daysFromNow(1, 14, 0).toISOString(),
      end: daysFromNow(1, 15, 0).toISOString(),
      isAllDay: false,
      attendees: [
        { email: DEMO_USER_EMAIL, displayName: 'Alex Mercer', responseStatus: 'accepted', self: true },
        { email: 'david.park@meridianvc.com', displayName: 'David Park', responseStatus: 'accepted' },
      ],
      hangoutLink: 'https://meet.google.com/demo-board',
      status: 'confirmed',
    },
    {
      id: 'demo_ev_4',
      calendarId: 'primary',
      summary: 'Design System Sign-off',
      description: 'Walk through final brand refresh components with Studio Forma.',
      start: daysFromNow(2, 11, 0).toISOString(),
      end: daysFromNow(2, 12, 0).toISOString(),
      isAllDay: false,
      attendees: [
        { email: DEMO_USER_EMAIL, displayName: 'Alex Mercer', responseStatus: 'accepted', self: true },
        { email: 'elena@studioforma.design', displayName: 'Elena Rostova', responseStatus: 'tentative' },
      ],
      status: 'confirmed',
    },
    {
      id: 'demo_ev_5',
      calendarId: 'primary',
      summary: 'Customer Advisory Briefing',
      description: 'Q4 roadmap preview with enterprise design partners.',
      start: daysFromNow(3, 13, 0).toISOString(),
      end: daysFromNow(3, 14, 0).toISOString(),
      isAllDay: false,
      attendees: [
        { email: DEMO_USER_EMAIL, displayName: 'Alex Mercer', responseStatus: 'accepted', self: true },
        { email: 'priya.nair@acmehealth.com', displayName: 'Priya Nair', responseStatus: 'accepted' },
      ],
      hangoutLink: 'https://meet.google.com/demo-advisory',
      status: 'confirmed',
    },
  ];

  const followUps: FollowUpItem[] = [
    {
      id: 'demo_fu_1',
      title: 'Confirm Invoice #408 payment status with Finance',
      contactName: 'Elena Rostova',
      contactEmail: 'elena@studioforma.design',
      threadId: 'demo_thread_3',
      subject: 'Re: Brand Refresh Deliverables & Invoice #408',
      dueAt: toDayKey(daysFromNow(1)),
      status: 'open',
      notes: 'Verify milestone 2 wire transfer cleared and reply with typography approval.',
      createdAt: daysFromNow(-2, 10, 0).toISOString(),
    },
    {
      id: 'demo_fu_2',
      title: 'Send SOC2 security questionnaire to Acme Health',
      contactName: 'Priya Nair',
      contactEmail: 'priya.nair@acmehealth.com',
      threadId: 'demo_thread_5',
      subject: 'Acme Health Kickoff Agenda & Security Questionnaire',
      dueAt: toDayKey(daysFromNow(2)),
      status: 'open',
      notes: 'Need security lead sign-off before kickoff call next week.',
      createdAt: daysFromNow(-1, 14, 0).toISOString(),
    },
    {
      id: 'demo_fu_3',
      title: 'Share revised SLA terms with Northstar Labs',
      contactName: 'Maya Lin',
      contactEmail: 'maya.lin@northstarlabs.io',
      dueAt: toDayKey(daysFromNow(-1)),
      status: 'completed',
      notes: 'Sent updated 99.95% SLA addendum.',
      createdAt: daysFromNow(-5, 9, 0).toISOString(),
      completedAt: daysFromNow(-4, 15, 30).toISOString(),
    },
    {
      id: 'demo_fu_4',
      title: 'Finalize Q4 hiring headcount budget',
      contactName: 'David Park',
      contactEmail: 'david.park@meridianvc.com',
      dueAt: toDayKey(daysFromNow(-7)),
      status: 'completed',
      notes: 'Approved two senior platform engineering requisitions.',
      createdAt: daysFromNow(-10, 11, 0).toISOString(),
      completedAt: daysFromNow(-9, 14, 0).toISOString(),
    },
    {
      id: 'demo_fu_5',
      title: 'Review cloud compute commitment renewal',
      contactName: 'Marcus Vance',
      contactEmail: 'marcus@cloudscale.dev',
      dueAt: toDayKey(daysFromNow(4)),
      status: 'snoozed',
      notes: 'Waiting on updated reserved instance pricing sheet.',
      createdAt: daysFromNow(-3, 16, 0).toISOString(),
    },
  ];

  // Build deterministic 30-day analytics anchored to today
  const dailyEmails: DailyEmailMetric[] = [];
  const dailyReplySpeed: SpeedBucket[] = [];
  let totalReceived = 0;
  let totalSent = 0;
  let totalUnread = 3;
  let resolvedThreadsCount = 0;
  let replyHoursSum = 0;

  for (let i = 29; i >= 0; i--) {
    const d = daysFromNow(-i, 12, 0);
    const key = toDayKey(d);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const dow = d.getDay();
    const isWeekend = dow === 0 || dow === 6;

    const seed = (30 - i) * 7 + dow;
    const received = isWeekend ? 4 + (seed % 5) : 14 + (seed % 11);
    const sent = isWeekend ? 2 + (seed % 3) : 8 + (seed % 8);
    const unread = i === 0 ? 3 : i < 3 ? 1 : 0;

    totalReceived += received;
    totalSent += sent;

    dailyEmails.push({ date: key, label, received, sent, unread });

    const completedCount = isWeekend ? 1 + (seed % 2) : 3 + (seed % 5);
    const avgHours = Number((1.4 + ((seed % 9) * 0.45)).toFixed(1));
    resolvedThreadsCount += completedCount;
    replyHoursSum += avgHours * completedCount;

    dailyReplySpeed.push({
      date: key,
      label,
      completedCount,
      avgHours,
    });
  }

  const acceptanceTrend: AcceptanceBucket[] = [];
  const bucketCounts = [
    { accepted: 11, tentative: 1, declined: 1, needsAction: 0 },
    { accepted: 14, tentative: 2, declined: 1, needsAction: 0 },
    { accepted: 12, tentative: 1, declined: 0, needsAction: 1 },
    { accepted: 15, tentative: 1, declined: 1, needsAction: 0 },
    { accepted: 13, tentative: 1, declined: 0, needsAction: 1 },
  ];

  let acceptedCount = 0;
  let tentativeCount = 0;
  let declinedCount = 0;
  let pendingCount = 0;

  for (let b = 0; b < 5; b++) {
    const startOffset = -29 + b * 6;
    const endOffset = Math.min(0, startOffset + 5);
    const bStart = daysFromNow(startOffset);
    const bEnd = daysFromNow(endOffset);
    const period = `${bStart.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })} – ${bEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    const c = bucketCounts[b];
    const total = c.accepted + c.tentative + c.declined + c.needsAction;
    acceptedCount += c.accepted;
    tentativeCount += c.tentative;
    declinedCount += c.declined;
    pendingCount += c.needsAction;
    acceptanceTrend.push({
      period,
      ...c,
      total,
      acceptanceRate: Math.round((c.accepted / total) * 100),
    });
  }

  const totalEvents = acceptedCount + tentativeCount + declinedCount + pendingCount;

  const analytics: WorkspaceAnalytics = {
    generatedAt: now.toISOString(),
    days: 30,
    emailSummary: {
      totalReceived,
      totalSent,
      totalUnread,
      dailyAvg: Number(((totalReceived + totalSent) / 30).toFixed(1)),
    },
    dailyEmails,
    meetingSummary: {
      totalEvents,
      acceptedCount,
      tentativeCount,
      declinedCount,
      pendingCount,
      acceptanceRate: Math.round((acceptedCount / totalEvents) * 100),
    },
    acceptanceTrend,
    speedSummary: {
      resolvedThreadsCount,
      avgReplyHours: Number((replyHoursSum / resolvedThreadsCount).toFixed(1)),
    },
    dailyReplySpeed,
  };

  return {
    emails,
    threads,
    calendars,
    events,
    followUps,
    analytics,
  };
}

export function computeDemoFreeSlots(
  events: CalendarEvent[],
  startDateIso: string,
  daysAhead = 7,
  durationMinutes = 30
): FreeSlot[] {
  const slots: FreeSlot[] = [];
  const base = new Date(startDateIso);
  const now = new Date();
  const busy = events
    .filter((ev) => !ev.isAllDay && ev.start && ev.end)
    .map((ev) => ({ start: new Date(ev.start).getTime(), end: new Date(ev.end).getTime() }))
    .sort((a, b) => a.start - b.start);

  for (let d = 0; d < daysAhead; d++) {
    const day = new Date(base);
    day.setDate(base.getDate() + d);
    const dow = day.getDay();
    if (dow === 0 || dow === 6) continue;

    const wStart = new Date(day);
    wStart.setHours(9, 0, 0, 0);
    const wEnd = new Date(day);
    wEnd.setHours(17, 0, 0, 0);

    const thirty = 30 * 60 * 1000;
    let cursor = Math.max(wStart.getTime(), now.getTime() + 15 * 60 * 1000);
    cursor = Math.ceil(cursor / thirty) * thirty;
    const endMs = wEnd.getTime();
    if (cursor >= endMs) continue;

    for (const b of busy) {
      if (b.end <= cursor) continue;
      if (b.start >= endMs) break;
      if (b.start - cursor >= durationMinutes * 60 * 1000) {
        const slotEnd = cursor + durationMinutes * 60 * 1000;
        slots.push({
          start: new Date(cursor).toISOString(),
          end: new Date(slotEnd).toISOString(),
          durationMinutes,
          label: `${new Date(cursor).toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          })} · ${new Date(cursor).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          })} – ${new Date(slotEnd).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          })}`,
        });
      }
      cursor = Math.max(cursor, b.end);
    }

    if (endMs - cursor >= durationMinutes * 60 * 1000) {
      const slotEnd = cursor + durationMinutes * 60 * 1000;
      slots.push({
        start: new Date(cursor).toISOString(),
        end: new Date(slotEnd).toISOString(),
        durationMinutes,
        label: `${new Date(cursor).toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        })} · ${new Date(cursor).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        })} – ${new Date(slotEnd).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        })}`,
      });
    }

    if (slots.length >= 10) break;
  }

  return slots.slice(0, 10);
}
