import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "진고월드 · Jin Go World",
  description: "두 발로 떠나는 세계 명산 트레킹 — 실제 지형으로 재현한 트레킹 코스를 웹에서 걸어 보세요",
};

// 게임 화면: 핀치 확대·더블탭 확대 등 브라우저 제스처를 막고 노치 영역까지 사용
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
