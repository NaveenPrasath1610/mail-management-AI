import {
  Calendar,
  CalendarPlus,
  Clock,
  Edit3,
  ExternalLink,
  RefreshCw,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CalendarEvent, CalendarInfo, FreeSlot } from '../types';
import type { ConfirmationAction } from './ConfirmationModal';

interface CalendarViewProps {
  calendars: CalendarInfo[];
  events: CalendarEvent[];
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  onOpenConfirm: (action: ConfirmationAction) => void;
}

function computeClientSlots(
  events: CalendarEvent[],
  durationMinutes: number
): FreeSlot[] {
  const slots: FreeSlot[] = [];
  const now = new Date();
  const busyRanges = events
    .filter((ev) => !ev.isAllDay && ev.start && ev.end)
    .map((ev) => ({
      start: new Date(ev.start).getTime(),
      end: new Date(ev.end).getTime(),
    }))
    .sort((a, b) => a.start - b.start);

  for (let d = 0; d < 7; d++) {
    const day = new Date(now);
    day.setDate(now.getDate() + d);
    const dow = day.getDay();
    if (dow === 0 || dow === 6) continue;

    const wStart = new Date(day);
    wStart.setHours(9, 0, 0, 0);
    const wEnd = new Date(day);
    wEnd.setHours(17, 30, 0, 0);

    const thirty = 30 * 60 * 1000;
    let cursor = Math.max(wStart.getTime(), now.getTime() + 15 * 60 * 1000);
    cursor = Math.ceil(cursor / thirty) * thirty;
    const endMs = wEnd.getTime();
    if (cursor >= endMs) continue;

    for (const busy of busyRanges) {
      if (busy.end <= cursor) continue;
      if (busy.start >= endMs) break;

      if (busy.start - cursor >= durationMinutes * 60 * 1000) {
        const slotEnd = cursor + durationMinutes * 60 * 1000;
        slots.push({
          start: new Date(cursor).toISOString(),
          end: new Date(slotEnd).toISOString(),
          durationMinutes,
          label: formatSlot(cursor, slotEnd),
        });
      }
      cursor = Math.max(cursor, busy.end);
    }

    if (endMs - cursor >= durationMinutes * 60 * 1000) {
      const slotEnd = cursor + durationMinutes * 60 * 1000;
      slots.push({
        start: new Date(cursor).toISOString(),
        end: new Date(slotEnd).toISOString(),
        durationMinutes,
        label: formatSlot(cursor, slotEnd),
      });
    }

    if (slots.length >= 12) break;
  }

  return slots.slice(0, 12);
}

function formatSlot(startMs: number, endMs: number): string {
  const s = new Date(startMs);
  const e = new Date(endMs);
  return `${s.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })} · ${s.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })} – ${e.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

export function CalendarView({
  calendars,
  events,
  isLoading,
  onRefresh,
  onOpenConfirm,
}: CalendarViewProps) {
  const [slotDuration, setSlotDuration] = useState(30);

  const groupedEvents = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const d = new Date(ev.start);
      const key = Number.isNaN(d.getTime())
        ? 'Upcoming'
        : d.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          });
      const arr = map.get(key) ?? [];
      arr.push(ev);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [events]);

  const openSlots = useMemo(
    () => computeClientSlots(events, slotDuration),
    [events, slotDuration]
  );

  const handleNewMeeting = () => {
    const firstSlot = openSlots[0];
    const startIso =
      firstSlot?.start ?? new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const endIso =
      firstSlot?.end ??
      new Date(new Date(startIso).getTime() + slotDuration * 60 * 1000).toISOString();
    onOpenConfirm({
      kind: 'schedule_meeting',
      payload: {
        summary: '',
        startIso,
        endIso,
        attendees: [],
        description: '',
        createMeetLink: true,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Schedule &amp; Availability (Next 14 Days)
          </h2>
          <p className="text-xs text-slate-500">
            {calendars.length} connected calendar{calendars.length === 1 ? '' : 's'} · Primary
            schedule synced
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Sync Calendar
          </button>
          <button
            type="button"
            onClick={handleNewMeeting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Schedule Meeting
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: Day-by-day events */}
        <div className="xl:col-span-8 space-y-4">
          {isLoading && events.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : groupedEvents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-800">No upcoming events</p>
              <p className="text-xs text-slate-500">
                Your primary Google Calendar is completely open for the next 14 days.
              </p>
              <button
                type="button"
                onClick={handleNewMeeting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                Schedule First Meeting
              </button>
            </div>
          ) : (
            groupedEvents.map(([dayLabel, dayEvents]) => (
              <section
                key={dayLabel}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="font-display text-xs font-semibold text-slate-700">
                    {dayLabel}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {dayEvents.length} event{dayEvents.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {dayEvents.map((ev) => {
                    const startStr = ev.isAllDay
                      ? 'All day'
                      : new Date(ev.start).toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                        });
                    const endStr = ev.isAllDay
                      ? ''
                      : new Date(ev.end).toLocaleTimeString('en-US', {
                          hour: 'numeric',
                          minute: '2-digit',
                        });
                    return (
                      <div
                        key={ev.id}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <div className="w-32 shrink-0 font-mono tabular-nums text-xs text-slate-600 pt-0.5">
                            {ev.isAllDay ? 'All day' : `${startStr} – ${endStr}`}
                          </div>
                          <div className="space-y-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {ev.summary}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              {ev.attendees.length > 0 && (
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <Users className="w-3 h-3" />
                                  {ev.attendees.length} attendee
                                  {ev.attendees.length === 1 ? '' : 's'}
                                </span>
                              )}
                              {ev.location && <span className="truncate">{ev.location}</span>}
                              {ev.hangoutLink && (
                                <a
                                  href={ev.hangoutLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                                >
                                  <Video className="w-3 h-3" />
                                  Google Meet
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        {!ev.isAllDay && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenConfirm({
                                  kind: 'update_meeting',
                                  payload: {
                                    eventId: ev.id,
                                    calendarId: ev.calendarId,
                                    summary: ev.summary,
                                    startIso: ev.start,
                                    endIso: ev.end,
                                    description: ev.description || '',
                                  },
                                })
                              }
                              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                              title="Reschedule or edit event"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenConfirm({
                                  kind: 'delete_meeting',
                                  payload: {
                                    eventId: ev.id,
                                    calendarId: ev.calendarId,
                                    summary: ev.summary,
                                    start: ev.start,
                                  },
                                })
                              }
                              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Cancel event"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Right 4 cols: Availability Finder */}
        <div className="xl:col-span-4">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Available Time Windows
                </h3>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {[15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setSlotDuration(mins)}
                    className={`flex-1 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors ${
                      slotDuration === mins
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {openSlots.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No open {slotDuration}-minute weekday slots available in business hours.
                </div>
              ) : (
                openSlots.map((slot) => (
                  <button
                    key={slot.start}
                    type="button"
                    onClick={() =>
                      onOpenConfirm({
                        kind: 'schedule_meeting',
                        payload: {
                          summary: 'Meeting',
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
                    <span className="text-xs font-semibold text-blue-700 whitespace-nowrap">
                      Book
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
