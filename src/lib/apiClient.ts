import type {
  AgentProposal,
  AgentRunResult,
  CalendarEvent,
  CalendarInfo,
  EmailMessage,
  EmailThread,
  FollowUpItem,
  FreeSlot,
  ScheduleMeetingPayload,
  SendReplyPayload,
  TriagedEmailItem,
  UpdateMeetingPayload,
  WorkspaceAnalytics,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  token: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'X-Workspace-Token': token,
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    const isHtml = /^\s*</i.test(text);
    data = {
      error: isHtml
        ? `Server request was blocked (${res.status} ${res.statusText || 'Forbidden'}). Please refresh or sign in again.`
        : text,
    };
  }

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}

export async function fetchInbox(
  token: string,
  query = 'in:inbox',
  max = 15
): Promise<EmailMessage[]> {
  const params = new URLSearchParams({ q: query, max: String(max) });
  const data = await requestJson<{ emails: EmailMessage[] }>(
    `/api/workspace/inbox?${params.toString()}`,
    token
  );
  return data.emails;
}

export async function fetchThread(token: string, threadId: string): Promise<EmailThread> {
  const data = await requestJson<{ thread: EmailThread }>(
    `/api/workspace/thread/${encodeURIComponent(threadId)}`,
    token
  );
  return data.thread;
}

export async function fetchCalendarData(
  token: string,
  timeMin?: string,
  timeMax?: string
): Promise<{
  calendars: CalendarInfo[];
  events: CalendarEvent[];
  freeSlots: FreeSlot[];
}> {
  const params = new URLSearchParams();
  if (timeMin) params.set('timeMin', timeMin);
  if (timeMax) params.set('timeMax', timeMax);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return requestJson(`/api/workspace/calendar${qs}`, token);
}

export async function fetchAnalytics(
  token: string,
  userEmail: string,
  days = 30
): Promise<WorkspaceAnalytics> {
  const params = new URLSearchParams({
    userEmail,
    days: String(days),
  });
  return requestJson<WorkspaceAnalytics>(`/api/workspace/analytics?${params.toString()}`, token);
}

export interface DemoStatePayload {
  emails: EmailMessage[];
  threads: Record<string, EmailThread>;
  events: CalendarEvent[];
}

export async function runInboxTriage(
  token: string,
  userEmail: string,
  demoState?: DemoStatePayload
): Promise<{ items: TriagedEmailItem[]; proposals: AgentProposal[]; summary: string }> {
  return requestJson('/api/agent/triage', token, {
    method: 'POST',
    headers: demoState ? { 'X-Demo-Mode': 'true' } : undefined,
    body: JSON.stringify({
      userEmail,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      nowIso: new Date().toISOString(),
      demoState,
    }),
  });
}

export async function draftReply(
  token: string,
  email: EmailMessage,
  instruction: string,
  userEmail: string,
  demoState?: DemoStatePayload
): Promise<{ subject: string; body: string }> {
  return requestJson('/api/agent/draft-reply', token, {
    method: 'POST',
    headers: demoState ? { 'X-Demo-Mode': 'true' } : undefined,
    body: JSON.stringify({
      email,
      instruction,
      userEmail,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      nowIso: new Date().toISOString(),
      demoState,
    }),
  });
}

export async function draftFollowUp(
  token: string,
  followUp: FollowUpItem,
  userEmail: string,
  isDemo = false
): Promise<{ subject: string; body: string }> {
  return requestJson('/api/agent/draft-followup', token, {
    method: 'POST',
    headers: isDemo ? { 'X-Demo-Mode': 'true' } : undefined,
    body: JSON.stringify({
      followUp,
      userEmail,
      nowIso: new Date().toISOString(),
    }),
  });
}

export async function runAgentCommand(
  token: string,
  prompt: string,
  userEmail: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }>,
  demoState?: DemoStatePayload
): Promise<AgentRunResult> {
  return requestJson('/api/agent/run', token, {
    method: 'POST',
    headers: demoState ? { 'X-Demo-Mode': 'true' } : undefined,
    body: JSON.stringify({
      prompt,
      userEmail,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      nowIso: new Date().toISOString(),
      history,
      demoState,
    }),
  });
}

export async function sendEmailConfirmed(token: string, payload: SendReplyPayload) {
  return requestJson<{ sent: boolean }>('/api/workspace/send-reply', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function modifyEmailLabelsConfirmed(
  token: string,
  messageId: string,
  removeLabelIds: string[],
  addLabelIds: string[] = []
) {
  return requestJson<{ updated: boolean }>('/api/workspace/modify-message', token, {
    method: 'POST',
    body: JSON.stringify({ messageId, removeLabelIds, addLabelIds }),
  });
}

export async function scheduleMeetingConfirmed(
  token: string,
  payload: ScheduleMeetingPayload
) {
  return requestJson<{ scheduled: boolean; event: CalendarEvent }>(
    '/api/workspace/schedule-meeting',
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateMeetingConfirmed(token: string, payload: UpdateMeetingPayload) {
  return requestJson<{ updated: boolean; event: CalendarEvent }>(
    '/api/workspace/update-meeting',
    token,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteMeetingConfirmed(
  token: string,
  eventId: string,
  calendarId = 'primary'
) {
  return requestJson<{ deleted: boolean }>(
    `/api/workspace/delete-meeting/${encodeURIComponent(eventId)}?calendarId=${encodeURIComponent(calendarId)}`,
    token,
    {
      method: 'DELETE',
    }
  );
}
