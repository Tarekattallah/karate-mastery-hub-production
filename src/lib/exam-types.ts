export interface QuestionReference {
  article: string;
  page: string;
}

export interface Question {
  id: number;
  arabic: string;
  english: string;
  type: "boolean";
  options: string[];
  correctAnswer: boolean;
  correctAnswerArabic: string;
  explanation: string;
  reference: QuestionReference;
}

export type ExamType = "kata" | "kumite";
export type ExamMode = "training" | "simulation";

export interface ExamResult {
  score: number;
  totalQuestions: number;
  percentage: number;
  wrong: number;
  passed: boolean;
  answers: AnswerRecord[];
}

export interface AnswerRecord {
  questionId: number;
  userAnswer: boolean | null;
  correct: boolean;
  timeSpent: number;
}

export const SIMULATION_QUESTION_COUNT = 30;
export const TRAINING_TIME_PER_QUESTION = 20; // seconds
export const SIMULATION_TIME_OPTIONS = [10, 15] as const;
export const PASS_PERCENTAGE = 70;
