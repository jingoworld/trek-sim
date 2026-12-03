/**
 * 지역 데이터 다운로드 (v2.38): 지구본 위쪽 게이지. 입장에 필요한 지형 파일(public/terrain/manifest.json)을
 * 받은 바이트로 진행률을 보여 주며 받고, 받은 것은 메모리에 두어 지형을 읽을 때(terrainData) 다시 받지 않는다.
 * 게이지가 다 차야 입장할 수 있다.
 */
import { create } from "zustand";
import { initialStyle } from "./style";

type Status = "idle" | "downloading" | "done" | "error";
interface DlState {
  region: string | null;
  status: Status;
  loaded: number;
  total: number;
  /** 이미 받아 둔 지역 (이번 접속 동안) */
  ready: Record<string, boolean>;
}

export const useDownload = create<DlState>(() => ({ region: null, status: "idle", loaded: 0, total: 0, ready: {} }));

const root = () => (globalThis as { TERRAIN_BASE?: string }).TERRAIN_BASE ?? "/terrain/";
type Manifest = Record<string, { files: Record<string, number>; real: Record<string, number> }>;
let manifest: Promise<Manifest | null> | null = null;
const getManifest = () =>
  (manifest ??= fetch(`${root()}manifest.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
    .catch(() => null));

/** 받아 둔 파일 (주소 → 내용). 지역을 바꾸면 이전 지역 것은 비움 */
const blobs = new Map<string, Blob>();
let blobRegion: string | null = null;

/** terrainData 가 쓰는 fetch: 받아 둔 게 있으면 그걸로 */
export function cachedFetch(url: string): Promise<Response> {
  const b = blobs.get(url);
  return b ? Promise.resolve(new Response(b)) : fetch(url);
}

export const mb = (n: number) => (n / 1e6).toFixed(1);

let job = 0;
export async function downloadRegion(id: string) {
  const s = useDownload.getState();
  if (s.ready[id]) return useDownload.setState({ region: id, status: "done", loaded: s.total, total: s.total });
  if (s.region === id && s.status === "downloading") return;
  const my = ++job;
  useDownload.setState({ region: id, status: "downloading", loaded: 0, total: 0 });
  const m = (await getManifest())?.[id];
  // 목록이 없으면(예전 배포) 게이지 없이 바로 입장 허용
  if (!m) {
    if (my === job) useDownload.setState((st) => ({ status: "done", ready: { ...st.ready, [id]: true } }));
    return;
  }
  const files = { ...m.files, ...(initialStyle() === "real" ? m.real : {}) };
  const total = Object.values(files).reduce((a, b) => a + b, 0);
  useDownload.setState({ total });
  if (blobRegion !== id) {
    blobs.clear();
    blobRegion = id;
  }
  const got: Record<string, number> = {};
  const bump = () => {
    if (my !== job) return;
    const loaded = Object.values(got).reduce((a, b) => a + b, 0);
    useDownload.setState({ loaded: Math.min(loaded, total) });
  };
  try {
    await Promise.all(
      Object.entries(files).map(async ([f, size]) => {
        const url = `${root()}${id}/${f}`;
        if (blobs.has(url)) {
          got[f] = size;
          return bump();
        }
        const res = await fetch(url);
        if (!res.ok || !res.body) throw new Error(`${f} ${res.status}`);
        const reader = res.body.getReader();
        const parts: Uint8Array[] = [];
        let n = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value);
          n += value.length;
          got[f] = Math.min(n, size);
          bump();
        }
        blobs.set(url, new Blob(parts as BlobPart[]));
        got[f] = size;
        bump();
      })
    );
    if (my === job) useDownload.setState((st) => ({ status: "done", loaded: total, ready: { ...st.ready, [id]: true } }));
  } catch {
    if (my === job) useDownload.setState({ status: "error" });
  }
}
