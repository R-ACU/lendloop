import { Suspense } from "react";
import { MemberPageView } from "@/components/members/MemberView";

/** The id comes from the URL at runtime, so the view renders inside Suspense. */
export default function Page() {
  return (
    <Suspense fallback={null}>
      <MemberPageView />
    </Suspense>
  );
}
