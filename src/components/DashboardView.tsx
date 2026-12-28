import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Calendar,
  FileUp,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { AppView, DashboardSummary } from '../types.ts';

interface DashboardViewProps {
  data: DashboardSummary | null;
  loading: boolean;
  seeding: boolean;
  onNavigate: (view: AppView) => void;
  onResumeAttempt: (attemptId: number) => void;
  onViewResult: (attemptId: number) => void;
  onStartTest: (testId: number) => void;
  onSeedDemo: () => void;
}

export function DashboardView({
  data,
  loading,
  seeding,
  onNavigate,
  onResumeAttempt,
  onViewResult,
  onStartTest,
  onSeedDemo,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="lg:col-span-5 h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  const m = data?.metrics ?? {
    totalTestsCreated: 0,
    totalTestsAttempted: 0,
    avgAccuracy: 0,
    avgScorePercentage: 0,
    totalQuestions: 0,
    flaggedQuestions: 0,
  };

  const isBrandNew = m.totalQuestions === 0 && m.totalTestsCreated === 0;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Examination Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track extracted papers, active tests, accuracy trends, and upcoming schedules.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            Upload PDF
          </button>
          <button
            onClick={() => onNavigate('create')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create New Test
          </button>
        </div>
      </div>

      {/* Onboarding Banner for Empty Accounts */}
      {isBrandNew && (
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="max-w-xl">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Start with your own PDFs or load a demonstration mock pack
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Upload a question paper PDF and answer key to extract automatically, or populate
              12 sample competitive-exam questions (including Physics ray optics diagram, Hindi,
              Bengali, numerical, and multi-select items) to try the full CBT engine immediately.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onSeedDemo}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-600 text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {seeding ? 'Loading pack...' : 'Load Sample Exam Pack'}
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tests Created</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-2 tabular-nums">
            {m.totalTestsCreated}
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tests Attempted</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-2 tabular-nums">
            {m.totalTestsAttempted}
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Accuracy</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-2 tabular-nums">
            {m.avgAccuracy.toFixed(1)}%
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Score</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-2 tabular-nums">
            {m.avgScorePercentage.toFixed(1)}%
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Question Bank</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-2 tabular-nums">
            {m.totalQuestions}
          </p>
          {m.flaggedQuestions > 0 && (
            <button
              onClick={() => onNavigate('bank')}
              className="text-xs text-amber-700 dark:text-amber-400 hover:underline mt-1 cursor-pointer tabular-nums"
            >
              {m.flaggedQuestions} need review
            </button>
          )}
        </div>
      </div>

      {/* Continue Unfinished Tests */}
      {data && data.unfinishedAttempts.length > 0 && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Continue Unfinished Tests
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.unfinishedAttempts.map((a) => (
              <div
                key={a.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{a.testName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {a.examCategory} · {a.mode === 'practice' ? 'Untimed practice' : `${Math.ceil(a.remainingSeconds / 60)} min remaining`} · Started {new Date(a.startedAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={() => onResumeAttempt(a.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-600 text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resume Exam
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Score & Accuracy Progression
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Percentage score and accuracy across your submitted attempts
            </p>
          </div>
          {data && data.scoreProgression.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.scoreProgression}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="scorePct"
                    name="Score %"
                    stroke="#1d4ed8"
                    fill="#1d4ed8"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy %"
                    stroke="#059669"
                    fill="#059669"
                    fillOpacity={0.08}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
              <p>Complete your first test to visualize score progression over time.</p>
              <button
                onClick={() => onNavigate('tests')}
                className="mt-3 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Browse available tests
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Subject-Wise Accuracy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated accuracy across attempted questions
            </p>
          </div>
          {data && data.subjectPerformance.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subjectPerformance} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="subject"
                    width={110}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="accuracy" name="Accuracy %" fill="#1e40af" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
              Subject accuracy bars appear after submitting an examination.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Recent Activity + Scheduled Tests + Recent PDFs */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recent Test Activity */}
        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Test Activity
            </h2>
            <button
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              History <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {data && data.recentAttempts.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentAttempts.map((a) => (
                <button
                  key={a.id}
                  onClick={() =>
                    a.status === 'submitted' ? onViewResult(a.id) : onResumeAttempt(a.id)
                  }
                  className="w-full text-left py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:opacity-80 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {a.testName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {a.status === 'submitted' ? 'Submitted' : 'In progress'} · {new Date(a.startedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    {a.status === 'submitted' ? (
                      <>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {(a.percentage ?? 0).toFixed(1)}%
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Acc {(a.accuracy ?? 0).toFixed(0)}%
                        </p>
                      </>
                    ) : (
                      <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                        Resume
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No attempts recorded yet.
            </p>
          )}
        </div>

        {/* Upcoming Scheduled Tests */}
        <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Scheduled
            </h2>
            <button
              onClick={() => onNavigate('tests')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              All Tests
            </button>
          </div>
          {data && data.upcomingTests.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.upcomingTests.map((t) => (
                <div key={t.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {t.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 tabular-nums">
                        <Calendar className="w-3 h-3 shrink-0" />
                        {t.scheduledAt ? new Date(t.scheduledAt).toLocaleString() : 'Flexible'}
                      </p>
                    </div>
                    <button
                      onClick={() => onStartTest(t.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      <Play className="w-3 h-3" /> Start
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No future tests scheduled. Set a start date in Create Test to schedule mocks.
            </p>
          )}
        </div>

        {/* Recent Uploaded PDFs */}
        <div className="lg:col-span-3 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent PDFs
            </h2>
            <button
              onClick={() => onNavigate('upload')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Convert
            </button>
          </div>
          {data && data.recentPdfs.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentPdfs.map((pdf) => (
                <div key={pdf.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {pdf.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {pdf.totalExtracted} questions · {pdf.status === 'needs_review' ? `${pdf.flaggedCount} flagged` : pdf.status}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Uploaded question paper PDFs will appear here.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
