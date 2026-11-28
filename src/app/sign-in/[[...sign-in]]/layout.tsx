import { AuthProviders } from "@/components/AuthProviders";

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return <AuthProviders>{children}</AuthProviders>;
}
