export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: 'user' | 'admin';
  createdAt: string;
}

export interface QuestionOption {
  key: string;
  text: string;
}

export type QuestionType = 'mcq' | 'multi_select' | 'numerical';
export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type QuestionVisitStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_review'
  | 'answered_marked';

export interface QuestionItem {
  id: number;
  sourcePdfId: number | null;
  questionNumber: string | null;
  questionText: string;
  questionType: QuestionType;
  optionsJson: QuestionOption[];
  correctAnswersJson: string[];
  explanation: string | null;
  isAiExplanation: boolean;
  subject: string;
  chapter: string;
  topic: string | null;
  difficulty: DifficultyLevel;
  language: string;
  imageUrl: string | null;
  diagramDescription: string | null;
  tagsJson: string[];
  needsReview: boolean;
  reviewReason: string | null;
  isDuplicate: boolean;
  bookmarked: boolean;
  sourceLabel: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UploadedPdfItem {
  id: number;
  title: string;
  questionFileName: string;
  answerFileName: string | null;
  examCategory: string;
  language: string;
  status: string;
  totalExtracted: number;
  flaggedCount: number;
  duplicateCount: number;
  errorMessage: string | null;
  createdAt: string;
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

export interface TestItem {
  id: number;
  name: string;
  description: string | null;
  examCategory: string;
  mode: 'timed' | 'practice' | 'sectional';
  durationMinutes: number;
  marksCorrect: number;
  marksIncorrect: number;
  marksUnanswered: number;
  settingsJson: TestSettings;
  sectionsJson: TestSection[] | null;
  questionIdsJson: number[];
  scheduledAt: string | null;
  endsAt: string | null;
  shareCode: string | null;
  isPublicShared: boolean;
  createdAt: string;
  attemptCount?: number;
  latestAttemptId?: number | null;
  inProgressAttemptId?: number | null;
}

export interface AttemptResponseEntry {
  selected: string[];
  status: QuestionVisitStatus;
  timeSpentSec: number;
}

export interface ExamQuestionPayload {
  id: number;
  questionNumber: string | null;
  questionText: string;
  questionType: QuestionType;
  options: QuestionOption[];
  subject: string;
  chapter: string;
  difficulty: DifficultyLevel;
  language: string;
  imageUrl: string | null;
  diagramDescription: string | null;
  bookmarked: boolean;
}

export interface LiveAttemptState {
  attemptId: number;
  testId: number;
  testName: string;
  examCategory: string;
  mode: 'timed' | 'practice' | 'sectional';
  durationMinutes: number;
  marksCorrect: number;
  marksIncorrect: number;
  marksUnanswered: number;
  settings: TestSettings;
  sections: TestSection[];
  status: 'in_progress';
  startedAt: string;
  currentQuestionIndex: number;
  remainingSeconds: number;
  responses: Record<string, AttemptResponseEntry>;
  questionOrder: number[];
  questions: ExamQuestionPayload[];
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

export interface SubmittedAttemptResult {
  id: number;
  testId: number;
  testName: string;
  examCategory: string;
  mode: string;
  status: 'submitted';
  startedAt: string;
  submittedAt: string;
  totalMarks: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  timeConsumedSec: number;
  analytics: AttemptAnalytics;
}

export interface AttemptHistoryItem {
  id: number;
  testId: number;
  testName: string;
  examCategory: string;
  mode: string;
  status: 'in_progress' | 'submitted';
  startedAt: string;
  submittedAt: string | null;
  totalMarks: number | null;
  maxMarks: number | null;
  percentage: number | null;
  accuracy: number | null;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  timeConsumedSec: number;
  remainingSeconds: number;
}

export interface DashboardSummary {
  metrics: {
    totalTestsCreated: number;
    totalTestsAttempted: number;
    avgAccuracy: number;
    avgScorePercentage: number;
    totalQuestions: number;
    flaggedQuestions: number;
  };
  scoreProgression: Array<{
    label: string;
    scorePct: number;
    accuracy: number;
    date: string;
  }>;
  subjectPerformance: Array<{
    subject: string;
    accuracy: number;
    attempted: number;
  }>;
  recentAttempts: AttemptHistoryItem[];
  unfinishedAttempts: AttemptHistoryItem[];
  upcomingTests: TestItem[];
  recentPdfs: UploadedPdfItem[];
}

export type AppView =
  | 'dashboard'
  | 'upload'
  | 'bank'
  | 'create'
  | 'tests'
  | 'history'
  | 'exam'
  | 'result'
  | 'admin';
