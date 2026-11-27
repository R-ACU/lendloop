import { Suspense } from "react";
import { ItemView } from "@/components/item/ItemView";

/** The id comes from the URL at runtime, so the view renders inside Suspense. */
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ItemView />
    </Suspense>
  );
}
