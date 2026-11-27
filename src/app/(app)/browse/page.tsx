import type { Metadata } from "next";
import { BrowseView } from "@/components/home/BrowseView";

export const metadata: Metadata = { title: "Browse" };

export default function Page() {
  return <BrowseView />;
}
