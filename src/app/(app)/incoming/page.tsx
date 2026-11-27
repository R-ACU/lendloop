import type { Metadata } from "next";
import { IncomingView } from "@/components/incoming/IncomingView";

export const metadata: Metadata = { title: "Incoming" };

export default function Page() {
  return <IncomingView />;
}
