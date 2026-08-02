import mongoose, { Schema, model, Document } from "mongoose";

export interface IStudentNote extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

const StudentNoteSchema = new Schema<IStudentNote>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, default: "" },
    content: { type: String, required: true, default: "" },
  },
  { timestamps: true, collection: "student_notes" },
);

let StudentNote: mongoose.Model<IStudentNote>;
try {
  StudentNote =
    (mongoose.models.StudentNote as mongoose.Model<IStudentNote>) ||
    mongoose.model<IStudentNote>("StudentNote");
} catch {
  StudentNote = model<IStudentNote>("StudentNote", StudentNoteSchema);
}
export { StudentNote };
