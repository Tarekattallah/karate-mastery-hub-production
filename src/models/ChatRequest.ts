import mongoose, { Schema, model, Document } from "mongoose";

export type ChatRequestStatus = "pending" | "accepted" | "rejected";

export interface IChatRequest extends Document {
  fromUserId: mongoose.Types.ObjectId;
  toUserId: mongoose.Types.ObjectId;
  status: ChatRequestStatus;
  createdAt: Date;
  updatedAt: Date;
}

const ChatRequestSchema = new Schema<IChatRequest>(
  {
    fromUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    toUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending" },
  },
  { timestamps: true, collection: "chat_requests" },
);

// Existing: duplicate check when sending a request
ChatRequestSchema.index({ fromUserId: 1, toUserId: 1 });

// New: accelerates listIncomingRequests query  { toUserId, status: "pending" }
ChatRequestSchema.index({ toUserId: 1, status: 1 });

// New: accelerates listOutgoingRequests query  { fromUserId, status: "pending" }
ChatRequestSchema.index({ fromUserId: 1, status: 1 });

let ChatRequest: mongoose.Model<IChatRequest>;
try {
  ChatRequest =
    (mongoose.models.ChatRequest as mongoose.Model<IChatRequest>) ||
    mongoose.model<IChatRequest>("ChatRequest");
} catch {
  ChatRequest = model<IChatRequest>("ChatRequest", ChatRequestSchema);
}
export { ChatRequest };
