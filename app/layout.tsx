import type { Metadata } from "next";
import Link from "next/link";
import { Space_Mono } from "next/font/google";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { themeInitScript } from "@/components/theme/theme-init-script";
import "./globals.css";

// One typeface, used everywhere — headings, body, UI chrome. Space Mono
// was designed with a computer/terminal character that Geist's more
// neutral-modern look doesn't have; see the "robotic, old-school" visual
// direction decided 2026-08-10.
const spaceMono = Space_Mono({
  variable: "--font-mono-primary",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "PromptShare",
  description: "Proven prompts, ready to use.",
  other: {
    copyright: "© 2026 YodhaAIDev. All rights reserved.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${spaceMono.variable} h-full antialiased`}
      // The inline script below sets data-theme on this element before
      // React hydrates, outside React's render — see theme-init-script.ts.
      // That's a real, intentional server/client diff on this one
      // attribute, not a bug; this is the documented way to tell React not
      // to warn about it.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-mono">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <Link
          href="/"
          className="fixed top-4 left-4 z-50 text-sm font-bold uppercase tracking-wide text-ink hover:text-accent transition-colors duration-150"
        >
          Prompt<span className="text-accent">Share</span>
        </Link>
        <ThemeToggle />
        {children}
        <p className="fixed bottom-4 left-4 z-40 text-xs text-ink-faint">
          © 2026 YodhaAIDev. All rights reserved.
        </p>
      </body>
    </html>
  );
}
