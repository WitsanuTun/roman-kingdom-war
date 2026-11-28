import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Roman Kingdom War",
  description: "เกมการ์ดกองทัพโรมันสำหรับ 3–10 คน",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="th"><body>{children}</body></html>;
}

