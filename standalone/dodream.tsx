// 두드림 온라인 정적 빌드 진입점 (/dodream/). npm run build:standalone 이 본편(app.js)과 함께 만든다.
// 본편 진고월드와 게임 내용은 완전히 분리 — 지형 데이터(/terrain/)만 같이 쓴다.
import { createRoot } from "react-dom/client";
import DodreamApp from "../src/dodream/DodreamApp";

createRoot(document.getElementById("root")!).render(<DodreamApp />);
