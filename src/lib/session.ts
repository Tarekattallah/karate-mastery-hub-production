import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { getSessionCookieFromRequest } from "@/lib/session-cookie";

export async function getSessionUser(request: Request) {
  const token = await getSessionCookieFromRequest(request);
  if (!token?.userId) return null;

  try {
    const { conn } = await getMongoose();
    const user = await User.findById(token.userId).select("_id email fullName role");
    if (!user) return null;
    return { userId: user._id.toString(), email: user.email, fullName: user.fullName, role: user.role };
  } catch {
    return null;
  }
}
