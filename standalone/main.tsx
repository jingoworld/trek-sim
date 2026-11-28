// 정적 단일 페이지 빌드 진입점 (Next.js 없이 esbuild로 번들). npm run build:standalone
import { createRoot } from "react-dom/client";
import GameApp from "../src/GameApp";

createRoot(document.getElementById("root")!).render(<GameApp />);
