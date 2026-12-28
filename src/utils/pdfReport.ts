import { jsPDF } from 'jspdf';
import type { SubmittedAttemptResult } from '../types.ts';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

export function downloadResultPdfReport(result: SubmittedAttemptResult): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 42;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 48;
    }
  };

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('ParikshaDesk — Examination Score Report', margin, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `${result.testName}  |  ${result.examCategory}  |  ${new Date(result.submittedAt).toLocaleString()}`,
    margin,
    60,
  );

  y = 112;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Performance Summary', margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const summaryLines = [
    `Score: ${result.totalMarks.toFixed(2)} / ${result.maxMarks.toFixed(2)} (${result.percentage.toFixed(1)}%)`,
    `Accuracy: ${result.accuracy.toFixed(1)}%    |    Time Consumed: ${formatDuration(result.timeConsumedSec)}`,
    `Correct: ${result.correctCount}    |    Incorrect: ${result.incorrectCount}    |    Unattempted: ${result.unattemptedCount}`,
    `Avg. Time per Question: ${result.analytics.avgTimePerQuestionSec.toFixed(1)}s`,
  ];
  summaryLines.forEach((line) => {
    doc.text(line, margin, y);
    y += 16;
  });

  // Subject Breakdown
  y += 12;
  ensureSpace(80);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Subject-Wise Breakdown', margin, y);
  y += 16;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');

  result.analytics.bySubject.forEach((sub) => {
    ensureSpace(18);
    doc.text(
      `${sub.subject}: ${sub.correct} correct, ${sub.incorrect} wrong, ${sub.unattempted} skipped — Accuracy ${sub.accuracy.toFixed(1)}% | Score ${sub.score.toFixed(2)}`,
      margin,
      y,
    );
    y += 15;
  });

  // Question-wise comparison
  y += 14;
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Question-Wise Review', margin, y);
  y += 18;

  result.analytics.questionResults.forEach((q, idx) => {
    const qHeader = `Q${idx + 1} [${q.outcome.toUpperCase()} | ${q.marksAwarded >= 0 ? '+' : ''}${q.marksAwarded} marks] — ${q.subject} (${q.difficulty})`;
    const qBodyLines = doc.splitTextToSize(q.questionText, maxWidth);
    const ansLine = `Your Answer: ${q.userAnswer.length ? q.userAnswer.join(', ') : 'Unattempted'}   |   Correct Answer: ${q.correctAnswer.join(', ')}`;
    const expText = q.explanation
      ? `${q.isAiExplanation ? '[AI-Generated Explanation] ' : '[Source Solution] '}${q.explanation}`
      : 'No explanation attached.';
    const expLines = doc.splitTextToSize(expText, maxWidth);

    ensureSpace(38 + (qBodyLines.length + expLines.length) * 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    if (q.outcome === 'correct') doc.setTextColor(22, 101, 52);
    else if (q.outcome === 'incorrect') doc.setTextColor(185, 28, 28);
    else doc.setTextColor(71, 85, 105);
    doc.text(qHeader, margin, y);
    y += 13;

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');
    doc.text(qBodyLines, margin, y);
    y += qBodyLines.length * 12 + 2;

    doc.setFont('helvetica', 'bold');
    doc.text(ansLine, margin, y);
    y += 13;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(expLines, margin, y);
    y += expLines.length * 12 + 12;
  });

  const safeName = result.testName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  doc.save(`parikshadesk-report-${safeName || 'exam'}.pdf`);
}
