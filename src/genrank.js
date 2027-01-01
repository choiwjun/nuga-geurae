// GenRank 공개 API v2 읽기. 키는 서버에만 있고 화면이나 기록에 남기지 않는다.
// 순서: 새 저장값 → API(ETag로 다시 확인) → API가 안 되거나 느리면 지난 저장값.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRESH_MS = 6 * 3600e3;
const PAST_FRESH_MS = 30 * 24 * 3600e3; // 지난 주에 잰 답은 바뀌지 않는다
const SUNDAY_PER_MINUTE = 9; // GenRank는 새로 재는 일요일(한국 시간)에 분당 10번만 받는다
const TIMEOUT_MS = 12e3;
const PATIENCE_MS = 4e3; // 지난 값이 있으면 이만큼만 기다리고 그 값을 먼저 보여 준다
const QUICK_MS = 300; // 들고 있는 것이 이번 주 답이면 이만큼만 기다린다. 답은 한 주에 한 번 바뀌므로 새로 받는 일은 화면을 보낸 뒤에 마저 한다
const MAX_ENTRIES = 300;

/** 새 답이 늦거나, 오지 않거나, 비었을 때 화면에 하는 말. 화면마다 여기서 가져다 쓴다.
 *  어느 때나 리콜 대상인지는 확인할 수 있다. 공지와 라벨 번호만 견주므로 GenRank를 기다리지 않는다. */
export const SAYS = {
  // 늦거나 멈췄다: 마지막으로 받은 답을 그날과 함께 보여 준다
  saved: (date) => ['지금 GenRank에서 답이 오지 않아 ', date, '에 저장해 둔 값을 보여 줘요.'],
  // 받아 둔 답도 없다: 답만 보여 주는 화면(503)과, 다른 것도 보여 주는 화면
  none: ['지금은 AI 답을 불러오지 못했어요', '잠시 뒤 다시 열어 주세요. 리콜 대상 확인은 지금도 돼요.'],
  noneBut: (still) => `지금은 AI 답을 불러오지 못했어요. ${still}`,
  noSearch: '지금 GenRank에 연결이 안 돼 AI 질문은 찾지 못했어요. 잠시 뒤 다시 해 보세요.',
  // 일부만 왔다: 빠진 만큼 적고, 받은 것만 센다
  missing: (n) => `질문 ${n}개는 불러오지 못해 빠졌어요.`,
  missingWeeks: (n) => `지난 주 답 ${n}개는 지금 불러오지 못해 빠졌어요. 잠시 뒤 다시 열면 보일 수 있어요.`,
  counted: (only) => `지난 주 답 일부를 지금 불러오지 못해, ${only} 셌어요.`,
  // 답은 왔는데 비었거나, 찾는 것이 없다
  unanswered: '이번 주에는 답을 받지 못했어요.',
  nobody: '이번 주에 본 질문에서는 이 이름을 말한 AI를 찾지 못했어요',
  noPair: '이번 주에는 공지와 짝이 맞는 모델을 찾지 못했어요.',
  noNotice: (kinds) => `답에 나온 모델과 짝이 맞는 공지를 찾지 못했어요. ${kinds} 공지만 견줬고, 못 찾았다고 안전하다는 뜻은 아니에요.`,
  gone: ['GenRank에 없는 질문이에요', '질문이 바뀌었을 수 있어요. 물건 이름으로 다시 찾아보세요.'],
};

export class GenRankError extends Error {
  constructor(code, status, retryAfter) {
    super(code);
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** 200이어도 답의 꼴이 아니면(빈 글, 점검 화면) 저장해 둔 값을 덮지 않게 거른다 */
function usable(url, body) {
  const end = new URL(url).pathname.split('/').at(-1);
  if (end === 'results') return Array.isArray(body?.responses) && Boolean(body.week_start && body.question?.slug);
  return Array.isArray(body?.[end]);
}

export function createClient({
  key = process.env.GENRANK_API_KEY,
  base = process.env.GENRANK_BASE_URL || 'https://www.genrank.com/api/v2',
  dir = process.env.SNAPSHOT_DIR || fileURLToPath(new URL('../.snapshot', import.meta.url)),
  perMinute = 20,
  patience = PATIENCE_MS,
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
    const entry = await readFile(fileOf(url), 'utf8').then(JSON.parse).catch(() => null);
    // 파일을 읽는 사이에 다른 요청이 새 답을 받아 왔으면 그것을 쓴다
    if (entry && !memory.has(url)) memory.set(url, entry);
    return memory.get(url) ?? null;
  }

  function keep(url, entry) {
    memory.delete(url);
    memory.set(url, entry);
    if (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value);
  }

  const kst = (t) => new Date(t + 9 * 3600e3);
  const isSunday = (t) => kst(t).getUTCDay() === 0;
  /** GenRank는 일요일(한국 시간)마다 새로 재고, 그 일요일의 날짜가 그 주의 이름이다 */
  const weekOf = (t) => { const d = kst(t); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); };

  /** spare: 없어도 화면이 되는 요청. 꼭 필요한 요청의 몫을 남기려고 한도의 절반까지만 쓴다. */
  async function request(url, old, spare) {
    if (!key) throw new GenRankError('NO_KEY', 503);
    const t = now();
    if (t < pausedUntil) throw new GenRankError('RATE_LIMITED', 429, Math.ceil((pausedUntil - t) / 1000));
    calls = calls.filter((c) => t - c < 60e3);
    const limit = isSunday(t) ? Math.min(perMinute, SUNDAY_PER_MINUTE) : perMinute;
    if (calls.length >= (spare ? Math.floor(limit / 2) : limit)) throw new GenRankError('RATE_LIMITED', 429, 60);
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
      // 그 주에 재지 않은 질문이라는 답도 기억해 다시 묻지 않는다
      if (body.code === 'WEEK_NOT_MEASURED') return { at: now(), etag: null, body: null };
      throw new GenRankError(body.code || `HTTP_${res.status}`, res.status, retry);
    }
    const body = await res.json().catch(() => null);
    if (!usable(url, body)) throw new GenRankError('BAD_ANSWER', 502);
    return { at: now(), etag: res.headers.get('etag'), body };
  }

  const urlOf = (pathname, params) => `${base}${pathname}?${new URLSearchParams({ language: 'ko', ...params })}`;
  const resultsPath = (slug) => `/questions/${encodeURIComponent(slug)}/results`;

  /** → { data, savedAt, fallback, stale }
   *  fallback: API가 안 되거나 새 주 답이 늦어 지난 값을 쓴 것. 화면에 적는다.
   *  stale: 이번 주 답을 이미 들고 있어 먼저 보여 준 것. 새로 받은 답은 다음 화면부터 쓴다. */
  async function get(pathname, params = {}, { fresh = FRESH_MS, spare = false, wait = patience } = {}) {
    const url = urlOf(pathname, params);
    const old = await saved(url);
    if (old && now() - old.at < fresh) return { data: old.body, savedAt: old.at, fallback: false };
    const current = old?.body?.week_start >= weekOf(now());
    if (!flying.has(url)) flying.set(url, request(url, old, spare).then((entry) => { keep(url, entry); return entry; }).finally(() => flying.delete(url)));
    let timer;
    const slow = old && new Promise((_, no) => { timer = setTimeout(() => no(new GenRankError('SLOW', 503)), current ? Math.min(wait, QUICK_MS) : wait); });
    try {
      const entry = await (old ? Promise.race([flying.get(url), slow]) : flying.get(url));
      return { data: entry.body, savedAt: entry.at, fallback: false };
    } catch (err) {
      if (!old || err.status === 404) throw err;
      const stale = current && (err.code === 'SLOW' || err.status === 429);
      return { data: old.body, savedAt: old.at, fallback: !stale, stale };
    } finally { clearTimeout(timer); }
  }

  return {
    /** wait: 저장해 둔 답이 있을 때 새 답을 기다리는 시간(ms) */
    async results(slug, wait) {
      const got = await get(resultsPath(slug), {}, { wait });
      // 다음 주가 되면 이 답이 '지난주 답'이 되므로 그 주소로도 기억해 둔다
      const url = urlOf(resultsPath(slug), { week: got.data.week_start });
      if (!memory.has(url)) keep(url, { at: got.savedAt, etag: null, body: got.data });
      return got;
    },
    /** 지난 주의 답. 그 주에 재지 않았으면 data가 null이다. */
    pastResults: (slug, week) => get(resultsPath(slug), { week }, { fresh: PAST_FRESH_MS, spare: true }),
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
