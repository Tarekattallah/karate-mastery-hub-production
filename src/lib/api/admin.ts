import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { ExamAttempt } from "@/models/ExamAttempt";
import { Feedback } from "@/models/Feedback";
import { hashPassword } from "@/lib/auth";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { isAdminRole } from "@/lib/rbac";
import { emitAuditLog } from "@/lib/audit-log-service";

async function requireAdmin(): Promise<string> {
  if (typeof window !== "undefined") throw new Error("Unauthorized");

  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");

  const { conn } = await getMongoose();
  const user = await User.findById(token.userId);
  if (!user || !isAdminRole(user.role)) {
    throw new Error("Forbidden: Admin access required");
  }

  return token.userId;
}

export const listStudents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  const students = await User.find({ role: "student" })
    .select("_id fullName email governorate refereeGrade createdAt")
    .sort({ createdAt: -1 });
  return students.map(
    (s: {
      _id: { toString(): string };
      fullName: string;
      email: string;
      governorate?: string;
      refereeGrade?: string;
      createdAt: Date;
    }) => ({
      id: s._id.toString(),
      full_name: s.fullName,
      email: s.email,
      governorate: s.governorate,
      referee_grade: s.refereeGrade,
      created_at: s.createdAt.toISOString(),
    }),
  );
});

export const createStudent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.fullName || typeof data.fullName !== "string" || data.fullName.length < 3)
      throw new Error("Full name is required");
    if (!data?.email || typeof data.email !== "string" || !data.email.includes("@"))
      throw new Error("Valid email is required");
    if (!data?.password || typeof data.password !== "string" || data.password.length < 8)
      throw new Error("Password must be at least 8 characters");
    if (!/[A-Z]/.test(data.password))
      throw new Error("Password must contain at least one uppercase letter");
    if (!/[a-z]/.test(data.password))
      throw new Error("Password must contain at least one lowercase letter");
    if (!/\d/.test(data.password)) throw new Error("Password must contain at least one number");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { fullName, email, password, governorate, refereeGrade } = data as {
      fullName: string;
      email: string;
      password: string;
      governorate?: string;
      refereeGrade?: string;
    };
    const { conn } = await getMongoose();
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new Error("An account with this email already exists.");
    }

    const passwordHash = await hashPassword(password);
    const user = new User({
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      role: "student",
      governorate: governorate || undefined,
      refereeGrade: refereeGrade || undefined,
      provider: "email",
      emailVerified: true, // Admin-created accounts are pre-verified
      sessionVersion: 0,
    });

    await user.save();

    await emitAuditLog({
      userId: user._id.toString(),
      performedByRole: "admin",
      action: "admin_created_user",
      category: "administration",
      description: `Admin created student account for ${user.fullName} (${user.email})`,
      afterData: { fullName: user.fullName, email: user.email, role: user.role },
    });

    return { id: user._id.toString(), fullName: user.fullName, email: user.email };
  });

export const updateStudent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.id || typeof data.id !== "string") throw new Error("Student ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id, fullName, email, governorate, refereeGrade } = data as {
      id: string;
      fullName: string;
      email: string;
      governorate?: string;
      refereeGrade?: string;
    };
    const { conn } = await getMongoose();
    const mongoose = await import("mongoose");

    const user = await User.findById(id);
    if (!user) throw new Error("Student not found");

    const beforeData = {
      fullName: user.fullName,
      email: user.email,
      governorate: user.governorate,
      refereeGrade: user.refereeGrade,
    };

    user.fullName = fullName.trim();
    user.email = email.toLowerCase().trim();
    if (governorate !== undefined) user.governorate = governorate;
    if (refereeGrade !== undefined) user.refereeGrade = refereeGrade;

    await user.save();

    await emitAuditLog({
      userId: user._id.toString(),
      performedByRole: "admin",
      action: "admin_updated_user",
      category: "administration",
      description: `Admin updated student account for ${user.fullName} (${user.email})`,
      beforeData,
      afterData: {
        fullName: user.fullName,
        email: user.email,
        governorate: user.governorate,
        refereeGrade: user.refereeGrade,
      },
    });

    return { id: user._id.toString(), fullName: user.fullName, email: user.email };
  });

export const deleteStudent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.id || typeof data.id !== "string") throw new Error("Student ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();
    const mongoose = await import("mongoose");

    const user = await User.findById(id);

    await User.findByIdAndDelete(id);

    if (user) {
      await emitAuditLog({
        userId: user._id.toString(),
        performedByRole: "admin",
        action: "admin_deleted_user",
        category: "administration",
        description: `Admin deleted student account for ${user.fullName} (${user.email})`,
        beforeData: { fullName: user.fullName, email: user.email, role: user.role },
      });
    }

    return { success: true };
  });

export const deleteFeedback = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.id || typeof data.id !== "string") throw new Error("Feedback ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();
    await Feedback.findByIdAndDelete(id);
    return { success: true };
  });

export const deleteAllFeedback = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  await Feedback.deleteMany({});
  return { success: true };
});

export const deleteExamAttempt = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as Record<string, unknown>;
    if (!data?.id || typeof data.id !== "string") throw new Error("Attempt ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    await requireAdmin();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();
    await ExamAttempt.findByIdAndDelete(id);
    return { success: true };
  });

export const deleteAllExamAttempts = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  await ExamAttempt.deleteMany({});
  return { success: true };
});

export const listFeedback = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  const feedback = await Feedback.find().sort({ createdAt: -1 });
  return feedback.map((f) => ({
    id: f._id.toString(),
    user_id: f.userId.toString(),
    message: f.message,
    status: f.status,
    created_at: f.createdAt.toISOString(),
  }));
});

export const listExamAttempts = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
  const attempts = await ExamAttempt.find().sort({ createdAt: -1 });
  return attempts.map((a) => ({
    id: a._id.toString(),
    user_id: a.userId.toString(),
    exam_type: a.examType,
    score: a.score,
    passed: a.score !== undefined && a.percentage !== undefined ? a.percentage >= 70 : null,
    created_at: a.createdAt.toISOString(),
  }));
});
