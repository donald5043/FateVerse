import { deflateRawSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyImport,
  decodePayload,
  importFromGithubPages,
  IMPORT_MARKER_KEY,
  type ImportPayload,
  type KeyValueStore,
} from '../src/utils/github-pages-import';

vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined }));

function memoryStore(initial: Record<string, unknown> = {}): KeyValueStore & { map: Map<string, unknown> } {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get: async (key) => map.get(key),
    set: async (key, value) => { map.set(key, value); },
  };
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 跟 pages-redirect/index.html 同一種包法。 */
function encode(payload: unknown, compress = true): string {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  return compress ? 'd' + toBase64Url(deflateRawSync(json)) : 'j' + toBase64Url(json);
}

const capsule = (id: string, createdAt: string) => ({ id, title: id, message: '', createdAt, openAt: createdAt });

describe('舊 GitHub Pages 資料搬移：解碼', () => {
  it('解得開壓縮與未壓縮兩種格式，中文不會壞', async () => {
    const payload = { v: 1, route: '#/profile', data: { 'fateverse:preferences': { theme: 'dark', note: '命盤' } } };
    expect(await decodePayload(encode(payload))).toEqual(payload);
    expect(await decodePayload(encode(payload, false))).toEqual(payload);
  });

  it('格式不對就回 undefined，不丟例外', async () => {
    expect(await decodePayload('xabc')).toBeUndefined();
    expect(await decodePayload('d!!!')).toBeUndefined();
    expect(await decodePayload(encode({ v: 2, data: {} }))).toBeUndefined();
  });

  it('route 不是 # 開頭就當成沒有', async () => {
    const decoded = await decodePayload(encode({ v: 1, route: 'https://example.com', data: {} }));
    expect(decoded?.route).toBe('');
  });
});

describe('舊 GitHub Pages 資料搬移：合併', () => {
  it('這邊沒有的資料整筆補上，並留下已搬過的記號', async () => {
    const store = memoryStore();
    const payload: ImportPayload = {
      v: 1,
      route: '',
      data: {
        'fateverse:time-capsules': [capsule('a', '2026-01-01')],
        'fateverse:preferences': { retainAnalysis: true, ocrLanguage: 'chi_tra', theme: 'dark' },
        'not-ours': 'x',
      },
    };
    const written = await applyImport(payload, store);
    expect(written.sort()).toEqual(['fateverse:preferences', 'fateverse:time-capsules']);
    expect(store.map.has('not-ours')).toBe(false);
    expect(store.map.get(IMPORT_MARKER_KEY)).toBeTruthy();
  });

  it('兩邊都有時間膠囊時依 id 合併、新到舊排序，這邊的版本優先', async () => {
    const store = memoryStore({
      'fateverse:time-capsules': [{ ...capsule('a', '2026-01-01'), title: '這邊的' }, capsule('c', '2026-03-01')],
    });
    await applyImport({
      v: 1,
      route: '',
      data: { 'fateverse:time-capsules': [{ ...capsule('a', '2026-01-01'), title: '舊的' }, capsule('b', '2026-02-01')] },
    }, store);
    const merged = store.map.get('fateverse:time-capsules') as Array<{ id: string; title: string }>;
    expect(merged.map((item) => item.id)).toEqual(['c', 'b', 'a']);
    expect(merged.find((item) => item.id === 'a')?.title).toBe('這邊的');
  });

  it('今日回饋依日期合併，任一邊同意過就保持同意', async () => {
    const store = memoryStore({
      'fateverse:daily-feedback': { consented: false, records: [{ date: '2026-12-10', verdict: 'off' }] },
    });
    await applyImport({
      v: 1,
      route: '',
      data: {
        'fateverse:daily-feedback': {
          consented: true,
          records: [{ date: '2026-12-10', verdict: 'accurate' }, { date: '2026-12-09', verdict: 'neutral' }],
        },
      },
    }, store);
    expect(store.map.get('fateverse:daily-feedback')).toEqual({
      consented: true,
      records: [{ date: '2026-12-10', verdict: 'off' }, { date: '2026-12-09', verdict: 'neutral' }],
    });
  });

  it('回顧日誌依年份合併', async () => {
    const store = memoryStore({ 'fateverse:life-timeline': { consented: true, notes: [{ year: 2024, text: '新' }] } });
    await applyImport({
      v: 1,
      route: '',
      data: { 'fateverse:life-timeline': { consented: true, notes: [{ year: 2024, text: '舊' }, { year: 2020, text: '搬家' }] } },
    }, store);
    expect(store.map.get('fateverse:life-timeline')).toEqual({
      consented: true,
      notes: [{ year: 2024, text: '新' }, { year: 2020, text: '搬家' }],
    });
  });

  it('偏好這邊已經有就不覆蓋', async () => {
    const mine = { retainAnalysis: false, ocrLanguage: 'chi_tra', theme: 'system' };
    const store = memoryStore({ 'fateverse:preferences': mine });
    await applyImport({ v: 1, route: '', data: { 'fateverse:preferences': { theme: 'dark' } } }, store);
    expect(store.map.get('fateverse:preferences')).toEqual(mine);
  });

  it('搬過一次之後不再寫入，已刪掉的東西不會被舊資料救回來', async () => {
    const store = memoryStore({ [IMPORT_MARKER_KEY]: '2026-12-14T00:00:00Z' });
    const written = await applyImport({ v: 1, route: '', data: { 'fateverse:time-capsules': [capsule('a', '2026-01-01')] } }, store);
    expect(written).toEqual([]);
    expect(store.map.has('fateverse:time-capsules')).toBe(false);
  });
});

describe('舊 GitHub Pages 資料搬移：網址', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', {});
    window.history.replaceState(null, '', '/');
  });

  it('讀完就把資料從網址拿掉，換回原本的路由', async () => {
    const store = memoryStore();
    const encoded = encode({ v: 1, route: '#/profile', data: { 'fateverse:time-capsules': [capsule('a', '2026-01-01')] } });
    window.history.replaceState(null, '', `/#ghp-import=${encoded}`);
    await importFromGithubPages(store);
    expect(window.location.hash).toBe('#/profile');
    expect(window.location.href).not.toContain('ghp-import');
    expect(store.map.get('fateverse:time-capsules')).toHaveLength(1);
  });

  it('資料壞掉也會把網址清乾淨', async () => {
    window.history.replaceState(null, '', '/#ghp-import=dbroken');
    await importFromGithubPages(memoryStore());
    expect(window.location.hash).toBe('');
  });

  it('一般開站不做任何事', async () => {
    const store = memoryStore();
    window.history.replaceState(null, '', '/#/daily');
    await importFromGithubPages(store);
    expect(window.location.hash).toBe('#/daily');
    expect(store.map.size).toBe(0);
  });
});
