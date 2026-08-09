import mongoose, { Schema, model, Document } from "mongoose";

export interface IChatMessage extends Document {
  chatId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  text: string;
  readBy: mongoose.Types.ObjectId[];
  isDeleted?: boolean;
  deletedAt?: Date;
  deletedBy?: mongoose.Types.ObjectId;
  isEdited?: boolean;
  editedAt?: Date;
  replyToId?: mongoose.Types.ObjectId;
  reactions?: Array<{ emoji: string; userId: mongoose.Types.ObjectId; createdAt: Date }>;
  messageType?: "text" | "image" | "file" | "system";
  attachments?: Array<{ url: string; filename: string; mimeType: string; sizeBytes: number }>;
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    chatId: { type: Schema.Types.ObjectId, ref: "Chat", required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true },
    readBy: [{ type: Schema.Types.ObjectId, ref: "User" }],
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    deletedBy: { type: Schema.Types.ObjectId, ref: "User" },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date },
    replyToId: { type: Schema.Types.ObjectId, ref: "ChatMessage" },
    reactions: [
      {
        emoji: { type: String, required: true },
        userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    messageType: { type: String, enum: ["text", "image", "file", "system"], default: "text" },
    attachments: [
      {
        url: { type: String, required: true },
        filename: { type: String, required: true },
        mimeType: { type: String, required: true },
        sizeBytes: { type: Number, required: true },
      },
    ],
  },
  { timestamps: true, collection: "chat_messages" },
);

// Primary pagination index: newest messages first within a chat
ChatMessageSchema.index({ chatId: 1, createdAt: -1 });

// Accelerates unread count queries:  { chatId, readBy: { $ne: userId } }
ChatMessageSchema.index({ chatId: 1, readBy: 1 });

let ChatMessage: mongoose.Model<IChatMessage>;
try {
  ChatMessage =
    (mongoose.models.ChatMessage as mongoose.Model<IChatMessage>) ||
    mongoose.model<IChatMessage>("ChatMessage");
} catch {
  ChatMessage = model<IChatMessage>("ChatMessage", ChatMessageSchema);
}
export { ChatMessage };
