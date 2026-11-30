import type { User } from 'firebase/auth';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { CalendarView } from './components/CalendarView';
import { ConfirmationModal, type ConfirmationAction } from './components/ConfirmationModal';
import { FollowUpsView } from './components/FollowUpsView';
import { InboxView } from './components/InboxView';
import { OverviewAgentView, type AgentChatMessage } from './components/OverviewAgentView';
import { SignInScreen } from './components/SignInScreen';
import {
  ApiError,
  deleteMeetingConfirmed,
  draftFollowUp,
  draftReply,
  fetchAnalytics,
  fetchCalendarData,
  fetchInbox,
  fetchThread,
  modifyEmailLabelsConfirmed,
  runAgentCommand,
  runInboxTriage,
  scheduleMeetingConfirmed,
  sendEmailConfirmed,
  updateMeetingConfirmed,
} from './lib/apiClient';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/workspaceAuth';
import {
  computeDemoFreeSlots,
  createDemoWorkspaceState,
  DEMO_USER_EMAIL,
  DEMO_USER_NAME,
} from './lib/demoData';
import type {
  AgentProposal,
  CalendarEvent,
  CalendarInfo,
  EmailMessage,
  EmailThread,
  FollowUpItem,
  FreeSlot,
  NavSection,
  TriagedEmailItem,
  WorkspaceAnalytics,
} from './types';

function followUpStorageKey(email?: string | null): string {
  return `cadence_followups_${email || 'default'}`;
}

export default function App() {
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoThreads, setDemoThreads] = useState<Record<string, EmailThread>>({});
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [reconnectingUser, setReconnectingUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<EmailMessage | null>(null);
  const [selectedThread, setSelectedThread] = useState<EmailThread | null>(null);
  const [calendars, setCalendars] = useState<CalendarInfo[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [freeSlots, setFreeSlots] = useState<FreeSlot[]>([]);

  const [triageItems, setTriageItems] = useState<TriagedEmailItem[]>([]);
  const [triageSummary, setTriageSummary] = useState<string | null>(null);
  const [proposals, setProposals] = useState<AgentProposal[]>([]);
  const [chatMessages, setChatMessages] = useState<AgentChatMessage[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isTriaging, setIsTriaging] = useState(false);
  const [isAgentRunning, setIsAgentRunning] = useState(false);
  const [analytics, setAnalytics] = useState<WorkspaceAnalytics | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmationAction | null>(null);

  // Load follow-ups for authenticated user email
  useEffect(() => {
    if (!user?.email) return;
    try {
      const saved = localStorage.getItem(followUpStorageKey(user.email));
      if (saved) {
        setFollowUps(JSON.parse(saved) as FollowUpItem[]);
      }
    } catch {
      // Ignore storage errors
    }
  }, [user?.email]);

  useEffect(() => {
    if (!user?.email) return;
    try {
      localStorage.setItem(followUpStorageKey(user.email), JSON.stringify(followUps));
    } catch {
      // Ignore storage errors
    }
  }, [followUps, user?.email]);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      clearAccessToken();
      setNeedsAuth(true);
      setAuthError('Your Google Workspace session expired. Please sign in again.');
      return;
    }
    const msg = err instanceof Error ? err.message : 'An unexpected error occurred.';
    setWorkspaceError(msg);
  }, []);

  const syncWorkspace = useCallback(
    async (explicitToken?: string) => {
      if (isDemoMode) {
        setFreeSlots(computeDemoFreeSlots(events, new Date().toISOString(), 7, 30));
        return;
      }
      const token = explicitToken ?? getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsSyncing(true);
      setWorkspaceError(null);
      try {
        const [inboxData, calData] = await Promise.all([
          fetchInbox(token, 'in:inbox', 18),
          fetchCalendarData(token),
        ]);
        setEmails(inboxData);
        setCalendars(calData.calendars);
        setEvents(calData.events);
        setFreeSlots(calData.freeSlots);
        setSelectedEmail((prev) => {
          if (prev && inboxData.some((e) => e.id === prev.id)) return prev;
          return inboxData[0] ?? null;
        });
      } catch (err) {
        handleApiError(err);
      } finally {
        setIsSyncing(false);
      }
    },
    [handleApiError, isDemoMode, events]
  );

  const loadAnalytics = useCallback(
    async (explicitToken?: string) => {
      if (isDemoMode) {
        return;
      }
      const token = explicitToken ?? getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setIsLoadingAnalytics(true);
      setWorkspaceError(null);
      try {
        const data = await fetchAnalytics(token, user?.email || '', 30);
        setAnalytics(data);
      } catch (err) {
        handleApiError(err);
      } finally {
        setIsLoadingAnalytics(false);
      }
    },
    [handleApiError, user?.email, isDemoMode]
  );

  useEffect(() => {
    if (activeNav === 'analytics' && !analytics && !isLoadingAnalytics && !needsAuth && !isDemoMode) {
      void loadAnalytics();
    }
  }, [activeNav, analytics, isLoadingAnalytics, needsAuth, isDemoMode, loadAnalytics]);

  useEffect(() => {
    const unsub = initAuth(
      (authedUser, token) => {
        setIsDemoMode(false);
        setUser(authedUser);
        setReconnectingUser(null);
        setNeedsAuth(false);
        setAuthReady(true);
        void syncWorkspace(token);
      },
      (existingUser) => {
        setUser(null);
        setReconnectingUser(existingUser);
        setNeedsAuth((curr) => (isDemoMode ? false : curr || true));
        setAuthReady(true);
      }
    );
    return () => unsub();
  }, [syncWorkspace, isDemoMode]);

  useEffect(() => {
    if (!selectedEmail) {
      setSelectedThread(null);
      return;
    }
    if (isDemoMode) {
      setSelectedThread(
        demoThreads[selectedEmail.threadId] ?? {
          id: selectedEmail.threadId,
          subject: selectedEmail.subject,
          snippet: selectedEmail.snippet,
          messages: [selectedEmail],
          lastMessageDate: selectedEmail.date,
          lastTimestamp: selectedEmail.timestamp,
          isUnread: selectedEmail.isUnread,
          participants: [selectedEmail.fromName],
        }
      );
      return;
    }
    const token = getAccessToken();
    if (!token) return;
    let cancelled = false;
    setIsLoadingThread(true);
    fetchThread(token, selectedEmail.threadId)
      .then((thread) => {
        if (!cancelled) setSelectedThread(thread);
      })
      .catch((err) => {
        if (!cancelled) handleApiError(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingThread(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedEmail?.id, selectedEmail?.threadId, handleApiError, isDemoMode, demoThreads]);

  const handleEnterDemo = () => {
    const demo = createDemoWorkspaceState();
    setIsDemoMode(true);
    setNeedsAuth(false);
    setAuthError(null);
    setWorkspaceError(null);
    setEmails(demo.emails);
    setDemoThreads(demo.threads);
    setSelectedEmail(demo.emails[0] ?? null);
    setCalendars(demo.calendars);
    setEvents(demo.events);
    setFreeSlots(computeDemoFreeSlots(demo.events, new Date().toISOString(), 7, 30));
    setFollowUps(demo.followUps);
    setAnalytics(demo.analytics);
    setTriageItems([]);
    setTriageSummary(null);
    setProposals([]);
    setChatMessages([]);
    setActiveNav('overview');
    setStatusNotice('Demo Mode active with sample inbox, calendar, and 30-day analytics.');
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setIsDemoMode(false);
        setUser(result.user);
        setReconnectingUser(null);
        setNeedsAuth(false);
        setAnalytics(null);
        setTriageItems([]);
        setTriageSummary(null);
        setProposals([]);
        setChatMessages([]);
        await syncWorkspace(result.accessToken);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (!isDemoMode) {
      await logout();
    }
    setIsDemoMode(false);
    setUser(null);
    setEmails([]);
    setDemoThreads({});
    setEvents([]);
    setTriageItems([]);
    setProposals([]);
    setChatMessages([]);
    setAnalytics(null);
    setNeedsAuth(true);
  };

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  const handleRunTriage = async () => {
    const token = isDemoMode ? 'demo' : getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setIsTriaging(true);
    setWorkspaceError(null);
    try {
      const res = await runInboxTriage(
        token,
        isDemoMode ? DEMO_USER_EMAIL : user?.email || '',
        isDemoMode ? { emails, threads: demoThreads, events } : undefined
      );
      setTriageItems(res.items);
      setTriageSummary(res.summary);
      if (res.proposals.length > 0) {
        setProposals((prev) => {
          const existingIds = new Set(prev.map((p) => p.title));
          const fresh = res.proposals.filter((p) => !existingIds.has(p.title));
          return [...fresh, ...prev];
        });
      }
      showNotice(`Triaged ${res.items.length} inbox messages.`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsTriaging(false);
    }
  };

  const handleSendAgentPrompt = async (prompt: string) => {
    const token = isDemoMode ? 'demo' : getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    const userMsg: AgentChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    const historyPayload = chatMessages.map((m) => ({ role: m.role, text: m.text }));
    setChatMessages((prev) => [...prev, userMsg]);
    setIsAgentRunning(true);
    setWorkspaceError(null);

    try {
      const result = await runAgentCommand(
        token,
        prompt,
        isDemoMode ? DEMO_USER_EMAIL : user?.email || '',
        historyPayload,
        isDemoMode ? { emails, threads: demoThreads, events } : undefined
      );
      const assistantMsg: AgentChatMessage = {
        id: `msg_${Date.now() + 1}`,
        role: 'assistant',
        text: result.reply,
        steps: result.steps,
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
      if (result.proposals.length > 0) {
        setProposals((prev) => [...result.proposals, ...prev]);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsAgentRunning(false);
    }
  };

  const handleQuickDraftReply = async (email: EmailMessage) => {
    const token = isDemoMode ? 'demo' : getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setWorkspaceError(null);
    try {
      const draft = await draftReply(
        token,
        email,
        'Write a clear, helpful reply addressing the message and proposing open calendar times if scheduling is mentioned.',
        isDemoMode ? DEMO_USER_EMAIL : user?.email || '',
        isDemoMode ? { emails, threads: demoThreads, events } : undefined
      );
      setConfirmAction({
        kind: 'send_reply',
        payload: {
          to: email.fromEmail,
          subject: draft.subject,
          body: draft.body,
          threadId: email.threadId,
          inReplyTo: email.messageIdHeader,
        },
      });
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleConfirmMutation = async (editedAction: ConfirmationAction) => {
    if (isDemoMode) {
      if (editedAction.kind === 'send_reply') {
        const threadId = editedAction.payload.threadId || `demo_thread_${Date.now()}`;
        const replyMsg: EmailMessage = {
          id: `demo_sent_${Date.now()}`,
          threadId,
          subject: editedAction.payload.subject,
          from: `${DEMO_USER_NAME} <${DEMO_USER_EMAIL}>`,
          fromName: 'Alex Mercer (You)',
          fromEmail: DEMO_USER_EMAIL,
          to: editedAction.payload.to,
          date: new Date().toISOString(),
          timestamp: Date.now(),
          snippet: editedAction.payload.body.slice(0, 120),
          bodyText: editedAction.payload.body,
          isUnread: false,
          labelIds: ['SENT'],
        };
        setDemoThreads((prev) => {
          const existing = prev[threadId];
          if (!existing) return prev;
          return {
            ...prev,
            [threadId]: {
              ...existing,
              messages: [...existing.messages, replyMsg],
              isUnread: false,
            },
          };
        });
        setEmails((prev) =>
          prev.map((m) => (m.threadId === threadId ? { ...m, isUnread: false } : m))
        );
        setAnalytics((prev) => {
          if (!prev || prev.dailyEmails.length === 0) return prev;
          const updatedDaily = prev.dailyEmails.map((d, idx) =>
            idx === prev.dailyEmails.length - 1 ? { ...d, sent: d.sent + 1 } : d
          );
          return {
            ...prev,
            emailSummary: { ...prev.emailSummary, totalSent: prev.emailSummary.totalSent + 1 },
            dailyEmails: updatedDaily,
          };
        });
        showNotice(`Demo: Email sent to ${editedAction.payload.to}.`);
      } else if (editedAction.kind === 'schedule_meeting') {
        const newEvent: CalendarEvent = {
          id: `demo_ev_${Date.now()}`,
          calendarId: 'primary',
          summary: editedAction.payload.summary,
          description: editedAction.payload.description,
          location: editedAction.payload.location,
          start: editedAction.payload.startIso,
          end: editedAction.payload.endIso,
          isAllDay: false,
          attendees: [
            { email: DEMO_USER_EMAIL, displayName: 'Alex Mercer', responseStatus: 'accepted', self: true },
            ...editedAction.payload.attendees.map((email) => ({
              email,
              responseStatus: 'needsAction',
            })),
          ],
          hangoutLink: editedAction.payload.createMeetLink
            ? 'https://meet.google.com/demo-meeting'
            : undefined,
          status: 'confirmed',
        };
        const updatedEvents = [...events, newEvent].sort(
          (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
        );
        setEvents(updatedEvents);
        setFreeSlots(computeDemoFreeSlots(updatedEvents, new Date().toISOString(), 7, 30));
        showNotice(`Demo: Meeting "${editedAction.payload.summary}" scheduled.`);
      } else if (editedAction.kind === 'update_meeting') {
        const updatedEvents = events.map((ev) =>
          ev.id === editedAction.payload.eventId
            ? {
                ...ev,
                summary: editedAction.payload.summary ?? ev.summary,
                start: editedAction.payload.startIso ?? ev.start,
                end: editedAction.payload.endIso ?? ev.end,
                description: editedAction.payload.description ?? ev.description,
              }
            : ev
        );
        setEvents(updatedEvents);
        setFreeSlots(computeDemoFreeSlots(updatedEvents, new Date().toISOString(), 7, 30));
        showNotice('Demo: Calendar event updated.');
      } else if (editedAction.kind === 'delete_meeting') {
        const updatedEvents = events.filter((ev) => ev.id !== editedAction.payload.eventId);
        setEvents(updatedEvents);
        setFreeSlots(computeDemoFreeSlots(updatedEvents, new Date().toISOString(), 7, 30));
        showNotice(`Demo: Cancelled "${editedAction.payload.summary}".`);
      } else if (editedAction.kind === 'modify_email') {
        if (editedAction.payload.archive) {
          setEmails((prev) => prev.filter((e) => e.id !== editedAction.payload.messageId));
          if (selectedEmail?.id === editedAction.payload.messageId) {
            setSelectedEmail(null);
          }
          showNotice('Demo: Email archived and marked read.');
        } else {
          setEmails((prev) =>
            prev.map((e) =>
              e.id === editedAction.payload.messageId ? { ...e, isUnread: false } : e
            )
          );
          showNotice('Demo: Email marked as read.');
        }
      } else if (editedAction.kind === 'create_follow_up') {
        const newItem: FollowUpItem = {
          id: `fu_${Date.now()}`,
          title: editedAction.payload.title,
          contactName: editedAction.payload.contactName,
          contactEmail: editedAction.payload.contactEmail,
          threadId: editedAction.payload.threadId,
          subject: editedAction.payload.subject,
          dueAt: editedAction.payload.dueAt,
          status: 'open',
          notes: editedAction.payload.notes,
          draftNudge: editedAction.payload.draftNudge,
          createdAt: new Date().toISOString(),
        };
        setFollowUps((prev) => [newItem, ...prev]);
        showNotice(`Demo: Follow-up "${newItem.title}" saved.`);
      }

      if ('proposalId' in editedAction && editedAction.proposalId) {
        setProposals((prev) =>
          prev.map((p) =>
            p.id === editedAction.proposalId ? { ...p, status: 'executed' } : p
          )
        );
      }
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      throw new Error('Session expired. Please reconnect your Google account.');
    }

    if (editedAction.kind === 'send_reply') {
      await sendEmailConfirmed(token, editedAction.payload);
      showNotice(`Email sent to ${editedAction.payload.to}.`);
    } else if (editedAction.kind === 'schedule_meeting') {
      await scheduleMeetingConfirmed(token, editedAction.payload);
      showNotice(`Meeting "${editedAction.payload.summary}" scheduled.`);
      await syncWorkspace(token);
    } else if (editedAction.kind === 'update_meeting') {
      await updateMeetingConfirmed(token, editedAction.payload);
      showNotice('Calendar event updated.');
      await syncWorkspace(token);
    } else if (editedAction.kind === 'delete_meeting') {
      await deleteMeetingConfirmed(
        token,
        editedAction.payload.eventId,
        editedAction.payload.calendarId
      );
      showNotice(`Cancelled "${editedAction.payload.summary}".`);
      await syncWorkspace(token);
    } else if (editedAction.kind === 'modify_email') {
      const removeLabels = editedAction.payload.archive ? ['UNREAD', 'INBOX'] : ['UNREAD'];
      await modifyEmailLabelsConfirmed(token, editedAction.payload.messageId, removeLabels);
      showNotice(
        editedAction.payload.archive ? 'Email archived and marked read.' : 'Email marked as read.'
      );
      await syncWorkspace(token);
    } else if (editedAction.kind === 'create_follow_up') {
      const newItem: FollowUpItem = {
        id: `fu_${Date.now()}`,
        title: editedAction.payload.title,
        contactName: editedAction.payload.contactName,
        contactEmail: editedAction.payload.contactEmail,
        threadId: editedAction.payload.threadId,
        subject: editedAction.payload.subject,
        dueAt: editedAction.payload.dueAt,
        status: 'open',
        notes: editedAction.payload.notes,
        draftNudge: editedAction.payload.draftNudge,
        createdAt: new Date().toISOString(),
      };
      setFollowUps((prev) => [newItem, ...prev]);
      showNotice(`Follow-up "${newItem.title}" saved.`);
    }

    if ('proposalId' in editedAction && editedAction.proposalId) {
      setProposals((prev) =>
        prev.map((p) =>
          p.id === editedAction.proposalId ? { ...p, status: 'executed' } : p
        )
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Initializing workspace...
      </div>
    );
  }

  if (needsAuth && !isDemoMode) {
    return (
      <SignInScreen
        onSignIn={handleLogin}
        onEnterDemo={handleEnterDemo}
        isLoading={isLoggingIn}
        error={authError}
        reconnectingEmail={reconnectingUser?.email}
      />
    );
  }

  const pendingProposalsCount = proposals.filter((p) => p.status === 'pending').length;
  const openFollowUpsCount = followUps.filter((f) => f.status === 'open').length;
  const unreadCount = emails.filter((e) => e.isUnread).length;

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview & Agent', icon: LayoutDashboard, count: pendingProposalsCount || undefined },
    { id: 'inbox', label: 'Inbox', icon: Inbox, count: unreadCount || undefined },
    { id: 'calendar', label: 'Calendar', icon: Calendar, count: events.length || undefined },
    { id: 'followups', label: 'Follow-Ups', icon: Clock, count: openFollowUpsCount || undefined },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ];

  const navTitleMap: Record<NavSection, string> = {
    overview: 'Workspace / Overview & Agent',
    inbox: 'Workspace / Inbox',
    calendar: 'Workspace / Calendar & Availability',
    followups: 'Workspace / Follow-Ups & Tasks',
    analytics: 'Workspace / Analytics (Last 30 Days)',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            Cadence
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {isDemoMode ? DEMO_USER_NAME : user?.displayName || 'Google Account'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {isDemoMode ? 'Sample Workspace · Demo Mode' : user?.email}
            </p>
          </div>
          {isDemoMode && (
            <button
              type="button"
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="w-full px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              {isLoggingIn ? 'Connecting...' : 'Connect Google Account'}
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isDemoMode ? 'Exit Demo' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-slate-900">Cadence</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between ${
                      active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              <p className="text-xs text-slate-600 truncate">
                {isDemoMode ? 'Sample Workspace · Demo Mode' : user?.email}
              </p>
              {isDemoMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogin();
                  }}
                  className="w-full px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg"
                >
                  Connect Google Account
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleLogout();
                }}
                className="w-full px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg"
              >
                {isDemoMode ? 'Exit Demo' : 'Sign Out'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-xs sm:text-sm font-medium text-slate-600 truncate">
              {navTitleMap[activeNav]}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => syncWorkspace()}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Syncing...' : 'Sync'}
            </button>
            <button
              type="button"
              onClick={handleRunTriage}
              disabled={isTriaging || emails.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isTriaging ? 'Triaging...' : 'Triage Inbox'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-5">
          {workspaceError && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3 text-xs text-red-700"
            >
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="p-1 hover:bg-red-100 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {statusNotice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-800">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {statusNotice}
              </span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="p-1 hover:bg-emerald-100 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeNav === 'overview' && (
            <OverviewAgentView
              emails={emails}
              events={events}
              freeSlots={freeSlots}
              triageItems={triageItems}
              triageSummary={triageSummary}
              proposals={proposals}
              followUps={followUps}
              chatMessages={chatMessages}
              isTriaging={isTriaging}
              isAgentRunning={isAgentRunning}
              onRunTriage={handleRunTriage}
              onSendAgentPrompt={handleSendAgentPrompt}
              onOpenConfirm={setConfirmAction}
              onDismissProposal={(id) =>
                setProposals((prev) =>
                  prev.map((p) => (p.id === id ? { ...p, status: 'dismissed' } : p))
                )
              }
              onSelectEmailAndNavigate={(email) => {
                setSelectedEmail(email);
                setActiveNav('inbox');
              }}
              onQuickDraftReply={handleQuickDraftReply}
            />
          )}

          {activeNav === 'inbox' && (
            <InboxView
              emails={emails}
              selectedEmail={selectedEmail}
              selectedThread={selectedThread}
              freeSlots={freeSlots}
              isLoadingInbox={isSyncing}
              isLoadingThread={isLoadingThread}
              onSelectEmail={setSelectedEmail}
              onRefreshInbox={() => syncWorkspace()}
              onGenerateAiDraft={async (email, instruction) => {
                const token = isDemoMode ? 'demo' : getAccessToken();
                if (!token) {
                  setNeedsAuth(true);
                  throw new Error('Please sign in again.');
                }
                return draftReply(
                  token,
                  email,
                  instruction,
                  isDemoMode ? DEMO_USER_EMAIL : user?.email || '',
                  isDemoMode ? { emails, threads: demoThreads, events } : undefined
                );
              }}
              onOpenConfirm={setConfirmAction}
            />
          )}

          {activeNav === 'calendar' && (
            <CalendarView
              calendars={calendars}
              events={events}
              isLoading={isSyncing}
              onRefresh={() => syncWorkspace()}
              onOpenConfirm={setConfirmAction}
            />
          )}

          {activeNav === 'followups' && (
            <FollowUpsView
              followUps={followUps}
              onAddFollowUp={(item) => {
                setFollowUps((prev) => [
                  {
                    ...item,
                    id: `fu_${Date.now()}`,
                    status: 'open',
                    createdAt: new Date().toISOString(),
                  },
                  ...prev,
                ]);
                showNotice(`Follow-up "${item.title}" added.`);
              }}
              onUpdateStatus={(id, status) =>
                setFollowUps((prev) =>
                  prev.map((f) =>
                    f.id === id
                      ? {
                          ...f,
                          status,
                          completedAt:
                            status === 'completed' ? new Date().toISOString() : undefined,
                        }
                      : f
                  )
                )
              }
              onSnooze={(id, days) =>
                setFollowUps((prev) =>
                  prev.map((f) => {
                    if (f.id !== id) return f;
                    const base = new Date(f.dueAt || Date.now());
                    base.setDate(base.getDate() + days);
                    return {
                      ...f,
                      status: 'snoozed',
                      dueAt: base.toISOString().slice(0, 10),
                    };
                  })
                )
              }
              onDelete={(id) =>
                setFollowUps((prev) => prev.filter((f) => f.id !== id))
              }
              onDraftNudge={async (item) => {
                const token = isDemoMode ? 'demo' : getAccessToken();
                if (!token) {
                  setNeedsAuth(true);
                  throw new Error('Please sign in again.');
                }
                return draftFollowUp(
                  token,
                  item,
                  isDemoMode ? DEMO_USER_EMAIL : user?.email || '',
                  isDemoMode
                );
              }}
              onOpenConfirm={setConfirmAction}
            />
          )}

          {activeNav === 'analytics' && (
            <AnalyticsView
              analytics={analytics}
              followUps={followUps}
              isLoading={isLoadingAnalytics}
              onRefresh={() => loadAnalytics()}
            />
          )}
        </main>
      </div>

      <ConfirmationModal
        action={confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmMutation}
      />
    </div>
  );
}
