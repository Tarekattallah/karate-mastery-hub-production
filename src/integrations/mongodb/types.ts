export type UserRole = "admin" | "user";

export interface User {
  _id: string;
  email: string;
  password_hash: string;
  full_name: string;
  governorate: string;
  referee_grade: string;
  role: UserRole;
  email_confirmed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  user_id: string;
  full_name: string;
  email: string;
  governorate: string;
  referee_grade: string;
  created_at: string;
  updated_at: string;
}

export interface ExamAttempt {
  _id: string;
  user_id: string;
  exam_type: "kata" | "kumite";
  score: number | null;
  passed: boolean | null;
  created_at: string;
}

export interface Feedback {
  _id: string;
  user_id: string;
  message: string;
  created_at: string;
}

export interface UserRoleDoc {
  _id: string;
  user_id: string;
  role: UserRole;
  created_at: string;
}

export interface JWTPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}
