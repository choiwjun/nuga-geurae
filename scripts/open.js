// 자료를 확인하는 두 프로그램이 함께 쓰는 '글 열기'. robots.txt를 먼저 읽고, 막은 주소는 열지 않는다.
import { setTimeout as sleep } from 'node:timers/promises';
import { allowed } from '../src/robots.js';

export const AGENT = 'recall-source-check';
const once = (url, ms) => fetch(url, { headers: { 'User-Agent': `Mozilla/5.0 (compatible; ${AGENT})`, 'Accept-Language': 'ko' }, signal: AbortSignal.timeout(ms) });
// 연결이 끊기면 3초 쉬고 한 번만 더 연다. 글이 바뀐 것과 잠깐 끊긴 것을 헷갈리지 않으려는 것
export const get = (url, ms = 20e3) => once(url, ms).catch(() => sleep(3e3).then(() => once(url, ms)));

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
/** 화면에 보이는 글. 줄은 남긴다. */
export const visible = (html) => html
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<\/(?:p|div|li|h\d|td|section|figcaption)>|<br[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(Number(e[1].toLowerCase() === 'x' ? `0${e.slice(1)}` : e.slice(1))) : entities[e] ?? all))
  .normalize('NFKC');
export const flat = (html) => visible(html).replace(/\s+/g, '');

const robots = new Map();
// robots.txt를 못 읽으면 그 사이트를 통째로 못 보므로 조금 더 쉬었다가 다시 묻는다
export const robotsFor = (origin) => {
  if (!robots.has(origin)) {
    robots.set(origin, get(`${origin}/robots.txt`).catch(() => sleep(15e3).then(() => get(`${origin}/robots.txt`))).then(async (r) => (r.ok ? r.text() : r.status < 500 ? '' : null)).catch(() => null));
  }
  return robots.get(origin);
};

// 네이버 블로그의 PC 주소는 틀만 주므로 본문이 있는 모바일 주소를 읽는다
export function readable(address) {
  const url = new URL(address);
  if (url.hostname !== 'blog.naver.com') return url;
  const id = url.searchParams.get('blogId');
  return new URL(id ? `/${id}/${url.searchParams.get('logNo')}` : url.pathname, 'https://m.blog.naver.com');
}

/** 유튜브는 설명란과 '유료 광고 포함' 표시가 화면 자료 안에 들어 있어 꺼내서 제목 뒤에 붙인다. */
function withVideoNotes(html) {
  const text = html.match(/"shortDescription":("(?:[^"\\]|\\.)*")/)?.[1] ?? html.match(/"attributedDescription":\{"content":("(?:[^"\\]|\\.)*")/)?.[1];
  const paid = html.match(/"paidContentOverlayRenderer":\{"text":\{"(?:simpleText":|runs":\[\{"text":)("(?:[^"\\]|\\.)*")/)?.[1];
  const title = html.match(/<title>[^<]*<\/title>/)?.[0];
  return text === undefined ? null : [title, ...[text, paid].filter(Boolean).map((t) => JSON.parse(t).replaceAll('<', '&lt;').replaceAll('\n', '<br>'))].join('<br>');
}

const WRITTEN = [/article:published_time"[^>]*content="([^"]+)"/i, /content="([^"]+)"[^>]*article:published_time"/i, /"datePublished"\s*:\s*"([^"]+)"/i, /\baddDate="(\d{12,})"/, /"uploadDate"\s*:\s*"([^"]+)"/i, /"publishDate"\s*:\s*(?:\{"simpleText":)?"([^"]+)"/i, /class="(?:blog_date|se_publishDate)[^>]*>\s*(?:<[^>]+>\s*)*([^<]+)</i, /<time[^>]*datetime="([^"]+)"/i];
const CHANGED = [/article:modified_time"[^>]*content="([^"]+)"/i, /content="([^"]+)"[^>]*article:modified_time"/i, /"dateModified"\s*:\s*"([^"]+)"/i];
/** 글에 적힌 날짜를 한국 날짜로. 없거나 읽지 못하면 빈칸 */
function dateIn(html, patterns) {
  const text = patterns.map((p) => html.match(p)?.[1].trim()).find(Boolean) ?? '';
  const time = /^\d{12,}$/.test(text) ? Number(text) : Date.parse(text);
  if (Number.isFinite(time)) return new Date(time + 9 * 3600e3).toISOString().slice(0, 10);
  const [, y, m, d] = text.match(/(20\d\d)\D+(\d{1,2})\D+(\d{1,2})/) ?? [];
  return y ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : '';
}

/** { html, written, changed } 또는 열지 못한 까닭 { why } */
export async function open(address) {
  const url = readable(address);
  if (/(^|\.)genrank\.com$/.test(url.hostname)) return { why: 'GenRank 화면은 열지 않고 API만 씀' };
  const rules = await robotsFor(url.origin);
  if (rules === null) return { why: 'robots.txt 못 읽음' };
  if (!allowed(rules, AGENT, url.pathname + url.search)) return { why: 'robots.txt가 막음' };
  try {
    const res = await get(url);
    if (!res.ok) return { why: `열리지 않음 ${res.status}` };
    const html = await res.text();
    const dates = { written: dateIn(html, WRITTEN), changed: dateIn(html, CHANGED) };
    if (!/(^|\.)youtube\.com$/.test(url.hostname)) return flat(html).length < 100 ? { why: '본문을 받지 못함' } : { html, ...dates }; // 스크립트로만 글을 그리는 곳
    const notes = withVideoNotes(html);
    return notes === null ? { why: '설명란을 받지 못함' } : { html: notes, ...dates };
  } catch (e) { return { why: `열리지 않음 ${e.name}` }; }
}
