"use client";

import dynamic from "next/dynamic";

const LookDev = dynamic(() => import("./LookDev"), { ssr: false });

export default function LookDevClient() {
  return <LookDev />;
}
