import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Link2,
  Play,
  RotateCcw,
  Shield,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { AttemptHistoryItem, TestItem } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface TestsListViewProps {
  tests: TestItem[];
  onRefresh: () => void;
  onStartTest: (testId: number, mode?: 'timed' | 'practice', forceNew?: boolean) => void;
  onResumeAttempt: (attemptId: number) => void;
  onViewResult: (attemptId: number) => void;
  onStartQuickDrill: (kind: 'bookmarked' | 'incorrect' | 'unattempted') => void;
  onCreateClick: () => void;
}

export function TestsListView({
  tests,
  onRefresh,
  onStartTest,
  onResumeAttempt,
  onViewResult,
  onStartQuickDrill,
  onCreateClick,
}: TestsListViewProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleToggleShare = async (test: TestItem) => {
    setError(null);
    try {
      const nextShared = !test.isPublicShared;
      const res = await authFetch(`/api/tests/${test.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublicShared: nextShared }),
      });
      if (!res.ok) throw new Error('Could not update sharing setting.');
      onRefresh();
      if (nextShared && test.shareCode) {
        const shareUrl = `${window.location.origin}/?share=${test.shareCode}`;
        await navigator.clipboard?.writeText(shareUrl).catch(() => {});
        setCopiedId(test.id);
        window.setTimeout(() => setCopiedId(null), 2500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sharing failed.');
    }
  };

  const handleCopyShareLink = async (test: TestItem) => {
    if (!test.shareCode) return;
    const shareUrl = `${window.location.origin}/?share=${test.shareCode}`;
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedId(test.id);
    window.setTimeout(() => setCopiedId(null), 2500);
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/tests/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete test.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Tests & Practice Modes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Launch full-length CBT mocks, untimed practice sessions, or targeted revision drills.
          </p>
        </div>
        <button
          onClick={onCreateClick}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Create New Test
        </button>
      </div>

      {/* Targeted Practice Drills */}
      <div className="grid sm:grid-cols-3 gap-4">
        <button
          onClick={() => onStartQuickDrill('bookmarked')}
          className="text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors cursor-pointer"
        >
          <Bookmark className="w-5 h-5 text-blue-600 dark:text-blue-400 mb-2" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Bookmarked Drill
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Build an instant practice session from saved questions.
          </p>
        </button>
        <button
          onClick={() => onStartQuickDrill('incorrect')}
          className="text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors cursor-pointer"
        >
          <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 mb-2" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Incorrect Questions
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Re-attempt every question you answered wrongly before.
          </p>
        </button>
        <button
          onClick={() => onStartQuickDrill('unattempted')}
          className="text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-2" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Unattempted Review
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Practice questions skipped in previous examinations.
          </p>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {tests.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No tests created yet. Create a test from your question bank or load the sample exam pack
            from the dashboard.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {tests.map((test) => (
            <div
              key={test.id}
              className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {test.examCategory} · {test.mode}
                      {test.isPublicShared ? ' · Shared link active' : ''}
                    </p>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-1">
                      {test.name}
                    </h3>
                  </div>
                  <button
                    onClick={() => handleDelete(test.id)}
                    title="Delete test"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {test.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 line-clamp-2">
                    {test.description}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-3 tabular-nums">
                  <span>{test.questionIdsJson.length} questions</span>
                  <span aria-hidden="true">·</span>
                  <span>{test.durationMinutes} min</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    +{test.marksCorrect} / -{test.marksIncorrect}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{test.attemptCount ?? 0} attempts</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                {test.inProgressAttemptId ? (
                  <button
                    onClick={() => onResumeAttempt(test.inProgressAttemptId!)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-600 text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Resume Exam
                  </button>
                ) : (
                  <button
                    onClick={() => onStartTest(test.id, 'timed', true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Timed Test
                  </button>
                )}
                <button
                  onClick={() => onStartTest(test.id, 'practice', true)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Practice Mode
                </button>
                {test.latestAttemptId && (
                  <button
                    onClick={() => onViewResult(test.latestAttemptId!)}
                    className="px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Last Result
                  </button>
                )}
                <button
                  onClick={() =>
                    test.isPublicShared ? handleCopyShareLink(test) : handleToggleShare(test)
                  }
                  onDoubleClick={() => handleToggleShare(test)}
                  title={
                    test.isPublicShared
                      ? 'Copy share link (double-click to disable)'
                      : 'Enable private share link'
                  }
                  className="ml-auto inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  {copiedId === test.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" /> {test.isPublicShared ? 'Copy Link' : 'Share'}
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface HistoryViewProps {
  attempts: AttemptHistoryItem[];
  onViewResult: (attemptId: number) => void;
  onResumeAttempt: (attemptId: number) => void;
  onRetakeTest: (testId: number) => void;
}

export function HistoryView({
  attempts,
  onViewResult,
  onResumeAttempt,
  onRetakeTest,
}: HistoryViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Test History & Progress
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Review every attempt, compare scores over time, or retake previous examinations.
        </p>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {attempts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No exam attempts yet. Launch any test from the dashboard or Tests page.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5 font-medium">Examination</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium text-right">Accuracy</th>
                  <th className="py-3 px-4 font-medium text-right">Time</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {attempts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900 dark:text-white">{a.testName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {a.examCategory} · {a.mode}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {new Date(a.startedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span
                        className={
                          a.status === 'submitted'
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-amber-700 dark:text-amber-400 font-medium'
                        }
                      >
                        {a.status === 'submitted' ? 'Submitted' : 'In progress'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-900 dark:text-white">
                      {a.status === 'submitted'
                        ? `${(a.totalMarks ?? 0).toFixed(1)} / ${(a.maxMarks ?? 0).toFixed(1)} (${(a.percentage ?? 0).toFixed(1)}%)`
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                      {a.status === 'submitted' ? `${(a.accuracy ?? 0).toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {Math.floor(a.timeConsumedSec / 60)}m {a.timeConsumedSec % 60}s
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3">
                      {a.status === 'submitted' ? (
                        <>
                          <button
                            onClick={() => onViewResult(a.id)}
                            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                          >
                            Analytics
                          </button>
                          <button
                            onClick={() => onRetakeTest(a.testId)}
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                          >
                            Retake
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => onResumeAttempt(a.id)}
                          className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Resume
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

interface AdminData {
  totals: { users: number; tests: number; questions: number; submittedAttempts: number };
  users: Array<{ id: number; email: string; displayName: string | null; role: string; createdAt: string }>;
  tests: Array<{
    id: number;
    name: string;
    examCategory: string;
    durationMinutes: number;
    isPublicShared: boolean;
    ownerEmail: string;
    createdAt: string;
  }>;
}

export function AdminView() {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    authFetch('/api/admin/overview')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Admin access required.');
        setData(json);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load admin view.'));
  }, []);

  if (error) {
    return (
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-red-600 dark:text-red-400">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="text-sm text-slate-500">Loading platform administration...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <Shield className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Admin Console
        </h1>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Registered Users</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">{data.totals.users}</p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Total Tests</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">{data.totals.tests}</p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Questions Stored</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">{data.totals.questions}</p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Submitted Attempts</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">
            {data.totals.submittedAttempts}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold mb-4">Users</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {data.users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{u.displayName || u.email}</p>
                  <p className="text-xs text-slate-500 truncate">{u.email}</p>
                </div>
                <span className="text-xs text-slate-500 capitalize shrink-0">{u.role}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold mb-4">All Examinations</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {data.tests.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium truncate">{t.name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {t.examCategory} · {t.ownerEmail}
                  </p>
                </div>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {t.durationMinutes} min
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
