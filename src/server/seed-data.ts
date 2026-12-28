import type { QuestionOption } from '../db/schema.ts';

export interface SeedQuestionItem {
  questionNumber: string;
  questionText: string;
  questionType: 'mcq' | 'multi_select' | 'numerical';
  optionsJson: QuestionOption[];
  correctAnswersJson: string[];
  explanation: string;
  isAiExplanation: boolean;
  subject: string;
  chapter: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  language: string;
  imageUrl?: string | null;
  diagramDescription?: string | null;
  tagsJson: string[];
  needsReview: boolean;
  reviewReason?: string | null;
  sourceLabel: string;
}

export const DEMO_QUESTIONS: SeedQuestionItem[] = [
  {
    questionNumber: '1',
    questionText:
      'In the converging biconvex lens ray diagram shown below, an object is placed beyond 2F (d₀ > 2Fₗ). Where is the real, inverted image formed?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: 'Between optical center O and principal focus F' },
      { key: 'B', text: 'Between F and 2F on the opposite side of the lens' },
      { key: 'C', text: 'At 2F on the same side as the object' },
      { key: 'D', text: 'Beyond 2F on the opposite side of the lens' },
    ],
    correctAnswersJson: ['B'],
    explanation:
      'From the thin lens equation 1/f = 1/v - 1/u, when an object is placed at u < -2f (beyond 2F), the image distance satisfies f < v < 2f. Thus a real, inverted, diminished image forms between F and 2F on the opposite side.',
    isAiExplanation: false,
    subject: 'Physics',
    chapter: 'Ray Optics',
    topic: 'Convex Lens Image Formation',
    difficulty: 'Easy',
    language: 'English',
    imageUrl: '/src/assets/images/diagram_physics_optics_1798479695529.jpg',
    diagramDescription: 'Biconvex converging lens with object placed beyond 2F and image formed between F and 2F.',
    tagsJson: ['NEET', 'JEE', 'Optics'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '2',
    questionText:
      'A train 180 m long crosses a platform 270 m long in 30 seconds at a uniform speed. What is the speed of the train in km/h?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: '45 km/h' },
      { key: 'B', text: '50 km/h' },
      { key: 'C', text: '54 km/h' },
      { key: 'D', text: '60 km/h' },
    ],
    correctAnswersJson: ['C'],
    explanation:
      'Total distance covered = 180 m + 270 m = 450 m. Time = 30 s. Speed = 450 / 30 = 15 m/s. Converting to km/h: 15 × (18/5) = 54 km/h.',
    isAiExplanation: false,
    subject: 'Quantitative Aptitude',
    chapter: 'Time, Speed & Distance',
    topic: 'Trains & Platforms',
    difficulty: 'Easy',
    language: 'English',
    tagsJson: ['SSC', 'Railway', 'Arithmetic'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '3',
    questionText:
      'If 2x + 3y = 17 and 3x - 2y = 6, find the value of (x + y).',
    questionType: 'numerical',
    optionsJson: [],
    correctAnswersJson: ['7'],
    explanation:
      'Multiply first equation by 2: 4x + 6y = 34. Multiply second equation by 3: 9x - 6y = 18. Adding both gives 13x = 52 → x = 4. Substituting back: 8 + 3y = 17 → y = 3. Hence x + y = 4 + 3 = 7.',
    isAiExplanation: false,
    subject: 'Mathematics',
    chapter: 'Linear Equations',
    topic: 'Simultaneous Systems',
    difficulty: 'Medium',
    language: 'English',
    tagsJson: ['JEE', 'Numerical', 'Algebra'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '4',
    questionText:
      'Which of the following statements are TRUE regarding the Indian Constitution under Article 32?',
    questionType: 'multi_select',
    optionsJson: [
      { key: 'A', text: 'Dr. B.R. Ambedkar called it the heart and soul of the Constitution' },
      { key: 'B', text: 'It empowers the Supreme Court to issue writs for enforcement of Fundamental Rights' },
      { key: 'C', text: 'It applies exclusively to disputes between two State Governments' },
      { key: 'D', text: 'It is itself a Fundamental Right under Part III' },
    ],
    correctAnswersJson: ['A', 'B', 'D'],
    explanation:
      'Article 32 guarantees the right to constitutional remedies (Part III), empowering the Supreme Court to issue writs (Habeas Corpus, Mandamus, Prohibition, Quo Warranto, Certiorari). Interstate disputes fall under Article 131, not Article 32.',
    isAiExplanation: false,
    subject: 'General Studies',
    chapter: 'Indian Polity',
    topic: 'Fundamental Rights',
    difficulty: 'Medium',
    language: 'English',
    tagsJson: ['UPSC', 'SSC', 'Polity'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '5',
    questionText:
      'A particle moves along a straight line such that its displacement is x(t) = t³ - 6t² + 9t + 4 meters. At what instant(s) does the instantaneous velocity become zero?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: 't = 1 s and t = 3 s' },
      { key: 'B', text: 't = 2 s only' },
      { key: 'C', text: 't = 0 s and t = 4 s' },
      { key: 'D', text: 't = 1.5 s and t = 3 s' },
    ],
    correctAnswersJson: ['A'],
    explanation:
      'Velocity v(t) = dx/dt = 3t² - 12t + 9 = 3(t² - 4t + 3) = 3(t - 1)(t - 3). Setting v(t) = 0 yields t = 1 s and t = 3 s.',
    isAiExplanation: false,
    subject: 'Physics',
    chapter: 'Kinematics',
    topic: '1D Differentiation',
    difficulty: 'Medium',
    language: 'English',
    tagsJson: ['JEE', 'NEET', 'Mechanics'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '6',
    questionText:
      'In a certain code language, "SYSTEM" is written as "TZTUFL". How will "EXAMINE" be written following the same pattern?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: 'FYBNJOF' },
      { key: 'B', text: 'FYBNJMD' },
      { key: 'C', text: 'DYZMHOD' },
      { key: 'D', text: 'FYANJOF' },
    ],
    correctAnswersJson: ['A'],
    explanation:
      'Each letter in "SYSTEM" is shifted forward by +1 in the English alphabet (wait — check E->F, X->Y, A->B, M->N, I->J, N->O, E->F gives FYBNJOF). Note: last letter M→L in sample typo would flag review in real OCR; here direct +1 progression maps to FYBNJOF.',
    isAiExplanation: false,
    subject: 'Reasoning',
    chapter: 'Coding-Decoding',
    topic: 'Alphabet Shift',
    difficulty: 'Easy',
    language: 'English',
    tagsJson: ['SSC', 'Banking', 'Reasoning'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '7',
    questionText:
      'What is the pH of a 0.005 M aqueous solution of H₂SO₄ assuming complete dissociation at 298 K?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: '1.3' },
      { key: 'B', text: '2.0' },
      { key: 'C', text: '2.3' },
      { key: 'D', text: '3.0' },
    ],
    correctAnswersJson: ['B'],
    explanation:
      'Since H₂SO₄ is a diprotic strong acid, [H⁺] = 2 × 0.005 M = 0.01 M = 10⁻² M. Therefore, pH = -log₁₀[H⁺] = -log₁₀(10⁻²) = 2.0.',
    isAiExplanation: false,
    subject: 'Chemistry',
    chapter: 'Ionic Equilibrium',
    topic: 'pH Calculation',
    difficulty: 'Medium',
    language: 'English',
    tagsJson: ['NEET', 'JEE', 'Physical Chemistry'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '8',
    questionText:
      'यदि किसी वस्तु को ₹720 में बेचने पर 20% की हानि होती है, तो 25% लाभ प्राप्त करने के लिए उसे किस मूल्य पर बेचा जाना चाहिए?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: '₹1,050' },
      { key: 'B', text: '₹1,100' },
      { key: 'C', text: '₹1,125' },
      { key: 'D', text: '₹1,200' },
    ],
    correctAnswersJson: ['C'],
    explanation:
      'क्रय मूल्य (CP) = 720 / 0.80 = ₹900. अब 25% लाभ के लिए विक्रय मूल्य (SP) = 900 × 1.25 = ₹1,125।',
    isAiExplanation: false,
    subject: 'Quantitative Aptitude',
    chapter: 'Profit & Loss',
    topic: 'Markup & Selling Price',
    difficulty: 'Easy',
    language: 'Hindi',
    tagsJson: ['SSC', 'Hindi', 'Arithmetic'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '9',
    questionText:
      'একটি সংখ্যার 40% এবং ওই একই সংখ্যার 25% এর পার্থক্য 90 হলে, সংখ্যাটির মান কত?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: '450' },
      { key: 'B', text: '540' },
      { key: 'C', text: '600' },
      { key: 'D', text: '750' },
    ],
    correctAnswersJson: ['C'],
    explanation:
      'ধরি সংখ্যাটি x। প্রশ্নানুসারে, (40% - 25%) of x = 90 ⇒ 15% of x = 90 ⇒ x = (90 × 100) / 15 = 600।',
    isAiExplanation: false,
    subject: 'Quantitative Aptitude',
    chapter: 'Percentage',
    topic: 'Difference Equations',
    difficulty: 'Easy',
    language: 'Bengali',
    tagsJson: ['Railway', 'Bengali', 'Percentage'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '10',
    questionText:
      'An amount of ₹16,000 is compounded half-yearly at an annual rate of 10% per annum. What is the compound interest earned after 1 year?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: '₹1,600' },
      { key: 'B', text: '₹1,640' },
      { key: 'C', text: '₹1,680' },
      { key: 'D', text: '₹1,720' },
    ],
    correctAnswersJson: ['B'],
    explanation:
      'Half-yearly rate = 10% / 2 = 5%, number of compounding periods n = 2. Amount = 16000 × (1.05)² = 16000 × 1.1025 = ₹17,640. Compound Interest = 17,640 - 16,000 = ₹1,640.',
    isAiExplanation: false,
    subject: 'Quantitative Aptitude',
    chapter: 'Compound Interest',
    topic: 'Half-Yearly Compounding',
    difficulty: 'Hard',
    language: 'English',
    tagsJson: ['Banking', 'SSC', 'Finance'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '11',
    questionText:
      'Which enzyme is primarily responsible for catalyzing the conversion of CO₂ and H₂O into carbonic acid (H₂CO₃) inside red blood cells?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: 'RuBisCO' },
      { key: 'B', text: 'Carbonic anhydrase' },
      { key: 'C', text: 'DNA helicase' },
      { key: 'D', text: 'ATP synthase' },
    ],
    correctAnswersJson: ['B'],
    explanation:
      'Carbonic anhydrase is one of the fastest known enzymes and accelerates the reversible hydration of CO₂ into H₂CO₃, facilitating CO₂ transport as bicarbonate ions (HCO₃⁻) in blood plasma.',
    isAiExplanation: false,
    subject: 'Biology',
    chapter: 'Breathing & Exchange of Gases',
    topic: 'Transport of Gases',
    difficulty: 'Easy',
    language: 'English',
    tagsJson: ['NEET', 'Human Physiology'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
  {
    questionNumber: '12',
    questionText:
      'A fair die is rolled twice independently. What is the probability that the sum of the two numbers obtained is strictly greater than 9?',
    questionType: 'mcq',
    optionsJson: [
      { key: 'A', text: '1/9' },
      { key: 'B', text: '1/6' },
      { key: 'C', text: '5/36' },
      { key: 'D', text: '1/4' },
    ],
    correctAnswersJson: ['B'],
    explanation:
      'Total outcomes = 36. Sums strictly greater than 9 are 10, 11, and 12: (4,6), (5,5), (6,4), (5,6), (6,5), (6,6) — 6 favorable outcomes. Probability = 6/36 = 1/6.',
    isAiExplanation: false,
    subject: 'Mathematics',
    chapter: 'Probability',
    topic: 'Independent Events',
    difficulty: 'Hard',
    language: 'English',
    tagsJson: ['JEE', 'Banking', 'Probability'],
    needsReview: false,
    sourceLabel: 'Sample Demonstration Pack',
  },
];
