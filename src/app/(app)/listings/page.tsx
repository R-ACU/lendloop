import type { Metadata } from "next";
import { ListingsView } from "@/components/listings/ListingsView";

export const metadata: Metadata = { title: "My listings" };

export default function Page() {
  return <ListingsView />;
}
