import { useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  FileText,
  FileUp,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { QuestionItem, UploadedPdfItem } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { QuestionEditorModal } from './QuestionEditorModal.tsx';

interface PdfConverterViewProps {
  recentPdfs: UploadedPdfItem[];
  onRefresh: () => void;
  onGenerateTestFromQuestions: (questionIds: number[], title: string) => void;
}

const PROCESSING_STEPS = [
  'Uploading documents to server',
  'Running OCR & multimodal document analysis',
  'Matching questions with answer key & solutions',
  'Checking duplicates and flagging uncertain items',
];

export function PdfConverterView({
  recentPdfs,
  onRefresh,
  onGenerateTestFromQuestions,
}: PdfConverterViewProps) {
  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [answerFile, setAnswerFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [examCategory, setExamCategory] = useState('SSC');
  const [language, setLanguage] = useState('English');
  const [dragTarget, setDragTarget] = useState<'q' | 'a' | null>(null);

  const [processing, setProcessing] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [lastPdf, setLastPdf] = useState<UploadedPdfItem | null>(null);
  const [reviewQuestions, setReviewQuestions] = useState<QuestionItem[]>([]);
  const [editing, setEditing] = useState<QuestionItem | null>(null);
  const [explainingId, setExplainingId] = useState<number | null>(null);

  const handleDrop = (target: 'q' | 'a', e: DragEvent) => {
    e.preventDefault();
    setDragTarget(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (target === 'q') {
      setQuestionFile(file);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    } else {
      setAnswerFile(file);
    }
  };

  const handleExtract = async () => {
    if (!questionFile) {
      setError('Please select a Question Paper PDF or scanned image first.');
      return;
    }
    setError(null);
    setProcessing(true);
    setStepIdx(0);

    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev < PROCESSING_STEPS.length - 1 ? prev + 1 : prev));
    }, 2600);

    try {
      const formData = new FormData();
      formData.append('questionPdf', questionFile);
      if (answerFile) formData.append('answerPdf', answerFile);
      formData.append('title', title.trim() || questionFile.name.replace(/\.[^.]+$/, ''));
      formData.append('examCategory', examCategory);
      formData.append('language', language);

      const res = await authFetch('/api/pdfs/extract', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Extraction failed. Please try a clearer PDF.');
      }
      setLastPdf(data.pdf);
      setReviewQuestions(data.questions || []);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF extraction failed.');
    } finally {
      window.clearInterval(timer);
      setProcessing(false);
    }
  };

  const handleLoadPdfQuestions = async (pdf: UploadedPdfItem) => {
    setError(null);
    try {
      const res = await authFetch(`/api/questions?sourcePdfId=${pdf.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load PDF questions.');
      setLastPdf(pdf);
      setReviewQuestions(data.questions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load questions.');
    }
  };

  const handleDeletePdf = async (pdfId: number) => {
    try {
      const res = await authFetch(`/api/pdfs/${pdfId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to remove PDF record.');
      if (lastPdf?.id === pdfId) {
        setLastPdf(null);
        setReviewQuestions([]);
      }
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete PDF record.');
    }
  };

  const handleDeleteReviewRow = async (qId: number) => {
    try {
      const res = await authFetch(`/api/questions/${qId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete question.');
      setReviewQuestions((prev) => prev.filter((q) => q.id !== qId));
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleGenerateAiExplanation = async (q: QuestionItem) => {
    setExplainingId(q.id);
    try {
      const res = await authFetch(`/api/questions/${q.id}/ai-explain`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate explanation.');
      setReviewQuestions((prev) => prev.map((item) => (item.id === q.id ? data.question : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI explanation failed.');
    } finally {
      setExplainingId(null);
    }
  };

  const flaggedCount = reviewQuestions.filter((q) => q.needsReview).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          PDF-to-Test Converter
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Upload a question paper PDF (scanned or text-based) alongside its answer key or solution
          PDF. Uncertain answers are always flagged for verification instead of guessed.
        </p>
      </div>

      {/* Upload Workspace */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
        <div className="grid md:grid-cols-2 gap-5">
          {/* Question Paper Dropzone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragTarget('q');
            }}
            onDragLeave={() => setDragTarget(null)}
            onDrop={(e) => handleDrop('q', e)}
            className={`flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed text-center transition-colors cursor-pointer ${
              dragTarget === 'q'
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
                : questionFile
                  ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
            }`}
          >
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setQuestionFile(file);
                if (file && !title) setTitle(file.name.replace(/\.[^.]+$/, ''));
              }}
              className="hidden"
            />
            {questionFile ? (
              <>
                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mb-3" />
                <p className="text-sm font-medium text-slate-900 dark:text-white break-all">
                  {questionFile.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {(questionFile.size / (1024 * 1024)).toFixed(2)} MB · Click to replace
                </p>
              </>
            ) : (
              <>
                <FileUp className="w-8 h-8 text-slate-400 mb-3" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Question Paper PDF (Required)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Drag and drop PDF, PNG, or JPG up to 15 MB
                </p>
              </>
            )}
          </label>

          {/* Answer Key / Solution Dropzone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragTarget('a');
            }}
            onDragLeave={() => setDragTarget(null)}
            onDrop={(e) => handleDrop('a', e)}
            className={`flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed text-center transition-colors cursor-pointer ${
              dragTarget === 'a'
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
                : answerFile
                  ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600'
            }`}
          >
            <input
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => setAnswerFile(e.target.files?.[0] || null)}
              className="hidden"
            />
            {answerFile ? (
              <>
                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mb-3" />
                <p className="text-sm font-medium text-slate-900 dark:text-white break-all">
                  {answerFile.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {(answerFile.size / (1024 * 1024)).toFixed(2)} MB · Click to replace
                </p>
              </>
            ) : (
              <>
                <FileText className="w-8 h-8 text-slate-400 mb-3" />
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Answer Key / Solution PDF (Optional)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Automatically matches answers and source explanations
                </p>
              </>
            )}
          </label>
        </div>

        {/* Configuration Row */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Paper Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. SSC CGL 2025 Tier-1 Shift 1"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Examination Category
            </label>
            <select
              value={examCategory}
              onChange={(e) => setExamCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="SSC">SSC</option>
              <option value="UPSC">UPSC</option>
              <option value="Banking">Banking</option>
              <option value="Railway">Railway</option>
              <option value="JEE">JEE</option>
              <option value="NEET">NEET</option>
              <option value="General">General</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Document Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi (Devanagari)</option>
              <option value="Bengali">Bengali</option>
              <option value="Bilingual">Bilingual (English + Regional)</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {processing ? (
          <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-900 dark:text-white">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
              {PROCESSING_STEPS[stepIdx]}
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-500"
                style={{ width: `${((stepIdx + 1) / PROCESSING_STEPS.length) * 100}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complex or scanned papers may take 15–45 seconds to parse equations, tables, and
              answer keys accurately.
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-3">
            <button
              onClick={handleExtract}
              disabled={!questionFile}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              Extract & Match Questions
            </button>
          </div>
        )}
      </div>

      {/* Extracted Question Review Workspace */}
      {lastPdf && (
        <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Review Extracted Questions — {lastPdf.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {reviewQuestions.length} extracted ·{' '}
                {flaggedCount > 0 ? `${flaggedCount} flagged for verification` : 'All verified'} ·{' '}
                {lastPdf.duplicateCount} duplicates detected
              </p>
            </div>
            <button
              onClick={() =>
                onGenerateTestFromQuestions(
                  reviewQuestions.map((q) => q.id),
                  `${lastPdf.title} CBT`,
                )
              }
              disabled={reviewQuestions.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-600 text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Generate Test from Paper
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {reviewQuestions.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No questions remain for this PDF.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {reviewQuestions.map((q, idx) => (
                <div key={q.id} className="py-5 first:pt-2 last:pb-0 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Q{q.questionNumber || idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.questionType.replace('_', ' ')}</span>
                        {q.needsReview && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Needs review
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                        {q.questionText}
                      </p>
                      {q.reviewReason && q.needsReview && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          {q.reviewReason}
                        </p>
                      )}
                      {q.diagramDescription && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                          Diagram note: {q.diagramDescription}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => setEditing(q)}
                        title="Edit question"
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteReviewRow(q.id)}
                        title="Delete question"
                        className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {q.optionsJson.length > 0 && (
                    <div className="grid sm:grid-cols-2 gap-2 text-xs">
                      {q.optionsJson.map((opt) => {
                        const isAns = q.correctAnswersJson.includes(opt.key);
                        return (
                          <div
                            key={opt.key}
                            className={`px-3 py-2 rounded-lg border ${
                              isAns
                                ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-medium'
                                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="font-mono mr-2">{opt.key}.</span>
                            {opt.text}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-slate-400">
                      Answer:{' '}
                      <strong className="text-slate-900 dark:text-white font-mono">
                        {q.correctAnswersJson.length
                          ? q.correctAnswersJson.join(', ')
                          : 'Unverified — click Edit to set'}
                      </strong>
                    </span>
                    {!q.explanation ? (
                      <button
                        onClick={() => handleGenerateAiExplanation(q)}
                        disabled={explainingId === q.id}
                        className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {explainingId === q.id ? 'Generating...' : 'Generate AI Explanation'}
                      </button>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">
                        {q.isAiExplanation ? 'AI-generated explanation saved' : 'Source solution attached'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Previous Uploads Table */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          Uploaded Papers Library
        </h2>
        {recentPdfs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No PDFs uploaded yet. Upload your first question paper above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Paper</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium text-right">Extracted</th>
                  <th className="py-2.5 px-4 font-medium text-right">Flagged</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 pl-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentPdfs.map((pdf) => (
                  <tr key={pdf.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900 dark:text-white">{pdf.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {pdf.questionFileName}
                        {pdf.answerFileName ? ` + ${pdf.answerFileName}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {pdf.examCategory}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-900 dark:text-white">
                      {pdf.totalExtracted}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {pdf.flaggedCount}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          pdf.status === 'ready'
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : pdf.status === 'needs_review'
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : pdf.status === 'failed'
                                ? 'text-red-700 dark:text-red-400 font-medium'
                                : 'text-slate-500'
                        }
                      >
                        {pdf.status === 'needs_review' ? 'Needs review' : pdf.status}
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleLoadPdfQuestions(pdf)}
                        className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline mr-3 cursor-pointer"
                      >
                        Review
                      </button>
                      <button
                        onClick={() => handleDeletePdf(pdf.id)}
                        className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && (
        <QuestionEditorModal
          question={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setReviewQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
            setEditing(null);
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
