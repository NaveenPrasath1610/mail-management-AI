import {
  Archive,
  CalendarPlus,
  Clock,
  Mail,
  MailOpen,
  RefreshCw,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { EmailMessage, EmailThread, FreeSlot } from '../types';
import type { ConfirmationAction } from './ConfirmationModal';

interface InboxViewProps {
  emails: EmailMessage[];
  selectedEmail: EmailMessage | null;
  selectedThread: EmailThread | null;
  freeSlots: FreeSlot[];
  isLoadingInbox: boolean;
  isLoadingThread: boolean;
  onSelectEmail: (email: EmailMessage) => void;
  onRefreshInbox: () => Promise<void>;
  onGenerateAiDraft: (email: EmailMessage, instruction: string) => Promise<{ subject: string; body: string }>;
  onOpenConfirm: (action: ConfirmationAction) => void;
}

type InboxFilter = 'all' | 'unread';

function formatEmailTimestamp(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function InboxView({
  emails,
  selectedEmail,
  selectedThread,
  freeSlots,
  isLoadingInbox,
  isLoadingThread,
  onSelectEmail,
  onRefreshInbox,
  onGenerateAiDraft,
  onOpenConfirm,
}: InboxViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');

  const [aiInstruction, setAiInstruction] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  useEffect(() => {
    setDraftError(null);
    setAiInstruction('');
    if (selectedEmail) {
      setDraftSubject(
        selectedEmail.subject.startsWith('Re:')
          ? selectedEmail.subject
          : `Re: ${selectedEmail.subject}`
      );
      setDraftBody('');
    }
  }, [selectedEmail?.id]);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return emails.filter((em) => {
      if (filter === 'unread' && !em.isUnread) return false;
      if (!q) return true;
      return (
        em.subject.toLowerCase().includes(q) ||
        em.fromName.toLowerCase().includes(q) ||
        em.fromEmail.toLowerCase().includes(q) ||
        em.snippet.toLowerCase().includes(q)
      );
    });
  }, [emails, filter, searchQuery]);

  const handleDraftWithAi = async () => {
    if (!selectedEmail) return;
    setIsDrafting(true);
    setDraftError(null);
    try {
      const draft = await onGenerateAiDraft(selectedEmail, aiInstruction);
      setDraftSubject(draft.subject);
      setDraftBody(draft.body);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Failed to generate draft.');
    } finally {
      setIsDrafting(false);
    }
  };

  const handleReviewAndSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmail || !draftBody.trim()) return;
    onOpenConfirm({
      kind: 'send_reply',
      payload: {
        to: selectedEmail.fromEmail,
        subject: draftSubject || `Re: ${selectedEmail.subject}`,
        body: draftBody,
        threadId: selectedEmail.threadId,
        inReplyTo: selectedEmail.messageIdHeader,
      },
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">
      {/* Left pane: Message list */}
      <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({emails.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === 'unread'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unread ({emails.filter((e) => e.isUnread).length})
              </button>
            </div>
            <button
              type="button"
              onClick={onRefreshInbox}
              disabled={isLoadingInbox}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              title="Refresh inbox"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingInbox ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sender, subject, or keywords..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[620px]">
          {isLoadingInbox && emails.length === 0 ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredEmails.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No messages match the current filter.
            </div>
          ) : (
            filteredEmails.map((em) => {
              const isSelected = selectedEmail?.id === em.id;
              return (
                <button
                  key={em.id}
                  type="button"
                  onClick={() => onSelectEmail(em)}
                  className={`w-full px-4 py-3.5 text-left transition-colors block ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`truncate ${
                        em.isUnread ? 'font-bold text-slate-900' : 'font-medium text-slate-700'
                      }`}
                    >
                      {em.fromName || em.fromEmail}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {em.isUnread && <span className="font-semibold text-blue-700">Unread</span>}
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatEmailTimestamp(em.timestamp)}
                      </span>
                    </div>
                  </div>
                  <p
                    className={`text-sm truncate mt-1 ${
                      em.isUnread ? 'font-semibold text-slate-900' : 'text-slate-800'
                    }`}
                  >
                    {em.subject}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{em.snippet}</p>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right pane: Thread detail & Reply Composer */}
      <div className="lg:col-span-7 flex flex-col">
        {!selectedEmail ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500">
            <Mail className="w-8 h-8 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-700">Select an email to inspect</p>
            <p className="text-xs text-slate-500 mt-1">
              Read the full conversation thread, schedule a meeting, or draft an AI reply.
            </p>
          </div>
        ) : (
          <>
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                  {selectedEmail.subject}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {selectedEmail.fromName} &lt;{selectedEmail.fromEmail}&gt;
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const slot = freeSlots[0];
                    const defaultStart =
                      slot?.start ??
                      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
                    const defaultEnd =
                      slot?.end ??
                      new Date(new Date(defaultStart).getTime() + 30 * 60 * 1000).toISOString();
                    onOpenConfirm({
                      kind: 'schedule_meeting',
                      payload: {
                        summary: `Meeting: ${selectedEmail.subject.replace(/^Re:\s*/i, '')}`,
                        startIso: defaultStart,
                        endIso: defaultEnd,
                        attendees: [selectedEmail.fromEmail],
                        description: `Scheduled from email thread with ${selectedEmail.fromName}.`,
                        createMeetLink: true,
                      },
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Schedule
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenConfirm({
                      kind: 'create_follow_up',
                      payload: {
                        title: `Follow up: ${selectedEmail.subject}`,
                        contactName: selectedEmail.fromName || selectedEmail.fromEmail,
                        contactEmail: selectedEmail.fromEmail,
                        threadId: selectedEmail.threadId,
                        subject: selectedEmail.subject,
                        dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
                          .toISOString()
                          .slice(0, 10),
                        notes: selectedEmail.snippet,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Follow-Up
                </button>
                {selectedEmail.isUnread && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenConfirm({
                        kind: 'modify_email',
                        payload: {
                          messageId: selectedEmail.id,
                          threadId: selectedEmail.threadId,
                          subject: selectedEmail.subject,
                          archive: false,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MailOpen className="w-3.5 h-3.5" />
                    Mark Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenConfirm({
                      kind: 'modify_email',
                      payload: {
                        messageId: selectedEmail.id,
                        threadId: selectedEmail.threadId,
                        subject: selectedEmail.subject,
                        archive: true,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Archive className="w-3.5 h-3.5" />
                  Archive
                </button>
              </div>
            </div>

            {/* Thread messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 max-h-[340px] bg-slate-50/50">
              {isLoadingThread ? (
                <div className="space-y-3">
                  <div className="h-24 bg-slate-100 rounded-lg animate-pulse" />
                </div>
              ) : (
                (selectedThread?.messages ?? [selectedEmail]).map((msg) => (
                  <div
                    key={msg.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {msg.fromName || msg.fromEmail}
                      </span>
                      <span className="font-mono tabular-nums">
                        {new Date(msg.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed max-w-[72ch]">
                      {msg.bodyText || msg.snippet}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Reply Composer */}
            <form onSubmit={handleReviewAndSend} className="p-5 border-t border-slate-200 space-y-3 bg-white">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={aiInstruction}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  placeholder="Optional guidance for AI reply (e.g., Suggest Thursday afternoon slots)..."
                  className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
                <button
                  type="button"
                  onClick={handleDraftWithAi}
                  disabled={isDrafting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isDrafting ? 'Drafting...' : 'Draft AI Reply'}
                </button>
              </div>

              {draftError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {draftError}
                </div>
              )}

              <textarea
                rows={4}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder={`Reply to ${selectedEmail.fromName || selectedEmail.fromEmail}...`}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 leading-relaxed"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 truncate">
                  To: {selectedEmail.fromEmail}
                </span>
                <button
                  type="submit"
                  disabled={!draftBody.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Review &amp; Send
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
