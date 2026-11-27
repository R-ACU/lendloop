"use client";

import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

/** Public, read-only list: name and category only, no owner details. */
export function PublicToolList() {
  const tools = useQuery(api.tools.listPublic);
  return (
    <section className="flex flex-col gap-4">
      <SignInButton mode="modal">
        <button type="button" className="w-fit rounded-full bg-teal-700 px-5 py-2 text-white">
          Sign in to lend or borrow
        </button>
      </SignInButton>
      {tools === undefined ? null : (
        <ul className="flex flex-col gap-1">
          {tools.map((tool) => (
            <li key={tool._id}>
              {tool.name} <span className="text-zinc-500">({tool.category.replace(/_/g, " ")})</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
