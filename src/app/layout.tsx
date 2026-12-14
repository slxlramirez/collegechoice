import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import { getCurrentUser } from "@/lib/auth";
import { asColorMode, asTheme } from "@/lib/appearance";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["SOFT", "opsz"] });

export const metadata: Metadata = {
  title: "Keep Your Kidneys",
  description: "Pay for college without selling a kidney. One number per school, one thing to do today.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Each person's theme and light/dark choice (Profile → Appearance). Signed out: Kidney, matching the device.
  const user = await getCurrentUser();
  return (
    <html
      lang="en"
      data-theme={asTheme(user?.theme)}
      data-mode={asColorMode(user?.colorMode)}
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
