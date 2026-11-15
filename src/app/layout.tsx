import type { Metadata } from "next";
import { AppNav } from "@/components/AppNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "KM Trans Fleet Dashboard",
  description: "Workshop supervisor performance and spare-part life for K M Trans Logistics.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex h-full flex-col lg:flex-row">
        <AppNav />
        <main className="min-h-0 min-w-0 flex-1">{children}</main>
      </body>
    </html>
  );
}
