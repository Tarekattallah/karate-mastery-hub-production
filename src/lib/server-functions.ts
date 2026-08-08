import { createServerFn } from "@tanstack/react-start";
import { login, register, getCurrentUser } from "@/lib/api/auth";
import { listStudents, listFeedback, listExamAttempts } from "@/lib/api/admin";
import { submitFeedback } from "@/lib/api/feedback";

export const loginFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    return login({ data: data as any });
  });

export const registerFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    return register({ data: data as any });
  });

export const getProfileFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async () => {
    return getCurrentUser();
  });

export const getExamAttemptsFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async () => {
    return listExamAttempts();
  });

export const getIsAdminFn = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async () => {
    const res = await getCurrentUser();
    return res.user?.role === "admin" || res.user?.role === "superadmin";
  });

export const submitFeedbackFn = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    return submitFeedback({ data: data as any });
  });

export const getAdminStudentsFn = createServerFn({ method: "GET" }).handler(async () => {
  return listStudents();
});

export const getAdminFeedbackFn = createServerFn({ method: "GET" }).handler(async () => {
  return listFeedback();
});

export const getAdminAttemptsFn = createServerFn({ method: "GET" }).handler(async () => {
  return listExamAttempts();
});
