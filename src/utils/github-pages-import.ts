import { get, set } from 'idb-keyval';

/**
 * 從舊的 GitHub Pages 網址搬資料過來。
 *
 * 瀏覽器依網址分開保存資料：使用者在 donald5043.github.io/FateVerse/ 存的
 * 命盤、時間膠囊、回饋，Cloudflare 這邊讀不到。舊網址的轉址頁
 * （pages-redirect/index.html）會把那邊 IndexedDB 裡 `fateverse:` 開頭的資料
 * 打包，放在網址 # 後面帶過來：
 *
 *   https://fateverse.donald5043.workers.dev/#ghp-import=<payload>
 *
 * 放在 # 後面是因為這一段不會送到伺服器。這裡一讀到就馬上把它從網址列與
 * 瀏覽紀錄裡拿掉，換回原本要去的 #/路由，再交給 HashRouter。
 *
 * 合併原則：這邊已經有的資料優先，舊資料只補上這邊沒有的。只搬一次，
 * 搬過之後再從舊網址過來也不會重複寫入，避免已刪掉的東西被舊資料救回來。
 */

export const IMPORT_HASH_PREFIX = '#ghp-import=';
export const IMPORT_MARKER_KEY = 'fateverse:imported-from-github-pages';

/** 這幾個 key 才搬，其他一律不碰。 */
export const IMPORTABLE_KEYS = [
  'fateverse:preferences',
  'fateverse:last-analysis',
  'fateverse:decision-rituals',
  'fateverse:time-capsules',
  'fateverse:daily-feedback',
  'fateverse:life-timeline',
] as const;

const LIMITS: Record<string, number> = {
  'fateverse:decision-rituals': 30,
  'fateverse:time-capsules': 60,
  'fateverse:daily-feedback': 400,
};

export interface ImportPayload {
  v: 1;
  /** 原本要去的 # 路由，例如 `#/profile`；沒有就是空字串。 */
  route: string;
  data: Record<string, unknown>;
}

export interface KeyValueStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

const idbStore: KeyValueStore = {
  get: (key) => get(key),
  set: (key, value) => set(key, value),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function base64UrlToBytes(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const stream = source.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * 解開轉址頁送來的資料。格式：第一個字元 `d` 表示 deflate-raw 壓縮，`j` 表示
 * 沒壓縮的 JSON，後面接 base64url。解不開就回 undefined，不丟例外。
 */
export async function decodePayload(encoded: string): Promise<ImportPayload | undefined> {
  try {
    const kind = encoded.charAt(0);
    let bytes = base64UrlToBytes(decodeURIComponent(encoded.slice(1)));
    if (kind === 'd') bytes = await inflate(bytes);
    else if (kind !== 'j') return undefined;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!isRecord(parsed) || parsed.v !== 1 || !isRecord(parsed.data)) return undefined;
    const route = typeof parsed.route === 'string' && parsed.route.startsWith('#') ? parsed.route : '';
    return { v: 1, route, data: parsed.data };
  } catch {
    return undefined;
  }
}

/** 以 idKey 為準合併兩個陣列，這邊已有的那筆優先。 */
function mergeById<T>(current: T[], incoming: T[], idKey: string): T[] {
  const seen = new Set(current.map((item) => (isRecord(item) ? item[idKey] : item)));
  const extra = incoming.filter((item) => {
    const id = isRecord(item) ? item[idKey] : item;
    return id !== undefined && !seen.has(id);
  });
  return [...current, ...extra];
}

function byStringDesc(field: string) {
  return (left: unknown, right: unknown) =>
    String(isRecord(right) ? right[field] ?? '' : '').localeCompare(String(isRecord(left) ? left[field] ?? '' : ''));
}

/** 這邊已經有值時，怎麼把舊資料併進來。回傳 undefined 表示維持這邊的值。 */
export function mergeValue(key: string, current: unknown, incoming: unknown): unknown {
  if (current === undefined || current === null) return incoming;

  switch (key) {
    case 'fateverse:decision-rituals':
    case 'fateverse:time-capsules': {
      if (!Array.isArray(current) || !Array.isArray(incoming)) return undefined;
      const merged = mergeById(current, incoming, 'id').sort(byStringDesc('createdAt'));
      return merged.slice(0, LIMITS[key]);
    }
    case 'fateverse:daily-feedback': {
      if (!isRecord(current) || !isRecord(incoming)) return undefined;
      const records = mergeById(
        Array.isArray(current.records) ? current.records : [],
        Array.isArray(incoming.records) ? incoming.records : [],
        'date',
      ).sort(byStringDesc('date')).slice(0, LIMITS[key]);
      return { consented: current.consented === true || incoming.consented === true, records };
    }
    case 'fateverse:life-timeline': {
      if (!isRecord(current) || !isRecord(incoming)) return undefined;
      const notes = mergeById(
        Array.isArray(current.notes) ? current.notes : [],
        Array.isArray(incoming.notes) ? incoming.notes : [],
        'year',
      ).sort((left, right) => Number(isRecord(right) ? right.year : 0) - Number(isRecord(left) ? left.year : 0));
      return { consented: current.consented === true || incoming.consented === true, notes };
    }
    default:
      // 偏好與上次分析：這邊已經有就用這邊的。
      return undefined;
  }
}

/** 把舊資料寫進這邊。回傳實際寫入的 key。已經搬過就什麼都不做。 */
export async function applyImport(payload: ImportPayload, store: KeyValueStore = idbStore): Promise<string[]> {
  if (await store.get(IMPORT_MARKER_KEY)) return [];
  const written: string[] = [];
  for (const key of IMPORTABLE_KEYS) {
    if (!(key in payload.data)) continue;
    const incoming = payload.data[key];
    if (incoming === undefined || incoming === null) continue;
    const next = mergeValue(key, await store.get(key), incoming);
    if (next === undefined) continue;
    await store.set(key, next);
    written.push(key);
  }
  await store.set(IMPORT_MARKER_KEY, new Date().toISOString());
  return written;
}

/**
 * 啟動前呼叫。網址帶著舊網址的資料時，先把它從網址拿掉、寫進這邊，
 * 再把網址換回原本的路由。任何一步失敗都照常開站，不擋使用者。
 */
export async function importFromGithubPages(store: KeyValueStore = idbStore): Promise<void> {
  const { hash, pathname, search } = window.location;
  if (!hash.startsWith(IMPORT_HASH_PREFIX)) return;

  // 先把資料從網址列與瀏覽紀錄拿掉，再慢慢解。
  window.history.replaceState(window.history.state, '', pathname + search);

  const payload = await decodePayload(hash.slice(IMPORT_HASH_PREFIX.length));
  if (payload?.route) window.history.replaceState(window.history.state, '', pathname + search + payload.route);
  if (!payload || typeof indexedDB === 'undefined') return;

  try {
    await applyImport(payload, store);
  } catch {
    // 寫不進去（例如隱私模式）：網站照常開，舊資料還留在舊網址。
  }
}
