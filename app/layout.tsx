import type { Metadata } from "next";
import "./globals.css";
import "@/features/portal/portal.css";
export const metadata: Metadata = {
  title: "Courtyard | PG Management",
  description:
    "Manage your PG blocks, residents, service requests and notices in one workspace.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
