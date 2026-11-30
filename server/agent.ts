import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import crypto from 'node:crypto';
import type {
  AgentProposal,
  AgentRunResult,
  AgentStepLog,
  CalendarEvent,
  EmailMessage,
  EmailThread,
  FollowUpItem,
  TriagedEmailItem,
} from '../src/types.ts';
import {
  computeFreeSlots,
  fetchCalendarEvents,
  fetchEmailThread,
  fetchRecentEmails,
} from './workspaceClient.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

export async function triageInbox(params: {
  emails: EmailMessage[];
  events: CalendarEvent[];
  userEmail: string;
  timeZone: string;
  nowIso: string;
}): Promise<{ items: TriagedEmailItem[]; proposals: AgentProposal[]; summary: string }> {
  const { emails, events, userEmail, timeZone, nowIso } = params;
  if (emails.length === 0) {
    return { items: [], proposals: [], summary: 'Your inbox has no recent messages to triage.' };
  }

  const ai = getAiClient();

  const compactEmails = emails.slice(0, 15).map((e) => ({
    messageId: e.id,
    threadId: e.threadId,
    subject: e.subject,
    fromName: e.fromName,
    fromEmail: e.fromEmail,
    date: e.date,
    isUnread: e.isUnread,
    snippet: e.snippet,
    bodyExcerpt: e.bodyText.slice(0, 900),
  }));

  const compactEvents = events.slice(0, 35).map((ev) => ({
    id: ev.id,
    summary: ev.summary,
    start: ev.start,
    end: ev.end,
    isAllDay: ev.isAllDay,
  }));

  const freeSlots = computeFreeSlots(events, nowIso, 5, 30);

  const prompt = `Current local time: ${nowIso} (${timeZone})
User email: ${userEmail}

Recent Inbox Messages:
${JSON.stringify(compactEmails, null, 2)}

Upcoming Calendar Events:
${JSON.stringify(compactEvents, null, 2)}

Suggested Open 30-min Slots:
${JSON.stringify(freeSlots, null, 2)}

Analyze every email above. Identify tasks requiring attention, classify priority accurately, detect any scheduling or meeting requests, and generate concise executive summary + concrete action proposals for the top actionable items (up to 5 proposals). Do not invent facts or attendees not present in the emails.`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'You are Cadence, an autonomous executive inbox and calendar assistant. Triage incoming emails with crisp, practical precision. Flag Urgent only for genuine deadlines, escalations, or time-sensitive meetings. Flag Action Needed for emails requiring a reply, decision, or scheduling. Flag Follow-Up for awaiting-response threads or soft commitments. Flag FYI for newsletters, receipts, or automated notices. For any meeting request, match against open calendar slots when proposing times.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: '2-sentence executive overview of inbox priorities and schedule fit.',
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                messageId: { type: Type.STRING },
                threadId: { type: Type.STRING },
                subject: { type: Type.STRING },
                senderName: { type: Type.STRING },
                senderEmail: { type: Type.STRING },
                receivedAt: { type: Type.STRING },
                priority: {
                  type: Type.STRING,
                  description: 'One of: Urgent, Action Needed, Follow-Up, FYI',
                },
                category: {
                  type: Type.STRING,
                  description:
                    'Short label such as Meeting Request, Decision Needed, Question, Follow-Up, Update',
                },
                taskTitle: {
                  type: Type.STRING,
                  description: 'Concise verb-first task title under 10 words.',
                },
                reason: {
                  type: Type.STRING,
                  description: 'One sentence explaining why attention is or is not needed.',
                },
                dueDate: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'ISO date or short date string if mentioned, else null.',
                },
                suggestedAction: {
                  type: Type.STRING,
                  description: 'One of: Reply, Schedule Meeting, Set Follow-Up, Archive',
                },
                schedulingRequested: { type: Type.BOOLEAN },
                schedulingTopic: { type: Type.STRING },
                schedulingDurationMinutes: { type: Type.INTEGER },
                schedulingProposedTimesText: { type: Type.STRING },
              },
              required: [
                'messageId',
                'threadId',
                'subject',
                'senderName',
                'senderEmail',
                'priority',
                'category',
                'taskTitle',
                'reason',
                'suggestedAction',
                'schedulingRequested',
              ],
            },
          },
          proposedReplies: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                threadId: { type: Type.STRING },
                to: { type: Type.STRING },
                subject: { type: Type.STRING },
                body: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['threadId', 'to', 'subject', 'body', 'rationale'],
            },
          },
          proposedMeetings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                startIso: { type: Type.STRING },
                endIso: { type: Type.STRING },
                attendees: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                description: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['summary', 'startIso', 'endIso', 'attendees', 'description', 'rationale'],
            },
          },
        },
        required: ['summary', 'items'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    summary?: string;
    items?: Array<{
      messageId: string;
      threadId: string;
      subject: string;
      senderName: string;
      senderEmail: string;
      receivedAt?: string;
      priority: string;
      category: string;
      taskTitle: string;
      reason: string;
      dueDate?: string | null;
      suggestedAction: string;
      schedulingRequested?: boolean;
      schedulingTopic?: string;
      schedulingDurationMinutes?: number;
      schedulingProposedTimesText?: string;
    }>;
    proposedReplies?: Array<{
      threadId: string;
      to: string;
      subject: string;
      body: string;
      rationale: string;
    }>;
    proposedMeetings?: Array<{
      summary: string;
      startIso: string;
      endIso: string;
      attendees: string[];
      description: string;
      rationale: string;
    }>;
  };

  const emailById = new Map(emails.map((e) => [e.id, e]));

  const items: TriagedEmailItem[] = (parsed.items ?? []).map((item) => {
    const orig = emailById.get(item.messageId);
    const priority = (
      ['Urgent', 'Action Needed', 'Follow-Up', 'FYI'].includes(item.priority)
        ? item.priority
        : 'Action Needed'
    ) as TriagedEmailItem['priority'];

    const suggestedAction = (
      ['Reply', 'Schedule Meeting', 'Set Follow-Up', 'Archive'].includes(item.suggestedAction)
        ? item.suggestedAction
        : 'Reply'
    ) as TriagedEmailItem['suggestedAction'];

    return {
      messageId: item.messageId,
      threadId: item.threadId,
      subject: item.subject || orig?.subject || '(No subject)',
      senderName: item.senderName || orig?.fromName || '',
      senderEmail: item.senderEmail || orig?.fromEmail || '',
      receivedAt: item.receivedAt || orig?.date || '',
      priority,
      category: item.category || 'Message',
      taskTitle: item.taskTitle,
      reason: item.reason,
      dueDate: item.dueDate ?? null,
      suggestedAction,
      schedulingIntent: item.schedulingRequested
        ? {
            requested: true,
            topic: item.schedulingTopic || item.subject,
            durationMinutes: item.schedulingDurationMinutes || 30,
            proposedTimesText: item.schedulingProposedTimesText || '',
            attendeeEmails: orig?.fromEmail ? [orig.fromEmail] : [],
          }
        : null,
    };
  });

  const proposals: AgentProposal[] = [];
  const createdAt = new Date().toISOString();

  for (const r of parsed.proposedReplies ?? []) {
    const orig = emails.find((e) => e.threadId === r.threadId);
    proposals.push({
      id: makeId('prop'),
      type: 'send_reply',
      title: `Reply to ${orig?.fromName || r.to}`,
      rationale: r.rationale,
      status: 'pending',
      createdAt,
      payload: {
        to: r.to,
        subject: r.subject.startsWith('Re:') ? r.subject : `Re: ${r.subject}`,
        body: r.body,
        threadId: r.threadId,
        inReplyTo: orig?.messageIdHeader,
      },
    });
  }

  for (const m of parsed.proposedMeetings ?? []) {
    proposals.push({
      id: makeId('prop'),
      type: 'schedule_meeting',
      title: `Schedule: ${m.summary}`,
      rationale: m.rationale,
      status: 'pending',
      createdAt,
      payload: {
        summary: m.summary,
        startIso: m.startIso,
        endIso: m.endIso,
        attendees: m.attendees,
        description: m.description,
        calendarId: 'primary',
        createMeetLink: true,
      },
    });
  }

  return {
    items,
    proposals,
    summary: parsed.summary || `Triaged ${items.length} incoming messages.`,
  };
}

export async function draftReplyForEmail(params: {
  email: EmailMessage;
  events: CalendarEvent[];
  instruction: string;
  userEmail: string;
  timeZone: string;
  nowIso: string;
}): Promise<{ subject: string; body: string }> {
  const ai = getAiClient();
  const freeSlots = computeFreeSlots(params.events, params.nowIso, 5, 30);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Current local time: ${params.nowIso} (${params.timeZone})
User email: ${params.userEmail}

Incoming email to reply to:
From: ${params.email.fromName} <${params.email.fromEmail}>
Subject: ${params.email.subject}
Date: ${params.email.date}
Body:
${params.email.bodyText.slice(0, 2500)}

Open 30-min calendar slots for the next few days:
${freeSlots.map((s) => `- ${s.label}`).join('\n') || 'No daytime slots free in the next 5 business days.'}

User instruction: ${params.instruction || 'Write a clear, warm, concise reply addressing all questions and proposing open calendar times if scheduling is mentioned.'}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Draft an executive-ready email reply. Be concise, natural, and direct. Include exact available times only when relevant to the email or user instruction. Return JSON with subject and body.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          body: { type: Type.STRING },
        },
        required: ['subject', 'body'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    subject?: string;
    body?: string;
  };
  return {
    subject:
      parsed.subject ||
      (params.email.subject.startsWith('Re:')
        ? params.email.subject
        : `Re: ${params.email.subject}`),
    body: parsed.body || '',
  };
}

export async function draftFollowUpNudge(params: {
  followUp: FollowUpItem;
  userEmail: string;
  nowIso: string;
}): Promise<{ subject: string; body: string }> {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Current time: ${params.nowIso}
User email: ${params.userEmail}
Follow-up task: ${params.followUp.title}
Contact: ${params.followUp.contactName} <${params.followUp.contactEmail}>
Original subject: ${params.followUp.subject || params.followUp.title}
Notes: ${params.followUp.notes}
Due date: ${params.followUp.dueAt}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Write a brief, polite, professional follow-up email nudge. Return JSON with subject and body.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          body: { type: Type.STRING },
        },
        required: ['subject', 'body'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    subject?: string;
    body?: string;
  };
  const baseSubject = params.followUp.subject || params.followUp.title;
  return {
    subject: parsed.subject || (baseSubject.startsWith('Re:') ? baseSubject : `Re: ${baseSubject}`),
    body: parsed.body || '',
  };
}

const agentTools: FunctionDeclaration[] = [
  {
    name: 'list_inbox_emails',
    description:
      'Read incoming emails from the user Gmail inbox. Use query like "in:inbox" or "is:unread in:inbox" or a sender/keyword search.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Gmail search query, e.g. "in:inbox" or "is:unread" or "from:alex".',
        },
        maxResults: {
          type: Type.INTEGER,
          description: 'Maximum emails to retrieve (1 to 20).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_email_thread',
    description: 'Fetch the full conversation thread and headers for a given Gmail threadId.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        threadId: { type: Type.STRING },
      },
      required: ['threadId'],
    },
  },
  {
    name: 'list_calendar_events',
    description: 'List upcoming events on the user primary Google Calendar for a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        startIso: {
          type: Type.STRING,
          description: 'ISO 8601 start timestamp (e.g. 2026-11-29T00:00:00-08:00).',
        },
        endIso: {
          type: Type.STRING,
          description: 'ISO 8601 end timestamp.',
        },
      },
      required: ['startIso', 'endIso'],
    },
  },
  {
    name: 'find_free_slots',
    description:
      'Analyze the user Google Calendar and return conflict-free meeting windows during business hours.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        startDateIso: {
          type: Type.STRING,
          description: 'ISO timestamp for the first day to inspect.',
        },
        daysAhead: {
          type: Type.INTEGER,
          description: 'How many days ahead to scan (1 to 14).',
        },
        durationMinutes: {
          type: Type.INTEGER,
          description: 'Meeting duration in minutes (e.g. 30, 45, 60).',
        },
      },
      required: ['startDateIso', 'durationMinutes'],
    },
  },
  {
    name: 'propose_send_reply',
    description:
      'Prepare an email reply or new email for explicit user confirmation before sending. Never send silently.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: { type: Type.STRING, description: 'Recipient email address.' },
        subject: { type: Type.STRING },
        body: { type: Type.STRING, description: 'Complete ready-to-send email body.' },
        threadId: { type: Type.STRING, description: 'Optional Gmail threadId for threading.' },
        inReplyTo: { type: Type.STRING, description: 'Optional Message-ID header.' },
        rationale: { type: Type.STRING, description: 'Why this reply is recommended.' },
      },
      required: ['to', 'subject', 'body', 'rationale'],
    },
  },
  {
    name: 'propose_schedule_meeting',
    description:
      'Prepare a Google Calendar event creation for explicit user confirmation. Always verify availability with list_calendar_events or find_free_slots first.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING, description: 'Meeting title.' },
        startIso: { type: Type.STRING, description: 'ISO 8601 start date-time with timezone offset.' },
        endIso: { type: Type.STRING, description: 'ISO 8601 end date-time with timezone offset.' },
        attendees: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of attendee email addresses.',
        },
        description: { type: Type.STRING, description: 'Agenda or context.' },
        location: { type: Type.STRING },
        rationale: { type: Type.STRING, description: 'Why this slot and meeting are proposed.' },
      },
      required: ['summary', 'startIso', 'endIso', 'attendees', 'description', 'rationale'],
    },
  },
  {
    name: 'propose_update_meeting',
    description:
      'Prepare a Google Calendar event reschedule or update for explicit user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING },
        summary: { type: Type.STRING },
        startIso: { type: Type.STRING },
        endIso: { type: Type.STRING },
        description: { type: Type.STRING },
        rationale: { type: Type.STRING },
      },
      required: ['eventId', 'rationale'],
    },
  },
  {
    name: 'propose_follow_up',
    description: 'Prepare a tracked follow-up reminder or awaiting-reply item for user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        contactName: { type: Type.STRING },
        contactEmail: { type: Type.STRING },
        threadId: { type: Type.STRING },
        subject: { type: Type.STRING },
        dueAt: { type: Type.STRING, description: 'ISO date or YYYY-MM-DD.' },
        notes: { type: Type.STRING },
        draftNudge: { type: Type.STRING },
        rationale: { type: Type.STRING },
      },
      required: ['title', 'contactName', 'contactEmail', 'dueAt', 'notes', 'rationale'],
    },
  },
  {
    name: 'propose_archive_or_mark_read',
    description: 'Prepare marking a message as read or archiving it from the inbox after confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        messageId: { type: Type.STRING },
        threadId: { type: Type.STRING },
        subject: { type: Type.STRING },
        archive: { type: Type.BOOLEAN },
        rationale: { type: Type.STRING },
      },
      required: ['messageId', 'threadId', 'subject', 'archive', 'rationale'],
    },
  },
];

export interface DemoAgentContext {
  emails: EmailMessage[];
  threads: Record<string, EmailThread>;
  events: CalendarEvent[];
}

export async function runAutonomousAgent(params: {
  prompt: string;
  accessToken: string;
  userEmail: string;
  timeZone: string;
  nowIso: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  demoContext?: DemoAgentContext;
}): Promise<AgentRunResult> {
  const ai = getAiClient();
  const steps: AgentStepLog[] = [];
  const proposals: AgentProposal[] = [];

  const contents: Content[] = [];
  if (params.history && params.history.length > 0) {
    for (const msg of params.history.slice(-6)) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.text }],
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: params.prompt }],
  });

  const systemInstruction = `You are Cadence, an autonomous Inbox & Calendar executive agent operating on behalf of ${params.userEmail}.
Current local time: ${params.nowIso} (${params.timeZone}).

Your workflow:
1. Always inspect real Gmail messages and/or Google Calendar events using the read tools (list_inbox_emails, get_email_thread, list_calendar_events, find_free_slots) before answering or proposing actions.
2. When the user asks to reply, schedule a meeting, reschedule, archive, or create a follow-up, ALWAYS verify calendar availability first so you never double-book, and then invoke the appropriate propose_* tool(s) so the user can review and confirm before execution.
3. Keep your final response crisp, executive, and grounded strictly in the tool outputs you observed. Clearly distinguish between what you found and what proposals are ready for the user's approval.`;

  let finalReply = '';

  for (let turn = 0; turn < 6; turn++) {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        systemInstruction,
        tools: [{ functionDeclarations: agentTools }],
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    const calls = response.functionCalls;

    if (!calls || calls.length === 0) {
      finalReply = response.text?.trim() || 'Completed inspection.';
      break;
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const responseParts: NonNullable<Content['parts']> = [];

    for (const call of calls) {
      const name = call.name ?? '';
      const args = (call.args ?? {}) as Record<string, unknown>;
      let toolResult: Record<string, unknown>;

      try {
        if (name === 'list_inbox_emails') {
          const query = String(args.query || 'in:inbox');
          const maxResults = Number(args.maxResults || 12);
          let emails: EmailMessage[];
          if (params.demoContext) {
            const qLower = query.toLowerCase();
            emails = params.demoContext.emails.filter((e) => {
              if (qLower.includes('is:unread') && !e.isUnread) return false;
              const cleaned = qLower
                .replace(/in:inbox/g, '')
                .replace(/is:unread/g, '')
                .trim();
              if (!cleaned) return true;
              return (
                e.subject.toLowerCase().includes(cleaned) ||
                e.fromName.toLowerCase().includes(cleaned) ||
                e.fromEmail.toLowerCase().includes(cleaned) ||
                e.bodyText.toLowerCase().includes(cleaned)
              );
            });
            emails = emails.slice(0, maxResults);
          } else {
            emails = await fetchRecentEmails(params.accessToken, query, maxResults);
          }
          steps.push({
            tool: 'Gmail · Read Inbox',
            summary: `Fetched ${emails.length} messages matching "${query}"`,
          });
          toolResult = {
            emails: emails.map((e) => ({
              id: e.id,
              threadId: e.threadId,
              subject: e.subject,
              fromName: e.fromName,
              fromEmail: e.fromEmail,
              date: e.date,
              isUnread: e.isUnread,
              messageIdHeader: e.messageIdHeader,
              snippet: e.snippet,
              bodyPreview: e.bodyText.slice(0, 700),
            })),
          };
        } else if (name === 'get_email_thread') {
          const threadId = String(args.threadId || '');
          const thread = params.demoContext
            ? params.demoContext.threads[threadId] ?? {
                id: threadId,
                subject: '(Thread not found)',
                snippet: '',
                messages: [],
                lastMessageDate: params.nowIso,
                lastTimestamp: Date.now(),
                isUnread: false,
                participants: [],
              }
            : await fetchEmailThread(params.accessToken, threadId);
          steps.push({
            tool: 'Gmail · Read Thread',
            summary: `Inspected thread "${thread.subject}" (${thread.messages.length} messages)`,
          });
          toolResult = { thread };
        } else if (name === 'list_calendar_events') {
          const startIso = String(args.startIso || params.nowIso);
          const endIso = String(
            args.endIso || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
          );
          const events = params.demoContext
            ? params.demoContext.events.filter((ev) => {
                const t = new Date(ev.start).getTime();
                return t >= new Date(startIso).getTime() && t <= new Date(endIso).getTime();
              })
            : await fetchCalendarEvents(params.accessToken, startIso, endIso);
          steps.push({
            tool: 'Calendar · Check Schedule',
            summary: `Checked ${events.length} calendar events`,
          });
          toolResult = { events };
        } else if (name === 'find_free_slots') {
          const startDateIso = String(args.startDateIso || params.nowIso);
          const daysAhead = Number(args.daysAhead || 5);
          const durationMinutes = Number(args.durationMinutes || 30);
          const rangeEnd = new Date(
            new Date(startDateIso).getTime() + daysAhead * 24 * 60 * 60 * 1000
          ).toISOString();
          const events = params.demoContext
            ? params.demoContext.events
            : await fetchCalendarEvents(params.accessToken, startDateIso, rangeEnd);
          const slots = computeFreeSlots(events, startDateIso, daysAhead, durationMinutes);
          steps.push({
            tool: 'Calendar · Availability',
            summary: `Found ${slots.length} open ${durationMinutes}-min slots`,
          });
          toolResult = { slots };
        } else if (name === 'propose_send_reply') {
          const proposal: AgentProposal = {
            id: makeId('prop'),
            type: 'send_reply',
            title: `Send reply to ${String(args.to || '')}`,
            rationale: String(args.rationale || 'Prepared reply'),
            status: 'pending',
            createdAt: new Date().toISOString(),
            payload: {
              to: String(args.to || ''),
              subject: String(args.subject || ''),
              body: String(args.body || ''),
              threadId: args.threadId ? String(args.threadId) : undefined,
              inReplyTo: args.inReplyTo ? String(args.inReplyTo) : undefined,
            },
          };
          proposals.push(proposal);
          steps.push({
            tool: 'Action Proposal · Draft Reply',
            summary: `Prepared reply to ${proposal.payload.to} awaiting confirmation`,
          });
          toolResult = { queuedForConfirmation: true, proposalId: proposal.id };
        } else if (name === 'propose_schedule_meeting') {
          const proposal: AgentProposal = {
            id: makeId('prop'),
            type: 'schedule_meeting',
            title: `Schedule: ${String(args.summary || 'Meeting')}`,
            rationale: String(args.rationale || 'Prepared calendar invite'),
            status: 'pending',
            createdAt: new Date().toISOString(),
            payload: {
              summary: String(args.summary || ''),
              startIso: String(args.startIso || ''),
              endIso: String(args.endIso || ''),
              attendees: Array.isArray(args.attendees) ? args.attendees.map(String) : [],
              description: String(args.description || ''),
              location: args.location ? String(args.location) : undefined,
              calendarId: 'primary',
              createMeetLink: true,
            },
          };
          proposals.push(proposal);
          steps.push({
            tool: 'Action Proposal · Schedule Meeting',
            summary: `Prepared "${proposal.payload.summary}" awaiting confirmation`,
          });
          toolResult = { queuedForConfirmation: true, proposalId: proposal.id };
        } else if (name === 'propose_update_meeting') {
          const proposal: AgentProposal = {
            id: makeId('prop'),
            type: 'update_meeting',
            title: `Update event: ${String(args.summary || args.eventId || '')}`,
            rationale: String(args.rationale || 'Prepared event update'),
            status: 'pending',
            createdAt: new Date().toISOString(),
            payload: {
              eventId: String(args.eventId || ''),
              calendarId: 'primary',
              summary: args.summary ? String(args.summary) : undefined,
              startIso: args.startIso ? String(args.startIso) : undefined,
              endIso: args.endIso ? String(args.endIso) : undefined,
              description: args.description ? String(args.description) : undefined,
            },
          };
          proposals.push(proposal);
          steps.push({
            tool: 'Action Proposal · Update Meeting',
            summary: `Prepared event update awaiting confirmation`,
          });
          toolResult = { queuedForConfirmation: true, proposalId: proposal.id };
        } else if (name === 'propose_follow_up') {
          const proposal: AgentProposal = {
            id: makeId('prop'),
            type: 'create_follow_up',
            title: `Follow up: ${String(args.title || '')}`,
            rationale: String(args.rationale || 'Prepared follow-up tracker'),
            status: 'pending',
            createdAt: new Date().toISOString(),
            payload: {
              title: String(args.title || ''),
              contactName: String(args.contactName || ''),
              contactEmail: String(args.contactEmail || ''),
              threadId: args.threadId ? String(args.threadId) : undefined,
              subject: args.subject ? String(args.subject) : undefined,
              dueAt: String(args.dueAt || new Date().toISOString().slice(0, 10)),
              notes: String(args.notes || ''),
              draftNudge: args.draftNudge ? String(args.draftNudge) : undefined,
            },
          };
          proposals.push(proposal);
          steps.push({
            tool: 'Action Proposal · Follow-Up',
            summary: `Prepared follow-up "${proposal.payload.title}"`,
          });
          toolResult = { queuedForConfirmation: true, proposalId: proposal.id };
        } else if (name === 'propose_archive_or_mark_read') {
          const proposal: AgentProposal = {
            id: makeId('prop'),
            type: 'mark_read_archive',
            title: `${args.archive ? 'Archive' : 'Mark read'}: ${String(args.subject || '')}`,
            rationale: String(args.rationale || 'Clean up inbox'),
            status: 'pending',
            createdAt: new Date().toISOString(),
            payload: {
              messageId: String(args.messageId || ''),
              threadId: String(args.threadId || ''),
              subject: String(args.subject || ''),
              archive: Boolean(args.archive),
            },
          };
          proposals.push(proposal);
          steps.push({
            tool: 'Action Proposal · Inbox Cleanup',
            summary: `Prepared inbox update for "${proposal.payload.subject}"`,
          });
          toolResult = { queuedForConfirmation: true, proposalId: proposal.id };
        } else {
          toolResult = { error: `Unknown tool: ${name}` };
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Tool execution error';
        toolResult = { error: message };
      }

      responseParts.push({
        functionResponse: {
          id: call.id,
          name,
          response: toolResult,
        },
      });
    }

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  return {
    reply:
      finalReply ||
      (proposals.length > 0
        ? `I inspected your Workspace data and prepared ${proposals.length} action proposal(s) for your review.`
        : 'Done.'),
    steps,
    proposals,
  };
}
