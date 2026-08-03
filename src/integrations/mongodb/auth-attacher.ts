import { createMiddleware } from "@tanstack/react-start";

export const attachMongoAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const token = localStorage.getItem("auth_token");
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);
