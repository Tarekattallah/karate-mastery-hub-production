import mongoose, { Schema, model, Document } from "mongoose";

export interface ICalendarEvent extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  eventDate: Date;
  eventType: string;
  completed: boolean;
  isGlobal?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CalendarEventSchema = new Schema<ICalendarEvent>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, default: "" },
    description: { type: String, default: "" },
    eventDate: { type: Date, required: true },
    eventType: { type: String, required: true, default: "task" },
    completed: { type: Boolean, default: false },
    isGlobal: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "calendar_events" },
);

let CalendarEvent: mongoose.Model<ICalendarEvent>;
try {
  CalendarEvent =
    (mongoose.models.CalendarEvent as mongoose.Model<ICalendarEvent>) ||
    mongoose.model<ICalendarEvent>("CalendarEvent");
} catch {
  CalendarEvent = model<ICalendarEvent>("CalendarEvent", CalendarEventSchema);
}
export { CalendarEvent };
