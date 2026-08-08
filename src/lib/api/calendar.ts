import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { CalendarEvent } from "@/models/CalendarEvent";
import { getServerSessionCookie } from "@/lib/session-cookie";
import { User } from "@/models/User";
import { isAdminRole } from "@/lib/rbac";

async function requireUserContext(): Promise<{ userId: string; isAdmin: boolean }> {
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  const { conn } = await getMongoose();
  const user = await User.findById(token.userId).select("role");
  if (!user) throw new Error("Unauthorized");
  return { userId: token.userId, isAdmin: isAdminRole(user.role) };
}

export const listCalendarEvents = createServerFn({ method: "GET" }).handler(async () => {
  const { userId } = await requireUserContext();
  const { conn } = await getMongoose();
  const mongoose = await import("mongoose");
  const events = await CalendarEvent.find({
    $or: [{ userId: new mongoose.default.Types.ObjectId(userId) }, { isGlobal: true }],
  }).sort({ eventDate: 1 });
  return events.map((e) => ({
    id: e._id.toString(),
    userId: e.userId.toString(),
    title: e.title,
    description: e.description,
    event_date: e.eventDate.toISOString(),
    event_type: e.eventType,
    completed: e.completed,
    is_global: !!e.isGlobal,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  }));
});

export const upsertCalendarEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.title || typeof data.title !== "string") throw new Error("Title is required");
    if (!data?.event_date || typeof data.event_date !== "string")
      throw new Error("Event date is required");
    return input;
  })
  .handler(async ({ data }) => {
    const { userId, isAdmin: isAdminUser } = await requireUserContext();
    const { title, description, event_date, event_type, completed, is_global, id } = data as any;
    const { conn } = await getMongoose();
    const mongoose = await import("mongoose");

    if (id) {
      const query = isAdminUser
        ? { _id: id }
        : { _id: id, userId: new mongoose.default.Types.ObjectId(userId) };
      const event = await CalendarEvent.findOne(query);
      if (!event) throw new Error("Event not found or unauthorized");

      if (title !== undefined) event.title = title.trim();
      if (description !== undefined) event.description = description.trim();
      if (event_date) event.eventDate = new Date(event_date);
      if (event_type) event.eventType = event_type;
      if (completed !== undefined) event.completed = completed;
      if (isAdminUser && is_global !== undefined) {
        event.isGlobal = is_global;
      }

      await event.save();
      return {
        id: event._id.toString(),
        title: event.title,
        description: event.description,
        event_date: event.eventDate.toISOString(),
        event_type: event.eventType,
        completed: event.completed,
        is_global: !!event.isGlobal,
      };
    } else {
      const event = new CalendarEvent({
        userId: new mongoose.default.Types.ObjectId(userId),
        title: title.trim(),
        description: description?.trim() || "",
        eventDate: new Date(event_date),
        eventType: event_type || "Other",
        completed: completed || false,
        isGlobal: isAdminUser ? is_global || false : false,
      });

      await event.save();
      return {
        id: event._id.toString(),
        title: event.title,
        description: event.description,
        event_date: event.eventDate.toISOString(),
        event_type: event.eventType,
        completed: event.completed,
        is_global: !!event.isGlobal,
      };
    }
  });

export const deleteCalendarEvent = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.id || typeof data.id !== "string") throw new Error("Event ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const { userId, isAdmin: isAdminUser } = await requireUserContext();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();
    const mongoose = await import("mongoose");

    const query = isAdminUser
      ? { _id: id }
      : { _id: id, userId: new mongoose.default.Types.ObjectId(userId) };
    const deleted = await CalendarEvent.findOneAndDelete(query);
    if (!deleted) throw new Error("Event not found or unauthorized");

    return { success: true };
  });
