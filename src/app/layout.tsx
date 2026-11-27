import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { ThemeSync } from "@/components/ui/ThemeToggle";
import { ToastProvider } from "@/components/ui/Toast";
import { GlobalTooltip } from "@/components/ui/Tooltip";
import { clerkAppearance } from "@/lib/clerkAppearance";
import { modeScript } from "@/lib/theme";
import "./globals.css";

/*
 * Allo (Josh Puckett, SIL Open Font License 1.1), variable "Friendly" cut, weights 100 to 900.
 * Served from this origin. License: src/fonts/allo/OFL.txt.
 */
const allo = localFont({
  src: "../fonts/allo/AlloVariableFriendly.woff2",
  variable: "--font-allo",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don't.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eceeed" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={allo.variable} suppressHydrationWarning>
      <head>
        {/* Constant string, no request data: sets the dark class before the first paint. */}
        <script dangerouslySetInnerHTML={{ __html: modeScript() }} />
      </head>
      <body>
        <ThemeSync />
        <ClerkProvider appearance={clerkAppearance} signInUrl="/sign-in" signInFallbackRedirectUrl="/browse" afterSignOutUrl="/">
          <ConvexClientProvider>
            <ToastProvider>{children}</ToastProvider>
          </ConvexClientProvider>
        </ClerkProvider>
        <GlobalTooltip />
      </body>
    </html>
  );
}
