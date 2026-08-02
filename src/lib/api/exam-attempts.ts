import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { ExamAttempt } from "@/models/ExamAttempt";
import { getServerSessionCookie } from "@/lib/session-cookie";

async function requireUserId(): Promise<string> {
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  return token.userId;
}

export const listExamAttempts = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  const attempts = await ExamAttempt.find({ userId }).sort({ createdAt: -1 });
  return attempts.map((a) => ({
    id: a._id.toString(),
    exam_type: a.examType,
    score: a.score,
    totalQuestions: a.totalQuestions,
    percentage: a.percentage,
    startedAt: a.startedAt?.toISOString(),
    completedAt: a.completedAt?.toISOString(),
    createdAt: a.createdAt.toISOString(),
  }));
});

export const createExamAttempt = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.examType || typeof data.examType !== "string")
      throw new Error("Exam type is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { examType, score, totalQuestions, percentage, startedAt, completedAt } = data as any;
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    const attempt = new ExamAttempt({
      userId: new Types.ObjectId(userId),
      examType,
      score,
      totalQuestions,
      percentage,
      startedAt: startedAt ? new Date(startedAt) : undefined,
      completedAt: completedAt ? new Date(completedAt) : undefined,
    });

    await attempt.save();
    return {
      id: attempt._id.toString(),
      examType: attempt.examType,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      percentage: attempt.percentage,
    };
  });

export const deleteExamAttempt = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.id || typeof data.id !== "string") throw new Error("Attempt ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");
    const result = await ExamAttempt.deleteOne({ _id: new Types.ObjectId(id), userId });
    if (result.deletedCount === 0) throw new Error("Exam attempt not found or not authorized");
    return { success: true };
  });
