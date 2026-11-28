import { PublicConvexProvider } from "@/components/public/PublicConvexProvider";
import { PublicPage } from "@/components/public/PublicPage";

/** Public landing page. Signed-in members are sent to /browse by the proxy. */
export default function Home() {
  return (
    <PublicConvexProvider>
      <PublicPage />
    </PublicConvexProvider>
  );
}
