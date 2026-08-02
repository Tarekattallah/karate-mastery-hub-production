import mongoose, { Schema, model, Document } from "mongoose";

export interface IFeedback extends Document {
  userId: mongoose.Types.ObjectId;
  message: string;
  status?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedbackSchema = new Schema<IFeedback>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    message: { type: String, required: true },
    status: { type: String, default: "new" },
  },
  { timestamps: true, collection: "feedback" },
);

let Feedback: mongoose.Model<IFeedback>;
try {
  Feedback =
    (mongoose.models.Feedback as mongoose.Model<IFeedback>) ||
    mongoose.model<IFeedback>("Feedback");
} catch {
  Feedback = model<IFeedback>("Feedback", FeedbackSchema);
}
export { Feedback };
