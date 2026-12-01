import { Inter, JetBrains_Mono } from "next/font/google";

import { Toaster } from "sonner";

import { AppShell } from "@/components/app-shell";

import "@xterm/xterm/css/xterm.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700", "900"],
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500", "700"],
});

export const metadata = {
  title: "CodeSentinel",
  description: "Local-first secure source code analysis & risk assessment",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable} dark`}>
      <head>
        {/* Phase 2b TODO: remove external Material Symbols stylesheet once all pages migrate to offline lucide-react icons */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        <AppShell>{children}</AppShell>
        <Toaster
          position="bottom-right"
          richColors
          theme="dark"
          toastOptions={{
            classNames: {
              toast: "bg-elevated border border-border text-foreground font-sans shadow-lg",
              description: "text-muted-foreground",
              actionButton: "bg-primary text-primary-foreground",
              cancelButton: "bg-surface-2 text-muted-foreground",
            },
          }}
        />
      </body>
    </html>
  );
}