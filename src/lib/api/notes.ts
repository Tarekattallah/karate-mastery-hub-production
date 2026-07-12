import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { StudentNote } from "@/models/StudentNote";
import { getServerSessionCookie } from "@/lib/session-cookie";

async function requireUserId(): Promise<string> {
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  return token.userId;
}

export const listNotes = createServerFn({ method: "GET" })
  .handler(async () => {
    const userId = await requireUserId();
    const { conn } = await getMongoose();
    const notes = await StudentNote.find({ userId }).sort({ updatedAt: -1 });
    return notes.map((n) => ({
      id: n._id.toString(),
      title: n.title,
      content: n.content,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
      created_at: n.createdAt.toISOString(),
      updated_at: n.updatedAt.toISOString(),
      user_id: userId,
    }));
  });

export const createNote = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.title || typeof data.title !== "string") throw new Error("Title is required");
    if (!data?.content || typeof data.content !== "string") throw new Error("Content is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { title, content } = data as { title: string; content: string };
    const { conn } = await getMongoose();
    
    const note = new StudentNote({
      userId: new (await import("mongoose")).default.Types.ObjectId(userId),
      title: title.trim(),
      content: content.trim(),
    });
    
    await note.save();
    return { id: note._id.toString(), title: note.title, content: note.content };
  });

export const updateNote = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.id || typeof data.id !== "string") throw new Error("Note ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { id, title, content } = data as { id: string; title?: string; content?: string };
    const { conn } = await getMongoose();
    
    const note = await StudentNote.findOne({ _id: id, userId: new (await import("mongoose")).default.Types.ObjectId(userId) });
    if (!note) throw new Error("Note not found");
    
    if (title !== undefined) note.title = title.trim();
    if (content !== undefined) note.content = content.trim();
    await note.save();
    
    return { id: note._id.toString(), title: note.title, content: note.content };
  });

export const deleteNote = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.id || typeof data.id !== "string") throw new Error("Note ID is required");
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { id } = data as { id: string };
    const { conn } = await getMongoose();
    
    await StudentNote.findOneAndDelete({
      _id: id,
      userId: new (await import("mongoose")).default.Types.ObjectId(userId),
    });
    
    return { success: true };
  });
