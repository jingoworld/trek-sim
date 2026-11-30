"use client";

import { useEffect, useRef, useState } from "react";
import { useProfile } from "../game/profile";
import { photoCtl } from "./PhotoSpots3D";
import { addPhoto, deletePhoto, listPhotos, type Photo } from "./photoAlbum";
import { spotById } from "./photoSpots";
import { useLookDev } from "./store";
import { isTouchDevice } from "./touchInput";
import { formatHour, worldHour } from "./worldClock";

/** 처음 찍은 명소 보상 */
const FIRST_PHOTO = { xp: 60, pt: 30 };

/** 캡처한 화면 + 아래 띠(명소 이름·게임 시각) → JPEG */
async function compose(url: string, title: string, hour: number): Promise<Blob> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const W = Math.min(img.width, 2400);
  const H = Math.round((img.height * W) / img.width);
  const band = Math.round(H * 0.07);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H + band;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, W, H);
  g.fillStyle = "#f6f1e7";
  g.fillRect(0, H, W, band);
  g.fillStyle = "#2b2f38";
  g.font = `700 ${Math.round(band * 0.38)}px system-ui, sans-serif`;
  g.textBaseline = "middle";
  g.fillText(title, band * 0.45, H + band / 2);
  g.textAlign = "right";
  g.font = `500 ${Math.round(band * 0.3)}px system-ui, sans-serif`;
  g.fillText(`진고월드 · 돌로미티 · ${formatHour(hour)}`, W - band * 0.45, H + band / 2);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.9));
}

/** 사진 찍기 화면: 뷰파인더, 셔터, 인물 넣기, 확대, 나가기 */
export function PhotoOverlay() {
  const photo = useLookDev((s) => s.photo);
  const person = useLookDev((s) => s.photoPerson);
  const offset = useLookDev((s) => s.timeOffset);
  const [flash, setFlash] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const spot = spotById(photo);
  const touch = isTouchDevice();

  const exit = () => useLookDev.getState().setPhoto(null);
  const shoot = async () => {
    if (!spot || !photoCtl.capture) return;
    const url = photoCtl.capture();
    setFlash((f) => f + 1);
    const hour = worldHour(offset);
    const blob = await compose(url, spot.name, hour);
    const before = await listPhotos();
    await addPhoto({ spot: spot.id, name: spot.name, takenAt: Date.now(), gameHour: hour, blob });
    const first = !before.some((p) => p.spot === spot.id);
    if (first) useProfile.getState().award(FIRST_PHOTO.xp, FIRST_PHOTO.pt, `사진 명소: ${spot.name}`);
    setSaved(first ? "앨범에 간직했습니다 · 첫 사진 보상!" : "앨범에 간직했습니다");
  };

  useEffect(() => {
    if (!photo) return;
    if (document.pointerLockElement) document.exitPointerLock();
    const down = (e: KeyboardEvent) => {
      if (e.code === "Escape" || e.code === "KeyF" || e.code === "KeyE") {
        e.preventDefault();
        exit();
      } else if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        void shoot();
      } else if (e.code === "KeyP") useLookDev.getState().togglePhotoPerson();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(null), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  if (!spot) return null;
  const setFov = (z: number) => {
    const v = Math.max(-1, Math.min(1, z));
    setZoom(v);
    // -1 = 넓게(기본 +25°), +1 = 당겨서(기본의 40%)
    photoCtl.fov = v >= 0 ? spot.fov * (1 - 0.6 * v) : spot.fov + 25 * -v;
  };
  return (
    <div
      className="photo-mode"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button,input")) return;
        drag.current = { x: e.clientX, y: e.clientY };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const k = 0.0035 * ((photoCtl.fov || spot.fov) / 50);
        photoCtl.yaw = Math.max(-0.9, Math.min(0.9, photoCtl.yaw - (e.clientX - drag.current.x) * k));
        photoCtl.pitch = Math.max(-0.5, Math.min(0.6, photoCtl.pitch - (e.clientY - drag.current.y) * k));
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (drag.current = null)}
      onWheel={(e) => setFov(zoom - e.deltaY * 0.0012)}
    >
      <div className="vf" aria-hidden>
        <i className="tl" />
        <i className="tr" />
        <i className="bl" />
        <i className="br" />
        <i className="h1" />
        <i className="h2" />
        <i className="v1" />
        <i className="v2" />
      </div>
      {flash > 0 && <div key={flash} className="flash" />}
      <div className="photo-top">
        <div>
          <h2>{spot.name}</h2>
          <p>{spot.desc}</p>
        </div>
        <button className="x" onClick={exit} aria-label="사진 찍기 끝내기">✕</button>
      </div>
      {saved && <div className="photo-saved">{saved}</div>}
      <div className="photo-bar">
        <label className="zoom">
          넓게
          <input type="range" min={-1} max={1} step={0.01} value={zoom} onChange={(e) => setFov(+e.target.value)} aria-label="확대" />
          당겨서
        </label>
        <button className="shutter" onClick={() => void shoot()} aria-label="사진 찍기" />
        <div className="side">
          <button className={person ? "on" : ""} onClick={() => useLookDev.getState().togglePhotoPerson()}>
            인물 {person ? "넣기" : "빼기"}
          </button>
          <button onClick={() => useLookDev.getState().setPanel("album")}>앨범</button>
        </div>
      </div>
      <p className="photo-hint">
        {touch ? "드래그로 구도 · 둥근 버튼으로 찍기" : "드래그로 구도 · 휠로 확대 · Space 찍기 · P 인물 · F/Esc 나가기"}
      </p>
    </div>
  );
}

const fmtDate = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 사진 앨범 (이 브라우저에 간직한 사진) */
export function AlbumPanel({ onClose }: { onClose: () => void }) {
  const [photos, setPhotos] = useState<(Photo & { url: string })[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const reload = () =>
    listPhotos().then((list) =>
      setPhotos((old) => {
        old?.forEach((p) => URL.revokeObjectURL(p.url));
        return list.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }));
      })
    );
  useEffect(() => {
    listPhotos().then((list) => setPhotos(list.map((p) => ({ ...p, url: URL.createObjectURL(p.blob) }))));
    return () => setPhotos((old) => (old?.forEach((p) => URL.revokeObjectURL(p.url)), null));
  }, []);
  const cur = photos?.find((p) => p.id === open) ?? null;
  return (
    <div className="modal" role="dialog" aria-label="사진 앨범" onClick={onClose}>
      <div className="sheet wide album" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>사진 앨범</h2>
          <span className="count">{photos ? `${photos.length}장` : ""}</span>
          <button className="x" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        {cur ? (
          <div className="album-view">
            {/* eslint-disable-next-line @next/next/no-img-element -- 브라우저에 보관한 사진(blob URL) */}
            <img src={cur.url} alt={cur.name} />
            <div className="row">
              <span>
                <b>{cur.name}</b> · 게임 {formatHour(cur.gameHour)} · {fmtDate(cur.takenAt)}
              </span>
              <a className="btn" href={cur.url} download={`진고월드_${cur.name}_${cur.id}.jpg`}>
                내려받기
              </a>
              <button
                className="btn danger"
                onClick={async () => {
                  await deletePhoto(cur.id);
                  setOpen(null);
                  void reload();
                }}
              >
                지우기
              </button>
              <button className="btn" onClick={() => setOpen(null)}>목록</button>
            </div>
          </div>
        ) : photos && photos.length === 0 ? (
          <p className="empty">
            아직 사진이 없습니다. 걷다가 카메라 표시가 보이는 사진 명소에서 [F]를 눌러 찍어 보세요.
            로카텔리 산장 뒤 동굴 세 곳이 첫 명소입니다.
          </p>
        ) : (
          <ul className="album-grid">
            {photos?.map((p) => (
              <li key={p.id}>
                <button onClick={() => setOpen(p.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 브라우저에 보관한 사진(blob URL) */}
                  <img src={p.url} alt={p.name} loading="lazy" />
                  <span>{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="hint">사진은 이 기기의 이 브라우저에만 보관됩니다 (브라우저 데이터를 지우면 함께 지워짐).</p>
      </div>
    </div>
  );
}
