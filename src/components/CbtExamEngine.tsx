import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import type {
  AttemptResponseEntry,
  LiveAttemptState,
  QuestionVisitStatus,
  SubmittedAttemptResult,
} from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface CbtExamEngineProps {
  initialState: LiveAttemptState;
  onSubmitted: (result: SubmittedAttemptResult) => void;
  onExit: () => void;
}

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function statusButtonClass(status: QuestionVisitStatus, isCurrent: boolean): string {
  const ring = isCurrent ? 'ring-2 ring-offset-2 ring-blue-600 dark:ring-offset-slate-900' : '';
  switch (status) {
    case 'answered':
      return `bg-emerald-600 text-white border-emerald-600 ${ring}`;
    case 'not_answered':
      return `bg-red-600 text-white border-red-600 ${ring}`;
    case 'marked_review':
      return `bg-purple-600 text-white border-purple-600 ${ring}`;
    case 'answered_marked':
      return `bg-purple-700 text-white border-purple-700 relative ${ring}`;
    default:
      return `bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 ${ring}`;
  }
}

function safeComputeExpression(expr: string): string {
  const clean = expr.replace(/[^0-9+\-*/().\s]/g, '').trim();
  if (!clean) return '0';
  // Tokenize and evaluate safely without eval()
  const tokens = clean.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) return 'Err';
  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const rhs = parseFactor();
      if (op === '/') {
        if (rhs === 0) throw new Error('div0');
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  };
  const parseFactor = (): number => {
    const tok = tokens[pos];
    if (tok === '(') {
      pos++;
      const val = parseExpr();
      if (tokens[pos] === ')') pos++;
      return val;
    }
    if (tok === '-') {
      pos++;
      return -parseFactor();
    }
    if (tok === '+') {
      pos++;
      return parseFactor();
    }
    const num = Number(tok);
    pos++;
    if (!Number.isFinite(num)) throw new Error('nan');
    return num;
  };

  try {
    const res = parseExpr();
    return Number.isFinite(res) ? String(Number(res.toFixed(6))) : 'Err';
  } catch {
    return 'Err';
  }
}

export function CbtExamEngine({ initialState, onSubmitted, onExit }: CbtExamEngineProps) {
  const isPractice = initialState.mode === 'practice';
  const cacheKey = `cbt_attempt_v1_${initialState.attemptId}`;

  const [questions, setQuestions] = useState(initialState.questions);
  const [responses, setResponses] = useState<Record<string, AttemptResponseEntry>>(() => {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.responses) return parsed.responses;
      }
    } catch {
      // ignore cache errors
    }
    return initialState.responses;
  });

  const [currentIdx, setCurrentIdx] = useState(() =>
    Math.min(Math.max(0, initialState.currentQuestionIndex), Math.max(0, initialState.questions.length - 1)),
  );
  const [remainingSeconds, setRemainingSeconds] = useState(initialState.remainingSeconds);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [calcExpr, setCalcExpr] = useState('');
  const [paletteOpenMobile, setPaletteOpenMobile] = useState(false);
  const [saveMessage, setSaveMessage] = useState('Progress saved');
  const [error, setError] = useState<string | null>(null);

  const responsesRef = useRef(responses);
  const remainingRef = useRef(remainingSeconds);
  const currentIdxRef = useRef(currentIdx);
  const submittedOnceRef = useRef(false);

  responsesRef.current = responses;
  remainingRef.current = remainingSeconds;
  currentIdxRef.current = currentIdx;

  const currentQuestion = questions[currentIdx];
  const currentEntry: AttemptResponseEntry = currentQuestion
    ? responses[String(currentQuestion.id)] || {
        selected: [],
        status: 'not_answered',
        timeSpentSec: 0,
      }
    : { selected: [], status: 'not_visited', timeSpentSec: 0 };

  const persistProgress = useCallback(
    async (
      nextResponses = responsesRef.current,
      nextIdx = currentIdxRef.current,
      nextRemaining = remainingRef.current,
    ) => {
      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ responses: nextResponses, currentIdx: nextIdx, remainingSeconds: nextRemaining }),
        );
      } catch {
        // ignore storage quota errors
      }
      try {
        const res = await authFetch(`/api/attempts/${initialState.attemptId}/save`, {
          method: 'PATCH',
          body: JSON.stringify({
            responses: nextResponses,
            currentQuestionIndex: nextIdx,
            remainingSeconds: nextRemaining,
          }),
        });
        if (res.ok) {
          setSaveMessage('Auto-saved');
        }
      } catch {
        setSaveMessage('Saved locally — will sync');
      }
    },
    [cacheKey, initialState.attemptId],
  );

  const handleFinalSubmit = useCallback(async () => {
    if (submittedOnceRef.current) return;
    submittedOnceRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/attempts/${initialState.attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          responses: responsesRef.current,
          remainingSeconds: remainingRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        submittedOnceRef.current = false;
        throw new Error(data.error || 'Submission failed. Please try again.');
      }
      localStorage.removeItem(cacheKey);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      onSubmitted(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit exam.');
      setSubmitting(false);
    }
  }, [cacheKey, initialState.attemptId, onSubmitted]);

  // Countdown + per-question time tracker
  useEffect(() => {
    const interval = window.setInterval(() => {
      const q = questions[currentIdxRef.current];
      if (q) {
        setResponses((prev) => {
          const cur = prev[String(q.id)] || { selected: [], status: 'not_answered', timeSpentSec: 0 };
          return {
            ...prev,
            [String(q.id)]: { ...cur, timeSpentSec: cur.timeSpentSec + 1 },
          };
        });
      }
      if (!isPractice) {
        setRemainingSeconds((prev) => {
          const next = Math.max(0, prev - 1);
          if (next === 0 && initialState.settings.autoSubmit) {
            handleFinalSubmit();
          }
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [questions, isPractice, initialState.settings.autoSubmit, handleFinalSubmit]);

  // Periodic background auto-save
  useEffect(() => {
    const saver = window.setInterval(() => {
      persistProgress();
    }, 10000);
    return () => window.clearInterval(saver);
  }, [persistProgress]);

  const counts = useMemo(() => {
    const tally = {
      answered: 0,
      not_answered: 0,
      marked_review: 0,
      answered_marked: 0,
      not_visited: 0,
    };
    questions.forEach((q) => {
      const st = responses[String(q.id)]?.status || 'not_visited';
      tally[st] += 1;
    });
    return tally;
  }, [questions, responses]);

  const activeSectionName = useMemo(() => {
    if (!currentQuestion) return 'General';
    const found = initialState.sections.find((s) => s.questionIds.includes(currentQuestion.id));
    return found?.name || currentQuestion.subject;
  }, [currentQuestion, initialState.sections]);

  const goToIndex = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= questions.length) return;
    if (!initialState.settings.allowRevisit && targetIdx < currentIdx) return;
    const targetQ = questions[targetIdx];
    setResponses((prev) => {
      const existing = prev[String(targetQ.id)];
      if (!existing || existing.status === 'not_visited') {
        const next = {
          ...prev,
          [String(targetQ.id)]: {
            selected: existing?.selected || [],
            status: 'not_answered' as QuestionVisitStatus,
            timeSpentSec: existing?.timeSpentSec || 0,
          },
        };
        persistProgress(next, targetIdx, remainingRef.current);
        return next;
      }
      persistProgress(prev, targetIdx, remainingRef.current);
      return prev;
    });
    setCurrentIdx(targetIdx);
    setPaletteOpenMobile(false);
  };

  const selectOption = (value: string) => {
    if (!currentQuestion) return;
    setResponses((prev) => {
      const cur = prev[String(currentQuestion.id)] || {
        selected: [],
        status: 'not_answered' as QuestionVisitStatus,
        timeSpentSec: 0,
      };
      let nextSelected: string[];
      if (currentQuestion.questionType === 'mcq') {
        nextSelected = [value];
      } else if (currentQuestion.questionType === 'multi_select') {
        nextSelected = cur.selected.includes(value)
          ? cur.selected.filter((v) => v !== value)
          : [...cur.selected, value];
      } else {
        nextSelected = value.trim() ? [value] : [];
      }
      const next = {
        ...prev,
        [String(currentQuestion.id)]: {
          ...cur,
          selected: nextSelected,
        },
      };
      return next;
    });
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    const hasAnswer = currentEntry.selected.length > 0 && currentEntry.selected[0] !== '';
    const nextStatus: QuestionVisitStatus = hasAnswer ? 'answered' : 'not_answered';
    const nextResponses = {
      ...responses,
      [String(currentQuestion.id)]: { ...currentEntry, status: nextStatus },
    };
    setResponses(nextResponses);
    const nextIdx = currentIdx < questions.length - 1 ? currentIdx + 1 : currentIdx;
    if (nextIdx !== currentIdx) {
      const nextQ = questions[nextIdx];
      if (!nextResponses[String(nextQ.id)] || nextResponses[String(nextQ.id)].status === 'not_visited') {
        nextResponses[String(nextQ.id)] = {
          selected: nextResponses[String(nextQ.id)]?.selected || [],
          status: 'not_answered',
          timeSpentSec: nextResponses[String(nextQ.id)]?.timeSpentSec || 0,
        };
      }
      setCurrentIdx(nextIdx);
    }
    persistProgress(nextResponses, nextIdx, remainingSeconds);
  };

  const handleMarkForReviewNext = () => {
    if (!currentQuestion) return;
    const hasAnswer = currentEntry.selected.length > 0 && currentEntry.selected[0] !== '';
    const nextStatus: QuestionVisitStatus = hasAnswer ? 'answered_marked' : 'marked_review';
    const nextResponses = {
      ...responses,
      [String(currentQuestion.id)]: { ...currentEntry, status: nextStatus },
    };
    setResponses(nextResponses);
    const nextIdx = currentIdx < questions.length - 1 ? currentIdx + 1 : currentIdx;
    if (nextIdx !== currentIdx) {
      setCurrentIdx(nextIdx);
    }
    persistProgress(nextResponses, nextIdx, remainingSeconds);
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    const nextResponses = {
      ...responses,
      [String(currentQuestion.id)]: {
        ...currentEntry,
        selected: [],
        status: 'not_answered' as QuestionVisitStatus,
      },
    };
    setResponses(nextResponses);
    persistProgress(nextResponses, currentIdx, remainingSeconds);
  };

  const toggleBookmark = async () => {
    if (!currentQuestion) return;
    const nextFlag = !currentQuestion.bookmarked;
    setQuestions((prev) =>
      prev.map((q) => (q.id === currentQuestion.id ? { ...q, bookmarked: nextFlag } : q)),
    );
    await authFetch(`/api/questions/${currentQuestion.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ bookmarked: nextFlag }),
    }).catch(() => {});
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  if (!currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This examination has no questions.
          </p>
          <button
            onClick={onExit}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const remainingToAttempt = questions.length - (counts.answered + counts.answered_marked);
  const lowTime = !isPractice && remainingSeconds <= 300;

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* TOP PANEL */}
      <header className="sticky top-0 z-30 h-16 bg-slate-900 text-white px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-slate-800">
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-semibold truncate">{initialState.testName}</h1>
          <p className="text-xs text-slate-300 truncate tabular-nums">
            {activeSectionName} · {remainingToAttempt} unanswered · {saveMessage}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-sm font-semibold tabular-nums ${
              isPractice
                ? 'bg-slate-800 text-slate-200'
                : lowTime
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-800 text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            {isPractice ? 'Untimed' : formatClock(remainingSeconds)}
          </div>

          {initialState.settings.enableCalculator && (
            <button
              onClick={() => setShowCalc((v) => !v)}
              title="On-screen calculator"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
            className="hidden sm:inline-flex p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={async () => {
              await persistProgress();
              onExit();
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 whitespace-nowrap cursor-pointer"
          >
            Save & Exit
          </button>
        </div>
      </header>

      {/* Section Bar */}
      {initialState.sections.length > 1 && (
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap">
            Sections:
          </span>
          {initialState.sections.map((sec) => {
            const firstIdx = questions.findIndex((q) => sec.questionIds.includes(q.id));
            const isActive = sec.name === activeSectionName;
            return (
              <button
                key={sec.name}
                disabled={!initialState.settings.allowNavigation}
                onClick={() => firstIdx >= 0 && goToIndex(firstIdx)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {sec.name} ({sec.questionIds.length})
              </button>
            );
          })}
          <button
            onClick={() => setPaletteOpenMobile(true)}
            className="lg:hidden ml-auto px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 whitespace-nowrap cursor-pointer"
          >
            Palette
          </button>
        </div>
      )}

      {error && (
        <div className="px-6 py-2.5 bg-red-600 text-white text-sm text-center">{error}</div>
      )}

      {/* MAIN BODY */}
      <div className="flex-1 grid lg:grid-cols-12 overflow-hidden">
        {/* LEFT QUESTION PALETTE */}
        <aside
          className={`${
            paletteOpenMobile ? 'fixed inset-0 z-40 flex' : 'hidden lg:flex'
          } lg:col-span-3 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-5 overflow-y-auto`}
        >
          <div className="flex items-center justify-between mb-4 lg:mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Question Palette
            </h2>
            <button
              onClick={() => setPaletteOpenMobile(false)}
              className="lg:hidden p-1 text-slate-500"
              aria-label="Close palette"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Status Legend */}
          <div className="grid grid-cols-2 gap-y-2 gap-x-2 text-xs text-slate-600 dark:text-slate-400 pb-4 mb-4 border-b border-slate-200 dark:border-slate-800 tabular-nums">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded text-[10px] font-semibold bg-emerald-600 text-white flex items-center justify-center">
                {counts.answered}
              </span>
              <span>Answered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded text-[10px] font-semibold bg-red-600 text-white flex items-center justify-center">
                {counts.not_answered}
              </span>
              <span>Not Answered</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
                {counts.not_visited}
              </span>
              <span>Not Visited</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded text-[10px] font-semibold bg-purple-600 text-white flex items-center justify-center">
                {counts.marked_review}
              </span>
              <span>Review</span>
            </div>
            <div className="flex items-center gap-2 col-span-2">
              <span className="w-5 h-5 rounded text-[10px] font-semibold bg-purple-700 text-white flex items-center justify-center relative">
                {counts.answered_marked}
                <span className="w-2 h-2 rounded-full bg-emerald-400 absolute -bottom-0.5 -right-0.5" />
              </span>
              <span>Answered & Marked for Review</span>
            </div>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2.5">
            {questions.map((q, idx) => {
              const st = responses[String(q.id)]?.status || 'not_visited';
              return (
                <button
                  key={q.id}
                  disabled={!initialState.settings.allowNavigation}
                  onClick={() => goToIndex(idx)}
                  className={`h-10 rounded-lg border text-xs font-semibold tabular-nums transition-transform active:scale-95 cursor-pointer disabled:opacity-60 ${statusButtonClass(
                    st,
                    idx === currentIdx,
                  )}`}
                >
                  {idx + 1}
                  {st === 'answered_marked' && (
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white absolute -bottom-1 -right-1" />
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* CENTER QUESTION PANEL */}
        <main className="lg:col-span-9 flex flex-col bg-white dark:bg-slate-900 overflow-y-auto">
          <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.subject}</span>
              <span aria-hidden="true">·</span>
              <span>
                {currentQuestion.questionType === 'multi_select'
                  ? 'Multiple Correct'
                  : currentQuestion.questionType === 'numerical'
                    ? 'Numerical'
                    : 'Single Choice'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                +{initialState.marksCorrect}
              </span>
              <span aria-hidden="true">/</span>
              <span className="text-red-700 dark:text-red-400 font-medium">
                -{initialState.marksIncorrect}
              </span>
            </div>

            <button
              onClick={toggleBookmark}
              className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                currentQuestion.bookmarked
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <Bookmark
                className="w-3.5 h-3.5"
                fill={currentQuestion.bookmarked ? 'currentColor' : 'none'}
              />
              {currentQuestion.bookmarked ? 'Bookmarked' : 'Bookmark'}
            </button>
          </div>

          <div className="flex-1 p-6 sm:p-10 max-w-4xl space-y-6">
            <p className="text-base sm:text-lg text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
              {currentQuestion.questionText}
            </p>

            {currentQuestion.imageUrl && (
              <figure className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white inline-block max-w-full">
                <img
                  src={currentQuestion.imageUrl}
                  alt={currentQuestion.diagramDescription || 'Question figure'}
                  referrerPolicy="no-referrer"
                  className="max-h-72 object-contain"
                />
                {currentQuestion.diagramDescription && (
                  <figcaption className="text-xs text-slate-500 mt-2">
                    {currentQuestion.diagramDescription}
                  </figcaption>
                )}
              </figure>
            )}

            {currentQuestion.questionType === 'numerical' ? (
              <div className="max-w-xs space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Enter Numerical Answer
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={currentEntry.selected[0] || ''}
                  onChange={(e) => selectOption(e.target.value)}
                  placeholder="Type your exact value"
                  className="w-full px-4 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-base text-slate-900 dark:text-white"
                />
              </div>
            ) : (
              <div className="space-y-3">
                {currentQuestion.options.map((opt) => {
                  const selected = currentEntry.selected.includes(opt.key);
                  const isMulti = currentQuestion.questionType === 'multi_select';
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => selectOption(opt.key)}
                      className={`w-full text-left flex items-start gap-3.5 p-4 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 ${isMulti ? 'rounded-md' : 'rounded-full'} border flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-blue-700 border-blue-700 text-white'
                            : 'border-slate-400 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <span className="text-sm sm:text-base leading-relaxed">{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* BOTTOM ACTION BAR */}
          <footer className="sticky bottom-0 z-20 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => goToIndex(currentIdx - 1)}
                disabled={currentIdx === 0 || !initialState.settings.allowRevisit}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <button
                onClick={handleClearResponse}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Clear Response
              </button>
              <button
                onClick={handleMarkForReviewNext}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-purple-700 hover:bg-purple-600 text-white cursor-pointer whitespace-nowrap"
              >
                Mark for Review & Next
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleSaveAndNext}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer whitespace-nowrap"
              >
                Save & Next <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowConfirm(true)}
                className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer whitespace-nowrap"
              >
                Submit Test
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Floating On-Screen Calculator */}
      {showCalc && (
        <div className="fixed bottom-20 right-6 z-40 w-64 rounded-xl bg-slate-900 border border-slate-700 p-4 shadow-xl text-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-300">Calculator</span>
            <button onClick={() => setShowCalc(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            value={calcExpr}
            onChange={(e) => setCalcExpr(e.target.value)}
            placeholder="0"
            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-right font-mono text-sm mb-3"
          />
          <div className="grid grid-cols-4 gap-1.5 text-xs font-mono">
            {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', 'C', '+'].map(
              (key) => (
                <button
                  key={key}
                  onClick={() => {
                    if (key === 'C') setCalcExpr('');
                    else setCalcExpr((prev) => prev + key);
                  }}
                  className="py-2 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
                >
                  {key}
                </button>
              ),
            )}
            <button
              onClick={() => setCalcExpr((prev) => safeComputeExpression(prev))}
              className="col-span-4 py-2 rounded bg-blue-600 hover:bg-blue-500 font-semibold cursor-pointer"
            >
              =
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Submit Examination?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Review your attempt summary before final evaluation. Once submitted, responses cannot
              be modified.
            </p>
            <div className="grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Answered</p>
                <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400">
                  {counts.answered + counts.answered_marked}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Not Answered</p>
                <p className="text-lg font-semibold text-red-700 dark:text-red-400">
                  {counts.not_answered}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Marked for Review</p>
                <p className="text-lg font-semibold text-purple-700 dark:text-purple-400">
                  {counts.marked_review + counts.answered_marked}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Not Visited</p>
                <p className="text-lg font-semibold text-slate-700 dark:text-slate-300">
                  {counts.not_visited}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowConfirm(false)}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Return to Exam
              </button>
              <button
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="px-5 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Evaluating...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
