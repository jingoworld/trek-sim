"use client";

import dynamic from "next/dynamic";

// WebGL·window 를 쓰므로 서버 렌더링 없이 (본편 LookDevClient 와 같은 방식)
const DodreamApp = dynamic(() => import("./DodreamApp"), { ssr: false });

export default function DodreamClient() {
  return <DodreamApp />;
}
