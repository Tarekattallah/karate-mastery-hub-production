import { createServerFn } from "@tanstack/react-start";
import { getMongoose } from "@/lib/mongodb";
import { Feedback } from "@/models/Feedback";
import { getServerSessionCookie } from "@/lib/session-cookie";

async function requireUserId(): Promise<string> {
  const token = await getServerSessionCookie();
  if (!token?.userId) throw new Error("Unauthorized");
  return token.userId;
}

export const submitFeedback = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const data = input as any;
    if (!data?.message || typeof data.message !== "string" || data.message.trim().length < 3) {
      throw new Error("Message must be at least 3 characters");
    }
    if (data.message.trim().length > 2000) {
      throw new Error("Message must be under 2000 characters");
    }
    return input;
  })
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const { message } = data as { message: string };
    const { conn } = await getMongoose();
    
    const feedback = new Feedback({
      userId: new (await import("mongoose")).default.Types.ObjectId(userId),
      message: message.trim(),
      status: "new",
    });
    
    await feedback.save();
    return { success: true, id: feedback._id.toString() };
  });
