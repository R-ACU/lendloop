import { AppShell } from "@/components/shell/AppShell";

/** Signed-in app: top navigation (bottom tab bar on phones), command palette, session. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
