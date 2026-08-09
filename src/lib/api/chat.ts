import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { Chat } from "@/models/Chat";
import { ChatMessage } from "@/models/ChatMessage";
import { ChatRequest } from "@/models/ChatRequest";
import { User } from "@/models/User";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { isAdminRole } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/chat-rate-limiter";
import { publishRealtimeEvent } from "@/lib/realtime-server";
import { sendEmail, chatDigestEmailHtml } from "@/lib/email";

// ─── Constants ───────────────────────────────────────────────────────────────

const MAX_MESSAGE_LENGTH = 4000;

// ─── Auth helpers ─────────────────────────────────────────────────────────────

async function requireUserId(): Promise<string> {
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  return token.userId;
}

async function requireAdmin(): Promise<string> {
  const userId = await requireUserId();
  await getMongoose();
  const user = await User.findById(userId);
  if (!user || !isAdminRole(user.role)) throw new Error("Admin access required");
  return userId;
}

// ─── Participant authorization helper ─────────────────────────────────────────
//
// A1 — Security fix: participant membership is the ONLY gate.
// createdBy alone does NOT grant access after leaving the participants list.
// Admin users bypass participant checks (they may need to moderate).

async function requireParticipant(chatId: string, userId: string): Promise<typeof Chat.prototype> {
  await getMongoose();
  const { Types } = await import("mongoose");

  const chat = await Chat.findById(chatId).lean();
  if (!chat) throw new Error("Chat not found");

  const participantIds = (chat.participants as any[]).map((p: any) => p.toString());

  // Admins may access any chat for moderation — verify role from DB (never trust client)
  const currentUser = (await User.findById(userId).select("role").lean()) as any;
  if (isAdminRole(currentUser?.role)) return chat as any;

  // Regular users: must be a current participant
  if (!participantIds.includes(userId)) {
    throw new Error("Not a participant");
  }

  return chat as any;
}

// ─── Update last active timestamp ─────────────────────────────────────────────

export const updateLastActive = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();
  await getMongoose();
  await User.findByIdAndUpdate(userId, { lastActive: new Date() });
  return { success: true };
});

// ─── Get chat participant statuses ────────────────────────────────────────────

export const getChatStatuses = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || typeof data.chatId !== "string") throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { chatId } = data as { chatId: string };

    // A1: requireParticipant enforces proper membership check
    const chat = await requireParticipant(chatId, userId);

    const { Types } = await import("mongoose");
    const participantIds = (chat.participants as any[]).map((p: any) => p.toString());
    const currentUser = (await User.findById(userId).select("role").lean()) as any;
    const isViewerAdmin = isAdminRole(currentUser?.role);

    const users = (await User.find({
      _id: { $in: participantIds.map((id: string) => new Types.ObjectId(id)) },
    })
      .select("fullName role lastActive")
      .lean()) as any[];

    const now = Date.now();
    const onlineThreshold = 60 * 1000;

    return users
      .filter((u: any) => {
        const uid = u._id.toString();
        if (uid === userId) return false;
        if (!isViewerAdmin && isAdminRole(u.role)) return false;
        return true;
      })
      .map((u: any) => {
        const lastActive = u.lastActive ? new Date(u.lastActive).getTime() : 0;
        const isOnline = now - lastActive < onlineThreshold;
        return {
          userId: u._id.toString(),
          fullName: u.fullName,
          isOnline,
          lastActive: u.lastActive?.toISOString() || null,
        };
      });
  });

// ─── List all referees  (B3: partial name/email search) ─────────────────────

export const listReferees = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    // query is optional; no validation needed
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { query } = (data ?? {}) as { query?: string };
    await getMongoose();

    // B3: if a query is provided (>= 2 chars), use server-side partial match
    let filter: Record<string, unknown> = { role: "student" };
    const trimmedQuery = query?.trim();
    if (trimmedQuery && trimmedQuery.length >= 2) {
      const escaped = trimmedQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter = {
        role: "student",
        $or: [
          { fullName: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
        ],
      };
    }

    const all = await User.find(filter)
      .select("fullName email refereeGrade lastActive")
      .lean();
    const now = Date.now();
    const onlineThreshold = 60 * 1000;
    return all
      .filter((u: any) => u._id.toString() !== userId)
      .map((u: any) => {
        const lastActive = u.lastActive ? new Date(u.lastActive).getTime() : 0;
        const isOnline = now - lastActive < onlineThreshold;
        return {
          id: u._id.toString(),
          fullName: u.fullName,
          email: u.email,
          refereeGrade: u.refereeGrade || "—",
          isOnline,
          lastActive: u.lastActive?.toISOString() || null,
        };
      });
  });

// ─── Send a chat request ──────────────────────────────────────────────────────

export const sendChatRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.toUserId || typeof data.toUserId !== "string")
      throw new Error("Target user ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const fromUserId = await requireUserId();
    const { toUserId } = data as { toUserId: string };

    // A3 — Rate limit chat requests
    checkRateLimit(fromUserId, "sendChatRequest");

    await getMongoose();
    const { Types } = await import("mongoose");

    // Block sending requests to admin
    const targetUser = (await User.findById(toUserId).select("role").lean()) as any;
    if (!targetUser) throw new Error("User not found");
    if (isAdminRole(targetUser.role)) throw new Error("Cannot send chat request to admin");

    // Check if already exists
    const existing = await ChatRequest.findOne({
      fromUserId: new Types.ObjectId(fromUserId),
      toUserId: new Types.ObjectId(toUserId),
    });
    if (existing) {
      if (existing.status === "pending")
        return { status: "already_pending", requestId: existing._id.toString() };
      if (existing.status === "accepted") return { status: "already_accepted" };
      // If rejected, allow re-send by updating
      existing.status = "pending";
      await existing.save();
      return { status: "pending", requestId: existing._id.toString() };
    }

    const request = new ChatRequest({
      fromUserId: new Types.ObjectId(fromUserId),
      toUserId: new Types.ObjectId(toUserId),
      status: "pending",
    });
    await request.save();
    return { status: "pending", requestId: request._id.toString() };
  });

// ─── Cancel a chat request ────────────────────────────────────────────────────

export const cancelChatRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.requestId || typeof data.requestId !== "string")
      throw new Error("Request ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { requestId } = data as { requestId: string };
    await getMongoose();

    const request = await ChatRequest.findById(requestId);
    if (!request) throw new Error("Request not found");
    if (request.fromUserId.toString() !== userId)
      throw new Error("Not authorized to cancel this request");

    await ChatRequest.deleteOne({ _id: request._id });
    return { status: "cancelled" };
  });

// ─── List incoming pending requests  (A5: N+1 fix — single User.find) ────────

export const listIncomingRequests = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  await getMongoose();
  const { Types } = await import("mongoose");

  // Uses the new { toUserId: 1, status: 1 } index
  const requests = await ChatRequest.find({
    toUserId: new Types.ObjectId(userId),
    status: "pending",
  })
    .sort({ createdAt: -1 })
    .lean();

  if (requests.length === 0) return [];

  // A5: one User.find instead of N findById calls
  const fromIds = [...new Set(requests.map((r: any) => r.fromUserId.toString()))];
  const fromUsers = (await User.find({
    _id: { $in: fromIds.map((id) => new Types.ObjectId(id)) },
  })
    .select("fullName email refereeGrade")
    .lean()) as any[];

  const fromMap: Record<string, any> = Object.fromEntries(
    fromUsers.map((u: any) => [u._id.toString(), u]),
  );

  return requests.map((r: any) => {
    const fromUser = fromMap[r.fromUserId.toString()];
    return {
      id: r._id.toString(),
      fromUserId: r.fromUserId.toString(),
      fromName: fromUser?.fullName || "Unknown",
      fromEmail: fromUser?.email || "",
      fromGrade: fromUser?.refereeGrade || "—",
      createdAt: r.createdAt?.toISOString(),
    };
  });
});

// ─── List outgoing pending requests ──────────────────────────────────────────

export const listOutgoingRequests = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  await getMongoose();
  const { Types } = await import("mongoose");

  // Uses the new { fromUserId: 1, status: 1 } index
  const requests = await ChatRequest.find({
    fromUserId: new Types.ObjectId(userId),
    status: "pending",
  })
    .sort({ createdAt: -1 })
    .lean();

  if (requests.length === 0) return [];

  // Batch resolve toUser names
  const toIds = [...new Set(requests.map((r: any) => r.toUserId.toString()))];
  const toUsers = (await User.find({
    _id: { $in: toIds.map((id) => new Types.ObjectId(id)) },
  })
    .select("fullName")
    .lean()) as any[];

  const toMap: Record<string, any> = Object.fromEntries(
    toUsers.map((u: any) => [u._id.toString(), u]),
  );

  return requests.map((r: any) => ({
    id: r._id.toString(),
    toUserId: r.toUserId.toString(),
    toName: toMap[r.toUserId.toString()]?.fullName || "Unknown",
    createdAt: r.createdAt?.toISOString(),
  }));
});

// ─── Accept / Reject chat request ─────────────────────────────────────────────

export const respondToRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.requestId || !data?.action) throw new Error("Request ID and action are required");
    if (!["accept", "reject"].includes(data.action))
      throw new Error("Action must be 'accept' or 'reject'");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { requestId, action } = data as { requestId: string; action: "accept" | "reject" };
    await getMongoose();
    const { Types } = await import("mongoose");

    const request = await ChatRequest.findById(requestId);
    if (!request) throw new Error("Request not found");
    if (request.toUserId.toString() !== userId) throw new Error("Not authorized");

    if (action === "accept") {
      request.status = "accepted";
      await request.save();

      const chat = new Chat({
        type: "direct",
        participants: [request.fromUserId, request.toUserId],
        createdBy: new Types.ObjectId(userId),
        settings: { isMuted: false },
      });
      await chat.save();
      
      // Notify sender that request was accepted
      publishRealtimeEvent({ type: "chat_request_accepted", userId: request.fromUserId.toString() }).catch(() => {});

      return { status: "accepted", chatId: chat._id.toString() };
    } else {
      request.status = "rejected";
      await request.save();
      return { status: "rejected" };
    }
  });

// ─── List user's chats  (A5: N+1 fix — MongoDB aggregation, B2: pagination) ──

export const listChats = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { page: pageParam } = (data ?? {}) as { page?: number };
    const page = Math.max(1, pageParam ?? 1);
    const PAGE_SIZE = 30;
    const skip = (page - 1) * PAGE_SIZE;
    const userId = await requireUserId();
    await getMongoose();
    const { Types } = await import("mongoose");

    const userObjectId = new Types.ObjectId(userId);

    // Get total count (for hasMore)
    const total = await Chat.countDocuments({ participants: userObjectId });

    // Single aggregation replaces 3 DB queries per chat
    const chats = await Chat.aggregate([
      { $match: { participants: userObjectId } },
      { $sort: { updatedAt: -1 } },
      { $skip: skip },
      { $limit: PAGE_SIZE },

      // Last message
      {
        $lookup: {
          from: "chat_messages",
          let: { chatId: "$_id" },
          pipeline: [
            { $match: { $expr: { $eq: ["$chatId", "$$chatId"] } } },
            { $sort: { createdAt: -1 } },
            { $limit: 1 },
            { $project: { text: 1, senderId: 1, createdAt: 1 } },
          ],
          as: "lastMessages",
        },
      },

      // Unread count
      {
        $lookup: {
          from: "chat_messages",
          let: { chatId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$chatId", "$$chatId"] },
                    { $not: { $in: [userObjectId, "$readBy"] } },
                  ],
                },
              },
            },
            { $count: "n" },
          ],
          as: "unreadData",
        },
      },

      // Participant user docs
      {
        $lookup: {
          from: "users",
          let: { pids: "$participants" },
          pipeline: [
            { $match: { $expr: { $in: ["$_id", "$$pids"] } } },
            { $project: { fullName: 1, role: 1 } },
          ],
          as: "participantDocs",
        },
      },
    ]);

    const items = chats.map((c: any) => {
      const lastMsg = c.lastMessages?.[0] || null;
      const unreadCount = c.unreadData?.[0]?.n || 0;

      let displayName = c.groupName || "Chat";
      if (c.type === "direct") {
        const otherDoc = (c.participantDocs || []).find(
          (p: any) => p._id.toString() !== userId,
        );
        displayName = otherDoc?.fullName || "Unknown";
      }

      const isAdminGroup = c.groupName === "Admin Group";

      return {
        id: c._id.toString(),
        type: c.type,
        displayName,
        groupName: c.groupName || null,
        isAdminGroup,
        participantIds: (c.participants as any[]).map((p: any) => p.toString()),
        lastMessage: lastMsg
          ? {
              text: lastMsg.text,
              senderId: lastMsg.senderId.toString(),
              createdAt: lastMsg.createdAt?.toISOString(),
            }
          : null,
        unreadCount,
        settings: { isMuted: c.settings?.isMuted ?? false },
        createdAt: c.createdAt?.toISOString(),
        updatedAt: c.updatedAt?.toISOString(),
      };
    });

    return { chats: items, total, page, hasMore: skip + PAGE_SIZE < total };
  });

// ─── Get messages for a chat  (B1: cursor-based pagination) ─────────────────

export const getMessages = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || typeof data.chatId !== "string") throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { chatId, beforeId } = data as { chatId: string; beforeId?: string };
    const PAGE_SIZE = 50;

    // A1: enforce participant-only access (no createdBy bypass)
    await requireParticipant(chatId, userId);

    await getMongoose();
    const { Types } = await import("mongoose");

    // B1: cursor query — if beforeId provided, only load messages older than that ID
    const query: Record<string, unknown> = { chatId: new Types.ObjectId(chatId) };
    if (beforeId) {
      try {
        query["_id"] = { $lt: new Types.ObjectId(beforeId) };
      } catch {
        throw new Error("Invalid cursor");
      }
    }

    // Fetch newest N messages (DESC), then reverse for chronological display
    const messages = await ChatMessage.find(query)
      .sort({ createdAt: -1 })
      .limit(PAGE_SIZE)
      .lean();

    messages.reverse(); // chronological order for display
    const hasMore = messages.length === PAGE_SIZE;
    const oldestId = messages.length > 0 ? messages[0]._id.toString() : null;

    // Batch resolve sender names
    const senderIds = [...new Set(messages.map((m: any) => m.senderId.toString()))];
    const senders = (await User.find({
      _id: { $in: senderIds.map((id: string) => new Types.ObjectId(id)) },
    })
      .select("fullName role")
      .lean()) as any[];
    const senderMap = Object.fromEntries(senders.map((s: any) => [s._id.toString(), s.fullName]));

    // Mark as read
    await ChatMessage.updateMany(
      { chatId: new Types.ObjectId(chatId), readBy: { $ne: new Types.ObjectId(userId) } },
      { $push: { readBy: new Types.ObjectId(userId) } },
    );

    const formattedMessages = messages.map((m: any) => ({
      id: m._id.toString(),
      senderId: m.senderId.toString(),
      senderName: senderMap[m.senderId.toString()] || "Unknown",
      text: m.text,
      readBy: (m.readBy || []).map((r: any) => r.toString()),
      isDeleted: m.isDeleted,
      isEdited: m.isEdited,
      replyToId: m.replyToId?.toString(),
      reactions: (m.reactions || []).map((r: any) => ({
        emoji: r.emoji,
        userId: r.userId.toString(),
      })),
      messageType: m.messageType || "text",
      attachments: m.attachments || [],
      createdAt: m.createdAt?.toISOString(),
    }));

    return { messages: formattedMessages, hasMore, oldestId };
  });

// ─── Send a message ───────────────────────────────────────────────────────────

export const sendMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || typeof data.chatId !== "string") throw new Error("Chat ID is required");
    
    const text = data.text || "";
    const trimmed = typeof text === "string" ? text.trim() : "";
    if (trimmed.length > MAX_MESSAGE_LENGTH)
      throw new Error(`Message too long — maximum ${MAX_MESSAGE_LENGTH} characters`);

    const messageType = data.messageType || "text";
    const attachments = data.attachments || [];
    
    if (attachments.length === 0 && trimmed.length === 0) {
      throw new Error("Message cannot be empty");
    }

    return { ...data, text: trimmed, messageType, attachments };
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();

    // A3 — Rate limit message sending
    checkRateLimit(userId, "sendMessage");

    const { chatId, text, messageType, attachments } = data as { 
      chatId: string; 
      text: string; 
      messageType: string;
      attachments: any[];
    };

    // A1: enforce participant-only access (no createdBy bypass)
    const chat = await requireParticipant(chatId, userId);

    await getMongoose();
    const { Types } = await import("mongoose");

    // Check mute: non-admins cannot send to muted chats
    if (chat.settings?.isMuted) {
      const user = (await User.findById(userId).select("role").lean()) as any;
      if (!isAdminRole(user?.role)) throw new Error("Chat is in read-only mode by admin");
    }

    const message = new ChatMessage({
      chatId: new Types.ObjectId(chatId),
      senderId: new Types.ObjectId(userId),
      text,
      readBy: [new Types.ObjectId(userId)],
      messageType,
      attachments,
    });
    await message.save();

    // B5 — Update chat's updatedAt and lastMessage fields
    const maxPreview = 200;
    const previewText = text.length > maxPreview ? text.substring(0, maxPreview) + "..." : text;
    await Chat.findByIdAndUpdate(chatId, { 
      updatedAt: new Date(),
      lastMessageText: previewText || (attachments.length > 0 ? "Sent an attachment" : ""),
      lastMessageAt: new Date(),
      lastMessageSenderId: new Types.ObjectId(userId)
    });

    const msgObj = {
      id: message._id.toString(),
      senderId: userId,
      text,
      createdAt: message.createdAt?.toISOString(),
      messageType,
      attachments,
    };

    // Broadcast new message via external realtime server
    publishRealtimeEvent({
      type: "new_message",
      chatId,
      message: msgObj,
    }).catch(() => {});

    return msgObj;
  });

// ─── Edit a message ───────────────────────────────────────────────────────────

export const editMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.messageId || typeof data.messageId !== "string") throw new Error("Message ID is required");
    if (data.text === undefined || data.text === null || typeof data.text !== "string")
      throw new Error("Message text is required");
    const trimmed = data.text.trim();
    if (trimmed.length === 0) throw new Error("Message cannot be empty");
    if (trimmed.length > MAX_MESSAGE_LENGTH)
      throw new Error(`Message too long — maximum ${MAX_MESSAGE_LENGTH} characters`);
    return { ...data, text: trimmed };
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { messageId, text } = data as { messageId: string; text: string };
    
    await getMongoose();
    const message = await ChatMessage.findById(messageId);
    if (!message) throw new Error("Message not found");
    if (message.senderId.toString() !== userId) throw new Error("Not authorized to edit this message");
    if (message.isDeleted) throw new Error("Cannot edit a deleted message");

    // Allow edit up to 15 mins (optional rule, skip for now to match plan)
    
    message.text = text;
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    // Broadcast edit as "new_message" to trigger cache update (simplified)
    publishRealtimeEvent({
      type: "new_message",
      chatId: message.chatId.toString(),
      message: {
        id: message._id.toString(),
        senderId: message.senderId.toString(),
        text: message.text,
        isEdited: true,
        isDeleted: false,
      },
    }).catch(() => {});

    return { success: true };
  });

// ─── Delete a message ─────────────────────────────────────────────────────────

export const deleteMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.messageId || typeof data.messageId !== "string") throw new Error("Message ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { messageId } = data as { messageId: string };
    
    await getMongoose();
    const { Types } = await import("mongoose");
    const message = await ChatMessage.findById(messageId);
    if (!message) throw new Error("Message not found");

    const user = (await User.findById(userId).select("role").lean()) as any;
    const isOwner = message.senderId.toString() === userId;
    const isAdmin = isAdminRole(user?.role);

    if (!isOwner && !isAdmin) throw new Error("Not authorized to delete this message");

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deletedBy = new Types.ObjectId(userId);
    message.text = "This message was deleted.";
    message.attachments = []; // clear attachments
    await message.save();

    publishRealtimeEvent({
      type: "new_message",
      chatId: message.chatId.toString(),
      message: {
        id: message._id.toString(),
        senderId: message.senderId.toString(),
        text: message.text,
        isDeleted: true,
      },
    }).catch(() => {});

    return { success: true };
  });

// ─── React to a message ───────────────────────────────────────────────────────

export const reactToMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.messageId || typeof data.messageId !== "string") throw new Error("Message ID is required");
    if (!data?.emoji || typeof data.emoji !== "string") throw new Error("Emoji is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { messageId, emoji } = data as { messageId: string; emoji: string };
    
    await getMongoose();
    const { Types } = await import("mongoose");
    
    const message = await ChatMessage.findById(messageId);
    if (!message) throw new Error("Message not found");
    if (message.isDeleted) throw new Error("Cannot react to a deleted message");

    // A1 check: must be participant
    await requireParticipant(message.chatId.toString(), userId);

    const userObjId = new Types.ObjectId(userId);
    const existingIdx = (message.reactions || []).findIndex(
      (r: any) => r.emoji === emoji && r.userId.toString() === userId
    );

    if (existingIdx >= 0) {
      // Toggle off
      message.reactions!.splice(existingIdx, 1);
    } else {
      // Add reaction
      if (!message.reactions) message.reactions = [];
      message.reactions.push({ emoji, userId: userObjId, createdAt: new Date() } as any);
    }
    
    await message.save();
    return { success: true };
  });

// ─── Admin: Start direct chat with any user ───────────────────────────────────

export const startDirectChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.userId || typeof data.userId !== "string") throw new Error("User ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { userId: targetUserId } = data as { userId: string };
    await getMongoose();
    const { Types } = await import("mongoose");

    const existing = await Chat.findOne({
      type: "direct",
      participants: {
        $all: [new Types.ObjectId(adminId), new Types.ObjectId(targetUserId)],
        $size: 2,
      },
    });
    if (existing) {
      return { id: existing._id.toString(), type: "existing" };
    }

    const chat = new Chat({
      type: "direct",
      participants: [new Types.ObjectId(adminId), new Types.ObjectId(targetUserId)],
      createdBy: new Types.ObjectId(adminId),
      settings: { isMuted: true },
    });
    await chat.save();

    const welcomeMsg = new ChatMessage({
      chatId: chat._id,
      senderId: new Types.ObjectId(adminId),
      text: "This is an admin communication channel. Only admins can send messages here.",
      readBy: [new Types.ObjectId(adminId)],
    });
    await welcomeMsg.save();
    await Chat.findByIdAndUpdate(chat._id, { updatedAt: new Date() });

    return { id: chat._id.toString(), type: "new" };
  });

// ─── Admin: Create group chat ─────────────────────────────────────────────────

export const createGroupChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.name || typeof data.name !== "string" || !data.name.trim())
      throw new Error("Group name is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { name, participants } = data as { name: string; participants?: string[] };
    await getMongoose();
    const { Types } = await import("mongoose");

    let participantIds: string[];
    if (participants && participants.length > 0) {
      participantIds = [...new Set([adminId, ...participants])];
    } else {
      const allReferees = (await User.find({ role: "student" }).select("_id").lean()) as any[];
      participantIds = [adminId, ...allReferees.map((r: any) => r._id.toString())];
    }

    const chat = new Chat({
      type: "group",
      participants: participantIds.map((id: string) => new Types.ObjectId(id)),
      groupName: name.trim(),
      createdBy: new Types.ObjectId(adminId),
      settings: { isMuted: false },
    });
    await chat.save();
    return { id: chat._id.toString(), name: chat.groupName };
  });

// ─── Admin: Add/remove participant from group ─────────────────────────────────

export const updateGroupParticipants = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || !data?.userId || !data?.action)
      throw new Error("Chat ID, user ID, and action are required");
    if (!["add", "remove"].includes(data.action))
      throw new Error("Action must be 'add' or 'remove'");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const {
      chatId,
      userId: targetUserId,
      action,
    } = data as { chatId: string; userId: string; action: "add" | "remove" };
    await getMongoose();
    const { Types } = await import("mongoose");

    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");
    if (chat.createdBy.toString() !== adminId)
      throw new Error("Only the group creator can manage participants");

    if (action === "add") {
      const alreadyIn = (chat.participants as any[]).some(
        (p: any) => p.toString() === targetUserId,
      );
      if (!alreadyIn) {
        (chat.participants as any[]).push(new Types.ObjectId(targetUserId));
        await chat.save();
      }
    } else {
      (chat.participants as any[]) = (chat.participants as any[]).filter(
        (p: any) => p.toString() !== targetUserId,
      );
      await chat.save();
    }
    return { success: true };
  });

// ─── Admin: Delete a chat ─────────────────────────────────────────────────────

export const deleteChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || typeof data.chatId !== "string") throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { chatId } = data as { chatId: string };
    await getMongoose();
    const { Types } = await import("mongoose");

    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");
    if (chat.createdBy.toString() !== adminId)
      throw new Error("Only the group creator can delete this chat");

    await ChatMessage.deleteMany({ chatId: new Types.ObjectId(chatId) });
    await Chat.deleteOne({ _id: new Types.ObjectId(chatId) });

    return { success: true };
  });

// ─── Admin: Toggle mute ───────────────────────────────────────────────────────

export const toggleMuteChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || typeof data.chatId !== "string") throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { chatId } = data as { chatId: string };
    await getMongoose();
    const { Types } = await import("mongoose");

    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");

    chat.settings = {
      isMuted: !chat.settings?.isMuted,
      mutedBy: chat.settings?.isMuted ? undefined : new Types.ObjectId(adminId),
    };
    await chat.save();
    return { isMuted: chat.settings.isMuted };
  });

// ─── Admin: Get all users for management ──────────────────────────────────────

export const listAllUsers = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  await getMongoose();
  const all = await User.find({})
    .select("fullName email role refereeGrade lastActive")
    .sort({ fullName: 1 })
    .lean();
  const now = Date.now();
  const onlineThreshold = 60 * 1000;
  return all.map((u: any) => {
    const lastActive = u.lastActive ? new Date(u.lastActive).getTime() : 0;
    const isOnline = now - lastActive < onlineThreshold;
    return {
      id: u._id.toString(),
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      refereeGrade: u.refereeGrade || "—",
      isOnline,
      lastActive: u.lastActive?.toISOString() || null,
    };
  });
});

// ─── CRON: Send Email Digests ───────────────────────────────────────────────

export const triggerChatDigest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (data?.secret !== process.env.CRON_SECRET && process.env.CRON_SECRET) {
      throw new Error("Unauthorized");
    }
    return input;
  })
  .handler(async () => {
    await getMongoose();
    
    // Find users who have been offline for at least 15 minutes,
    // and haven't received a digest in the last 4 hours
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000);
    
    const targetUsers = await User.find({
      $and: [
        {
          $or: [
            { lastActive: { $lt: fifteenMinsAgo } },
            { lastActive: { $exists: false } }
          ]
        },
        {
          $or: [
            { lastDigestSentAt: { $lt: fourHoursAgo } },
            { lastDigestSentAt: { $exists: false } }
          ]
        }
      ]
    }).select("_id email fullName").lean();

    let emailsSent = 0;

    for (const u of targetUsers) {
      // Find chats for this user
      const chats = await Chat.find({ participants: u._id }).populate("participants", "fullName").lean();
      
      const unreadChats = [];
      let totalUnread = 0;
      
      for (const chat of chats) {
        // Count unread messages in this chat
        const unreadCount = await ChatMessage.countDocuments({
          chatId: chat._id,
          senderId: { $ne: u._id },
          readBy: { $ne: u._id },
          isDeleted: false,
        });

        if (unreadCount > 0) {
          totalUnread += unreadCount;
          
          let chatName = chat.groupName || "Unknown Chat";
          if (!chat.groupName && chat.type === "direct") {
            const other = (chat.participants as any[]).find((p: any) => p._id.toString() !== u._id.toString());
            chatName = other?.fullName || "User";
          }
          unreadChats.push(chatName);
        }
      }

      if (totalUnread > 0) {
        const html = chatDigestEmailHtml(totalUnread, unreadChats);
        await sendEmail({
          to: u.email,
          subject: `You have ${totalUnread} unread message(s)`,
          html,
          text: `You have ${totalUnread} unread message(s). Log in to Karate Mastery Hub to view them.`,
        });
        
        await User.findByIdAndUpdate(u._id, { lastDigestSentAt: new Date() });
        emailsSent++;
      }
    }

    return { success: true, emailsSent };
  });
