import { createUploadthing, type FileRouter } from "uploadthing/server";
import { getServerSessionCookie } from "./session-cookie";

const f = createUploadthing();

export const ourFileRouter = {
  chatAttachment: f({ image: { maxFileSize: "4MB", maxFileCount: 4 }, pdf: { maxFileSize: "8MB" } })
    .middleware(async ({ req }) => {
      // Assuming we can parse cookies from headers
      const session = await getServerSessionCookie();
      if (!session || !session.userId) throw new Error("Unauthorized");
      return { userId: session.userId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      console.log("Upload complete for userId:", metadata.userId);
      console.log("file url", file.url);
      return { uploadedBy: metadata.userId, url: file.url };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
