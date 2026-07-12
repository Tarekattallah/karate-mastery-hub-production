import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getMongoose } from "@/lib/mongodb";
import { User } from "@/models/User";
import { getSessionUser } from "@/lib/session";

export const attachMongoAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();
    if (!request) {
      throw new Error("Unauthorized: No request available");
    }

    const user = await getSessionUser(request);
    
    return next({
      context: {
        user,
      },
    });
  },
);
