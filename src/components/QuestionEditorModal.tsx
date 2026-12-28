import { useState, type ChangeEvent } from 'react';
import { Sparkles, Upload, X, Plus, Trash2 } from 'lucide-react';
import type { DifficultyLevel, QuestionItem, QuestionOption, QuestionType } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface QuestionEditorModalProps {
  question?: QuestionItem | null;
  onClose: () => void;
  onSaved: (saved: QuestionItem) => void;
}

const DEFAULT_OPTIONS: QuestionOption[] = [
  { key: 'A', text: '' },
  { key: 'B', text: '' },
  { key: 'C', text: '' },
  { key: 'D', text: '' },
];

export function QuestionEditorModal({ question, onClose, onSaved }: QuestionEditorModalProps) {
  const [questionNumber, setQuestionNumber] = useState(question?.questionNumber || '');
  const [questionText, setQuestionText] = useState(question?.questionText || '');
  const [questionType, setQuestionType] = useState<QuestionType>(question?.questionType || 'mcq');
  const [options, setOptions] = useState<QuestionOption[]>(
    question?.optionsJson?.length ? question.optionsJson : DEFAULT_OPTIONS,
  );
  const [correctAnswers, setCorrectAnswers] = useState<string[]>(question?.correctAnswersJson || []);
  const [numericalAnswer, setNumericalAnswer] = useState(
    question?.questionType === 'numerical' ? question.correctAnswersJson[0] || '' : '',
  );
  const [explanation, setExplanation] = useState(question?.explanation || '');
  const [isAiExplanation, setIsAiExplanation] = useState(Boolean(question?.isAiExplanation));
  const [subject, setSubject] = useState(question?.subject || 'General');
  const [chapter, setChapter] = useState(question?.chapter || 'General');
  const [topic, setTopic] = useState(question?.topic || '');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(question?.difficulty || 'Medium');
  const [language, setLanguage] = useState(question?.language || 'English');
  const [imageUrl, setImageUrl] = useState(question?.imageUrl || '');
  const [diagramDescription, setDiagramDescription] = useState(question?.diagramDescription || '');
  const [tagsText, setTagsText] = useState((question?.tagsJson || []).join(', '));
  const [needsReview, setNeedsReview] = useState(Boolean(question?.needsReview));
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState<'explain' | 'classify' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleCorrectOption = (key: string) => {
    if (questionType === 'mcq') {
      setCorrectAnswers([key]);
    } else {
      setCorrectAnswers((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
      );
    }
  };

  const handleImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      setError('Image must be smaller than 1.2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const addOption = () => {
    const nextCode = String.fromCharCode(65 + options.length);
    setOptions([...options, { key: nextCode, text: '' }]);
  };

  const removeOption = (idx: number) => {
    const removedKey = options[idx]?.key;
    setOptions(options.filter((_, i) => i !== idx));
    if (removedKey) {
      setCorrectAnswers((prev) => prev.filter((k) => k !== removedKey));
    }
  };

  const handleAiExplain = async () => {
    if (!question?.id) return;
    setAiBusy('explain');
    setError(null);
    try {
      const res = await authFetch(`/api/questions/${question.id}/ai-explain`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate explanation.');
      setExplanation(data.question.explanation || '');
      setIsAiExplanation(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI explanation failed.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiClassify = async () => {
    if (!question?.id) return;
    setAiBusy('classify');
    setError(null);
    try {
      const res = await authFetch(`/api/questions/${question.id}/ai-classify`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not classify question.');
      setSubject(data.question.subject || subject);
      setChapter(data.question.chapter || chapter);
      setTopic(data.question.topic || '');
      setDifficulty(data.question.difficulty || difficulty);
      setLanguage(data.question.language || language);
      setTagsText((data.question.tagsJson || []).join(', '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI classification failed.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleSave = async () => {
    if (!questionText.trim()) {
      setError('Question text is required.');
      return;
    }
    setSaving(true);
    setError(null);

    const payload = {
      questionNumber: questionNumber.trim() || null,
      questionText: questionText.trim(),
      questionType,
      optionsJson:
        questionType === 'numerical'
          ? []
          : options.filter((o) => o.text.trim().length > 0),
      correctAnswersJson:
        questionType === 'numerical'
          ? numericalAnswer.trim()
            ? [numericalAnswer.trim()]
            : []
          : correctAnswers,
      explanation: explanation.trim() || null,
      isAiExplanation,
      subject: subject.trim() || 'General',
      chapter: chapter.trim() || 'General',
      topic: topic.trim() || null,
      difficulty,
      language: language.trim() || 'English',
      imageUrl: imageUrl.trim() || null,
      diagramDescription: diagramDescription.trim() || null,
      tagsJson: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      needsReview,
      reviewReason: needsReview ? question?.reviewReason || 'Flagged for review' : null,
    };

    try {
      const url = question?.id ? `/api/questions/${question.id}` : '/api/questions';
      const method = question?.id ? 'PATCH' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save question.');
      onSaved(data.question);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {question?.id ? 'Edit Question' : 'Add New Question'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {question?.sourceLabel || 'Manual entry'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close editor"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Question No.
              </label>
              <input
                value={questionNumber}
                onChange={(e) => setQuestionNumber(e.target.value)}
                placeholder="e.g. 12"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Type
              </label>
              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value as QuestionType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="mcq">Single Choice (MCQ)</option>
                <option value="multi_select">Multiple Correct</option>
                <option value="numerical">Numerical Value</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Bengali">Bengali</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Question Text
            </label>
            <textarea
              rows={4}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Enter question statement including math symbols (e.g., √, ², ∫, Δ, θ, H₂SO₄)..."
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          {/* Options or Numerical Answer */}
          {questionType === 'numerical' ? (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Correct Numerical Value
              </label>
              <input
                value={numericalAnswer}
                onChange={(e) => setNumericalAnswer(e.target.value)}
                placeholder="e.g. 42.5"
                className="w-full sm:w-64 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Options (select the correct answer{questionType === 'multi_select' ? 's' : ''})
                </label>
                <button
                  type="button"
                  onClick={addOption}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Option
                </button>
              </div>
              <div className="space-y-2">
                {options.map((opt, idx) => {
                  const selected = correctAnswers.includes(opt.key);
                  return (
                    <div key={`${opt.key}-${idx}`} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleCorrectOption(opt.key)}
                        title="Mark as correct"
                        className={`w-9 h-9 rounded-lg text-xs font-semibold shrink-0 border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {opt.key}
                      </button>
                      <input
                        value={opt.text}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = { ...opt, text: e.target.value };
                          setOptions(next);
                        }}
                        placeholder={`Option ${opt.key} text`}
                        className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      {options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeOption(idx)}
                          aria-label={`Remove option ${opt.key}`}
                          className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Metadata Classification */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Classification
              </span>
              {question?.id && (
                <button
                  type="button"
                  onClick={handleAiClassify}
                  disabled={aiBusy !== null}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiBusy === 'classify' ? 'Classifying...' : 'Auto-classify with AI'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g. Physics)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="Chapter (e.g. Ray Optics)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic (optional)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Tags (comma separated, e.g. SSC, Tier-1, Arithmetic)"
              className="mt-3 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          {/* Diagram / Image Attachment */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Diagram or Image (optional)
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                value={imageUrl.startsWith('data:') ? 'Uploaded image attached' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Paste image URL or upload a diagram crop"
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Upload Image
                <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-xs text-red-600 hover:underline px-2 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            {imageUrl && (
              <img
                src={imageUrl}
                alt="Question diagram preview"
                referrerPolicy="no-referrer"
                className="mt-2 max-h-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 object-contain"
              />
            )}
            <input
              value={diagramDescription}
              onChange={(e) => setDiagramDescription(e.target.value)}
              placeholder="Diagram caption or accessibility description (optional)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          {/* Solution Explanation */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Explanation {isAiExplanation ? '(AI-Generated)' : '(Source Solution)'}
              </label>
              {question?.id && (
                <button
                  type="button"
                  onClick={handleAiExplain}
                  disabled={aiBusy !== null}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiBusy === 'explain' ? 'Generating...' : 'Generate AI Explanation'}
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={explanation}
              onChange={(e) => {
                setExplanation(e.target.value);
                setIsAiExplanation(false);
              }}
              placeholder="Step-by-step solution explanation..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={needsReview}
              onChange={(e) => setNeedsReview(e.target.checked)}
              className="rounded border-slate-300"
            />
            Keep flagged for manual verification
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Question'}
          </button>
        </div>
      </div>
    </div>
  );
}
