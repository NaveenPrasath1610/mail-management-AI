import { Check, Clock, Plus, Send, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FollowUpItem } from '../types';
import type { ConfirmationAction } from './ConfirmationModal';

interface FollowUpsViewProps {
  followUps: FollowUpItem[];
  onAddFollowUp: (item: Omit<FollowUpItem, 'id' | 'createdAt' | 'status'>) => void;
  onUpdateStatus: (id: string, status: FollowUpItem['status']) => void;
  onSnooze: (id: string, days: number) => void;
  onDelete: (id: string) => void;
  onDraftNudge: (item: FollowUpItem) => Promise<{ subject: string; body: string }>;
  onOpenConfirm: (action: ConfirmationAction) => void;
}

type FollowUpFilter = 'open' | 'snoozed' | 'completed';

export function FollowUpsView({
  followUps,
  onAddFollowUp,
  onUpdateStatus,
  onSnooze,
  onDelete,
  onDraftNudge,
  onOpenConfirm,
}: FollowUpsViewProps) {
  const [filter, setFilter] = useState<FollowUpFilter>('open');
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [dueAt, setDueAt] = useState(
    new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(
    () => followUps.filter((f) => f.status === filter),
    [followUps, filter]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddFollowUp({
      title: title.trim(),
      contactName: contactName.trim() || contactEmail.trim() || 'Contact',
      contactEmail: contactEmail.trim(),
      dueAt,
      notes: notes.trim(),
    });
    setTitle('');
    setContactName('');
    setContactEmail('');
    setNotes('');
    setShowAdd(false);
  };

  const handleDraftNudge = async (item: FollowUpItem) => {
    setDraftingId(item.id);
    setError(null);
    try {
      const draft = await onDraftNudge(item);
      onOpenConfirm({
        kind: 'send_reply',
        payload: {
          to: item.contactEmail,
          subject: draft.subject,
          body: draft.body,
          threadId: item.threadId,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate follow-up draft.');
    } finally {
      setDraftingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['open', 'snoozed', 'completed'] as const).map((tab) => {
            const count = followUps.filter((f) => f.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Follow-Up
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-semibold text-slate-900">
            New Follow-Up Tracker
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Task / Topic</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Confirm signed SOW from Acme team"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Name</label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Priya Nair"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="priya@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Context or next step if no reply arrives..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
            >
              Save Follow-Up
            </button>
          </div>
        </form>
      )}

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Clock className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              No {filter} follow-ups
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create follow-ups from any email thread, triage item, or ask the autonomous agent to
              track awaiting replies.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Follow-Up</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Due</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const isOverdue =
                    item.status === 'open' && item.dueAt < new Date().toISOString().slice(0, 10);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-5 max-w-md">
                        <p className="font-semibold text-slate-900">{item.title}</p>
                        {item.notes && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">{item.notes}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{item.contactName}</span>
                        {item.contactEmail && (
                          <span className="text-slate-400 block">{item.contactEmail}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums whitespace-nowrap">
                        <span className={isOverdue ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                          {item.dueAt}
                          {isOverdue ? ' · Overdue' : ''}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.contactEmail && item.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleDraftNudge(item)}
                              disabled={draftingId === item.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                            >
                              <Send className="w-3 h-3" />
                              {draftingId === item.id ? 'Drafting...' : 'Draft Nudge'}
                            </button>
                          )}
                          {item.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => onSnooze(item.id, 2)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              +2d
                            </button>
                          )}
                          {item.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(item.id, 'completed')}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                              title="Mark completed"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete follow-up"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
