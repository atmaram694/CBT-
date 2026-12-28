import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Download, RotateCcw, Sparkles } from 'lucide-react';
import type { GradedQuestionResult, SubmittedAttemptResult } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { downloadResultPdfReport } from '../utils/pdfReport.ts';

interface ResultAnalyticsViewProps {
  result: SubmittedAttemptResult;
  onBack: () => void;
  onRetake: (testId: number) => void;
}

export function ResultAnalyticsView({ result, onBack, onRetake }: ResultAnalyticsViewProps) {
  const [filter, setFilter] = useState<'all' | 'correct' | 'incorrect' | 'unattempted'>('all');
  const [questionResults, setQuestionResults] = useState<GradedQuestionResult[]>(
    result.analytics.questionResults,
  );
  const [explainingId, setExplainingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pieData = [
    { name: 'Correct', value: result.correctCount, color: '#059669' },
    { name: 'Incorrect', value: result.incorrectCount, color: '#dc2626' },
    { name: 'Unattempted', value: result.unattemptedCount, color: '#94a3b8' },
  ].filter((d) => d.value > 0);

  const filteredQuestions = questionResults.filter((q) =>
    filter === 'all' ? true : q.outcome === filter,
  );

  const handleGenerateExplanation = async (questionId: number) => {
    setExplainingId(questionId);
    setError(null);
    try {
      const res = await authFetch(`/api/questions/${questionId}/ai-explain`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate explanation.');
      setQuestionResults((prev) =>
        prev.map((q) =>
          q.questionId === questionId
            ? {
                ...q,
                explanation: data.question.explanation,
                isAiExplanation: true,
              }
            : q,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI explanation.');
    } finally {
      setExplainingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </button>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {result.testName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {result.examCategory} · Submitted {new Date(result.submittedAt).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onRetake(result.testId)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" /> Retake Test
          </button>
          <button
            onClick={() =>
              downloadResultPdfReport({
                ...result,
                analytics: { ...result.analytics, questionResults },
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Download PDF Report
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 lg:col-span-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Marks Obtained</p>
          <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {result.totalMarks.toFixed(2)}{' '}
            <span className="text-base font-normal text-slate-400">
              / {result.maxMarks.toFixed(2)}
            </span>
          </p>
          <p className="text-xs text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
            {result.percentage.toFixed(1)}% score
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Accuracy</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {result.accuracy.toFixed(1)}%
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Correct / Wrong</p>
          <p className="text-2xl font-semibold mt-1 tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">{result.correctCount}</span>
            <span className="text-slate-400 mx-1">/</span>
            <span className="text-red-700 dark:text-red-400">{result.incorrectCount}</span>
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Unattempted</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {result.unattemptedCount}
          </p>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Time / Avg Q</p>
          <p className="text-xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
            {Math.floor(result.timeConsumedSec / 60)}m {result.timeConsumedSec % 60}s
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {result.analytics.avgTimePerQuestionSec.toFixed(1)}s per Q
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Score Breakdown
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-4 text-xs text-slate-600 dark:text-slate-300 mt-2 tabular-nums">
            <span>Correct: {result.correctCount}</span>
            <span>Wrong: {result.incorrectCount}</span>
            <span>Skipped: {result.unattemptedCount}</span>
          </div>
        </div>

        <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Subject-Wise Performance
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.analytics.bySubject}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="subject" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="accuracy" name="Accuracy %" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Difficulty-Wise Accuracy
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.analytics.byDifficulty}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="difficulty" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="accuracy" name="Accuracy %" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Strong & Weak Topics + Time Table */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
            Strong & Weak Topics
          </h2>
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-1">
                Strong Chapters (≥ 70% accuracy)
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                {result.analytics.strongTopics.length
                  ? result.analytics.strongTopics.join(' · ')
                  : 'Complete more questions to identify strong chapters.'}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-red-700 dark:text-red-400 mb-1">
                Focus Chapters (Needs Revision)
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                {result.analytics.weakTopics.length
                  ? result.analytics.weakTopics.join(' · ')
                  : 'No weak chapters detected in this attempt.'}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
            Time Management by Subject
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {result.analytics.bySubject.map((sub) => (
              <div key={sub.subject} className="py-2 flex items-center justify-between tabular-nums">
                <span className="text-slate-800 dark:text-slate-200">{sub.subject}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {sub.avgTimeSec.toFixed(1)}s/Q · Score {sub.score.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Question-Wise Comparison & Explanations */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Question-Wise Review & Solutions
          </h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
            {(['all', 'correct', 'incorrect', 'unattempted'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-md font-medium capitalize cursor-pointer ${
                  filter === tab
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredQuestions.map((q, idx) => (
            <div key={q.questionId} className="p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Q{q.questionNumber || idx + 1}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{q.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.chapter}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>{q.timeSpentSec}s spent</span>
                </div>
                <span
                  className={`font-semibold ${
                    q.outcome === 'correct'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : q.outcome === 'incorrect'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-500'
                  }`}
                >
                  {q.outcome.toUpperCase()} ({q.marksAwarded >= 0 ? '+' : ''}
                  {q.marksAwarded})
                </span>
              </div>

              <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                {q.questionText}
              </p>

              {q.imageUrl && (
                <img
                  src={q.imageUrl}
                  alt={q.diagramDescription || 'Question diagram'}
                  referrerPolicy="no-referrer"
                  className="max-h-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 object-contain"
                />
              )}

              <div className="flex flex-wrap items-center gap-5 text-xs">
                <span>
                  Your Answer:{' '}
                  <strong
                    className={`font-mono ${
                      q.outcome === 'correct'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : q.outcome === 'incorrect'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {q.userAnswer.length ? q.userAnswer.join(', ') : 'Unattempted'}
                  </strong>
                </span>
                <span>
                  Correct Answer:{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {q.correctAnswer.length ? q.correctAnswer.join(', ') : 'Unset'}
                  </strong>
                </span>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm">
                {q.explanation ? (
                  <>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {q.isAiExplanation ? 'AI-Generated Explanation' : 'Source Solution'}
                    </p>
                    <p className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {q.explanation}
                    </p>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      No solution explanation was attached in the source PDF.
                    </span>
                    <button
                      onClick={() => handleGenerateExplanation(q.questionId)}
                      disabled={explainingId === q.questionId}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {explainingId === q.questionId
                        ? 'Generating...'
                        : 'Generate AI Explanation'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
