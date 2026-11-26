// A picture shown across the whole app (fork feature). The image is kept in IndexedDB
// (it can be several MB); opacity and blur are small and live in localStorage. The
// picture is a fixed layer above the UI that ignores the pointer, so every theme and
// surface keeps working and the image stays visible everywhere.

export const MIN_WALLPAPER_OPACITY = 5;
export const MAX_WALLPAPER_OPACITY = 60;
export const DEFAULT_WALLPAPER_OPACITY = 18;
export const MAX_WALLPAPER_BLUR = 20;
const MAX_WALLPAPER_BYTES = 20 * 1024 * 1024;

export interface WallpaperState {
  readonly url: string | null;
  readonly name: string | null;
  readonly opacity: number;
  readonly blur: number;
}

const DB_NAME = "app-wallpaper";
const STORE = "wallpaper";
const IMAGE_KEY = "image";
const PREFS_KEY = "app-wallpaper-prefs";
const LAYER_ID = "app-wallpaper-layer";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function readPrefs(): { opacity: number; blur: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<{
      opacity: number;
      blur: number;
    }>;
    return {
      opacity: clamp(
        Number(raw.opacity ?? DEFAULT_WALLPAPER_OPACITY),
        MIN_WALLPAPER_OPACITY,
        MAX_WALLPAPER_OPACITY,
      ),
      blur: clamp(Number(raw.blur ?? 0), 0, MAX_WALLPAPER_BLUR),
    };
  } catch {
    return { opacity: DEFAULT_WALLPAPER_OPACITY, blur: 0 };
  }
}

let state: WallpaperState = { url: null, name: null, ...readPrefs() };
const listeners = new Set<() => void>();

function emit(next: WallpaperState) {
  state = next;
  applyLayer();
  for (const listener of listeners) listener();
}

export function subscribeWallpaper(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getWallpaperSnapshot(): WallpaperState {
  return state;
}

function applyLayer() {
  if (typeof document === "undefined") return;
  let layer = document.getElementById(LAYER_ID);
  if (!state.url) {
    layer?.remove();
    return;
  }
  if (!layer) {
    layer = document.createElement("div");
    layer.id = LAYER_ID;
    layer.setAttribute("aria-hidden", "true");
    Object.assign(layer.style, {
      position: "fixed",
      inset: "0",
      pointerEvents: "none",
      zIndex: "2147483000",
      backgroundPosition: "center",
      backgroundSize: "cover",
      backgroundRepeat: "no-repeat",
    });
    document.body.append(layer);
  }
  layer.style.backgroundImage = `url("${state.url}")`;
  layer.style.opacity = String(state.opacity / 100);
  // Blur spills past the edges; scaling hides the soft border.
  layer.style.filter = state.blur > 0 ? `blur(${state.blur}px)` : "";
  layer.style.transform = state.blur > 0 ? "scale(1.05)" : "";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

function replaceUrl(blob: Blob | null): string | null {
  if (state.url) URL.revokeObjectURL(state.url);
  return blob ? URL.createObjectURL(blob) : null;
}

/** Loads the saved picture at startup. */
export async function startWallpaper(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const saved = await withStore<{ blob: Blob; name: string } | undefined>("readonly", (store) =>
      store.get(IMAGE_KEY),
    );
    if (saved?.blob) emit({ ...state, url: replaceUrl(saved.blob), name: saved.name });
  } catch {
    // A broken store only means no wallpaper.
  }
}

export async function setWallpaperImage(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) throw new Error("not-an-image");
  if (file.size > MAX_WALLPAPER_BYTES) throw new Error("too-large");
  await withStore("readwrite", (store) => store.put({ blob: file, name: file.name }, IMAGE_KEY));
  emit({ ...state, url: replaceUrl(file), name: file.name });
}

export async function clearWallpaper(): Promise<void> {
  await withStore("readwrite", (store) => store.delete(IMAGE_KEY));
  emit({ ...state, url: replaceUrl(null), name: null });
}

export function setWallpaperLook(look: { opacity?: number; blur?: number }): void {
  const opacity = clamp(
    look.opacity ?? state.opacity,
    MIN_WALLPAPER_OPACITY,
    MAX_WALLPAPER_OPACITY,
  );
  const blur = clamp(look.blur ?? state.blur, 0, MAX_WALLPAPER_BLUR);
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ opacity, blur }));
  } catch {
    // Keeps working for this session.
  }
  emit({ ...state, opacity, blur });
}
