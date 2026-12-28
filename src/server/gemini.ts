import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export interface ExtractedQuestionDTO {
  questionNumber: string;
  questionText: string;
  questionType: 'mcq' | 'multi_select' | 'numerical';
  options: Array<{ key: string; text: string }>;
  correctAnswers: string[];
  explanation: string | null;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  language: string;
  diagramDescription: string | null;
  tags: string[];
  needsReview: boolean;
  reviewReason: string | null;
}

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionNumber: { type: 'string' },
          questionText: { type: 'string' },
          questionType: {
            type: 'string',
            enum: ['mcq', 'multi_select', 'numerical'],
          },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                key: { type: 'string' },
                text: { type: 'string' },
              },
              required: ['key', 'text'],
            },
          },
          correctAnswers: {
            type: 'array',
            items: { type: 'string' },
          },
          explanation: { type: 'string' },
          subject: { type: 'string' },
          chapter: { type: 'string' },
          topic: { type: 'string' },
          difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
          language: { type: 'string' },
          diagramDescription: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          needsReview: { type: 'boolean' },
          reviewReason: { type: 'string' },
        },
        required: [
          'questionNumber',
          'questionText',
          'questionType',
          'options',
          'correctAnswers',
          'subject',
          'chapter',
          'difficulty',
          'needsReview',
        ],
      },
    },
  },
  required: ['questions'],
};

export async function extractQuestionsFromPdfs(params: {
  questionPdfBase64: string;
  questionMimeType: string;
  answerPdfBase64?: string;
  answerMimeType?: string;
  examCategory: string;
  language: string;
}): Promise<ExtractedQuestionDTO[]> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const contentBlocks: Array<
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  const qBlockType = params.questionMimeType.startsWith('image/') ? 'image' : 'document';
  contentBlocks.push({
    type: qBlockType,
    mime_type: params.questionMimeType,
    data: params.questionPdfBase64,
  });

  if (params.answerPdfBase64 && params.answerMimeType) {
    const aBlockType = params.answerMimeType.startsWith('image/') ? 'image' : 'document';
    contentBlocks.push({
      type: aBlockType,
      mime_type: params.answerMimeType,
      data: params.answerPdfBase64,
    });
  }

  const hasAnswerDoc = Boolean(params.answerPdfBase64);

  contentBlocks.push({
    type: 'text',
    text: `Extract every examination question from the first uploaded file (Question Paper).
Exam category hint: ${params.examCategory}.
Primary language hint: ${params.language}. (Preserve exact script for English, Hindi Devanagari, or Bengali; do NOT translate unless necessary.)
${
  hasAnswerDoc
    ? 'A second file (Answer Key / Solution PDF) is attached right after the question paper. Match each question number precisely to its answer key and solution explanation.'
    : 'No separate answer key PDF was uploaded. Only include correctAnswers if explicitly marked in the document itself.'
}

CRITICAL ACCURACY RULES:
1. Extract question numbers verbatim (e.g., "1", "2", "Q15").
2. Extract all options cleanly with single uppercase keys ("A", "B", "C", "D", etc.) for mcq/multi_select. For numerical/integer-type questions, use an empty options array [].
3. Preserve mathematical equations, subscripts/superscripts, chemical formulas, and special symbols accurately using clean Unicode math characters (e.g., √, π, ², ³, ∫, Δ, θ, Ω, ≤, ≥, ×, ÷, →).
4. If a question references a diagram, graph, figure, or table, transcribe tables neatly in plain text/lines and describe the visual figure concisely in diagramDescription, setting needsReview=true with reviewReason="Contains diagram/figure — attach image crop if needed" if the visual is essential to solve it.
5. NEVER silently guess an answer! If an answer is missing from the answer key, ambiguous, unreadable, or mismatched between the question paper and answer key, return correctAnswers: [] and set needsReview: true with a clear reviewReason explaining why.
6. Extract the source explanation verbatim/faithfully if present in the solution PDF. Leave explanation as "" if not provided in the source (do NOT fabricate source explanations here).
7. Classify each question with realistic subject, chapter, topic, difficulty ("Easy" | "Medium" | "Hard"), language, and up to 3 concise tags.`,
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: contentBlocks,
    system_instruction:
      'You are a precision OCR and competitive-examination document parser for SSC, UPSC, JEE, NEET, Banking, and Railway question papers. Prioritize zero hallucinations over completeness: flag uncertain extractions or missing answers with needsReview=true and never guess answers.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXTRACTION_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI document parser returned an empty response. Please try again with a clearer PDF.');
  }

  let parsed: { questions?: ExtractedQuestionDTO[] };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not parse structured questions from the uploaded document.');
  }

  const list = Array.isArray(parsed.questions) ? parsed.questions : [];
  return list.map((q, idx) => {
    const cleanOptions = Array.isArray(q.options)
      ? q.options
          .filter((o) => o && typeof o.key === 'string' && typeof o.text === 'string')
          .map((o) => ({ key: o.key.trim().toUpperCase(), text: o.text.trim() }))
      : [];
    const cleanCorrect = Array.isArray(q.correctAnswers)
      ? q.correctAnswers
          .map((c) => String(c).trim())
          .filter(Boolean)
      : [];

    const missingAnswer = cleanCorrect.length === 0;
    const needsReview = Boolean(q.needsReview || missingAnswer);
    const reviewReason =
      q.reviewReason?.trim() ||
      (missingAnswer
        ? 'Correct answer not found in uploaded source — manual verification required.'
        : null);

    return {
      questionNumber: String(q.questionNumber || idx + 1).trim(),
      questionText: String(q.questionText || '').trim(),
      questionType:
        q.questionType === 'multi_select' || q.questionType === 'numerical'
          ? q.questionType
          : 'mcq',
      options: cleanOptions,
      correctAnswers: cleanCorrect,
      explanation: q.explanation?.trim() || null,
      subject: String(q.subject || 'General').trim(),
      chapter: String(q.chapter || 'General').trim(),
      topic: q.topic?.trim() || '',
      difficulty:
        q.difficulty === 'Easy' || q.difficulty === 'Hard' ? q.difficulty : 'Medium',
      language: String(q.language || params.language || 'English').trim(),
      diagramDescription: q.diagramDescription?.trim() || null,
      tags: Array.isArray(q.tags) ? q.tags.slice(0, 5).map(String) : [],
      needsReview,
      reviewReason,
    };
  });
}

export async function generateQuestionExplanation(params: {
  questionText: string;
  options: Array<{ key: string; text: string }>;
  correctAnswers: string[];
  subject: string;
  language: string;
}): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const optionsText = params.options.length
    ? params.options.map((o) => `${o.key}. ${o.text}`).join('\n')
    : '(Numerical response question)';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `Write a clear, concise, step-by-step competitive examination solution explanation in ${params.language}.

Subject: ${params.subject}
Question: ${params.questionText}
Options:
${optionsText}
Verified Correct Answer: ${params.correctAnswers.length ? params.correctAnswers.join(', ') : 'Not yet specified — solve rigorously and state the answer clearly.'}

Include:
1. Core formula or principle used
2. Clean step-by-step calculation or reasoning
3. Brief elimination note if helpful
Keep the explanation readable and under 180 words.`,
    system_instruction:
      'You are an expert competitive exam educator. Write precise, easy-to-follow explanations without fluff or markdown headings.',
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Unable to generate an explanation right now.');
  }
  return text;
}

export async function classifyQuestionWithAi(params: {
  questionText: string;
  options: Array<{ key: string; text: string }>;
}): Promise<{
  subject: string;
  chapter: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  language: string;
  tags: string[];
}> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `Classify this competitive exam question:
Question: ${params.questionText}
Options: ${params.options.map((o) => `${o.key}. ${o.text}`).join(' | ')}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          subject: { type: 'string' },
          chapter: { type: 'string' },
          topic: { type: 'string' },
          difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
          language: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['subject', 'chapter', 'topic', 'difficulty', 'language', 'tags'],
      },
    },
    store: false,
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Classification returned empty output.');
  }
  return JSON.parse(raw);
}
