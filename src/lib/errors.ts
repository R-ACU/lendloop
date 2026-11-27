import { ConvexError } from "convex/values";

/** The readable message of a Convex error (`ConvexError({ code, message })`), else a short fallback. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (error instanceof ConvexError) {
    const data = error.data as { message?: unknown } | string;
    if (typeof data === "string") return data;
    if (data && typeof data.message === "string") return data.message;
  }
  return fallback;
}

export function errorCode(error: unknown): string | null {
  if (error instanceof ConvexError) {
    const data = error.data as { code?: unknown };
    return typeof data?.code === "string" ? data.code : null;
  }
  return null;
}
