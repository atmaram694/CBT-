import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  ClipboardList,
  Database,
  FileUp,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type {
  AppView,
  AttemptHistoryItem,
  DashboardSummary,
  LiveAttemptState,
  QuestionItem,
  SubmittedAttemptResult,
  TestItem,
  UploadedPdfItem,
  UserProfile,
} from './types.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { PdfConverterView } from './components/PdfConverterView.tsx';
import { QuestionBankView } from './components/QuestionBankView.tsx';
import { TestCreatorView } from './components/TestCreatorView.tsx';
import { AdminView, HistoryView, TestsListView } from './components/TestsAndHistoryViews.tsx';
import { CbtExamEngine } from './components/CbtExamEngine.tsx';
import { ResultAnalyticsView } from './components/ResultAnalyticsView.tsx';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('parikshadesk_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [view, setView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [pdfs, setPdfs] = useState<UploadedPdfItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [tests, setTests] = useState<TestItem[]>([]);
  const [attempts, setAttempts] = useState<AttemptHistoryItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [liveAttempt, setLiveAttempt] = useState<LiveAttemptState | null>(null);
  const [activeResult, setActiveResult] = useState<SubmittedAttemptResult | null>(null);
  const [preselectedQuestionIds, setPreselectedQuestionIds] = useState<number[]>([]);
  const [presetTestTitle, setPresetTestTitle] = useState<string>('');
  const [sharedPreview, setSharedPreview] = useState<{
    name: string;
    description: string | null;
    examCategory: string;
    durationMinutes: number;
    marksCorrect: number;
    marksIncorrect: number;
    questionCount: number;
  } | null>(null);

  // Sync theme class with Tailwind v4 @custom-variant dark
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('parikshadesk_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Check for shared private link query param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareCode = params.get('share');
    if (shareCode) {
      fetch(`/api/shared/${encodeURIComponent(shareCode)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.test) setSharedPreview(data.test);
        })
        .catch(() => {});
    }
  }, []);

  // Listen to Firebase auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setDashboard(null);
        setLiveAttempt(null);
        setActiveResult(null);
      }
    });
    return () => unsub();
  }, []);

  const refreshAll = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setGlobalError(null);
    try {
      const [meRes, dashRes, pdfRes, qRes, tRes, aRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/dashboard'),
        authFetch('/api/pdfs'),
        authFetch('/api/questions'),
        authFetch('/api/tests'),
        authFetch('/api/attempts'),
      ]);

      if (meRes.ok) setProfile((await meRes.json()).user);
      if (dashRes.ok) setDashboard(await dashRes.json());
      if (pdfRes.ok) setPdfs((await pdfRes.json()).pdfs || []);
      if (qRes.ok) setQuestions((await qRes.json()).questions || []);
      if (tRes.ok) setTests((await tRes.json()).tests || []);
      if (aRes.ok) setAttempts((await aRes.json()).attempts || []);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to sync workspace data.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (firebaseUser) {
      refreshAll();
    }
  }, [firebaseUser, refreshAll]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setGlobalError(null);
    try {
      const res = await authFetch('/api/seed-demo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load sample pack.');
      await refreshAll();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to load sample exam pack.');
    } finally {
      setSeeding(false);
    }
  };

  const handleStartTest = async (
    testId: number,
    mode?: 'timed' | 'practice',
    forceNew = false,
  ) => {
    setGlobalError(null);
    try {
      const res = await authFetch(`/api/tests/${testId}/start`, {
        method: 'POST',
        body: JSON.stringify({ mode, forceNew }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start examination.');
      setLiveAttempt(data.attempt);
      setView('exam');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to start test.');
    }
  };

  const handleResumeAttempt = async (attemptId: number) => {
    setGlobalError(null);
    try {
      const res = await authFetch(`/api/attempts/${attemptId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not open attempt.');
      if (data.status === 'in_progress') {
        setLiveAttempt(data.attempt);
        setView('exam');
      } else if (data.result) {
        setActiveResult(data.result);
        setView('result');
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to resume exam.');
    }
  };

  const handleStartQuickDrill = async (kind: 'bookmarked' | 'incorrect' | 'unattempted') => {
    setGlobalError(null);
    try {
      const res = await authFetch('/api/attempts/custom', {
        method: 'POST',
        body: JSON.stringify({ kind, timed: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `No ${kind} questions ready yet.`);
      setLiveAttempt(data.attempt);
      setView('exam');
      refreshAll();
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Could not launch practice drill.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-500 text-sm">
        Loading ParikshaDesk...
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate sharedPreview={sharedPreview} />;
  }

  if (view === 'exam' && liveAttempt) {
    return (
      <CbtExamEngine
        initialState={liveAttempt}
        onSubmitted={(result) => {
          setLiveAttempt(null);
          setActiveResult(result);
          setView('result');
          refreshAll();
        }}
        onExit={() => {
          setLiveAttempt(null);
          setView('dashboard');
          refreshAll();
        }}
      />
    );
  }

  const navItems: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'upload', label: 'PDF Converter', icon: FileUp },
    { id: 'bank', label: 'Question Bank', icon: Database },
    { id: 'create', label: 'Create Test', icon: PlusCircle },
    { id: 'tests', label: 'Tests & Drills', icon: ClipboardList },
    { id: 'history', label: 'History', icon: History },
    ...(profile?.role === 'admin' ? [{ id: 'admin' as AppView, label: 'Admin', icon: Shield }] : []),
  ];

  const navigate = (next: AppView) => {
    setView(next);
    setMobileMenuOpen(false);
    setGlobalError(null);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            ParikshaDesk
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id || (view === 'result' && item.id === 'history');
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
              {profile?.displayName || firebaseUser.displayName || 'Student'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {firebaseUser.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? 'Light' : 'Dark'}
            </button>
            <button
              onClick={() => logOut()}
              title="Sign out"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-slate-900 h-full flex flex-col p-4">
            <div className="flex items-center justify-between mb-6 px-2">
              <span className="font-bold text-slate-900 dark:text-white">ParikshaDesk</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                      view === item.id
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <button
                onClick={() => setDarkMode((d) => !d)}
                className="flex-1 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                {darkMode ? 'Light Mode' : 'Dark Mode'}
              </button>
              <button
                onClick={() => logOut()}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-bold text-slate-900 dark:text-white">ParikshaDesk</span>
          </div>
          <button
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle theme"
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-7xl w-full mx-auto">
          {globalError && (
            <div className="mb-6 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 flex items-center justify-between">
              <span>{globalError}</span>
              <button
                onClick={() => setGlobalError(null)}
                className="text-xs font-medium underline cursor-pointer ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {view === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loading}
              seeding={seeding}
              onNavigate={navigate}
              onResumeAttempt={handleResumeAttempt}
              onViewResult={handleResumeAttempt}
              onStartTest={(testId) => handleStartTest(testId, 'timed', false)}
              onSeedDemo={handleSeedDemo}
            />
          )}

          {view === 'upload' && (
            <PdfConverterView
              recentPdfs={pdfs}
              onRefresh={refreshAll}
              onGenerateTestFromQuestions={(ids, title) => {
                setPreselectedQuestionIds(ids);
                setPresetTestTitle(title);
                setView('create');
              }}
            />
          )}

          {view === 'bank' && (
            <QuestionBankView
              questions={questions}
              onRefresh={refreshAll}
              onCreateTestFromSelected={(ids) => {
                setPreselectedQuestionIds(ids);
                setPresetTestTitle(`Custom Bank Mock (${ids.length} Qs)`);
                setView('create');
              }}
              onStartQuickDrill={handleStartQuickDrill}
            />
          )}

          {view === 'create' && (
            <TestCreatorView
              questions={questions}
              preselectedIds={preselectedQuestionIds}
              presetTitle={presetTestTitle}
              onCreated={(created, startNow) => {
                setPreselectedQuestionIds([]);
                setPresetTestTitle('');
                refreshAll();
                if (startNow) handleStartTest(created.id, created.mode === 'practice' ? 'practice' : 'timed', true);
                else setView('tests');
              }}
            />
          )}

          {view === 'tests' && (
            <TestsListView
              tests={tests}
              onRefresh={refreshAll}
              onStartTest={handleStartTest}
              onResumeAttempt={handleResumeAttempt}
              onViewResult={handleResumeAttempt}
              onStartQuickDrill={handleStartQuickDrill}
              onCreateClick={() => setView('create')}
            />
          )}

          {view === 'history' && (
            <HistoryView
              attempts={attempts}
              onViewResult={handleResumeAttempt}
              onResumeAttempt={handleResumeAttempt}
              onRetakeTest={(testId) => handleStartTest(testId, 'timed', true)}
            />
          )}

          {view === 'result' && activeResult && (
            <ResultAnalyticsView
              result={activeResult}
              onBack={() => setView('dashboard')}
              onRetake={(testId) => handleStartTest(testId, 'timed', true)}
            />
          )}

          {view === 'admin' && profile?.role === 'admin' && <AdminView />}
        </main>
      </div>
    </div>
  );
}
