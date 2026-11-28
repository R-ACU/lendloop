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
 * Subset to Latin (both axes kept), served from this origin. License: src/fonts/allo/OFL.txt.
 */
const allo = localFont({
  src: "../fonts/allo/AlloVariableFriendly-Latin.woff2",
  variable: "--font-allo",
  weight: "100 900",
  display: "swap",
});

/*
 * LendLoop Display (derived from Bagel Fat One, SIL Open Font License 1.1): headings, big numbers
 * and the "oo" rings ligature. License and changes: src/fonts/display/OFL.txt and FONTLOG.txt.
 * To swap the display face, replace this one file; everything else uses var(--font-display).
 */
const display = localFont({
  src: "../fonts/display/LendLoopDisplay-Regular.woff2",
  variable: "--font-display",
  weight: "400",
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
    { media: "(prefers-color-scheme: light)", color: "#f5f0e1" },
    { media: "(prefers-color-scheme: dark)", color: "#0d120f" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${allo.variable} ${display.variable}`} suppressHydrationWarning>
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
