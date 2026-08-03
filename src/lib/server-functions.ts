import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  findUserByEmail,
  createUser,
  verifyPassword,
  signJWT,
  getUserRole,
  getProfile,
  upsertProfile,
  getExamAttempts,
  saveExamAttempt,
  createFeedback,
  getAdminStudents,
  getAdminFeedback,
  getAdminAttempts,
  isAdmin,
} from "@/lib/auth";

export const loginFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const user = await findUserByEmail(data.email);
    if (!user) {
      throw new Error("Invalid email or password");
    }

    const valid = await verifyPassword(data.password, user.password_hash);
    if (!valid) {
      throw new Error("Invalid email or password");
    }

    const token = await signJWT(user);
    return { user: { id: user._id, email: user.email, full_name: user.full_name, role: user.role }, token };
  });

export const registerFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      fullName: z.string().min(1),
      email: z.string().email(),
      password: z.string().min(6),
      confirm: z.string(),
      governorate: z.string().min(1),
      refereeGrade: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    if (data.password !== data.confirm) {
      throw new Error("Passwords do not match");
    }

    const existing = await findUserByEmail(data.email);
    if (existing) {
      throw new Error("An account with this email already exists");
    }

    const user = await createUser({
      email: data.email,
      password: data.password,
      full_name: data.fullName,
      governorate: data.governorate,
      referee_grade: data.refereeGrade,
    });

    const token = await signJWT(user);
    return { user: { id: user._id, email: user.email, full_name: user.full_name, role: user.role }, token };
  });

export const getProfileFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ userId: z.string() }))
  .handler(async ({ data }) => {
    return getProfile(data.userId);
  });

export const getExamAttemptsFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ userId: z.string() }))
  .handler(async ({ data }) => {
    return getExamAttempts(data.userId);
  });

export const getIsAdminFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ userId: z.string() }))
  .handler(async ({ data }) => {
    return isAdmin(data.userId);
  });

export const submitFeedbackFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      userId: z.string(),
      message: z.string().min(3).max(2000),
    }),
  )
  .handler(async ({ data }) => {
    await createFeedback({ user_id: data.userId, message: data.message });
  });

export const getAdminStudentsFn = createServerFn({ method: "GET" })
  .handler(async () => {
    return getAdminStudents();
  });

export const getAdminFeedbackFn = createServerFn({ method: "GET" })
  .handler(async () => {
    return getAdminFeedback();
  });

export const getAdminAttemptsFn = createServerFn({ method: "GET" })
  .handler(async () => {
    return getAdminAttempts();
  });

export const saveExamAttemptFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      userId: z.string(),
      examType: z.enum(["kata", "kumite"]),
      score: z.number().nullable(),
      passed: z.boolean().nullable(),
    }),
  )
  .handler(async ({ data }) => {
    await saveExamAttempt(data);
  });
