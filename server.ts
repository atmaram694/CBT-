import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  attempts,
  questions,
  tests,
  uploadedPdfs,
  users,
  type AttemptAnalytics,
  type AttemptResponseEntry,
  type GradedQuestionResult,
  type QuestionOption,
  type TestSection,
  type TestSettings,
} from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  classifyQuestionWithAi,
  extractQuestionsFromPdfs,
  generateQuestionExplanation,
} from './src/server/gemini.ts';
import { DEMO_QUESTIONS } from './src/server/seed-data.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const INITIAL_ADMIN_EMAIL = 'shrts223@gmail.com';

app.use(express.json({ limit: '5mb' }));

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, PNG, JPG, or WEBP files are supported.'));
    }
  },
});

const defaultSettings: TestSettings = {
  allowNavigation: true,
  shuffleQuestions: false,
  shuffleOptions: false,
  allowRevisit: true,
  enableCalculator: false,
  sectionalTiming: false,
  autoSubmit: true,
};

const questionInputSchema = z.object({
  questionNumber: z.string().max(40).nullable().optional(),
  questionText: z.string().min(1).max(8000),
  questionType: z.enum(['mcq', 'multi_select', 'numerical']).default('mcq'),
  optionsJson: z
    .array(
      z.object({
        key: z.string().min(1).max(10),
        text: z.string().max(2000),
      }),
    )
    .default([]),
  correctAnswersJson: z.array(z.string().max(200)).default([]),
  explanation: z.string().max(8000).nullable().optional(),
  isAiExplanation: z.boolean().optional(),
  subject: z.string().min(1).max(120).default('General'),
  chapter: z.string().min(1).max(160).default('General'),
  topic: z.string().max(160).nullable().optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).default('Medium'),
  language: z.string().min(1).max(40).default('English'),
  imageUrl: z.string().max(2_000_000).nullable().optional(),
  diagramDescription: z.string().max(1500).nullable().optional(),
  tagsJson: z.array(z.string().max(60)).max(15).default([]),
  needsReview: z.boolean().optional(),
  reviewReason: z.string().max(500).nullable().optional(),
  bookmarked: z.boolean().optional(),
  sourceLabel: z.string().max(200).nullable().optional(),
});

const createTestSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
  examCategory: z.string().min(1).max(80).default('Custom'),
  mode: z.enum(['timed', 'practice', 'sectional']).default('timed'),
  durationMinutes: z.number().int().min(1).max(480).default(60),
  marksCorrect: z.number().min(0).max(100).default(4),
  marksIncorrect: z.number().min(0).max(100).default(1),
  marksUnanswered: z.number().min(-10).max(10).default(0),
  settingsJson: z
    .object({
      allowNavigation: z.boolean(),
      shuffleQuestions: z.boolean(),
      shuffleOptions: z.boolean(),
      allowRevisit: z.boolean(),
      enableCalculator: z.boolean(),
      sectionalTiming: z.boolean(),
      autoSubmit: z.boolean(),
    })
    .default(defaultSettings),
  sectionsJson: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        durationMinutes: z.number().int().min(1).max(300).optional(),
        questionIds: z.array(z.number().int().positive()),
      }),
    )
    .nullable()
    .optional(),
  questionIdsJson: z.array(z.number().int().positive()).min(1).max(500),
  scheduledAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});

function normalizeForDuplicate(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\u0980-\u09ff]+/g, '').slice(0, 120);
}

function isSafeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed;
  }
  return null;
}

function parsePositiveInt(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function answersMatch(
  questionType: string,
  selected: string[],
  correct: string[],
): boolean {
  if (selected.length === 0 || correct.length === 0) return false;
  if (questionType === 'numerical') {
    const userNum = parseFloat(selected[0].replace(/,/g, '').trim());
    const ansNum = parseFloat(correct[0].replace(/,/g, '').trim());
    if (Number.isFinite(userNum) && Number.isFinite(ansNum)) {
      return Math.abs(userNum - ansNum) <= 0.01;
    }
    return selected[0].trim().toLowerCase() === correct[0].trim().toLowerCase();
  }
  const sSet = [...new Set(selected.map((v) => v.trim().toUpperCase()))].sort();
  const cSet = [...new Set(correct.map((v) => v.trim().toUpperCase()))].sort();
  return sSet.length === cSet.length && sSet.every((val, idx) => val === cSet[idx]);
}

async function getOrCreateDbUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = (req.user!.email || '').toLowerCase();
  const displayName = (req.user!.name as string | undefined) || email.split('@')[0] || 'Student';
  const defaultRole = email === INITIAL_ADMIN_EMAIL ? 'admin' : 'user';

  try {
    const inserted = await db
      .insert(users)
      .values({ uid, email, displayName, role: defaultRole })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
        },
      })
      .returning();

    const userRow = inserted[0];
    if (email === INITIAL_ADMIN_EMAIL && userRow.role !== 'admin') {
      const updated = await db
        .update(users)
        .set({ role: 'admin' })
        .where(eq(users.id, userRow.id))
        .returning();
      return updated[0];
    }
    return userRow;
  } catch (error) {
    console.error('Database user upsert error:', error);
    throw new Error('Unable to verify your user account. Please try again.', { cause: error });
  }
}

function handleRouteError(res: Response, error: unknown, fallback: string) {
  console.error(fallback, error);
  const message = error instanceof Error ? error.message : fallback;
  res.status(500).json({ error: message });
}

// ---------- Public Shared Test Preview ----------
app.get('/api/shared/:shareCode', async (req: Request, res: Response) => {
  try {
    const code = String(req.params.shareCode || '').trim();
    if (!code || code.length > 64) {
      res.status(404).json({ error: 'Shared test link not found.' });
      return;
    }
    const found = await db
      .select({
        id: tests.id,
        name: tests.name,
        description: tests.description,
        examCategory: tests.examCategory,
        durationMinutes: tests.durationMinutes,
        marksCorrect: tests.marksCorrect,
        marksIncorrect: tests.marksIncorrect,
        questionCount: sql<number>`jsonb_array_length(${tests.questionIdsJson})`,
        isPublicShared: tests.isPublicShared,
      })
      .from(tests)
      .where(and(eq(tests.shareCode, code), eq(tests.isPublicShared, true)))
      .limit(1);

    if (!found.length) {
      res.status(404).json({ error: 'Shared test link is invalid or disabled.' });
      return;
    }
    res.json({ test: found[0] });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load shared test.');
  }
});

// ---------- Account ----------
app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    res.json({ user: dbUser });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load user profile.');
  }
});

// ---------- Demo Seed Pack ----------
app.post('/api/seed-demo', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const existing = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.userId, dbUser.id));

    if ((existing[0]?.count ?? 0) > 0) {
      res.json({ seeded: false, message: 'Your workspace already contains questions.' });
      return;
    }

    const pdfRows = await db
      .insert(uploadedPdfs)
      .values({
        userId: dbUser.id,
        title: 'Sample Competitive Mock Pack (Demo)',
        questionFileName: 'sample_mixed_paper.pdf',
        answerFileName: 'sample_mixed_solutions.pdf',
        examCategory: 'Mixed (SSC/JEE/NEET)',
        language: 'English / Hindi / Bengali',
        status: 'ready',
        totalExtracted: DEMO_QUESTIONS.length,
        flaggedCount: 0,
        duplicateCount: 0,
      })
      .returning();

    const insertedQuestions = await db
      .insert(questions)
      .values(
        DEMO_QUESTIONS.map((q) => ({
          userId: dbUser.id,
          sourcePdfId: pdfRows[0].id,
          ...q,
        })),
      )
      .returning();

    const allIds = insertedQuestions.map((q) => q.id);
    const quantIds = insertedQuestions
      .filter((q) => q.subject === 'Quantitative Aptitude' || q.subject === 'Reasoning')
      .map((q) => q.id);
    const scienceIds = insertedQuestions
      .filter((q) => ['Physics', 'Chemistry', 'Biology', 'Mathematics'].includes(q.subject))
      .map((q) => q.id);

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db.insert(tests).values([
      {
        userId: dbUser.id,
        name: 'All-India Mixed Mock Test (Demo)',
        description:
          'Demonstration CBT test featuring single-choice MCQs, multi-select polity, numerical algebra, a ray optics diagram, and Hindi/Bengali items.',
        examCategory: 'SSC / JEE / NEET',
        mode: 'timed',
        durationMinutes: 20,
        marksCorrect: 4,
        marksIncorrect: 1,
        marksUnanswered: 0,
        settingsJson: {
          ...defaultSettings,
          enableCalculator: true,
        },
        sectionsJson: [
          { name: 'Quant & Reasoning', questionIds: quantIds },
          { name: 'Science & Math', questionIds: scienceIds },
          {
            name: 'General Studies',
            questionIds: allIds.filter(
              (id) => !quantIds.includes(id) && !scienceIds.includes(id),
            ),
          },
        ].filter((s) => s.questionIds.length > 0),
        questionIdsJson: allIds,
        shareCode: crypto.randomBytes(6).toString('hex'),
        isPublicShared: true,
      },
      {
        userId: dbUser.id,
        name: 'STEM Speed Drill (Scheduled)',
        description: 'Focused Physics, Chemistry, Mathematics, and Biology speed test.',
        examCategory: 'NEET / JEE',
        mode: 'timed',
        durationMinutes: 15,
        marksCorrect: 4,
        marksIncorrect: 1,
        marksUnanswered: 0,
        settingsJson: defaultSettings,
        sectionsJson: [{ name: 'STEM Core', questionIds: scienceIds }],
        questionIdsJson: scienceIds.length ? scienceIds : allIds.slice(0, 5),
        scheduledAt: tomorrow,
        shareCode: crypto.randomBytes(6).toString('hex'),
        isPublicShared: false,
      },
    ]);

    res.json({ seeded: true, count: insertedQuestions.length });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load sample demonstration pack.');
  }
});

// ---------- Dashboard Summary ----------
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);

    const [qRows, tRows, aRows, pRows] = await Promise.all([
      db
        .select({
          id: questions.id,
          needsReview: questions.needsReview,
          subject: questions.subject,
        })
        .from(questions)
        .where(eq(questions.userId, dbUser.id)),
      db
        .select()
        .from(tests)
        .where(eq(tests.userId, dbUser.id))
        .orderBy(desc(tests.createdAt)),
      db
        .select({
          id: attempts.id,
          testId: attempts.testId,
          testName: tests.name,
          examCategory: tests.examCategory,
          mode: attempts.mode,
          status: attempts.status,
          startedAt: attempts.startedAt,
          submittedAt: attempts.submittedAt,
          totalMarks: attempts.totalMarks,
          maxMarks: attempts.maxMarks,
          percentage: attempts.percentage,
          accuracy: attempts.accuracy,
          correctCount: attempts.correctCount,
          incorrectCount: attempts.incorrectCount,
          unattemptedCount: attempts.unattemptedCount,
          timeConsumedSec: attempts.timeConsumedSec,
          remainingSeconds: attempts.remainingSeconds,
          analyticsJson: attempts.analyticsJson,
        })
        .from(attempts)
        .innerJoin(tests, eq(attempts.testId, tests.id))
        .where(eq(attempts.userId, dbUser.id))
        .orderBy(desc(attempts.startedAt)),
      db
        .select()
        .from(uploadedPdfs)
        .where(eq(uploadedPdfs.userId, dbUser.id))
        .orderBy(desc(uploadedPdfs.createdAt))
        .limit(6),
    ]);

    const submitted = aRows.filter((a) => a.status === 'submitted');
    const unfinished = aRows.filter((a) => a.status === 'in_progress');

    const avgAccuracy = submitted.length
      ? submitted.reduce((sum, a) => sum + (a.accuracy ?? 0), 0) / submitted.length
      : 0;
    const avgScorePercentage = submitted.length
      ? submitted.reduce((sum, a) => sum + (a.percentage ?? 0), 0) / submitted.length
      : 0;

    const scoreProgression = [...submitted]
      .reverse()
      .slice(-10)
      .map((a, idx) => ({
        label: a.testName.length > 16 ? `${a.testName.slice(0, 15)}…` : a.testName || `Test ${idx + 1}`,
        scorePct: Number((a.percentage ?? 0).toFixed(1)),
        accuracy: Number((a.accuracy ?? 0).toFixed(1)),
        date: a.submittedAt ? new Date(a.submittedAt).toLocaleDateString() : '',
      }));

    const subjectAgg = new Map<string, { correct: number; attempted: number }>();
    submitted.forEach((a) => {
      a.analyticsJson?.bySubject?.forEach((s) => {
        const cur = subjectAgg.get(s.subject) || { correct: 0, attempted: 0 };
        cur.correct += s.correct;
        cur.attempted += s.correct + s.incorrect;
        subjectAgg.set(s.subject, cur);
      });
    });

    const subjectPerformance = Array.from(subjectAgg.entries()).map(([subject, stat]) => ({
      subject,
      accuracy: stat.attempted ? Number(((stat.correct / stat.attempted) * 100).toFixed(1)) : 0,
      attempted: stat.attempted,
    }));

    const now = Date.now();
    const upcomingTests = tRows
      .filter((t) => t.scheduledAt && new Date(t.scheduledAt).getTime() > now)
      .slice(0, 4);

    res.json({
      metrics: {
        totalTestsCreated: tRows.length,
        totalTestsAttempted: submitted.length,
        avgAccuracy: Number(avgAccuracy.toFixed(1)),
        avgScorePercentage: Number(avgScorePercentage.toFixed(1)),
        totalQuestions: qRows.length,
        flaggedQuestions: qRows.filter((q) => q.needsReview).length,
      },
      scoreProgression,
      subjectPerformance,
      recentAttempts: aRows.slice(0, 6).map(({ analyticsJson: _a, ...rest }) => rest),
      unfinishedAttempts: unfinished.slice(0, 4).map(({ analyticsJson: _a, ...rest }) => rest),
      upcomingTests,
      recentPdfs: pRows,
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load dashboard overview.');
  }
});

// ---------- PDF Upload & AI Extraction ----------
app.get('/api/pdfs', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const rows = await db
      .select()
      .from(uploadedPdfs)
      .where(eq(uploadedPdfs.userId, dbUser.id))
      .orderBy(desc(uploadedPdfs.createdAt));
    res.json({ pdfs: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch uploaded PDFs.');
  }
});

app.post(
  '/api/pdfs/extract',
  requireAuth,
  upload.fields([
    { name: 'questionPdf', maxCount: 1 },
    { name: 'answerPdf', maxCount: 1 },
  ]),
  async (req: AuthRequest, res: Response) => {
    const dbUser = await getOrCreateDbUser(req).catch((err) => {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Account sync failed.' });
      return null;
    });
    if (!dbUser) return;

    const files = req.files as
      | {
          questionPdf?: Express.Multer.File[];
          answerPdf?: Express.Multer.File[];
        }
      | undefined;
    const qFile = files?.questionPdf?.[0];
    const aFile = files?.answerPdf?.[0];

    if (!qFile) {
      res.status(400).json({ error: 'Please upload a Question Paper PDF or image.' });
      return;
    }

    const title =
      String(req.body?.title || qFile.originalname.replace(/\.[^.]+$/, '')).trim().slice(0, 180) ||
      'Uploaded Question Paper';
    const examCategory = String(req.body?.examCategory || 'General').trim().slice(0, 80);
    const language = String(req.body?.language || 'English').trim().slice(0, 40);

    const [pdfRecord] = await db
      .insert(uploadedPdfs)
      .values({
        userId: dbUser.id,
        title,
        questionFileName: qFile.originalname.slice(0, 200),
        answerFileName: aFile ? aFile.originalname.slice(0, 200) : null,
        examCategory,
        language,
        status: 'processing',
      })
      .returning();

    try {
      const extracted = await extractQuestionsFromPdfs({
        questionPdfBase64: qFile.buffer.toString('base64'),
        questionMimeType: qFile.mimetype,
        answerPdfBase64: aFile?.buffer.toString('base64'),
        answerMimeType: aFile?.mimetype,
        examCategory,
        language,
      });

      const existingRows = await db
        .select({ text: questions.questionText })
        .from(questions)
        .where(eq(questions.userId, dbUser.id));
      const seenFingerprints = new Set(existingRows.map((r) => normalizeForDuplicate(r.text)));

      let flaggedCount = 0;
      let duplicateCount = 0;

      const valuesToInsert = extracted.map((q) => {
        const fp = normalizeForDuplicate(q.questionText);
        const isDuplicate = fp.length >= 20 && seenFingerprints.has(fp);
        if (fp.length >= 20) seenFingerprints.add(fp);
        if (isDuplicate) duplicateCount += 1;
        if (q.needsReview || isDuplicate) flaggedCount += 1;

        return {
          userId: dbUser.id,
          sourcePdfId: pdfRecord.id,
          questionNumber: q.questionNumber,
          questionText: q.questionText,
          questionType: q.questionType,
          optionsJson: q.options,
          correctAnswersJson: q.correctAnswers,
          explanation: q.explanation,
          isAiExplanation: false,
          subject: q.subject,
          chapter: q.chapter,
          topic: q.topic || null,
          difficulty: q.difficulty,
          language: q.language,
          diagramDescription: q.diagramDescription,
          tagsJson: q.tags,
          needsReview: q.needsReview || isDuplicate,
          reviewReason: isDuplicate
            ? 'Possible duplicate of an existing question in your bank.'
            : q.reviewReason,
          isDuplicate,
          sourceLabel: title,
        };
      });

      const inserted = valuesToInsert.length
        ? await db.insert(questions).values(valuesToInsert).returning()
        : [];

      const [updatedPdf] = await db
        .update(uploadedPdfs)
        .set({
          status: flaggedCount > 0 ? 'needs_review' : 'ready',
          totalExtracted: inserted.length,
          flaggedCount,
          duplicateCount,
        })
        .where(eq(uploadedPdfs.id, pdfRecord.id))
        .returning();

      res.json({ pdf: updatedPdf, questions: inserted });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Document extraction failed. Please verify the PDF and try again.';
      console.error('PDF extraction failed:', error);
      await db
        .update(uploadedPdfs)
        .set({ status: 'failed', errorMessage: msg })
        .where(eq(uploadedPdfs.id, pdfRecord.id));
      res.status(502).json({ error: msg, pdfId: pdfRecord.id });
    }
  },
);

app.delete('/api/pdfs/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const pdfId = parsePositiveInt(String(req.params.id));
    if (!pdfId) {
      res.status(400).json({ error: 'Invalid PDF id.' });
      return;
    }
    const deleted = await db
      .delete(uploadedPdfs)
      .where(and(eq(uploadedPdfs.id, pdfId), eq(uploadedPdfs.userId, dbUser.id)))
      .returning({ id: uploadedPdfs.id });

    if (!deleted.length) {
      res.status(404).json({ error: 'PDF record not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete PDF record.');
  }
});

// ---------- Questions CRUD & AI Enrichment ----------
app.get('/api/questions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const rows = await db
      .select()
      .from(questions)
      .where(eq(questions.userId, dbUser.id))
      .orderBy(desc(questions.createdAt));

    const search = String(req.query.search || '').trim().toLowerCase();
    const subject = String(req.query.subject || '').trim();
    const chapter = String(req.query.chapter || '').trim();
    const difficulty = String(req.query.difficulty || '').trim();
    const qType = String(req.query.type || '').trim();
    const language = String(req.query.language || '').trim();
    const sourcePdfId = req.query.sourcePdfId ? parsePositiveInt(String(req.query.sourcePdfId)) : null;
    const bookmarked = req.query.bookmarked === 'true';
    const needsReview = req.query.needsReview === 'true';

    const filtered = rows.filter((q) => {
      if (subject && subject !== 'All' && q.subject !== subject) return false;
      if (chapter && chapter !== 'All' && q.chapter !== chapter) return false;
      if (difficulty && difficulty !== 'All' && q.difficulty !== difficulty) return false;
      if (qType && qType !== 'All' && q.questionType !== qType) return false;
      if (language && language !== 'All' && !q.language.toLowerCase().includes(language.toLowerCase())) {
        return false;
      }
      if (sourcePdfId && q.sourcePdfId !== sourcePdfId) return false;
      if (bookmarked && !q.bookmarked) return false;
      if (needsReview && !q.needsReview) return false;
      if (search) {
        const hay = `${q.questionText} ${q.subject} ${q.chapter} ${q.topic || ''} ${q.sourceLabel || ''} ${(q.tagsJson || []).join(' ')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ questions: filtered });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch questions.');
  }
});

app.get('/api/questions/export', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const rows = await db
      .select()
      .from(questions)
      .where(eq(questions.userId, dbUser.id))
      .orderBy(questions.id);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="parikshadesk-question-bank.json"');
    res.send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: rows.length,
          questions: rows.map((q) => ({
            questionNumber: q.questionNumber,
            questionText: q.questionText,
            questionType: q.questionType,
            optionsJson: q.optionsJson,
            correctAnswersJson: q.correctAnswersJson,
            explanation: q.explanation,
            isAiExplanation: q.isAiExplanation,
            subject: q.subject,
            chapter: q.chapter,
            topic: q.topic,
            difficulty: q.difficulty,
            language: q.language,
            diagramDescription: q.diagramDescription,
            tagsJson: q.tagsJson,
            sourceLabel: q.sourceLabel || 'Imported Bank',
          })),
        },
        null,
        2,
      ),
    );
  } catch (error) {
    handleRouteError(res, error, 'Failed to export question bank.');
  }
});

app.post('/api/questions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    if (Array.isArray(req.body?.questions)) {
      const bulkSchema = z.object({ questions: z.array(questionInputSchema).min(1).max(300) });
      const parsed = bulkSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid question import format.' });
        return;
      }
      const inserted = await db
        .insert(questions)
        .values(
          parsed.data.questions.map((q) => ({
            userId: dbUser.id,
            ...q,
            imageUrl: isSafeImageUrl(q.imageUrl),
            needsReview: q.correctAnswersJson.length === 0 || Boolean(q.needsReview),
          })),
        )
        .returning();
      res.status(201).json({ questions: inserted });
      return;
    }

    const parsed = questionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question data. Please check required fields.' });
      return;
    }
    const q = parsed.data;
    const [created] = await db
      .insert(questions)
      .values({
        userId: dbUser.id,
        ...q,
        imageUrl: isSafeImageUrl(q.imageUrl),
        needsReview: q.correctAnswersJson.length === 0 || Boolean(q.needsReview),
        reviewReason:
          q.reviewReason ||
          (q.correctAnswersJson.length === 0 ? 'Correct answer not set yet.' : null),
        sourceLabel: q.sourceLabel || 'Manual Entry',
      })
      .returning();
    res.status(201).json({ question: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to save question.');
  }
});

app.patch('/api/questions/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid question id.' });
      return;
    }
    const parsed = questionInputSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question updates.' });
      return;
    }
    const updates = { ...parsed.data };
    if ('imageUrl' in updates) {
      updates.imageUrl = isSafeImageUrl(updates.imageUrl);
    }

    const [updated] = await db
      .update(questions)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(and(eq(questions.id, id), eq(questions.userId, dbUser.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ question: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update question.');
  }
});

app.post('/api/questions/:id/duplicate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid question id.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(questions)
      .where(and(eq(questions.id, id), eq(questions.userId, dbUser.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    const [copy] = await db
      .insert(questions)
      .values({
        userId: dbUser.id,
        sourcePdfId: existing.sourcePdfId,
        questionNumber: existing.questionNumber ? `${existing.questionNumber} (Copy)` : null,
        questionText: existing.questionText,
        questionType: existing.questionType,
        optionsJson: existing.optionsJson,
        correctAnswersJson: existing.correctAnswersJson,
        explanation: existing.explanation,
        isAiExplanation: existing.isAiExplanation,
        subject: existing.subject,
        chapter: existing.chapter,
        topic: existing.topic,
        difficulty: existing.difficulty,
        language: existing.language,
        imageUrl: existing.imageUrl,
        diagramDescription: existing.diagramDescription,
        tagsJson: existing.tagsJson,
        needsReview: existing.needsReview,
        reviewReason: existing.reviewReason,
        isDuplicate: false,
        bookmarked: existing.bookmarked,
        sourceLabel: existing.sourceLabel,
      })
      .returning();
    res.status(201).json({ question: copy });
  } catch (error) {
    handleRouteError(res, error, 'Failed to duplicate question.');
  }
});

app.post('/api/questions/bulk-delete', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const parsed = z.object({ ids: z.array(z.number().int().positive()).min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide at least one question id.' });
      return;
    }
    await db
      .delete(questions)
      .where(and(eq(questions.userId, dbUser.id), inArray(questions.id, parsed.data.ids)));
    res.json({ deletedCount: parsed.data.ids.length });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete selected questions.');
  }
});

app.delete('/api/questions/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid question id.' });
      return;
    }
    const deleted = await db
      .delete(questions)
      .where(and(eq(questions.id, id), eq(questions.userId, dbUser.id)))
      .returning({ id: questions.id });
    if (!deleted.length) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete question.');
  }
});

app.post('/api/questions/:id/ai-explain', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid question id.' });
      return;
    }
    const [q] = await db
      .select()
      .from(questions)
      .where(and(eq(questions.id, id), eq(questions.userId, dbUser.id)))
      .limit(1);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    const explanation = await generateQuestionExplanation({
      questionText: q.questionText,
      options: q.optionsJson,
      correctAnswers: q.correctAnswersJson,
      subject: q.subject,
      language: q.language,
    });
    const [updated] = await db
      .update(questions)
      .set({ explanation, isAiExplanation: true, updatedAt: new Date() })
      .where(eq(questions.id, q.id))
      .returning();
    res.json({ question: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to generate AI explanation.');
  }
});

app.post('/api/questions/:id/ai-classify', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid question id.' });
      return;
    }
    const [q] = await db
      .select()
      .from(questions)
      .where(and(eq(questions.id, id), eq(questions.userId, dbUser.id)))
      .limit(1);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }
    const meta = await classifyQuestionWithAi({
      questionText: q.questionText,
      options: q.optionsJson,
    });
    const [updated] = await db
      .update(questions)
      .set({
        subject: meta.subject || q.subject,
        chapter: meta.chapter || q.chapter,
        topic: meta.topic || q.topic,
        difficulty:
          meta.difficulty === 'Easy' || meta.difficulty === 'Hard' ? meta.difficulty : 'Medium',
        language: meta.language || q.language,
        tagsJson: Array.isArray(meta.tags) ? meta.tags.slice(0, 6) : q.tagsJson,
        updatedAt: new Date(),
      })
      .where(eq(questions.id, q.id))
      .returning();
    res.json({ question: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to auto-classify question.');
  }
});

// ---------- Tests CRUD & Sharing ----------
app.get('/api/tests', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const tRows = await db
      .select()
      .from(tests)
      .where(eq(tests.userId, dbUser.id))
      .orderBy(desc(tests.createdAt));

    const aRows = await db
      .select({
        id: attempts.id,
        testId: attempts.testId,
        status: attempts.status,
      })
      .from(attempts)
      .where(eq(attempts.userId, dbUser.id))
      .orderBy(desc(attempts.startedAt));

    const enriched = tRows.map((t) => {
      const related = aRows.filter((a) => a.testId === t.id);
      const inProg = related.find((a) => a.status === 'in_progress');
      const submitted = related.find((a) => a.status === 'submitted');
      return {
        ...t,
        attemptCount: related.filter((a) => a.status === 'submitted').length,
        inProgressAttemptId: inProg?.id ?? null,
        latestAttemptId: submitted?.id ?? null,
      };
    });

    res.json({ tests: enriched });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load tests.');
  }
});

app.post('/api/tests', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const parsed = createTestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test configuration. Please select at least 1 question.' });
      return;
    }

    const ownedQuestions = await db
      .select({ id: questions.id, subject: questions.subject })
      .from(questions)
      .where(and(eq(questions.userId, dbUser.id), inArray(questions.id, parsed.data.questionIdsJson)));

    if (!ownedQuestions.length) {
      res.status(400).json({ error: 'Selected questions were not found in your question bank.' });
      return;
    }
    const ownedIdSet = new Set(ownedQuestions.map((q) => q.id));
    const validIds = parsed.data.questionIdsJson.filter((id) => ownedIdSet.has(id));

    let sections: TestSection[] | null = parsed.data.sectionsJson ?? null;
    if (!sections || !sections.length) {
      const bySubj = new Map<string, number[]>();
      ownedQuestions.forEach((q) => {
        const list = bySubj.get(q.subject) || [];
        list.push(q.id);
        bySubj.set(q.subject, list);
      });
      sections = Array.from(bySubj.entries()).map(([name, qIds]) => ({
        name,
        questionIds: qIds,
      }));
    }

    const [created] = await db
      .insert(tests)
      .values({
        userId: dbUser.id,
        name: parsed.data.name,
        description: parsed.data.description || null,
        examCategory: parsed.data.examCategory,
        mode: parsed.data.mode,
        durationMinutes: parsed.data.durationMinutes,
        marksCorrect: parsed.data.marksCorrect,
        marksIncorrect: parsed.data.marksIncorrect,
        marksUnanswered: parsed.data.marksUnanswered,
        settingsJson: parsed.data.settingsJson,
        sectionsJson: sections,
        questionIdsJson: validIds,
        scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null,
        endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
        shareCode: crypto.randomBytes(6).toString('hex'),
        isPublicShared: false,
      })
      .returning();

    res.status(201).json({ test: created });
  } catch (error) {
    handleRouteError(res, error, 'Failed to create test.');
  }
});

app.patch('/api/tests/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid test id.' });
      return;
    }
    const parsed = z
      .object({
        name: z.string().min(1).max(200).optional(),
        description: z.string().max(2000).nullable().optional(),
        isPublicShared: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test update.' });
      return;
    }
    const [updated] = await db
      .update(tests)
      .set(parsed.data)
      .where(and(eq(tests.id, id), eq(tests.userId, dbUser.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Test not found.' });
      return;
    }
    res.json({ test: updated });
  } catch (error) {
    handleRouteError(res, error, 'Failed to update test.');
  }
});

app.delete('/api/tests/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const id = parsePositiveInt(String(req.params.id));
    if (!id) {
      res.status(400).json({ error: 'Invalid test id.' });
      return;
    }
    const deleted = await db
      .delete(tests)
      .where(and(eq(tests.id, id), eq(tests.userId, dbUser.id)))
      .returning({ id: tests.id });
    if (!deleted.length) {
      res.status(404).json({ error: 'Test not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    handleRouteError(res, error, 'Failed to delete test.');
  }
});

// ---------- CBT Exam Engine Attempts ----------
async function buildLiveAttemptPayload(attemptRow: typeof attempts.$inferSelect, testRow: typeof tests.$inferSelect) {
  const qIds = attemptRow.questionOrderJson;
  const qRows = qIds.length
    ? await db.select().from(questions).where(inArray(questions.id, qIds))
    : [];
  const qMap = new Map(qRows.map((q) => [q.id, q]));
  const optionOrders = attemptRow.optionOrdersJson || {};

  const sanitizedQuestions = qIds
    .map((id) => qMap.get(id))
    .filter((q): q is typeof questions.$inferSelect => Boolean(q))
    .map((q) => {
      const ordKeys = optionOrders[String(q.id)];
      let opts: QuestionOption[] = q.optionsJson || [];
      if (ordKeys && ordKeys.length === opts.length) {
        const optMap = new Map(opts.map((o) => [o.key, o]));
        opts = ordKeys.map((k) => optMap.get(k)).filter((o): o is QuestionOption => Boolean(o));
      }
      return {
        id: q.id,
        questionNumber: q.questionNumber,
        questionText: q.questionText,
        questionType: q.questionType,
        options: opts,
        subject: q.subject,
        chapter: q.chapter,
        difficulty: q.difficulty,
        language: q.language,
        imageUrl: q.imageUrl,
        diagramDescription: q.diagramDescription,
        bookmarked: q.bookmarked,
      };
    });

  return {
    attemptId: attemptRow.id,
    testId: testRow.id,
    testName: testRow.name,
    examCategory: testRow.examCategory,
    mode: attemptRow.mode,
    durationMinutes: testRow.durationMinutes,
    marksCorrect: testRow.marksCorrect,
    marksIncorrect: testRow.marksIncorrect,
    marksUnanswered: testRow.marksUnanswered,
    settings: testRow.settingsJson,
    sections:
      testRow.sectionsJson && testRow.sectionsJson.length
        ? testRow.sectionsJson
        : [{ name: 'All Questions', questionIds: qIds }],
    status: 'in_progress' as const,
    startedAt: attemptRow.startedAt,
    currentQuestionIndex: attemptRow.currentQuestionIndex,
    remainingSeconds: attemptRow.remainingSeconds,
    responses: attemptRow.responsesJson,
    questionOrder: qIds,
    questions: sanitizedQuestions,
  };
}

app.post('/api/tests/:id/start', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const testId = parsePositiveInt(String(req.params.id));
    if (!testId) {
      res.status(400).json({ error: 'Invalid test id.' });
      return;
    }
    const modeOverride =
      req.body?.mode === 'practice' ? 'practice' : req.body?.mode === 'timed' ? 'timed' : null;
    const forceNew = Boolean(req.body?.forceNew);

    const [testRow] = await db
      .select()
      .from(tests)
      .where(and(eq(tests.id, testId), eq(tests.userId, dbUser.id)))
      .limit(1);
    if (!testRow) {
      res.status(404).json({ error: 'Test not found.' });
      return;
    }

    if (!forceNew) {
      const [existingInProg] = await db
        .select()
        .from(attempts)
        .where(
          and(
            eq(attempts.testId, testId),
            eq(attempts.userId, dbUser.id),
            eq(attempts.status, 'in_progress'),
          ),
        )
        .orderBy(desc(attempts.startedAt))
        .limit(1);

      if (existingInProg) {
        const payload = await buildLiveAttemptPayload(existingInProg, testRow);
        res.json({ attempt: payload });
        return;
      }
    }

    let order = [...testRow.questionIdsJson];
    if (testRow.settingsJson.shuffleQuestions) {
      order = shuffleArray(order);
    }

    const qRows = await db
      .select({ id: questions.id, optionsJson: questions.optionsJson })
      .from(questions)
      .where(and(eq(questions.userId, dbUser.id), inArray(questions.id, order)));

    const optionOrders: Record<string, string[]> = {};
    if (testRow.settingsJson.shuffleOptions) {
      qRows.forEach((q) => {
        optionOrders[String(q.id)] = shuffleArray((q.optionsJson || []).map((o) => o.key));
      });
    }

    const initialResponses: Record<string, AttemptResponseEntry> = {};
    order.forEach((id, idx) => {
      initialResponses[String(id)] = {
        selected: [],
        status: idx === 0 ? 'not_answered' : 'not_visited',
        timeSpentSec: 0,
      };
    });

    const effectiveMode = modeOverride || testRow.mode;
    const [created] = await db
      .insert(attempts)
      .values({
        userId: dbUser.id,
        testId: testRow.id,
        status: 'in_progress',
        mode: effectiveMode,
        currentQuestionIndex: 0,
        remainingSeconds: effectiveMode === 'practice' ? 999999 : testRow.durationMinutes * 60,
        responsesJson: initialResponses,
        questionOrderJson: order,
        optionOrdersJson: optionOrders,
      })
      .returning();

    const payload = await buildLiveAttemptPayload(created, testRow);
    res.status(201).json({ attempt: payload });
  } catch (error) {
    handleRouteError(res, error, 'Failed to launch examination.');
  }
});

// Quick custom practice tests (bookmarked / incorrect / unattempted)
app.post('/api/attempts/custom', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const kind = String(req.body?.kind || 'bookmarked');
    let targetIds: number[] = [];
    let label = 'Custom Practice Test';

    if (kind === 'bookmarked') {
      const bq = await db
        .select({ id: questions.id })
        .from(questions)
        .where(and(eq(questions.userId, dbUser.id), eq(questions.bookmarked, true)));
      targetIds = bq.map((q) => q.id);
      label = 'Bookmarked Questions Drill';
    } else if (kind === 'incorrect' || kind === 'unattempted') {
      const prev = await db
        .select({ analyticsJson: attempts.analyticsJson })
        .from(attempts)
        .where(and(eq(attempts.userId, dbUser.id), eq(attempts.status, 'submitted')));
      const idSet = new Set<number>();
      prev.forEach((a) => {
        a.analyticsJson?.questionResults?.forEach((qr) => {
          if (qr.outcome === kind) idSet.add(qr.questionId);
        });
      });
      targetIds = Array.from(idSet);
      label = kind === 'incorrect' ? 'Incorrect Questions Revision' : 'Unattempted Questions Practice';
    }

    if (!targetIds.length) {
      res.status(400).json({ error: `No ${kind} questions available yet.` });
      return;
    }

    const [tempTest] = await db
      .insert(tests)
      .values({
        userId: dbUser.id,
        name: `${label} (${new Date().toLocaleDateString()})`,
        description: `Auto-generated practice set from ${kind} questions.`,
        examCategory: 'Practice',
        mode: req.body?.timed ? 'timed' : 'practice',
        durationMinutes: Math.max(5, Math.ceil(targetIds.length * 1.5)),
        marksCorrect: 4,
        marksIncorrect: 1,
        marksUnanswered: 0,
        settingsJson: { ...defaultSettings, enableCalculator: true },
        questionIdsJson: targetIds,
        shareCode: crypto.randomBytes(6).toString('hex'),
        isPublicShared: false,
      })
      .returning();

    const initialResponses: Record<string, AttemptResponseEntry> = {};
    targetIds.forEach((id, idx) => {
      initialResponses[String(id)] = {
        selected: [],
        status: idx === 0 ? 'not_answered' : 'not_visited',
        timeSpentSec: 0,
      };
    });

    const [attemptRow] = await db
      .insert(attempts)
      .values({
        userId: dbUser.id,
        testId: tempTest.id,
        status: 'in_progress',
        mode: tempTest.mode,
        currentQuestionIndex: 0,
        remainingSeconds:
          tempTest.mode === 'practice' ? 999999 : tempTest.durationMinutes * 60,
        responsesJson: initialResponses,
        questionOrderJson: targetIds,
        optionOrdersJson: {},
      })
      .returning();

    const payload = await buildLiveAttemptPayload(attemptRow, tempTest);
    res.status(201).json({ attempt: payload });
  } catch (error) {
    handleRouteError(res, error, 'Failed to start custom practice test.');
  }
});

app.get('/api/attempts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const rows = await db
      .select({
        id: attempts.id,
        testId: attempts.testId,
        testName: tests.name,
        examCategory: tests.examCategory,
        mode: attempts.mode,
        status: attempts.status,
        startedAt: attempts.startedAt,
        submittedAt: attempts.submittedAt,
        totalMarks: attempts.totalMarks,
        maxMarks: attempts.maxMarks,
        percentage: attempts.percentage,
        accuracy: attempts.accuracy,
        correctCount: attempts.correctCount,
        incorrectCount: attempts.incorrectCount,
        unattemptedCount: attempts.unattemptedCount,
        timeConsumedSec: attempts.timeConsumedSec,
        remainingSeconds: attempts.remainingSeconds,
      })
      .from(attempts)
      .innerJoin(tests, eq(attempts.testId, tests.id))
      .where(eq(attempts.userId, dbUser.id))
      .orderBy(desc(attempts.startedAt));
    res.json({ attempts: rows });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load test history.');
  }
});

app.get('/api/attempts/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const attemptId = parsePositiveInt(String(req.params.id));
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt id.' });
      return;
    }

    const [attemptRow] = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, dbUser.id)))
      .limit(1);
    if (!attemptRow) {
      res.status(404).json({ error: 'Attempt not found.' });
      return;
    }
    const [testRow] = await db
      .select()
      .from(tests)
      .where(eq(tests.id, attemptRow.testId))
      .limit(1);

    if (attemptRow.status === 'in_progress') {
      const payload = await buildLiveAttemptPayload(attemptRow, testRow);
      res.json({ status: 'in_progress', attempt: payload });
      return;
    }

    // Refresh latest explanation text so post-test AI explanations show immediately
    const qIds = attemptRow.questionOrderJson;
    const latestQuestions = qIds.length
      ? await db.select().from(questions).where(inArray(questions.id, qIds))
      : [];
    const qMap = new Map(latestQuestions.map((q) => [q.id, q]));
    const analytics = attemptRow.analyticsJson;
    if (analytics?.questionResults) {
      analytics.questionResults = analytics.questionResults.map((qr) => {
        const fresh = qMap.get(qr.questionId);
        return fresh
          ? {
              ...qr,
              explanation: fresh.explanation,
              isAiExplanation: fresh.isAiExplanation,
            }
          : qr;
      });
    }

    res.json({
      status: 'submitted',
      result: {
        id: attemptRow.id,
        testId: attemptRow.testId,
        testName: testRow.name,
        examCategory: testRow.examCategory,
        mode: attemptRow.mode,
        status: 'submitted',
        startedAt: attemptRow.startedAt,
        submittedAt: attemptRow.submittedAt,
        totalMarks: attemptRow.totalMarks ?? 0,
        maxMarks: attemptRow.maxMarks ?? 0,
        percentage: attemptRow.percentage ?? 0,
        accuracy: attemptRow.accuracy ?? 0,
        correctCount: attemptRow.correctCount,
        incorrectCount: attemptRow.incorrectCount,
        unattemptedCount: attemptRow.unattemptedCount,
        timeConsumedSec: attemptRow.timeConsumedSec,
        analytics,
      },
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to fetch attempt details.');
  }
});

app.patch('/api/attempts/:id/save', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const attemptId = parsePositiveInt(String(req.params.id));
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt id.' });
      return;
    }

    const parsed = z
      .object({
        currentQuestionIndex: z.number().int().min(0).optional(),
        remainingSeconds: z.number().int().min(0).optional(),
        responses: z
          .record(
            z.string(),
            z.object({
              selected: z.array(z.string().max(200)),
              status: z.enum([
                'not_visited',
                'not_answered',
                'answered',
                'marked_review',
                'answered_marked',
              ]),
              timeSpentSec: z.number().min(0).max(86400),
            }),
          )
          .optional(),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid save payload.' });
      return;
    }

    const [updated] = await db
      .update(attempts)
      .set({
        ...(parsed.data.currentQuestionIndex !== undefined
          ? { currentQuestionIndex: parsed.data.currentQuestionIndex }
          : {}),
        ...(parsed.data.remainingSeconds !== undefined
          ? { remainingSeconds: parsed.data.remainingSeconds }
          : {}),
        ...(parsed.data.responses !== undefined ? { responsesJson: parsed.data.responses } : {}),
        lastSavedAt: new Date(),
      })
      .where(
        and(
          eq(attempts.id, attemptId),
          eq(attempts.userId, dbUser.id),
          eq(attempts.status, 'in_progress'),
        ),
      )
      .returning({ id: attempts.id, lastSavedAt: attempts.lastSavedAt });

    if (!updated) {
      res.status(404).json({ error: 'Active attempt not found.' });
      return;
    }
    res.json({ saved: true, lastSavedAt: updated.lastSavedAt });
  } catch (error) {
    handleRouteError(res, error, 'Failed to auto-save response.');
  }
});

app.post('/api/attempts/:id/submit', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    const attemptId = parsePositiveInt(String(req.params.id));
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt id.' });
      return;
    }

    const [attemptRow] = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, dbUser.id)))
      .limit(1);
    if (!attemptRow) {
      res.status(404).json({ error: 'Attempt not found.' });
      return;
    }
    const [testRow] = await db
      .select()
      .from(tests)
      .where(eq(tests.id, attemptRow.testId))
      .limit(1);

    if (attemptRow.status === 'submitted') {
      res.json({
        result: {
          id: attemptRow.id,
          testId: attemptRow.testId,
          testName: testRow.name,
          examCategory: testRow.examCategory,
          mode: attemptRow.mode,
          status: 'submitted',
          startedAt: attemptRow.startedAt,
          submittedAt: attemptRow.submittedAt,
          totalMarks: attemptRow.totalMarks ?? 0,
          maxMarks: attemptRow.maxMarks ?? 0,
          percentage: attemptRow.percentage ?? 0,
          accuracy: attemptRow.accuracy ?? 0,
          correctCount: attemptRow.correctCount,
          incorrectCount: attemptRow.incorrectCount,
          unattemptedCount: attemptRow.unattemptedCount,
          timeConsumedSec: attemptRow.timeConsumedSec,
          analytics: attemptRow.analyticsJson,
        },
      });
      return;
    }

    const finalResponses: Record<string, AttemptResponseEntry> =
      req.body?.responses && typeof req.body.responses === 'object'
        ? req.body.responses
        : attemptRow.responsesJson;
    const finalRemaining =
      typeof req.body?.remainingSeconds === 'number' && req.body.remainingSeconds >= 0
        ? Math.floor(req.body.remainingSeconds)
        : attemptRow.remainingSeconds;

    const qIds = attemptRow.questionOrderJson;
    const qRows = qIds.length
      ? await db.select().from(questions).where(inArray(questions.id, qIds))
      : [];
    const qMap = new Map(qRows.map((q) => [q.id, q]));

    let totalMarks = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unattemptedCount = 0;
    let totalQuestionTime = 0;

    const subjMap = new Map<
      string,
      { total: number; correct: number; incorrect: number; unattempted: number; score: number; time: number }
    >();
    const chapMap = new Map<
      string,
      { subject: string; total: number; correct: number; incorrect: number; unattempted: number }
    >();
    const diffMap = new Map<
      string,
      { total: number; correct: number; incorrect: number; unattempted: number }
    >();

    const questionResults: GradedQuestionResult[] = [];

    qIds.forEach((qId) => {
      const q = qMap.get(qId);
      if (!q) return;
      const resp = finalResponses[String(qId)] || {
        selected: [],
        status: 'not_visited',
        timeSpentSec: 0,
      };
      const userAnswer = Array.isArray(resp.selected) ? resp.selected.filter(Boolean) : [];
      const timeSpentSec = Math.max(0, Math.round(resp.timeSpentSec || 0));
      totalQuestionTime += timeSpentSec;

      let outcome: 'correct' | 'incorrect' | 'unattempted' = 'unattempted';
      let marksAwarded = testRow.marksUnanswered;

      if (userAnswer.length === 0) {
        outcome = 'unattempted';
        unattemptedCount += 1;
      } else if (answersMatch(q.questionType, userAnswer, q.correctAnswersJson)) {
        outcome = 'correct';
        correctCount += 1;
        marksAwarded = testRow.marksCorrect;
      } else {
        outcome = 'incorrect';
        incorrectCount += 1;
        marksAwarded = -Math.abs(testRow.marksIncorrect);
      }
      totalMarks += marksAwarded;

      const sStat = subjMap.get(q.subject) || {
        total: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
        score: 0,
        time: 0,
      };
      sStat.total += 1;
      sStat.score += marksAwarded;
      sStat.time += timeSpentSec;
      sStat[outcome] += 1;
      subjMap.set(q.subject, sStat);

      const cKey = `${q.subject}::${q.chapter}`;
      const cStat = chapMap.get(cKey) || {
        subject: q.subject,
        total: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
      };
      cStat.total += 1;
      cStat[outcome] += 1;
      chapMap.set(cKey, cStat);

      const dStat = diffMap.get(q.difficulty) || {
        total: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
      };
      dStat.total += 1;
      dStat[outcome] += 1;
      diffMap.set(q.difficulty, dStat);

      questionResults.push({
        questionId: q.id,
        questionNumber: q.questionNumber,
        questionText: q.questionText,
        questionType: q.questionType,
        subject: q.subject,
        chapter: q.chapter,
        difficulty: q.difficulty,
        options: q.optionsJson,
        userAnswer,
        correctAnswer: q.correctAnswersJson,
        outcome,
        marksAwarded,
        timeSpentSec,
        explanation: q.explanation,
        isAiExplanation: q.isAiExplanation,
        imageUrl: q.imageUrl,
        diagramDescription: q.diagramDescription,
      });
    });

    const maxMarks = Math.max(0, questionResults.length * testRow.marksCorrect);
    const percentage = maxMarks > 0 ? Math.max(0, (totalMarks / maxMarks) * 100) : 0;
    const attemptedTotal = correctCount + incorrectCount;
    const accuracy = attemptedTotal > 0 ? (correctCount / attemptedTotal) * 100 : 0;

    const elapsedByClock =
      attemptRow.mode === 'practice'
        ? totalQuestionTime
        : Math.max(0, testRow.durationMinutes * 60 - finalRemaining);
    const timeConsumedSec = Math.max(elapsedByClock, totalQuestionTime);

    const bySubject = Array.from(subjMap.entries()).map(([subject, s]) => ({
      subject,
      total: s.total,
      correct: s.correct,
      incorrect: s.incorrect,
      unattempted: s.unattempted,
      accuracy: s.correct + s.incorrect > 0 ? Number(((s.correct / (s.correct + s.incorrect)) * 100).toFixed(1)) : 0,
      score: Number(s.score.toFixed(2)),
      avgTimeSec: s.total > 0 ? Number((s.time / s.total).toFixed(1)) : 0,
    }));

    const byChapter = Array.from(chapMap.entries()).map(([key, c]) => ({
      chapter: key.split('::')[1] || key,
      subject: c.subject,
      total: c.total,
      correct: c.correct,
      incorrect: c.incorrect,
      unattempted: c.unattempted,
      accuracy: c.correct + c.incorrect > 0 ? Number(((c.correct / (c.correct + c.incorrect)) * 100).toFixed(1)) : 0,
    }));

    const byDifficulty = ['Easy', 'Medium', 'Hard']
      .filter((d) => diffMap.has(d))
      .map((difficulty) => {
        const d = diffMap.get(difficulty)!;
        return {
          difficulty,
          total: d.total,
          correct: d.correct,
          incorrect: d.incorrect,
          unattempted: d.unattempted,
          accuracy:
            d.correct + d.incorrect > 0 ? Number(((d.correct / (d.correct + d.incorrect)) * 100).toFixed(1)) : 0,
        };
      });

    const strongTopics = byChapter
      .filter((c) => c.correct + c.incorrect > 0 && c.accuracy >= 70)
      .map((c) => c.chapter)
      .slice(0, 5);
    const weakTopics = byChapter
      .filter((c) => (c.correct + c.incorrect > 0 && c.accuracy < 55) || c.incorrect > 0)
      .sort((a, b) => a.accuracy - b.accuracy)
      .map((c) => c.chapter)
      .filter((name) => !strongTopics.includes(name))
      .slice(0, 5);

    const analytics: AttemptAnalytics = {
      bySubject,
      byChapter,
      byDifficulty,
      strongTopics,
      weakTopics,
      avgTimePerQuestionSec:
        questionResults.length > 0 ? Number((timeConsumedSec / questionResults.length).toFixed(1)) : 0,
      questionResults,
    };

    const [submitted] = await db
      .update(attempts)
      .set({
        status: 'submitted',
        submittedAt: new Date(),
        lastSavedAt: new Date(),
        remainingSeconds: finalRemaining,
        responsesJson: finalResponses,
        totalMarks: Number(totalMarks.toFixed(2)),
        maxMarks: Number(maxMarks.toFixed(2)),
        percentage: Number(percentage.toFixed(1)),
        accuracy: Number(accuracy.toFixed(1)),
        correctCount,
        incorrectCount,
        unattemptedCount,
        timeConsumedSec,
        analyticsJson: analytics,
      })
      .where(eq(attempts.id, attemptRow.id))
      .returning();

    res.json({
      result: {
        id: submitted.id,
        testId: submitted.testId,
        testName: testRow.name,
        examCategory: testRow.examCategory,
        mode: submitted.mode,
        status: 'submitted',
        startedAt: submitted.startedAt,
        submittedAt: submitted.submittedAt,
        totalMarks: submitted.totalMarks ?? 0,
        maxMarks: submitted.maxMarks ?? 0,
        percentage: submitted.percentage ?? 0,
        accuracy: submitted.accuracy ?? 0,
        correctCount: submitted.correctCount,
        incorrectCount: submitted.incorrectCount,
        unattemptedCount: submitted.unattemptedCount,
        timeConsumedSec: submitted.timeConsumedSec,
        analytics,
      },
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to evaluate and submit examination.');
  }
});

// ---------- Admin Console ----------
app.get('/api/admin/overview', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = await getOrCreateDbUser(req);
    if (dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const [userRows, testRows, questionCountRows, attemptCountRows] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
      db
        .select({
          id: tests.id,
          name: tests.name,
          examCategory: tests.examCategory,
          durationMinutes: tests.durationMinutes,
          isPublicShared: tests.isPublicShared,
          createdAt: tests.createdAt,
          ownerEmail: users.email,
        })
        .from(tests)
        .innerJoin(users, eq(tests.userId, users.id))
        .orderBy(desc(tests.createdAt)),
      db.select({ count: sql<number>`count(*)::int` }).from(questions),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(attempts)
        .where(eq(attempts.status, 'submitted')),
    ]);

    res.json({
      totals: {
        users: userRows.length,
        tests: testRows.length,
        questions: questionCountRows[0]?.count ?? 0,
        submittedAttempts: attemptCountRows[0]?.count ?? 0,
      },
      users: userRows,
      tests: testRows,
    });
  } catch (error) {
    handleRouteError(res, error, 'Failed to load admin overview.');
  }
});

// Multer error handler
app.use((err: Error, _req: Request, res: Response, next: express.NextFunction) => {
  if (err instanceof multer.MulterError || err.message?.includes('Only PDF')) {
    res.status(400).json({ error: err.message });
    return;
  }
  next(err);
});

// ---------- Vite / Static Serving ----------
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ParikshaDesk server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
