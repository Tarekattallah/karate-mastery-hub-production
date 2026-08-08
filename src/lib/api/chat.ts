import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { Chat } from "@/models/Chat";
import { ChatMessage } from "@/models/ChatMessage";
import { ChatRequest } from "@/models/ChatRequest";
import { User } from "@/models/User";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { isAdminRole } from "@/lib/rbac";

async function requireUserId(): Promise<string> {
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  return token.userId;
}

async function requireAdmin(): Promise<string> {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  const user = await User.findById(userId);
  if (!user || !isAdminRole(user.role)) throw new Error("Admin access required");
  return userId;
}

// ─── Update last active timestamp (called periodically from frontend) ───
export const updateLastActive = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  await User.findByIdAndUpdate(userId, { lastActive: new Date() });
  return { success: true };
});

// ─── Get chat participant statuses (online/offline) for a specific chat ───
export const getChatStatuses = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId) throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { chatId } = data as { chatId: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");

    const participantIds = (chat.participants as any[]).map((p: any) => p.toString());
    // Return status for all participants except admin if current user is not admin
    const currentUser = (await User.findById(userId).select("role").lean()) as any;
    const isViewerAdmin = isAdminRole(currentUser?.role);

    const users = (await User.find({
      _id: { $in: participantIds.map((id: string) => new Types.ObjectId(id)) },
    })
      .select("fullName role lastActive")
      .lean()) as any[];

    const now = Date.now();
    const onlineThreshold = 60 * 1000; // 1 minute

    return users
      .filter((u: any) => {
        const uid = u._id.toString();
        // Don't include self
        if (uid === userId) return false;
        // If viewer is not admin, hide admin status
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

// ─── Get all referees (for sending requests) ───
export const listReferees = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  const all = await User.find({ role: "student" })
    .select("fullName email refereeGrade lastActive")
    .lean();
  const now = Date.now();
  const onlineThreshold = 60 * 1000; // 1 minute
  return all
    .filter((u: any) => u._id.toString() !== userId)
    .map((u: any) => {
      const lastActive = u.lastActive ? new Date(u.lastActive).getTime() : 0;
      const isOnline = now - lastActive < onlineThreshold;
      return {
        id: u._id.toString(),
        fullName: u.fullName,
        email: u.email, // only used for search filtering, not displayed
        refereeGrade: u.refereeGrade || "—",
        isOnline,
        lastActive: u.lastActive?.toISOString() || null,
      };
    });
});

// ─── Send a chat request ───
export const sendChatRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.toUserId) throw new Error("Target user ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const fromUserId = await requireUserId();
    const { toUserId } = data as { toUserId: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    // Block sending requests to admin
    const targetUser = (await User.findById(toUserId).select("role").lean()) as any;
    if (isAdminRole(targetUser?.role)) throw new Error("Cannot send chat request to admin");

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

// ─── Cancel a chat request (sender cancels) ───
export const cancelChatRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.requestId) throw new Error("Request ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { requestId } = data as { requestId: string };
    const { conn } = await getMongoose();

    const request = await ChatRequest.findById(requestId);
    if (!request) throw new Error("Request not found");
    if (request.fromUserId.toString() !== userId)
      throw new Error("Not authorized to cancel this request");

    // Delete the request entirely so it disappears from both sides
    await ChatRequest.deleteOne({ _id: request._id });
    return { status: "cancelled" };
  });

// ─── List incoming pending requests ───
export const listIncomingRequests = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  const { Types } = await import("mongoose");
  const requests = await ChatRequest.find({
    toUserId: new Types.ObjectId(userId),
    status: "pending",
  })
    .sort({ createdAt: -1 })
    .lean();

  const enriched = await Promise.all(
    requests.map(async (r: any) => {
      const fromUser = (await User.findById(r.fromUserId)
        .select("fullName email refereeGrade")
        .lean()) as any;
      return {
        id: r._id.toString(),
        fromUserId: r.fromUserId.toString(),
        fromName: fromUser?.fullName || "Unknown",
        fromEmail: fromUser?.email || "",
        fromGrade: fromUser?.refereeGrade || "—",
        createdAt: r.createdAt?.toISOString(),
      };
    }),
  );
  return enriched;
});

// ─── List outgoing pending requests (sent by me) ───
export const listOutgoingRequests = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  const { Types } = await import("mongoose");
  const requests = await ChatRequest.find({
    fromUserId: new Types.ObjectId(userId),
    status: "pending",
  })
    .sort({ createdAt: -1 })
    .lean();

  const enriched = await Promise.all(
    requests.map(async (r: any) => {
      const toUser = (await User.findById(r.toUserId).select("fullName").lean()) as any;
      return {
        id: r._id.toString(),
        toUserId: r.toUserId.toString(),
        toName: toUser?.fullName || "Unknown",
        createdAt: r.createdAt?.toISOString(),
      };
    }),
  );
  return enriched;
});

// ─── Accept / Reject chat request ───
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
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    const request = await ChatRequest.findById(requestId);
    if (!request) throw new Error("Request not found");
    if (request.toUserId.toString() !== userId) throw new Error("Not authorized");

    if (action === "accept") {
      request.status = "accepted";
      await request.save();

      // Create the direct chat
      const chat = new Chat({
        type: "direct",
        participants: [request.fromUserId, request.toUserId],
        createdBy: new Types.ObjectId(userId),
        settings: { isMuted: false },
      });
      await chat.save();
      return { status: "accepted", chatId: chat._id.toString() };
    } else {
      request.status = "rejected";
      await request.save();
      return { status: "rejected" };
    }
  });

// ─── List user's chats (direct + group) ───
export const listChats = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const { conn } = await getMongoose();
  const { Types } = await import("mongoose");

  const chats = await Chat.find({
    participants: new Types.ObjectId(userId),
  })
    .sort({ updatedAt: -1 })
    .lean();

  const enriched = await Promise.all(
    chats.map(async (c: any) => {
      // Get last message
      const lastMsg = (await ChatMessage.findOne({ chatId: c._id })
        .sort({ createdAt: -1 })
        .lean()) as any;

      // Get other participant names (for direct chats)
      let displayName = c.groupName || "Chat";
      if (c.type === "direct") {
        const otherId = (c.participants as any[]).find((p: any) => p.toString() !== userId);
        if (otherId) {
          const otherUser = (await User.findById(otherId).select("fullName").lean()) as any;
          displayName = otherUser?.fullName || "Unknown";
        }
      }

      // Check if admin group
      const isAdminGroup = c.groupName === "Admin Group";

      // Count unread
      const unreadCount = await ChatMessage.countDocuments({
        chatId: c._id,
        readBy: { $ne: new Types.ObjectId(userId) },
      });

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
    }),
  );
  return enriched;
});

// ─── Get messages for a chat ───
export const getMessages = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId) throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { chatId } = data as { chatId: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    // Verify user is participant
    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");
    const isParticipant = (chat.participants as any[]).some((p: any) => p.toString() === userId);
    if (!isParticipant && chat.createdBy.toString() !== userId)
      throw new Error("Not a participant");

    const messages = await ChatMessage.find({ chatId: new Types.ObjectId(chatId) })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    // Get sender names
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

    return messages.map((m: any) => ({
      id: m._id.toString(),
      senderId: m.senderId.toString(),
      senderName: senderMap[m.senderId.toString()] || "Unknown",
      text: m.text,
      readBy: (m.readBy || []).map((r: any) => r.toString()),
      createdAt: m.createdAt?.toISOString(),
    }));
  });

// ─── Send a message ───
export const sendMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || !data?.text) throw new Error("Chat ID and text are required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { chatId, text } = data as { chatId: string; text: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    // Verify user is participant
    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");
    const isParticipant = (chat.participants as any[]).some((p: any) => p.toString() === userId);
    if (!isParticipant && chat.createdBy.toString() !== userId)
      throw new Error("Not a participant");

    // Check if chat is muted (read-only mode by admin)
    if (chat.settings?.isMuted) {
      const user = (await User.findById(userId).select("role").lean()) as any;
      if (!isAdminRole(user?.role)) throw new Error("Chat is in read-only mode by admin");
    }

    const message = new ChatMessage({
      chatId: new Types.ObjectId(chatId),
      senderId: new Types.ObjectId(userId),
      text,
      readBy: [new Types.ObjectId(userId)],
    });
    await message.save();

    // Update chat's updatedAt
    chat.updatedAt = new Date();
    await chat.save();

    return {
      id: message._id.toString(),
      senderId: userId,
      text,
      createdAt: message.createdAt?.toISOString(),
    };
  });

// ─── Admin: Start direct chat with any user (no request needed) ───
export const startDirectChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.userId) throw new Error("User ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { userId: targetUserId } = data as { userId: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    // Check if chat already exists between these two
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
      // Muted by default: non-admin can only read, admin can always send
      settings: { isMuted: true },
    });
    await chat.save();
    // Add a welcome message
    const welcomeMsg = new ChatMessage({
      chatId: chat._id,
      senderId: new Types.ObjectId(adminId),
      text: "This is an admin communication channel. Only admins can send messages here.",
      readBy: [new Types.ObjectId(adminId)],
    });
    await welcomeMsg.save();
    chat.updatedAt = new Date();
    await chat.save();
    return { id: chat._id.toString(), type: "new" };
  });

// ─── Admin: Create group chat ───
export const createGroupChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.name) throw new Error("Group name is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { name, participants } = data as { name: string; participants?: string[] };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    // Must have at least the admin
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
      groupName: name,
      createdBy: new Types.ObjectId(adminId),
      settings: { isMuted: false },
    });
    await chat.save();
    return { id: chat._id.toString(), name: chat.groupName };
  });

// ─── Admin: Add/remove participant from group ───
export const updateGroupParticipants = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId || !data?.userId || !data?.action)
      throw new Error("Chat ID, user ID, and action are required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const {
      chatId,
      userId: targetUserId,
      action,
    } = data as { chatId: string; userId: string; action: "add" | "remove" };
    const { conn } = await getMongoose();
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

// ─── Admin: Delete a chat (group or direct) — deletes chat + messages ───
export const deleteChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId) throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { chatId } = data as { chatId: string };
    const { conn } = await getMongoose();
    const { Types } = await import("mongoose");

    const chat = await Chat.findById(chatId);
    if (!chat) throw new Error("Chat not found");
    if (chat.createdBy.toString() !== adminId)
      throw new Error("Only the group creator can delete this chat");

    // Delete all messages in this chat
    await ChatMessage.deleteMany({ chatId: new Types.ObjectId(chatId) });
    // Delete the chat itself
    await Chat.deleteOne({ _id: new Types.ObjectId(chatId) });

    return { success: true };
  });

// ─── Admin: Toggle mute (read-only mode) ───
export const toggleMuteChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.chatId) throw new Error("Chat ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const adminId = await requireAdmin();
    const { chatId } = data as { chatId: string };
    const { conn } = await getMongoose();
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

// ─── Admin: Get all users for management ───
export const listAllUsers = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const { conn } = await getMongoose();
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
