import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface QuestionOption {
  key: string;
  text: string;
}

export interface TestSettings {
  allowNavigation: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowRevisit: boolean;
  enableCalculator: boolean;
  sectionalTiming: boolean;
  autoSubmit: boolean;
}

export interface TestSection {
  name: string;
  durationMinutes?: number;
  questionIds: number[];
}

export type QuestionVisitStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_review'
  | 'answered_marked';

export interface AttemptResponseEntry {
  selected: string[];
  status: QuestionVisitStatus;
  timeSpentSec: number;
}

export interface GradedQuestionResult {
  questionId: number;
  questionNumber: string | null;
  questionText: string;
  questionType: string;
  subject: string;
  chapter: string;
  difficulty: string;
  options: QuestionOption[];
  userAnswer: string[];
  correctAnswer: string[];
  outcome: 'correct' | 'incorrect' | 'unattempted';
  marksAwarded: number;
  timeSpentSec: number;
  explanation: string | null;
  isAiExplanation: boolean;
  imageUrl: string | null;
  diagramDescription: string | null;
}

export interface AttemptAnalytics {
  bySubject: Array<{
    subject: string;
    total: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    accuracy: number;
    score: number;
    avgTimeSec: number;
  }>;
  byChapter: Array<{
    chapter: string;
    subject: string;
    total: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    accuracy: number;
  }>;
  byDifficulty: Array<{
    difficulty: string;
    total: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    accuracy: number;
  }>;
  strongTopics: string[];
  weakTopics: string[];
  avgTimePerQuestionSec: number;
  questionResults: GradedQuestionResult[];
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('user'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploadedPdfs = pgTable('uploaded_pdfs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  questionFileName: text('question_file_name').notNull(),
  answerFileName: text('answer_file_name'),
  examCategory: text('exam_category').notNull().default('General'),
  language: text('language').notNull().default('English'),
  status: text('status').notNull().default('processing'),
  totalExtracted: integer('total_extracted').notNull().default(0),
  flaggedCount: integer('flagged_count').notNull().default(0),
  duplicateCount: integer('duplicate_count').notNull().default(0),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sourcePdfId: integer('source_pdf_id').references(() => uploadedPdfs.id, {
    onDelete: 'set null',
  }),
  questionNumber: text('question_number'),
  questionText: text('question_text').notNull(),
  questionType: text('question_type').notNull().default('mcq'),
  optionsJson: jsonb('options_json').$type<QuestionOption[]>().notNull(),
  correctAnswersJson: jsonb('correct_answers_json').$type<string[]>().notNull(),
  explanation: text('explanation'),
  isAiExplanation: boolean('is_ai_explanation').notNull().default(false),
  subject: text('subject').notNull().default('General'),
  chapter: text('chapter').notNull().default('General'),
  topic: text('topic'),
  difficulty: text('difficulty').notNull().default('Medium'),
  language: text('language').notNull().default('English'),
  imageUrl: text('image_url'),
  diagramDescription: text('diagram_description'),
  tagsJson: jsonb('tags_json').$type<string[]>().notNull().default([]),
  needsReview: boolean('needs_review').notNull().default(false),
  reviewReason: text('review_reason'),
  isDuplicate: boolean('is_duplicate').notNull().default(false),
  bookmarked: boolean('bookmarked').notNull().default(false),
  sourceLabel: text('source_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tests = pgTable('tests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  examCategory: text('exam_category').notNull().default('Custom'),
  mode: text('mode').notNull().default('timed'),
  durationMinutes: integer('duration_minutes').notNull().default(60),
  marksCorrect: real('marks_correct').notNull().default(4),
  marksIncorrect: real('marks_incorrect').notNull().default(1),
  marksUnanswered: real('marks_unanswered').notNull().default(0),
  settingsJson: jsonb('settings_json').$type<TestSettings>().notNull(),
  sectionsJson: jsonb('sections_json').$type<TestSection[]>(),
  questionIdsJson: jsonb('question_ids_json').$type<number[]>().notNull(),
  scheduledAt: timestamp('scheduled_at'),
  endsAt: timestamp('ends_at'),
  shareCode: text('share_code').unique(),
  isPublicShared: boolean('is_public_shared').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const attempts = pgTable('attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  testId: integer('test_id')
    .references(() => tests.id, { onDelete: 'cascade' })
    .notNull(),
  status: text('status').notNull().default('in_progress'),
  mode: text('mode').notNull().default('timed'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  submittedAt: timestamp('submitted_at'),
  lastSavedAt: timestamp('last_saved_at').defaultNow().notNull(),
  currentQuestionIndex: integer('current_question_index').notNull().default(0),
  remainingSeconds: integer('remaining_seconds').notNull(),
  responsesJson: jsonb('responses_json')
    .$type<Record<string, AttemptResponseEntry>>()
    .notNull(),
  questionOrderJson: jsonb('question_order_json').$type<number[]>().notNull(),
  optionOrdersJson: jsonb('option_orders_json').$type<Record<string, string[]>>(),
  totalMarks: real('total_marks'),
  maxMarks: real('max_marks'),
  percentage: real('percentage'),
  accuracy: real('accuracy'),
  correctCount: integer('correct_count').notNull().default(0),
  incorrectCount: integer('incorrect_count').notNull().default(0),
  unattemptedCount: integer('unattempted_count').notNull().default(0),
  timeConsumedSec: integer('time_consumed_sec').notNull().default(0),
  analyticsJson: jsonb('analytics_json').$type<AttemptAnalytics>(),
});
