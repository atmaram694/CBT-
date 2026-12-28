import { useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Copy,
  Download,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { QuestionItem } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { QuestionEditorModal } from './QuestionEditorModal.tsx';

interface QuestionBankViewProps {
  questions: QuestionItem[];
  onRefresh: () => void;
  onCreateTestFromSelected: (ids: number[]) => void;
  onStartQuickDrill: (kind: 'bookmarked' | 'incorrect' | 'unattempted') => void;
}

export function QuestionBankView({
  questions,
  onRefresh,
  onCreateTestFromSelected,
  onStartQuickDrill,
}: QuestionBankViewProps) {
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [qType, setQType] = useState('All');
  const [language, setLanguage] = useState('All');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editing, setEditing] = useState<QuestionItem | 'new' | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const subjects = useMemo(
    () => ['All', ...Array.from(new Set(questions.map((q) => q.subject))).sort()],
    [questions],
  );
  const languages = useMemo(
    () => ['All', ...Array.from(new Set(questions.map((q) => q.language))).sort()],
    [questions],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (subject !== 'All' && q.subject !== subject) return false;
      if (difficulty !== 'All' && q.difficulty !== difficulty) return false;
      if (qType !== 'All' && q.questionType !== qType) return false;
      if (language !== 'All' && q.language !== language) return false;
      if (onlyBookmarked && !q.bookmarked) return false;
      if (onlyFlagged && !q.needsReview) return false;
      if (term) {
        const hay = `${q.questionText} ${q.subject} ${q.chapter} ${q.topic || ''} ${q.sourceLabel || ''} ${(q.tagsJson || []).join(' ')}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [questions, search, subject, difficulty, qType, language, onlyBookmarked, onlyFlagged]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((q) => q.id));
    }
  };

  const handleToggleBookmark = async (q: QuestionItem) => {
    setBusyId(q.id);
    try {
      const res = await authFetch(`/api/questions/${q.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ bookmarked: !q.bookmarked }),
      });
      if (!res.ok) throw new Error('Could not update bookmark.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bookmark failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (id: number) => {
    setBusyId(id);
    try {
      const res = await authFetch(`/api/questions/${id}/duplicate`, { method: 'POST' });
      if (!res.ok) throw new Error('Could not duplicate question.');
      setNotice('Question duplicated.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplicate failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      const res = await authFetch(`/api/questions/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete question.');
      setSelectedIds((prev) => prev.filter((i) => i !== id));
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    setError(null);
    try {
      const res = await authFetch('/api/questions/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds }),
      });
      if (!res.ok) throw new Error('Bulk delete failed.');
      setNotice(`Removed ${selectedIds.length} selected questions.`);
      setSelectedIds([]);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const handleAiExplain = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await authFetch(`/api/questions/${id}/ai-explain`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI explanation failed.');
      setNotice('AI explanation generated and clearly labeled.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI explanation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async () => {
    try {
      const res = await authFetch('/api/questions/export');
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'parikshadesk-question-bank.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const list = Array.isArray(json) ? json : json.questions;
      if (!Array.isArray(list) || !list.length) {
        throw new Error('JSON file must contain a non-empty questions array.');
      }
      const res = await authFetch('/api/questions', {
        method: 'POST',
        body: JSON.stringify({ questions: list }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed.');
      setNotice(`Imported ${data.questions?.length ?? list.length} questions.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import JSON file.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Question Bank
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {questions.length} total · {questions.filter((q) => q.bookmarked).length} bookmarked ·{' '}
            {questions.filter((q) => q.needsReview).length} flagged for review
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onStartQuickDrill('bookmarked')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5" />
            Practice Bookmarked
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import JSON
            <input type="file" accept=".json,application/json" onChange={handleImport} className="hidden" />
          </label>
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          <button
            onClick={() => setEditing('new')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Question
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search question text, chapter, source..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Subjects' : s}
              </option>
            ))}
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="All">All Difficulty</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
          <select
            value={qType}
            onChange={(e) => setQType(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="All">All Types</option>
            <option value="mcq">Single MCQ</option>
            <option value="multi_select">Multi-Select</option>
            <option value="numerical">Numerical</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            {languages.map((l) => (
              <option key={l} value={l}>
                {l === 'All' ? 'All Languages' : l}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyBookmarked}
                onChange={(e) => setOnlyBookmarked(e.target.checked)}
                className="rounded border-slate-300"
              />
              Bookmarked only
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyFlagged}
                onChange={(e) => setOnlyFlagged(e.target.checked)}
                className="rounded border-slate-300"
              />
              Needs verification only
            </label>
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                {selectedIds.length} selected
              </span>
              <button
                onClick={() => onCreateTestFromSelected(selectedIds)}
                className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-white font-medium cursor-pointer"
              >
                Create Test
              </button>
              <button
                onClick={handleBulkDelete}
                className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium cursor-pointer"
              >
                Delete Selected
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Question List */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={filtered.length > 0 && selectedIds.length === filtered.length}
              onChange={toggleSelectAll}
              className="rounded border-slate-300"
            />
            Select all shown ({filtered.length})
          </label>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No questions match your current filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((q) => {
              const checked = selectedIds.includes(q.id);
              return (
                <div
                  key={q.id}
                  className={`p-5 transition-colors ${checked ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(q.id)}
                      className="mt-1 rounded border-slate-300 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                          {q.questionNumber ? `Q${q.questionNumber}` : `#${q.id}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.chapter}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.language}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {q.questionType === 'multi_select'
                            ? 'Multi-Select'
                            : q.questionType === 'numerical'
                              ? 'Numerical'
                              : 'MCQ'}
                        </span>
                        {q.needsReview && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                              <AlertTriangle className="w-3 h-3" /> Verify
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                        {q.questionText}
                      </p>

                      {q.imageUrl && (
                        <img
                          src={q.imageUrl}
                          alt={q.diagramDescription || 'Question diagram'}
                          referrerPolicy="no-referrer"
                          className="max-h-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 object-contain"
                        />
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                        <span>
                          Answer:{' '}
                          <strong className="font-mono text-slate-900 dark:text-white">
                            {q.correctAnswersJson.length ? q.correctAnswersJson.join(', ') : 'Unset'}
                          </strong>
                        </span>
                        {q.explanation && (
                          <span className="text-slate-500 dark:text-slate-400">
                            {q.isAiExplanation ? 'AI-generated explanation' : 'Source solution'}
                          </span>
                        )}
                        {q.sourceLabel && (
                          <span className="text-slate-400">Source: {q.sourceLabel}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleToggleBookmark(q)}
                        disabled={busyId === q.id}
                        title={q.bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                        className={`p-2 rounded-lg cursor-pointer ${
                          q.bookmarked
                            ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" fill={q.bookmarked ? 'currentColor' : 'none'} />
                      </button>
                      {!q.explanation && (
                        <button
                          onClick={() => handleAiExplain(q.id)}
                          disabled={busyId === q.id}
                          title="Generate AI explanation"
                          className="p-2 rounded-lg text-slate-400 hover:text-blue-600 cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDuplicate(q.id)}
                        disabled={busyId === q.id}
                        title="Duplicate question"
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditing(q)}
                        title="Edit question"
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(q.id)}
                        disabled={busyId === q.id}
                        title="Delete question"
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <QuestionEditorModal
          question={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice('Question saved to bank.');
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
