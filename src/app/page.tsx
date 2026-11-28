import { PublicConvexProvider } from "@/components/public/PublicConvexProvider";
import { PublicPage } from "@/components/public/PublicPage";

/** Public landing page, open to everyone. "Sign in" sends members who already are straight to /browse. */
export default function Home() {
  return (
    <PublicConvexProvider>
      <PublicPage />
    </PublicConvexProvider>
  );
}
