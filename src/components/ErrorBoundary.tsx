import React from 'react';

const CRASH_LOG_KEY = 'vaidyaforce_crash_log_v1';

export interface SanitizedCrashLog {
  timestamp: string;
  message: string;
}

export function getSanitizedCrashLogs(): SanitizedCrashLog[] {
  try {
    const raw = localStorage.getItem(CRASH_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearSanitizedCrashLogs(): void {
  try {
    localStorage.removeItem(CRASH_LOG_KEY);
  } catch {
    // ignore storage errors
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error) {
    const sanitized = (error?.message || 'Unexpected error').slice(0, 180);
    console.error('Application ErrorBoundary caught:', sanitized.slice(0, 120));
    try {
      const next: SanitizedCrashLog[] = [
        { timestamp: new Date().toISOString(), message: sanitized },
        ...getSanitizedCrashLogs(),
      ].slice(0, 15);
      localStorage.setItem(CRASH_LOG_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Something went wrong
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="min-h-[48px] w-full rounded-xl bg-[#0B5D5E] text-white font-medium text-sm px-4 py-2 hover:bg-[#094B4C] transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
