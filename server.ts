import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  draftFollowUpNudge,
  draftReplyForEmail,
  runAutonomousAgent,
  triageInbox,
} from './server/agent.ts';
import {
  computeFreeSlots,
  fetchCalendarEvents,
  fetchCalendars,
  fetchEmailThread,
  fetchRecentEmails,
  fetchWorkspaceAnalytics,
} from './server/workspaceClient.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function extractBearerToken(req: Request): string | null {
  const customToken = req.headers['x-workspace-token'];
  if (typeof customToken === 'string' && customToken.trim()) {
    return customToken.trim();
  }
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function handleApiError(res: Response, err: unknown) {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: number }).status) || 500
      : 500;
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
}

function encodeRfc2822Email(params: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
}): string {
  const lines = [
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];
  if (params.inReplyTo) {
    lines.push(`In-Reply-To: ${params.inReplyTo}`);
    lines.push(`References: ${params.inReplyTo}`);
  }
  const raw = `${lines.join('\r\n')}\r\n\r\n${params.body}`;
  return Buffer.from(raw, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/workspace/inbox', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const query = typeof req.query.q === 'string' && req.query.q ? req.query.q : 'in:inbox';
      const max = req.query.max ? Number(req.query.max) : 15;
      const emails = await fetchRecentEmails(token, query, max);
      res.json({ emails });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/workspace/thread/:threadId', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const thread = await fetchEmailThread(token, req.params.threadId);
      res.json({ thread });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/workspace/calendar', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const now = new Date();
      const startOfDay = new Date(now);
      startOfDay.setHours(0, 0, 0, 0);
      const timeMin =
        typeof req.query.timeMin === 'string' ? req.query.timeMin : startOfDay.toISOString();
      const timeMax =
        typeof req.query.timeMax === 'string'
          ? req.query.timeMax
          : new Date(startOfDay.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

      const [calendars, events] = await Promise.all([
        fetchCalendars(token),
        fetchCalendarEvents(token, timeMin, timeMax, 'primary'),
      ]);
      const freeSlots = computeFreeSlots(events, now.toISOString(), 7, 30);
      res.json({ calendars, events, freeSlots });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/workspace/analytics', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const userEmail = typeof req.query.userEmail === 'string' ? req.query.userEmail : '';
      const days = req.query.days ? Math.min(30, Math.max(7, Number(req.query.days))) : 30;
      const analytics = await fetchWorkspaceAnalytics(token, userEmail, days);
      res.json(analytics);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/agent/triage', async (req, res) => {
    const isDemo = req.headers['x-demo-mode'] === 'true';
    const token = extractBearerToken(req);
    if (!isDemo && !token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { userEmail, timeZone, nowIso, demoState } = req.body as {
        userEmail?: string;
        timeZone?: string;
        nowIso?: string;
        demoState?: Parameters<typeof runAutonomousAgent>[0]['demoContext'];
      };
      const effectiveNow = nowIso || new Date().toISOString();
      const rangeEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const [emails, events] =
        isDemo && demoState
          ? [demoState.emails, demoState.events]
          : await Promise.all([
              fetchRecentEmails(token!, 'in:inbox', 12),
              fetchCalendarEvents(token!, effectiveNow, rangeEnd, 'primary'),
            ]);

      const result = await triageInbox({
        emails,
        events,
        userEmail: userEmail || 'user',
        timeZone: timeZone || 'UTC',
        nowIso: effectiveNow,
      });
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/agent/draft-reply', async (req, res) => {
    const isDemo = req.headers['x-demo-mode'] === 'true';
    const token = extractBearerToken(req);
    if (!isDemo && !token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { email, instruction, userEmail, timeZone, nowIso, demoState } = req.body as {
        email: Parameters<typeof draftReplyForEmail>[0]['email'];
        instruction?: string;
        userEmail?: string;
        timeZone?: string;
        nowIso?: string;
        demoState?: Parameters<typeof runAutonomousAgent>[0]['demoContext'];
      };
      const effectiveNow = nowIso || new Date().toISOString();
      const rangeEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const events =
        isDemo && demoState
          ? demoState.events
          : await fetchCalendarEvents(token!, effectiveNow, rangeEnd, 'primary');
      const draft = await draftReplyForEmail({
        email,
        events,
        instruction: instruction || '',
        userEmail: userEmail || 'user',
        timeZone: timeZone || 'UTC',
        nowIso: effectiveNow,
      });
      res.json(draft);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/agent/draft-followup', async (req, res) => {
    const isDemo = req.headers['x-demo-mode'] === 'true';
    const token = extractBearerToken(req);
    if (!isDemo && !token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { followUp, userEmail, nowIso } = req.body as {
        followUp: Parameters<typeof draftFollowUpNudge>[0]['followUp'];
        userEmail?: string;
        nowIso?: string;
      };
      const draft = await draftFollowUpNudge({
        followUp,
        userEmail: userEmail || 'user',
        nowIso: nowIso || new Date().toISOString(),
      });
      res.json(draft);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/agent/run', async (req, res) => {
    const isDemo = req.headers['x-demo-mode'] === 'true';
    const token = extractBearerToken(req);
    if (!isDemo && !token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { prompt, userEmail, timeZone, nowIso, history, demoState } = req.body as {
        prompt?: string;
        userEmail?: string;
        timeZone?: string;
        nowIso?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        demoState?: Parameters<typeof runAutonomousAgent>[0]['demoContext'];
      };
      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }
      const result = await runAutonomousAgent({
        prompt: prompt.trim(),
        accessToken: token || 'demo',
        userEmail: userEmail || 'user',
        timeZone: timeZone || 'UTC',
        nowIso: nowIso || new Date().toISOString(),
        history,
        demoContext: isDemo ? demoState : undefined,
      });
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Confirmed mutation endpoints (only invoked after explicit user confirmation dialog)
  app.post('/api/workspace/send-reply', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { to, subject, body, threadId, inReplyTo } = req.body as {
        to: string;
        subject: string;
        body: string;
        threadId?: string;
        inReplyTo?: string;
      };
      if (!to || !subject || !body) {
        res.status(400).json({ error: 'Recipient, subject, and body are required.' });
        return;
      }
      const raw = encodeRfc2822Email({ to, subject, body, inReplyTo });
      const payload: Record<string, string> = { raw };
      if (threadId) payload.threadId = threadId;

      const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!gmailRes.ok) {
        const errText = await gmailRes.text();
        res.status(gmailRes.status).json({ error: errText || 'Failed to send email.' });
        return;
      }
      const data = await gmailRes.json();
      res.json({ sent: true, message: data });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/workspace/modify-message', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { messageId, removeLabelIds, addLabelIds } = req.body as {
        messageId: string;
        removeLabelIds?: string[];
        addLabelIds?: string[];
      };
      const gmailRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/modify`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            removeLabelIds: removeLabelIds ?? [],
            addLabelIds: addLabelIds ?? [],
          }),
        }
      );
      if (!gmailRes.ok) {
        const errText = await gmailRes.text();
        res.status(gmailRes.status).json({ error: errText || 'Failed to update message.' });
        return;
      }
      res.json({ updated: true, data: await gmailRes.json() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/workspace/schedule-meeting', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const {
        summary,
        startIso,
        endIso,
        attendees,
        description,
        location,
        calendarId = 'primary',
        createMeetLink = true,
      } = req.body as {
        summary: string;
        startIso: string;
        endIso: string;
        attendees?: string[];
        description?: string;
        location?: string;
        calendarId?: string;
        createMeetLink?: boolean;
      };

      const eventBody: Record<string, unknown> = {
        summary,
        description: description || '',
        location: location || undefined,
        start: { dateTime: startIso },
        end: { dateTime: endIso },
        attendees: (attendees ?? []).filter(Boolean).map((email) => ({ email })),
      };

      if (createMeetLink) {
        eventBody.conferenceData = {
          createRequest: {
            requestId: `cadence-${Date.now()}`,
            conferenceSolutionKey: { type: 'hangoutsMeet' },
          },
        };
      }

      const calRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1&sendUpdates=all`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(eventBody),
        }
      );
      if (!calRes.ok) {
        const errText = await calRes.text();
        res.status(calRes.status).json({ error: errText || 'Failed to schedule meeting.' });
        return;
      }
      const created = await calRes.json();
      res.json({ scheduled: true, event: created });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.patch('/api/workspace/update-meeting', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const { eventId, calendarId = 'primary', summary, startIso, endIso, description } =
        req.body as {
          eventId: string;
          calendarId?: string;
          summary?: string;
          startIso?: string;
          endIso?: string;
          description?: string;
        };

      const patchBody: Record<string, unknown> = {};
      if (summary) patchBody.summary = summary;
      if (description !== undefined) patchBody.description = description;
      if (startIso) patchBody.start = { dateTime: startIso };
      if (endIso) patchBody.end = { dateTime: endIso };

      const calRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(patchBody),
        }
      );
      if (!calRes.ok) {
        const errText = await calRes.text();
        res.status(calRes.status).json({ error: errText || 'Failed to update event.' });
        return;
      }
      res.json({ updated: true, event: await calRes.json() });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.delete('/api/workspace/delete-meeting/:eventId', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Missing Google Workspace access token.' });
      return;
    }
    try {
      const calendarId =
        typeof req.query.calendarId === 'string' && req.query.calendarId
          ? req.query.calendarId
          : 'primary';
      const calRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(req.params.eventId)}?sendUpdates=all`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!calRes.ok && calRes.status !== 204) {
        const errText = await calRes.text();
        res.status(calRes.status).json({ error: errText || 'Failed to cancel meeting.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Cadence server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
