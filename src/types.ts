export type NavSection = 'overview' | 'inbox' | 'calendar' | 'followups' | 'analytics';

export interface EmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  fromName: string;
  fromEmail: string;
  to: string;
  date: string;
  timestamp: number;
  snippet: string;
  bodyText: string;
  isUnread: boolean;
  labelIds: string[];
  messageIdHeader?: string;
}

export interface EmailThread {
  id: string;
  subject: string;
  snippet: string;
  messages: EmailMessage[];
  lastMessageDate: string;
  lastTimestamp: number;
  isUnread: boolean;
  participants: string[];
}

export interface CalendarInfo {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
  timeZone?: string;
  accessRole?: string;
}

export interface CalendarAttendee {
  email: string;
  displayName?: string;
  responseStatus?: string;
  self?: boolean;
}

export interface CalendarEvent {
  id: string;
  calendarId: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  isAllDay: boolean;
  attendees: CalendarAttendee[];
  hangoutLink?: string;
  htmlLink?: string;
  status?: string;
}

export interface FreeSlot {
  start: string;
  end: string;
  durationMinutes: number;
  label: string;
}

export type TriagePriority = 'Urgent' | 'Action Needed' | 'Follow-Up' | 'FYI';
export type TriageActionType = 'Reply' | 'Schedule Meeting' | 'Set Follow-Up' | 'Archive';

export interface SchedulingIntent {
  requested: boolean;
  topic: string;
  durationMinutes: number;
  proposedTimesText: string;
  attendeeEmails: string[];
}

export interface TriagedEmailItem {
  messageId: string;
  threadId: string;
  subject: string;
  senderName: string;
  senderEmail: string;
  receivedAt: string;
  priority: TriagePriority;
  category: string;
  taskTitle: string;
  reason: string;
  dueDate: string | null;
  suggestedAction: TriageActionType;
  schedulingIntent: SchedulingIntent | null;
}

export interface SendReplyPayload {
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
}

export interface ScheduleMeetingPayload {
  summary: string;
  startIso: string;
  endIso: string;
  attendees: string[];
  description: string;
  location?: string;
  calendarId?: string;
  createMeetLink?: boolean;
}

export interface UpdateMeetingPayload {
  eventId: string;
  calendarId?: string;
  summary?: string;
  startIso?: string;
  endIso?: string;
  description?: string;
}

export interface FollowUpPayload {
  title: string;
  contactName: string;
  contactEmail: string;
  threadId?: string;
  subject?: string;
  dueAt: string;
  notes: string;
  draftNudge?: string;
}

export interface ArchivePayload {
  messageId: string;
  threadId: string;
  subject: string;
  archive: boolean;
}

export type AgentProposal =
  | {
      id: string;
      type: 'send_reply';
      title: string;
      rationale: string;
      status: 'pending' | 'executed' | 'dismissed';
      createdAt: string;
      payload: SendReplyPayload;
    }
  | {
      id: string;
      type: 'schedule_meeting';
      title: string;
      rationale: string;
      status: 'pending' | 'executed' | 'dismissed';
      createdAt: string;
      payload: ScheduleMeetingPayload;
    }
  | {
      id: string;
      type: 'update_meeting';
      title: string;
      rationale: string;
      status: 'pending' | 'executed' | 'dismissed';
      createdAt: string;
      payload: UpdateMeetingPayload;
    }
  | {
      id: string;
      type: 'create_follow_up';
      title: string;
      rationale: string;
      status: 'pending' | 'executed' | 'dismissed';
      createdAt: string;
      payload: FollowUpPayload;
    }
  | {
      id: string;
      type: 'mark_read_archive';
      title: string;
      rationale: string;
      status: 'pending' | 'executed' | 'dismissed';
      createdAt: string;
      payload: ArchivePayload;
    };

export interface FollowUpItem {
  id: string;
  title: string;
  contactName: string;
  contactEmail: string;
  threadId?: string;
  subject?: string;
  dueAt: string;
  status: 'open' | 'completed' | 'snoozed';
  notes: string;
  draftNudge?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DailyEmailMetric {
  date: string;
  label: string;
  received: number;
  sent: number;
  unread: number;
}

export interface AcceptanceBucket {
  period: string;
  accepted: number;
  tentative: number;
  declined: number;
  needsAction: number;
  total: number;
  acceptanceRate: number;
}

export interface SpeedBucket {
  date: string;
  label: string;
  completedCount: number;
  avgHours: number;
}

export interface WorkspaceAnalytics {
  generatedAt: string;
  days: number;
  emailSummary: {
    totalReceived: number;
    totalSent: number;
    totalUnread: number;
    dailyAvg: number;
  };
  dailyEmails: DailyEmailMetric[];
  meetingSummary: {
    totalEvents: number;
    acceptedCount: number;
    tentativeCount: number;
    declinedCount: number;
    pendingCount: number;
    acceptanceRate: number;
  };
  acceptanceTrend: AcceptanceBucket[];
  speedSummary: {
    resolvedThreadsCount: number;
    avgReplyHours: number;
  };
  dailyReplySpeed: SpeedBucket[];
}

export interface AgentStepLog {
  tool: string;
  summary: string;
}

export interface AgentRunResult {
  reply: string;
  steps: AgentStepLog[];
  proposals: AgentProposal[];
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
}
