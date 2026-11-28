import { AuthProviders } from "@/components/AuthProviders";
import { AppShell } from "@/components/shell/AppShell";

/** Signed-in app: top navigation (bottom tab bar on phones), command palette, session. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AuthProviders>
      <AppShell>{children}</AppShell>
    </AuthProviders>
  );
}
