"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import { errorCode, errorMessage } from "@/lib/errors";

/** Short error state for any signed-in view; Convex messages are already user-facing. */
export default function AppError({ error, reset }: { error: Error; reset: () => void }) {
  const code = errorCode(error);
  const title = code === "FORBIDDEN" ? "Not for you" : code === "NOT_FOUND" ? "Not found" : "Something broke";
  return (
    <div className="card state-card" style={{ marginTop: 24 }} role="alert">
      <span className="icirc red">
        <TriangleAlert className="lucide" aria-hidden />
      </span>
      <b>{title}</b>
      <span>{errorMessage(error, "Try again in a moment.")}</span>
      <button type="button" className="btn btn-soft" onClick={reset}>
        <RotateCw className="lucide" aria-hidden />
        Try again
      </button>
    </div>
  );
}
