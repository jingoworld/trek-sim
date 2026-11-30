/**
 * 사진 앨범: 브라우저 IndexedDB 에 JPEG 로 보관 (이 기기·이 브라우저에만, 서버로 보내지 않음).
 * 막혀 있으면(사생활 보호 모드 등) 이번 접속 동안만 메모리에 둠.
 */
export interface Photo {
  id: number;
  spot: string;
  name: string; // 명소 이름
  takenAt: number; // 실제 시각 (ms)
  gameHour: number; // 게임 속 시각
  blob: Blob;
}

const DB = "trek-sim-photos";
const STORE = "photos";
let mem: Photo[] | null = null;

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch (e) {
      rej(e);
    }
  });
}

async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const r = f(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function addPhoto(p: Omit<Photo, "id">): Promise<void> {
  if (!mem) {
    try {
      await tx("readwrite", (s) => s.add(p));
      return;
    } catch {
      mem = [];
    }
  }
  mem.push({ ...p, id: Date.now() });
}

export async function listPhotos(): Promise<Photo[]> {
  if (mem) return [...mem].reverse();
  try {
    const all = await tx<Photo[]>("readonly", (s) => s.getAll() as IDBRequest<Photo[]>);
    return all.sort((a, b) => b.takenAt - a.takenAt);
  } catch {
    mem = [];
    return [];
  }
}

export async function deletePhoto(id: number): Promise<void> {
  if (mem) {
    mem = mem.filter((p) => p.id !== id);
    return;
  }
  await tx("readwrite", (s) => s.delete(id));
}
