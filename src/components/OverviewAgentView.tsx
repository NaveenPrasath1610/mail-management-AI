import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Mail,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AgentProposal,
  AgentStepLog,
  CalendarEvent,
  EmailMessage,
  FollowUpItem,
  FreeSlot,
  TriagedEmailItem,
} from '../types';
import type { ConfirmationAction } from './ConfirmationModal';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  steps?: AgentStepLog[];
}

interface OverviewAgentViewProps {
  emails: EmailMessage[];
  events: CalendarEvent[];
  freeSlots: FreeSlot[];
  triageItems: TriagedEmailItem[];
  triageSummary: string | null;
  proposals: AgentProposal[];
  followUps: FollowUpItem[];
  chatMessages: AgentChatMessage[];
  isTriaging: boolean;
  isAgentRunning: boolean;
  onRunTriage: () => Promise<void>;
  onSendAgentPrompt: (prompt: string) => Promise<void>;
  onOpenConfirm: (action: ConfirmationAction) => void;
  onDismissProposal: (proposalId: string) => void;
  onSelectEmailAndNavigate: (email: EmailMessage) => void;
  onQuickDraftReply: (email: EmailMessage) => Promise<void>;
}

const QUICK_PROMPTS = [
  'Check unread emails for meeting requests and propose conflict-free slots',
  'Summarize my schedule for the next 3 days and flag any tight transitions',
  'Find threads needing a follow-up and prepare polite check-in reminders',
];

function formatShortTime(iso: string, isAllDay: boolean): string {
  if (isAllDay) return 'All day';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatShortDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function priorityTextClass(priority: TriagedEmailItem['priority']): string {
  switch (priority) {
    case 'Urgent':
      return 'text-red-700 font-semibold';
    case 'Action Needed':
      return 'text-amber-700 font-semibold';
    case 'Follow-Up':
      return 'text-blue-700 font-medium';
    default:
      return 'text-slate-500 font-medium';
  }
}

export function OverviewAgentView({
  emails,
  events,
  freeSlots,
  triageItems,
  triageSummary,
  proposals,
  followUps,
  chatMessages,
  isTriaging,
  isAgentRunning,
  onRunTriage,
  onSendAgentPrompt,
  onOpenConfirm,
  onDismissProposal,
  onSelectEmailAndNavigate,
  onQuickDraftReply,
}: OverviewAgentViewProps) {
  const [promptInput, setPromptInput] = useState('');

  const unreadCount = emails.filter((e) => e.isUnread).length;
  const actionCount = triageItems.filter(
    (t) => t.priority === 'Urgent' || t.priority === 'Action Needed'
  ).length;
  const openFollowUpCount = followUps.filter((f) => f.status === 'open').length;
  const pendingProposals = proposals.filter((p) => p.status === 'pending');

  const today = new Date();
  const todayStr = today.toDateString();
  const upcomingEvents = events.slice(0, 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed || isAgentRunning) return;
    setPromptInput('');
    await onSendAgentPrompt(trimmed);
  };

  const triggerProposalConfirm = (proposal: AgentProposal) => {
    if (proposal.type === 'send_reply') {
      onOpenConfirm({
        kind: 'send_reply',
        proposalId: proposal.id,
        payload: proposal.payload,
      });
    } else if (proposal.type === 'schedule_meeting') {
      onOpenConfirm({
        kind: 'schedule_meeting',
        proposalId: proposal.id,
        payload: proposal.payload,
      });
    } else if (proposal.type === 'update_meeting') {
      onOpenConfirm({
        kind: 'update_meeting',
        proposalId: proposal.id,
        payload: proposal.payload,
      });
    } else if (proposal.type === 'create_follow_up') {
      onOpenConfirm({
        kind: 'create_follow_up',
        proposalId: proposal.id,
        payload: proposal.payload,
      });
    } else if (proposal.type === 'mark_read_archive') {
      onOpenConfirm({
        kind: 'modify_email',
        proposalId: proposal.id,
        payload: proposal.payload,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-column executive metrics strip */}
      <section aria-label="Workspace summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Unread Inbox</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {unreadCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            of {emails.length} recent messages
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Tasks Identified</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {actionCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {triageItems.length > 0 ? 'From latest triage scan' : 'Run triage to analyze inbox'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Upcoming Events</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {events.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {freeSlots.length} open 30m windows found
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Open Follow-Ups</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {openFollowUpCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {pendingProposals.length} awaiting confirmation
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Autonomous Agent Command + Pending Proposals + Triage Attention Queue */}
        <div className="xl:col-span-8 space-y-6">
          {/* Autonomous Agent Command Panel */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Autonomous Inbox &amp; Schedule Agent
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ask the agent to inspect messages, find free slots, or prepare replies and invites.
                </p>
              </div>
              <button
                type="button"
                onClick={onRunTriage}
                disabled={isTriaging || emails.length === 0}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isTriaging ? 'Scanning Inbox...' : 'Run Inbox Triage'}
              </button>
            </div>

            <div className="p-5 space-y-4">
              {chatMessages.length > 0 && (
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-lg border text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-slate-50 border-slate-200 text-slate-900 ml-8'
                          : 'bg-white border-slate-200 text-slate-800 mr-4'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-slate-500">
                          {msg.role === 'user' ? 'You' : 'Cadence Agent'}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-[14px]">{msg.text}</p>
                      {msg.steps && msg.steps.length > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1">
                          {msg.steps.map((s, idx) => (
                            <div
                              key={`${msg.id}-step-${idx}`}
                              className="flex items-center gap-2 text-xs text-slate-500"
                            >
                              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="font-medium text-slate-700">{s.tool}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{s.summary}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Ask Cadence to check emails, verify free slots, draft replies, or schedule a meeting..."
                    disabled={isAgentRunning}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  />
                  <button
                    type="submit"
                    disabled={isAgentRunning || !promptInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isAgentRunning ? 'Working...' : 'Run Agent'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isAgentRunning}
                      onClick={() => onSendAgentPrompt(q)}
                      className="text-xs text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 px-2.5 py-1.5 rounded-md transition-colors text-left"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </form>
            </div>
          </section>

          {/* Pending Action Proposals Queue */}
          {pendingProposals.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Prepared Actions Awaiting Your Confirmation ({pendingProposals.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {pendingProposals.map((prop) => (
                  <div
                    key={prop.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-blue-700">
                          {prop.type === 'send_reply'
                            ? 'Email Reply'
                            : prop.type === 'schedule_meeting'
                            ? 'Schedule Meeting'
                            : prop.type === 'update_meeting'
                            ? 'Update Meeting'
                            : prop.type === 'create_follow_up'
                            ? 'Follow-Up'
                            : 'Inbox Cleanup'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Ready for review</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{prop.title}</p>
                      <p className="text-xs text-slate-600 leading-relaxed">{prop.rationale}</p>
                      {prop.type === 'send_reply' && (
                        <p className="text-xs text-slate-500 truncate">
                          To: {prop.payload.to} · Subject: {prop.payload.subject}
                        </p>
                      )}
                      {prop.type === 'schedule_meeting' && (
                        <p className="text-xs font-mono tabular-nums text-slate-500">
                          {formatShortDay(prop.payload.startIso)} ·{' '}
                          {formatShortTime(prop.payload.startIso, false)} –{' '}
                          {formatShortTime(prop.payload.endIso, false)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDismissProposal(prop.id)}
                        className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                        title="Dismiss proposal"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerProposalConfirm(prop)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Review &amp; Confirm
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Triaged Tasks Requiring Attention */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Tasks Requiring Attention
                </h3>
                {triageSummary && (
                  <p className="text-xs text-slate-600 mt-1">{triageSummary}</p>
                )}
              </div>
            </div>

            {triageItems.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <AlertCircle className="w-6 h-6 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-800">No triage results yet</p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Click &ldquo;Run Inbox Triage&rdquo; to scan your incoming messages, extract
                    action items, and match meeting requests to your calendar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRunTriage}
                  disabled={isTriaging || emails.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors"
                >
                  {isTriaging ? 'Scanning Inbox...' : 'Analyze Inbox Now'}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {triageItems.map((item) => {
                  const sourceEmail = emails.find((e) => e.id === item.messageId);
                  return (
                    <div
                      key={item.messageId}
                      className="px-5 py-3.5 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className={priorityTextClass(item.priority)}>{item.priority}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600">{item.category}</span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-500 truncate">{item.senderName}</span>
                          {item.dueDate && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono tabular-nums text-amber-700">
                                Due {item.dueDate}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{item.taskTitle}</p>
                        <p className="text-xs text-slate-500">
                          {item.subject} — {item.reason}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {sourceEmail && (
                          <button
                            type="button"
                            onClick={() => onSelectEmailAndNavigate(sourceEmail)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Open Thread
                          </button>
                        )}
                        {sourceEmail && (
                          <button
                            type="button"
                            onClick={() => onQuickDraftReply(sourceEmail)}
                            className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                          >
                            Draft Reply
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenConfirm({
                              kind: 'create_follow_up',
                              payload: {
                                title: item.taskTitle,
                                contactName: item.senderName,
                                contactEmail: item.senderEmail,
                                threadId: item.threadId,
                                subject: item.subject,
                                dueAt:
                                  item.dueDate ||
                                  new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
                                    .toISOString()
                                    .slice(0, 10),
                                notes: item.reason,
                              },
                            })
                          }
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Follow-Up
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 cols: Schedule Timeline & Open Availability */}
        <div className="xl:col-span-4 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-500" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Upcoming Schedule
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {events.length} total
              </span>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No upcoming meetings scheduled in the next 14 days.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingEvents.map((ev) => {
                  const isToday = new Date(ev.start).toDateString() === todayStr;
                  return (
                    <div key={ev.id} className="px-5 py-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums text-slate-600">
                          {isToday ? 'Today' : formatShortDay(ev.start)} ·{' '}
                          {formatShortTime(ev.start, ev.isAllDay)}
                        </span>
                        {ev.attendees.length > 0 && (
                          <span className="text-slate-400 tabular-nums">
                            {ev.attendees.length} attendee{ev.attendees.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate">{ev.summary}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Open Meeting Slots
                </h3>
              </div>
              <span className="text-xs text-slate-500">Click to book</span>
            </div>
            {freeSlots.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No open 30-minute business-hour windows in the next 5 weekdays.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {freeSlots.slice(0, 5).map((slot) => (
                  <button
                    key={slot.start}
                    type="button"
                    onClick={() =>
                      onOpenConfirm({
                        kind: 'schedule_meeting',
                        payload: {
                          summary: 'Sync Meeting',
                          startIso: slot.start,
                          endIso: slot.end,
                          attendees: [],
                          description: '',
                          createMeetLink: true,
                        },
                      })
                    }
                    className="w-full px-5 py-3 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-mono tabular-nums text-slate-700">
                      {slot.label}
                    </span>
                    <span className="text-xs font-medium text-blue-700 whitespace-nowrap">
                      Book
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Recent Inbox Preview */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-500" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Recent Messages
                </h3>
              </div>
            </div>
            {emails.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">Inbox is empty.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {emails.slice(0, 4).map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => onSelectEmailAndNavigate(em)}
                    className="w-full px-5 py-3 text-left hover:bg-slate-50 transition-colors block"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`truncate ${
                          em.isUnread ? 'font-semibold text-slate-900' : 'text-slate-600'
                        }`}
                      >
                        {em.fromName || em.fromEmail}
                      </span>
                      {em.isUnread && (
                        <span className="text-blue-700 font-semibold shrink-0">Unread</span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-slate-800 truncate mt-0.5">
                      {em.subject}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
