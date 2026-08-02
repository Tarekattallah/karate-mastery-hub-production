import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { getSessionCookieFromRequest } from "@/lib/session-cookie";

export async function getSessionUser(request: Request) {
  const token = await getSessionCookieFromRequest(request);
  if (!token?.userId) return null;

  try {
    const { conn } = await getMongoose();
    const user = await User.findById(token.userId).select(
      "_id email fullName role emailVerified sessionVersion",
    );
    if (!user) return null;

    // Enforce session version: if the token carries a version, it must match the
    // user's current sessionVersion. Tokens without a version (legacy) are treated
    // as version 0 and remain valid for backward compatibility.
    const tokenVersion = token.version ?? 0;
    const currentVersion = (user.sessionVersion ?? 0) as number;
    if (tokenVersion !== currentVersion) return null;

    return {
      userId: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      emailVerified: user.emailVerified === true,
    };
  } catch {
    return null;
  }
}
