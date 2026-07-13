import mongoose, { Schema, model, Document } from "mongoose";

export type ChatType = "direct" | "group";

export interface IChat extends Document {
  type: ChatType;
  participants: mongoose.Types.ObjectId[];
  groupName?: string;
  createdBy: mongoose.Types.ObjectId;
  settings: {
    isMuted: boolean;
    mutedBy?: mongoose.Types.ObjectId;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ChatSchema = new Schema<IChat>(
  {
    type: { type: String, enum: ["direct", "group"], required: true },
    participants: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
    groupName: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    settings: {
      isMuted: { type: Boolean, default: false },
      mutedBy: { type: Schema.Types.ObjectId, ref: "User" },
    },
  },
  { timestamps: true, collection: "chats" },
);

ChatSchema.index({ participants: 1 });

let Chat: mongoose.Model<IChat>;
try {
  Chat = (mongoose.models.Chat as mongoose.Model<IChat>) || mongoose.model<IChat>("Chat");
} catch {
  Chat = model<IChat>("Chat", ChatSchema);
}
export { Chat };
