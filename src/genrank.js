// GenRank 공개 API v2 읽기. 키는 서버에만 있고 화면이나 기록에 남기지 않는다.
// 순서: 새 저장값 → API(ETag로 다시 확인) → API가 안 되면 지난 저장값.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const FRESH_MS = 6 * 3600e3;
const TIMEOUT_MS = 12e3;
const MAX_ENTRIES = 300;

export class GenRankError extends Error {
  constructor(code, status, retryAfter) {
    super(code);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export function createClient({
  key = process.env.GENRANK_API_KEY,
  base = process.env.GENRANK_BASE_URL || 'https://www.genrank.com/api/v2',
  dir = process.env.SNAPSHOT_DIR || path.join(process.cwd(), '.snapshot'),
  perMinute = 20,
  now = Date.now,
  fetch: doFetch = globalThis.fetch,
} = {}) {
  const memory = new Map();
  const flying = new Map();
  let calls = [];
  let pausedUntil = 0;

  const fileOf = (url) => path.join(dir, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.json`);

  async function saved(url) {
    if (memory.has(url)) return memory.get(url);
    try {
      const entry = JSON.parse(await readFile(fileOf(url), 'utf8'));
      memory.set(url, entry);
      return entry;
    } catch { return null; }
  }

  function keep(url, entry) {
    memory.delete(url);
    memory.set(url, entry);
    if (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value);
  }

  async function request(url, old) {
    if (!key) throw new GenRankError('NO_KEY', 503);
    const t = now();
    if (t < pausedUntil) throw new GenRankError('RATE_LIMITED', 429, Math.ceil((pausedUntil - t) / 1000));
    calls = calls.filter((c) => t - c < 60e3);
    if (calls.length >= perMinute) throw new GenRankError('RATE_LIMITED', 429, 60);
    calls.push(t);

    let res;
    try {
      res = await doFetch(url, {
        headers: { Authorization: `Bearer ${key}`, ...(old?.etag && { 'If-None-Match': old.etag }) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch { throw new GenRankError('NETWORK', 503); }

    if (res.status === 304 && old) return { ...old, at: now() };
    if (!res.ok) {
      const retry = Number(res.headers.get('retry-after')) || undefined;
      if (res.status === 429) pausedUntil = now() + (retry ?? 60) * 1000;
      const body = await res.json().catch(() => ({}));
      throw new GenRankError(body.code || `HTTP_${res.status}`, res.status, retry);
    }
    return { at: now(), etag: res.headers.get('etag'), body: await res.json() };
  }

  /** → { data, savedAt, fallback } fallback이 true면 API가 안 돼 지난 값을 쓴 것 */
  async function get(pathname, params = {}) {
    const url = `${base}${pathname}?${new URLSearchParams({ language: 'ko', ...params })}`;
    const old = await saved(url);
    if (old && now() - old.at < FRESH_MS) return { data: old.body, savedAt: old.at, fallback: false };
    if (!flying.has(url)) flying.set(url, request(url, old).finally(() => flying.delete(url)));
    try {
      const entry = await flying.get(url);
      keep(url, entry);
      return { data: entry.body, savedAt: entry.at, fallback: false };
    } catch (err) {
      if (old && err.status !== 404) return { data: old.body, savedAt: old.at, fallback: true };
      throw err;
    }
  }

  return {
    results: (slug) => get(`/questions/${encodeURIComponent(slug)}/results`),
    categories: (q) => get('/categories', { q }),
    questions: (category) => get(`/categories/${encodeURIComponent(category)}/questions`, { limit: '50' }),
    /** 지금 들고 있는 값을 파일로 남긴다. 빌드할 때만 쓴다. */
    async save() {
      await mkdir(dir, { recursive: true });
      for (const [url, entry] of memory) await writeFile(fileOf(url), JSON.stringify(entry));
      return memory.size;
    },
  };
}
