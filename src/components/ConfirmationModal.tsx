import { AlertTriangle, Calendar, Check, Mail, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  FollowUpPayload,
  ScheduleMeetingPayload,
  SendReplyPayload,
  UpdateMeetingPayload,
} from '../types';

export type ConfirmationAction =
  | {
      kind: 'send_reply';
      proposalId?: string;
      payload: SendReplyPayload;
    }
  | {
      kind: 'schedule_meeting';
      proposalId?: string;
      payload: ScheduleMeetingPayload;
    }
  | {
      kind: 'update_meeting';
      proposalId?: string;
      payload: UpdateMeetingPayload;
    }
  | {
      kind: 'delete_meeting';
      payload: { eventId: string; calendarId: string; summary: string; start: string };
    }
  | {
      kind: 'modify_email';
      proposalId?: string;
      payload: { messageId: string; threadId: string; subject: string; archive: boolean };
    }
  | {
      kind: 'create_follow_up';
      proposalId?: string;
      payload: FollowUpPayload;
    };

interface ConfirmationModalProps {
  action: ConfirmationAction | null;
  onClose: () => void;
  onConfirm: (editedAction: ConfirmationAction) => Promise<void>;
}

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromLocalDateTimeInput(localVal: string): string {
  if (!localVal) return new Date().toISOString();
  const d = new Date(localVal);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export function ConfirmationModal({ action, onClose, onConfirm }: ConfirmationModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editable states
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const [summary, setSummary] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [attendeesText, setAttendeesText] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [createMeetLink, setCreateMeetLink] = useState(true);

  const [followUpTitle, setFollowUpTitle] = useState('');
  const [followUpDue, setFollowUpDue] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');

  useEffect(() => {
    setError(null);
    setSubmitting(false);
    if (!action) return;

    if (action.kind === 'send_reply') {
      setTo(action.payload.to);
      setSubject(action.payload.subject);
      setBody(action.payload.body);
    } else if (action.kind === 'schedule_meeting') {
      setSummary(action.payload.summary);
      setStartLocal(toLocalDateTimeInput(action.payload.startIso));
      setEndLocal(toLocalDateTimeInput(action.payload.endIso));
      setAttendeesText(action.payload.attendees.join(', '));
      setDescription(action.payload.description || '');
      setLocation(action.payload.location || '');
      setCreateMeetLink(action.payload.createMeetLink ?? true);
    } else if (action.kind === 'update_meeting') {
      setSummary(action.payload.summary || '');
      setStartLocal(toLocalDateTimeInput(action.payload.startIso));
      setEndLocal(toLocalDateTimeInput(action.payload.endIso));
      setDescription(action.payload.description || '');
    } else if (action.kind === 'create_follow_up') {
      setFollowUpTitle(action.payload.title);
      setFollowUpDue(action.payload.dueAt.slice(0, 10));
      setFollowUpNotes(action.payload.notes);
    }
  }, [action]);

  if (!action) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      let edited: ConfirmationAction = action;
      if (action.kind === 'send_reply') {
        edited = {
          ...action,
          payload: {
            ...action.payload,
            to: to.trim(),
            subject: subject.trim(),
            body: body.trim(),
          },
        };
      } else if (action.kind === 'schedule_meeting') {
        edited = {
          ...action,
          payload: {
            ...action.payload,
            summary: summary.trim(),
            startIso: fromLocalDateTimeInput(startLocal),
            endIso: fromLocalDateTimeInput(endLocal),
            attendees: attendeesText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            description: description.trim(),
            location: location.trim() || undefined,
            createMeetLink,
          },
        };
      } else if (action.kind === 'update_meeting') {
        edited = {
          ...action,
          payload: {
            ...action.payload,
            summary: summary.trim() || undefined,
            startIso: startLocal ? fromLocalDateTimeInput(startLocal) : undefined,
            endIso: endLocal ? fromLocalDateTimeInput(endLocal) : undefined,
            description: description.trim(),
          },
        };
      } else if (action.kind === 'create_follow_up') {
        edited = {
          ...action,
          payload: {
            ...action.payload,
            title: followUpTitle.trim(),
            dueAt: followUpDue,
            notes: followUpNotes.trim(),
          },
        };
      }

      await onConfirm(edited);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const titleMap: Record<ConfirmationAction['kind'], string> = {
    send_reply: 'Confirm Email Send',
    schedule_meeting: 'Confirm Calendar Meeting',
    update_meeting: 'Confirm Meeting Update',
    delete_meeting: 'Confirm Meeting Cancellation',
    modify_email: action.kind === 'modify_email' && action.payload.archive
      ? 'Confirm Archive Email'
      : 'Confirm Mark as Read',
    create_follow_up: 'Confirm Follow-Up Reminder',
  };

  const confirmLabelMap: Record<ConfirmationAction['kind'], string> = {
    send_reply: 'Confirm & Send Email',
    schedule_meeting: 'Confirm & Schedule Meeting',
    update_meeting: 'Confirm & Update Event',
    delete_meeting: 'Cancel & Remove Event',
    modify_email: action.kind === 'modify_email' && action.payload.archive
      ? 'Confirm & Archive'
      : 'Confirm & Mark Read',
    create_follow_up: 'Save Follow-Up',
  };

  const isDestructive = action.kind === 'delete_meeting';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {action.kind === 'send_reply' && <Mail className="w-4 h-4 text-blue-700" />}
            {(action.kind === 'schedule_meeting' || action.kind === 'update_meeting') && (
              <Calendar className="w-4 h-4 text-blue-700" />
            )}
            {action.kind === 'delete_meeting' && <Trash2 className="w-4 h-4 text-red-600" />}
            {action.kind === 'modify_email' && <Check className="w-4 h-4 text-blue-700" />}
            <h2 id="confirm-modal-title" className="font-display text-base font-semibold text-slate-900">
              {titleMap[action.kind]}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Review the exact details below before applying this change to your Google Workspace
              account.
            </span>
          </div>

          {action.kind === 'send_reply' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">To</label>
                <input
                  type="text"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Message Body</label>
                <textarea
                  rows={7}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 leading-relaxed"
                />
              </div>
            </div>
          )}

          {(action.kind === 'schedule_meeting' || action.kind === 'update_meeting') && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Meeting Title
                </label>
                <input
                  type="text"
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start</label>
                  <input
                    type="datetime-local"
                    required
                    value={startLocal}
                    onChange={(e) => setStartLocal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End</label>
                  <input
                    type="datetime-local"
                    required
                    value={endLocal}
                    onChange={(e) => setEndLocal(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  />
                </div>
              </div>
              {action.kind === 'schedule_meeting' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Attendees (comma-separated emails)
                    </label>
                    <input
                      type="text"
                      value={attendeesText}
                      onChange={(e) => setAttendeesText(e.target.value)}
                      placeholder="colleague@company.com"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                    />
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <label htmlFor="meet-link-toggle" className="text-xs font-medium text-slate-700">
                      Attach Google Meet video conference link
                    </label>
                    <input
                      id="meet-link-toggle"
                      type="checkbox"
                      checked={createMeetLink}
                      onChange={(e) => setCreateMeetLink(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Agenda / Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            </div>
          )}

          {action.kind === 'delete_meeting' && (
            <div className="p-4 bg-red-50/60 border border-red-200 rounded-lg space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">{action.payload.summary}</p>
              <p className="text-xs font-mono tabular-nums text-slate-600">
                {new Date(action.payload.start).toLocaleString()}
              </p>
              <p className="text-xs text-red-700 pt-1">
                This will cancel the event on your primary Google Calendar and notify attendees.
              </p>
            </div>
          )}

          {action.kind === 'modify_email' && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <p className="text-sm font-semibold text-slate-900">{action.payload.subject}</p>
              <p className="text-xs text-slate-600">
                {action.payload.archive
                  ? 'This message will be marked as read and archived (removed from your Inbox label).'
                  : 'This message will be marked as read in Gmail.'}
              </p>
            </div>
          )}

          {action.kind === 'create_follow_up' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Follow-Up Title
                </label>
                <input
                  type="text"
                  required
                  value={followUpTitle}
                  onChange={(e) => setFollowUpTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                <input
                  type="date"
                  required
                  value={followUpDue}
                  onChange={(e) => setFollowUpDue(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isDestructive
                  ? 'bg-red-600 hover:bg-red-700 disabled:bg-red-400'
                  : 'bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400'
              }`}
            >
              {submitting ? 'Applying...' : confirmLabelMap[action.kind]}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
