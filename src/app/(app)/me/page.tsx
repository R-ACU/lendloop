import type { Metadata } from "next";
import { MyPageView } from "@/components/members/MemberView";

export const metadata: Metadata = { title: "Your page" };

export default function Page() {
  return <MyPageView />;
}
