import mongoose from "mongoose";

let cached = (globalThis as any).__mongoose;

if (!cached) {
  cached = (globalThis as any).__mongoose = { conn: null, promise: null };
}

export async function connectToDatabase() {
  const MONGODB_URI = process.env.MONGODB_URI;
  if (!MONGODB_URI) {
    throw new Error("Missing MONGODB_URI environment variable.");
  }

  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(MONGODB_URI, { dbName: "karate_mastery_hub" })
      .then((conn) => conn);
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

export const getMongoose = connectToDatabase;

export { mongoose };
