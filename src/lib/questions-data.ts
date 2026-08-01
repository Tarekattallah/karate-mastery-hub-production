import type { Question, ExamType } from "./exam-types";

const questionsCache = new Map<ExamType, Question[]>();

export async function loadQuestions(examType: ExamType): Promise<Question[]> {
  const cached = questionsCache.get(examType);
  if (cached) return cached;

  const filename = examType === "kata" ? "questions-Kata.json" : "questions-Kumite.json";
  const response = await fetch(`/data/${filename}`);
  if (!response.ok) throw new Error(`Failed to load ${filename}`);
  const questions: Question[] = await response.json();
  questionsCache.set(examType, questions);
  return questions;
}

export function shuffleQuestions<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function pickRandomQuestions(questions: Question[], count: number): Question[] {
  const shuffled = shuffleQuestions(questions);
  return shuffled.slice(0, count);
}
