import { useState } from 'react';
import { BookOpen, CheckCircle2, FileText, LineChart, ShieldCheck, Timer } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';

interface AuthGateProps {
  sharedPreview?: {
    name: string;
    description: string | null;
    examCategory: string;
    durationMinutes: number;
    marksCorrect: number;
    marksIncorrect: number;
    questionCount: number;
  } | null;
}

export function AuthGate({ sharedPreview }: AuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Sign-in was cancelled or could not be completed.';
      setError(msg.replace(/^Firebase:\s*/i, ''));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Brand & Sign-in Column */}
      <div className="lg:col-span-6 flex flex-col justify-between px-8 py-10 sm:px-14 lg:px-20 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            ParikshaDesk
          </span>
        </div>

        <div className="max-w-lg py-12">
          {sharedPreview ? (
            <div className="mb-8 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1.5">
                Shared examination preview
              </p>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-1">
                {sharedPreview.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">
                {sharedPreview.description || 'Sign in to explore and attempt this assessment.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{sharedPreview.examCategory}</span>
                <span aria-hidden="true">·</span>
                <span>{sharedPreview.questionCount} questions</span>
                <span aria-hidden="true">·</span>
                <span>{sharedPreview.durationMinutes} min</span>
                <span aria-hidden="true">·</span>
                <span>+{sharedPreview.marksCorrect} / -{sharedPreview.marksIncorrect}</span>
              </div>
            </div>
          ) : null}

          <h1
            className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white leading-tight mb-4"
            style={{ textWrap: 'balance' }}
          >
            Turn question papers and answer keys into realistic CBT exams.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-8">
            Upload scanned or text-based PDFs for SSC, UPSC, Banking, Railway, JEE, or NEET.
            Review extracted questions with confidence flags, configure custom marking schemes,
            and practice inside an authentic timed examination portal.
          </p>

          <button
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            {signingIn ? 'Signing in...' : 'Continue with Google'}
          </button>

          {error && (
            <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}

          <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 grid sm:grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>Dual PDF OCR parsing with uncertain answer verification</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Timer className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>Full-screen CBT portal with auto-save and resume</span>
            </div>
            <div className="flex items-start gap-2.5">
              <LineChart className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>Subject, chapter, and difficulty analytics reports</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>Server-side evaluation and private cloud workspace</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Supports English, Hindi, and Bengali papers</span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            PostgreSQL backed
          </span>
        </div>
      </div>

      {/* Right Editorial Image Column */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-slate-900">
        {!imgFailed ? (
          <img
            src="/src/assets/images/hero_exam_workspace_1798479693992.jpg"
            alt="Minimalist examination desk with notebook and printed question paper"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent flex flex-col justify-end p-14">
          <p className="text-xl font-medium text-white max-w-md leading-snug mb-3">
            Built for serious competitive exam preparation where accuracy, pacing, and clear
            post-test review matter.
          </p>
          <p className="text-sm text-slate-200">
            SSC · UPSC · Banking · Railway · JEE · NEET
          </p>
        </div>
      </div>
    </div>
  );
}
