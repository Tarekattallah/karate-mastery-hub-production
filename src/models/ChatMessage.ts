import mongoose, { Schema, model, Document } from "mongoose";

export interface IChatMessage extends Document {
  chatId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  text: string;
  readBy: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: "Chat", required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true },
    readBy: [{ type: Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true, collection: "chat_messages" },
);

ChatMessageSchema.index({ chatId: 1, createdAt: 1 });

let ChatMessage: mongoose.Model<IChatMessage>;
try {
  ChatMessage =
    (mongoose.models.ChatMessage as mongoose.Model<IChatMessage>) ||
    mongoose.model<IChatMessage>("ChatMessage");
} catch {
  ChatMessage = model<IChatMessage>("ChatMessage", ChatMessageSchema);
}
export { ChatMessage };
