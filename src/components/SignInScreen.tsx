import { ArrowRight, Calendar, CheckCircle2, Clock, Mail } from 'lucide-react';
import { useState } from 'react';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  onEnterDemo: () => void;
  isLoading: boolean;
  error: string | null;
  reconnectingEmail?: string | null;
}

export function SignInScreen({
  onSignIn,
  onEnterDemo,
  isLoading,
  error,
  reconnectingEmail,
}: SignInScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-200/80">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Cadence
        </span>
        <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
          Inbox &amp; Calendar Workspace
        </span>
      </header>

      <main className="w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 flex-1 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-blue-700 tracking-wide">
                Autonomous Executive Assistant
              </p>
              <h1
                className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.15]"
                style={{ textWrap: 'balance' }}
              >
                {reconnectingEmail
                  ? 'Reconnect your Google Workspace session'
                  : 'Keep your inbox clear and your calendar conflict-free'}
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                {reconnectingEmail
                  ? `Signed in as ${reconnectingEmail}. Grant fresh session access to load your live Gmail messages and Google Calendar schedule.`
                  : 'Cadence reads incoming messages, surfaces tasks requiring attention, checks real-time availability, and prepares meeting invites and replies for your approval.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 max-w-xl">
              <div className="flex items-start gap-3 p-4 bg-white border border-slate-200 rounded-xl">
                <Mail className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Triage &amp; Replies</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Reads incoming threads, extracts action items, and drafts context-aware replies.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 bg-white border border-slate-200 rounded-xl">
                <Calendar className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Schedule &amp; Slots</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Checks live calendars, identifies conflict-free windows, and creates invites.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 bg-white border border-slate-200 rounded-xl">
                <Clock className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Follow-Up Tracking</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Tracks awaiting-reply threads and prepares timely follow-up nudges.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-4 bg-white border border-slate-200 rounded-xl">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Approval First</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Every email send and calendar change requires your explicit confirmation.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isLoading}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-state"></div>
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isLoading ? 'Connecting to Google...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onEnterDemo}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 h-[44px] px-5 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  Try Demo Mode
                  <ArrowRight className="w-4 h-4 text-slate-600" />
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="max-w-xl p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700"
                >
                  {error}
                </div>
              )}

              <p className="text-xs text-slate-500 max-w-md">
                Connect Gmail &amp; Google Calendar for live sync, or launch Demo Mode with sample
                emails, events, and 30-day analytics.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex">
            <div className="relative w-full min-h-[320px] lg:min-h-[460px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/executive_desk_stilllife_1796006287117.jpg"
                  alt="Minimalist executive desk with planner, pen, and morning light"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-blue-50 flex flex-col items-center justify-center p-8 text-center">
                  <Calendar className="w-10 h-10 text-slate-500 mb-3" />
                  <p className="font-display text-sm font-semibold text-slate-700">
                    Cadence Executive Workspace
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent text-white">
                <p className="font-display text-sm font-semibold">
                  Unified Correspondence &amp; Scheduling
                </p>
                <p className="text-xs text-slate-200 mt-1">
                  Gmail triage · Calendar conflict checks · Confirmed execution
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-4 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
        <span>Cadence Assistant</span>
        <span>Gmail &amp; Google Calendar Integration</span>
      </footer>
    </div>
  );
}
