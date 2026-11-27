import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "트레치메 디 라바레도 · 룩 개발",
  description: "세계 트레킹 코스 시뮬레이션 - 돌로미티 트레치메 룩 개발 장면",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
