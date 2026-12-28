import { useMemo, useState } from 'react';
import { Play, Shuffle } from 'lucide-react';
import type { QuestionItem, TestItem, TestSettings } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface TestCreatorViewProps {
  questions: QuestionItem[];
  preselectedIds?: number[];
  presetTitle?: string;
  onCreated: (test: TestItem, startImmediately: boolean) => void;
}

const EXAM_PRESETS = [
  {
    id: 'SSC',
    label: 'SSC CGL',
    durationMinutes: 60,
    marksCorrect: 2,
    marksIncorrect: 0.5,
    calculator: false,
  },
  {
    id: 'UPSC',
    label: 'UPSC Prelims',
    durationMinutes: 120,
    marksCorrect: 2,
    marksIncorrect: 0.66,
    calculator: false,
  },
  {
    id: 'JEE',
    label: 'JEE Main',
    durationMinutes: 180,
    marksCorrect: 4,
    marksIncorrect: 1,
    calculator: false,
  },
  {
    id: 'NEET',
    label: 'NEET UG',
    durationMinutes: 200,
    marksCorrect: 4,
    marksIncorrect: 1,
    calculator: false,
  },
  {
    id: 'Banking',
    label: 'Banking PO',
    durationMinutes: 60,
    marksCorrect: 1,
    marksIncorrect: 0.25,
    calculator: false,
  },
  {
    id: 'Railway',
    label: 'Railway NTPC',
    durationMinutes: 90,
    marksCorrect: 1,
    marksIncorrect: 0.33,
    calculator: true,
  },
];

export function TestCreatorView({
  questions,
  preselectedIds,
  presetTitle,
  onCreated,
}: TestCreatorViewProps) {
  const [name, setName] = useState(presetTitle || '');
  const [description, setDescription] = useState('');
  const [examCategory, setExamCategory] = useState('SSC');
  const [mode, setMode] = useState<'timed' | 'practice' | 'sectional'>('timed');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [marksCorrect, setMarksCorrect] = useState(4);
  const [marksIncorrect, setMarksIncorrect] = useState(1);
  const [marksUnanswered, setMarksUnanswered] = useState(0);
  const [scheduledAt, setScheduledAt] = useState('');

  const [settings, setSettings] = useState<TestSettings>({
    allowNavigation: true,
    shuffleQuestions: false,
    shuffleOptions: false,
    allowRevisit: true,
    enableCalculator: false,
    sectionalTiming: false,
    autoSubmit: true,
  });

  const [selectionMode, setSelectionMode] = useState<'manual' | 'random'>(
    preselectedIds?.length ? 'manual' : 'manual',
  );
  const [selectedIds, setSelectedIds] = useState<number[]>(
    preselectedIds?.length ? preselectedIds : [],
  );
  const [filterSubject, setFilterSubject] = useState('All');
  const [filterDifficulty, setFilterDifficulty] = useState('All');
  const [randomCount, setRandomCount] = useState(Math.min(10, Math.max(1, questions.length)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subjects = useMemo(
    () => ['All', ...Array.from(new Set(questions.map((q) => q.subject))).sort()],
    [questions],
  );

  const poolFiltered = useMemo(
    () =>
      questions.filter((q) => {
        if (filterSubject !== 'All' && q.subject !== filterSubject) return false;
        if (filterDifficulty !== 'All' && q.difficulty !== filterDifficulty) return false;
        return true;
      }),
    [questions, filterSubject, filterDifficulty],
  );

  const applyPreset = (preset: (typeof EXAM_PRESETS)[number]) => {
    setExamCategory(preset.id);
    setDurationMinutes(preset.durationMinutes);
    setMarksCorrect(preset.marksCorrect);
    setMarksIncorrect(preset.marksIncorrect);
    setSettings((s) => ({ ...s, enableCalculator: preset.calculator }));
    if (!name.trim()) setName(`${preset.label} Practice Mock`);
  };

  const handleRandomPick = () => {
    const shuffled = [...poolFiltered].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, Math.min(randomCount, shuffled.length)).map((q) => q.id);
    setSelectedIds(chosen);
  };

  const toggleId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (startImmediately: boolean) => {
    if (!name.trim()) {
      setError('Please enter a test name.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Please select at least 1 question (or generate a random selection).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/tests', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          examCategory,
          mode,
          durationMinutes: Number(durationMinutes),
          marksCorrect: Number(marksCorrect),
          marksIncorrect: Number(marksIncorrect),
          marksUnanswered: Number(marksUnanswered),
          settingsJson: settings,
          questionIdsJson: selectedIds,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create test.');
      onCreated(data.test, startImmediately);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test creation failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Create Examination
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Start with a competitive exam preset or customize duration, marking scheme, sections,
          and question rules.
        </p>
      </div>

      {/* Exam Presets */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
          Quick Examination Presets
        </p>
        <div className="flex flex-wrap gap-2">
          {EXAM_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                examCategory === p.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {p.label} (+{p.marksCorrect} / -{p.marksIncorrect})
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Settings Form */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Basic & Marking Settings
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Test Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. SSC Tier-1 Full Mock #4"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Description (Optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Syllabus coverage or instructions..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'timed' | 'practice' | 'sectional')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="timed">Timed CBT Exam</option>
                  <option value="practice">Practice (No Timer)</option>
                  <option value="sectional">Sectional Mock</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Correct (+)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={marksCorrect}
                  onChange={(e) => setMarksCorrect(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Negative (-)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={marksIncorrect}
                  onChange={(e) => setMarksIncorrect(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Skipped
                </label>
                <input
                  type="number"
                  step="0.25"
                  value={marksUnanswered}
                  onChange={(e) => setMarksUnanswered(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Schedule Start Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
              Examination Rules
            </h2>
            {(
              [
                ['allowNavigation', 'Allow free question palette navigation'],
                ['shuffleQuestions', 'Shuffle question order per attempt'],
                ['shuffleOptions', 'Shuffle answer option order'],
                ['allowRevisit', 'Allow revisiting previous questions'],
                ['enableCalculator', 'Enable on-screen calculator'],
                ['autoSubmit', 'Auto-submit when countdown reaches zero'],
              ] as Array<[keyof TestSettings, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Right Question Selector */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Select Questions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {selectedIds.length} selected · Max marks:{' '}
                {(selectedIds.length * marksCorrect).toFixed(1)}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setSelectionMode('manual')}
                className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                  selectionMode === 'manual'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Manual
              </button>
              <button
                type="button"
                onClick={() => setSelectionMode('random')}
                className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                  selectionMode === 'random'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Random Generator
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 mb-4">
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All Subjects' : s}
                </option>
              ))}
            </select>
            <select
              value={filterDifficulty}
              onChange={(e) => setFilterDifficulty(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="All">All Difficulty</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
            {selectionMode === 'random' ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, poolFiltered.length)}
                  value={randomCount}
                  onChange={(e) => setRandomCount(Number(e.target.value))}
                  className="w-20 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleRandomPick}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Pick
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const visibleIds = poolFiltered.map((q) => q.id);
                  const allSelected = visibleIds.every((id) => selectedIds.includes(id));
                  setSelectedIds(
                    allSelected
                      ? selectedIds.filter((id) => !visibleIds.includes(id))
                      : Array.from(new Set([...selectedIds, ...visibleIds])),
                  );
                }}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Toggle All Shown ({poolFiltered.length})
              </button>
            )}
          </div>

          <div className="flex-1 max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {poolFiltered.length === 0 ? (
              <p className="p-6 text-sm text-center text-slate-500 dark:text-slate-400">
                No questions available for this filter. Upload a PDF or add questions first.
              </p>
            ) : (
              poolFiltered.map((q) => {
                const checked = selectedIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className={`flex items-start gap-3 p-3.5 text-sm cursor-pointer transition-colors ${
                      checked ? 'bg-blue-50/50 dark:bg-blue-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(q.id)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-900 dark:text-slate-100 line-clamp-2">
                        {q.questionText}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {q.subject} · {q.difficulty} · {q.questionType.replace('_', ' ')}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={saving}
              className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
            >
              Save Test
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-600 text-white cursor-pointer disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              {saving ? 'Creating...' : 'Create & Start Exam'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
