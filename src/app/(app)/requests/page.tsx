import type { Metadata } from "next";
import { RequestsView } from "@/components/requests/RequestsView";

export const metadata: Metadata = { title: "My requests" };

export default function Page() {
  return <RequestsView />;
}
