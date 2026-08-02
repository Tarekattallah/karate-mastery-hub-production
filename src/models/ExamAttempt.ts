import mongoose, { Schema, model, Document } from "mongoose";

export type ExamType = "kata" | "kumite";

export interface IExamAttempt extends Document {
  userId: mongoose.Types.ObjectId;
  examType: ExamType;
  score?: number;
  totalQuestions?: number;
  percentage?: number;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
}

const ExamAttemptSchema = new Schema<IExamAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    examType: { type: String, enum: ["kata", "kumite"], required: true },
    score: { type: Number },
    totalQuestions: { type: Number },
    percentage: { type: Number },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { timestamps: true, collection: "exam_attempts" },
);

let ExamAttempt: mongoose.Model<IExamAttempt>;
try {
  ExamAttempt =
    (mongoose.models.ExamAttempt as mongoose.Model<IExamAttempt>) ||
    mongoose.model<IExamAttempt>("ExamAttempt");
} catch {
  ExamAttempt = model<IExamAttempt>("ExamAttempt", ExamAttemptSchema);
}
export { ExamAttempt };
