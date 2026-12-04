import type { Metadata } from "next";
import DodreamClient from "@/dodream/DodreamClient";

export const metadata: Metadata = {
  title: "두드림 온라인 · 트레일 탈환",
  description: "변이한 동물들에게서 세계의 트레킹 루트를 되찾는 액션 RPG",
};

export default function DodreamPage() {
  return <DodreamClient />;
}
