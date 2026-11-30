import { BarChart3, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FollowUpItem, WorkspaceAnalytics } from '../types';

interface AnalyticsViewProps {
  analytics: WorkspaceAnalytics | null;
  followUps: FollowUpItem[];
  isLoading: boolean;
  onRefresh: () => Promise<void>;
}

type EmailGranularity = 'daily' | 'grouped';

export function AnalyticsView({
  analytics,
  followUps,
  isLoading,
  onRefresh,
}: AnalyticsViewProps) {
  const [emailGranularity, setEmailGranularity] = useState<EmailGranularity>('daily');

  const emailChartData = useMemo(() => {
    if (!analytics) return [];
    if (emailGranularity === 'daily') return analytics.dailyEmails;

    // Group 30 days into 5 six-day buckets
    const grouped: Array<{ label: string; received: number; sent: number; unread: number }> = [];
    for (let i = 0; i < analytics.dailyEmails.length; i += 6) {
      const slice = analytics.dailyEmails.slice(i, i + 6);
      if (slice.length === 0) continue;
      const first = slice[0];
      const last = slice[slice.length - 1];
      grouped.push({
        label: slice.length === 1 ? first.label : `${first.label} – ${last.label}`,
        received: slice.reduce((sum, d) => sum + d.received, 0),
        sent: slice.reduce((sum, d) => sum + d.sent, 0),
        unread: slice.reduce((sum, d) => sum + d.unread, 0),
      });
    }
    return grouped;
  }, [analytics, emailGranularity]);

  const meetingBreakdownData = useMemo(() => {
    if (!analytics) return [];
    return [
      { status: 'Accepted', count: analytics.meetingSummary.acceptedCount },
      { status: 'Tentative', count: analytics.meetingSummary.tentativeCount },
      { status: 'Declined', count: analytics.meetingSummary.declinedCount },
      { status: 'Pending', count: analytics.meetingSummary.pendingCount },
    ];
  }, [analytics]);

  // Merge Gmail thread reply completion speed with completed Follow-Up task speed over the last 30 days
  const { combinedSpeedSeries, avgCompletionHours, totalCompletedTasks } = useMemo(() => {
    const completedFollowUps = followUps.filter((f) => f.status === 'completed');
    const dayTotals = new Map<string, { hoursSum: number; count: number }>();

    let fuHoursSum = 0;
    let fuCount = 0;

    for (const fu of completedFollowUps) {
      const endMs = fu.completedAt ? Date.parse(fu.completedAt) : Date.now();
      const startMs = Date.parse(fu.createdAt);
      if (Number.isNaN(endMs) || Number.isNaN(startMs)) continue;
      const hours = Math.max(0.1, (endMs - startMs) / (1000 * 60 * 60));
      fuHoursSum += hours;
      fuCount += 1;

      const d = new Date(endMs);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const existing = dayTotals.get(key) ?? { hoursSum: 0, count: 0 };
      existing.hoursSum += hours;
      existing.count += 1;
      dayTotals.set(key, existing);
    }

    const baseSeries = analytics?.dailyReplySpeed ?? [];
    const merged = baseSeries.map((day) => {
      const fuDay = dayTotals.get(day.date);
      const totalCount = day.completedCount + (fuDay?.count ?? 0);
      const replyHoursSum = day.avgHours * day.completedCount;
      const combinedHoursSum = replyHoursSum + (fuDay?.hoursSum ?? 0);
      const avgHours =
        totalCount > 0 ? Number((combinedHoursSum / totalCount).toFixed(1)) : 0;

      return {
        date: day.date,
        label: day.label,
        completedCount: totalCount,
        avgHours,
      };
    });

    const threadCount = analytics?.speedSummary.resolvedThreadsCount ?? 0;
    const threadHours = (analytics?.speedSummary.avgReplyHours ?? 0) * threadCount;
    const totalCount = threadCount + fuCount;
    const overallAvg =
      totalCount > 0 ? Number(((threadHours + fuHoursSum) / totalCount).toFixed(1)) : 0;

    return {
      combinedSpeedSeries: merged,
      avgCompletionHours: overallAvg,
      totalCompletedTasks: totalCount,
    };
  }, [analytics, followUps]);

  const totalFollowUpsCompleted = followUps.filter((f) => f.status === 'completed').length;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            30-Day Productivity &amp; Schedule Analytics
          </h2>
          <p className="text-xs text-slate-500">
            Live metrics computed from your Gmail correspondence, Google Calendar invites, and
            completed tasks over the last 30 days.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          {isLoading ? 'Refreshing...' : 'Refresh Analytics'}
        </button>
      </div>

      {/* KPI Summary Strip */}
      <section aria-label="30-day KPI summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">30-Day Email Volume</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {analytics
              ? analytics.emailSummary.totalReceived + analytics.emailSummary.totalSent
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {analytics
              ? `${analytics.emailSummary.totalReceived} in · ${analytics.emailSummary.totalSent} sent · ${analytics.emailSummary.dailyAvg}/day`
              : 'Waiting for sync'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Meeting Acceptance Rate</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {analytics ? `${analytics.meetingSummary.acceptanceRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {analytics
              ? `${analytics.meetingSummary.acceptedCount} accepted of ${analytics.meetingSummary.totalEvents} events`
              : 'Waiting for sync'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Avg. Completion Speed</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {analytics ? `${avgCompletionHours}h` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {analytics
              ? `Across ${totalCompletedTasks} replies & tasks`
              : 'Waiting for sync'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Follow-Ups Completed</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalFollowUpsCompleted}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            of {followUps.length} tracked item{followUps.length === 1 ? '' : 's'}
          </p>
        </div>
      </section>

      {isLoading && !analytics ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={`bg-white border border-slate-200 rounded-xl p-6 h-80 animate-pulse ${
                i === 1 ? 'lg:col-span-2' : ''
              }`}
            />
          ))}
        </div>
      ) : !analytics ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <BarChart3 className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-800">Analytics not loaded yet</p>
          <p className="text-xs text-slate-500">
            Click &ldquo;Refresh Analytics&rdquo; to compute your 30-day Gmail and Calendar metrics.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Chart 1: 30-Day Email Volume */}
          <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Email Volume (Last 30 Days)
                </h3>
                <p className="text-xs text-slate-500">
                  Incoming received messages vs. outgoing sent messages
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEmailGranularity('daily')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    emailGranularity === 'daily'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setEmailGranularity('grouped')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    emailGranularity === 'grouped'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  6-Day Windows
                </button>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={emailChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    interval={emailGranularity === 'daily' ? 4 : 0}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="received"
                    name="Received"
                    fill="#1D4ED8"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="sent"
                    name="Sent"
                    fill="#0F172A"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Chart 2: Meeting Acceptance Rates (Last 30 Days) */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Meeting Acceptance Rate (Last 30 Days)
              </h3>
              <p className="text-xs text-slate-500">
                Percentage of calendar events accepted across 6-day intervals
              </p>
            </div>

            {analytics.meetingSummary.totalEvents === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                No calendar events recorded in the past 30 days.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={analytics.acceptanceTrend}
                      margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="acceptanceFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#16A34A" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="period"
                        tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        unit="%"
                        tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val) => [`${val ?? 0}%`, 'Acceptance Rate']}
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="acceptanceRate"
                        name="Acceptance Rate"
                        stroke="#16A34A"
                        strokeWidth={2}
                        fill="url(#acceptanceFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="h-28 w-full pt-2 border-t border-slate-100">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={meetingBreakdownData}
                      layout="vertical"
                      margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
                    >
                      <XAxis type="number" hide />
                      <YAxis
                        type="category"
                        dataKey="status"
                        width={70}
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" name="Events" fill="#334155" radius={[0, 4, 4, 0]} barSize={14} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </section>

          {/* Chart 3: Task & Reply Completion Speed */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Task &amp; Reply Completion Speed (Last 30 Days)
              </h3>
              <p className="text-xs text-slate-500">
                Resolved threads &amp; completed follow-ups alongside average turnaround time (hours)
              </p>
            </div>

            {totalCompletedTasks === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center text-xs text-slate-500 px-6">
                <p>No completed follow-ups or replied email threads detected in the past 30 days.</p>
                <p className="mt-1">
                  Reply to threads or mark follow-ups complete to track resolution speed.
                </p>
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={combinedSpeedSeries}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                      interval={4}
                    />
                    <YAxis
                      yAxisId="left"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      unit="h"
                      tick={{ fontSize: 11, fill: '#D97706', fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="completedCount"
                      name="Completed Tasks & Replies"
                      fill="#1D4ED8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="avgHours"
                      name="Avg. Speed (hrs)"
                      stroke="#D97706"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: '#D97706' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
