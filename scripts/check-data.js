// data/ 의 두 자료를 원문과 다시 견준다. 사이트마다 robots.txt를 먼저 읽고, 막은 주소는 열지 않는다.
// 결과만 찍는다. 받은 글은 저장하지 않고, 자료 파일도 고치지 않는다.
//   npm run check:data              전부
//   npm run check:data -- recalls   공지 내용만 (disclosures: 인용한 글만, dates: 공표일만, contacts: 문의처만. 전부는 몇 분 걸림)
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseCsv } from '../src/csv.js';
import { allowed } from '../src/robots.js';

const AGENT = 'nuga-geurae-check';
const read = (name) => parseCsv(readFileSync(new URL(`../data/${name}.csv`, import.meta.url), 'utf8'));
const once = (url, ms) => fetch(url, { headers: { 'User-Agent': `Mozilla/5.0 (compatible; ${AGENT})` }, signal: AbortSignal.timeout(ms) });
// 연결이 끊기면 3초 쉬고 한 번만 더 연다. 글이 바뀐 것과 잠깐 끊긴 것을 헷갈리지 않으려는 것
const get = (url, ms = 20e3) => once(url, ms).catch(() => sleep(3e3).then(() => once(url, ms)));

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
const flat = (html) => html
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '')
  .replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(Number(e[1].toLowerCase() === 'x' ? `0${e.slice(1)}` : e.slice(1))) : entities[e] ?? all))
  .normalize('NFKC').replace(/\s+/g, '');

// 전화번호는 옮기지 않고 '(전화는 공지 참고)'로 바꿔 두었으므로 그 앞뒤만 견준다
const has = (page, value) => value.split('(전화는 공지 참고)').every((part) => page.includes(flat(part)));

const checks = {
  // 공지 원문에 모델, 업체, 내용이 그대로 있는지 (공표일은 목록에만 있어 announcedOn에서 본다)
  recalls: (r, page) => ['model', 'brand', 'company', 'defect', 'todo'].filter((k) => r[k] && !has(page, r[k])),
  // '안내 있음'이면 적어 둔 문장이 아직 글에 있는지. '못 찾음'이면 흔한 안내 문장이 새로 보이는지
  disclosures: (r, page) => (r.disclosure === 'yes'
    ? (page.includes(flat(r.quote)) ? [] : ['적어 둔 문장이 안 보임'])
    : (/수수료를(제공|지급)?받|원고료를|제품을(제공|협찬)받|earn(a|an)?(affiliate)?commission/i.test(page) ? ['안내 문장이 보임'] : [])),
};

const robots = new Map();
const robotsFor = (origin) => {
  if (!robots.has(origin)) {
    robots.set(origin, get(`${origin}/robots.txt`).then(async (r) => (r.ok ? r.text() : r.status < 500 ? '' : null)).catch(() => null));
  }
  return robots.get(origin);
};

// 네이버 블로그의 PC 주소는 틀만 주므로 본문이 있는 모바일 주소를 읽는다
function readable(address) {
  const url = new URL(address);
  if (url.hostname !== 'blog.naver.com') return url;
  const id = url.searchParams.get('blogId');
  return new URL(id ? `/${id}/${url.searchParams.get('logNo')}` : url.pathname, 'https://m.blog.naver.com');
}

async function checkRow(name, row) {
  const url = readable(row.url);
  const rules = await robotsFor(url.origin);
  if (rules === null) return ['robots.txt 못 읽음', row];
  if (!allowed(rules, AGENT, url.pathname + url.search)) return ['robots.txt가 막음', row];
  try {
    const res = await get(url);
    if (!res.ok) return [`열리지 않음 ${res.status}`, row];
    const diff = checks[name](row, flat(await res.text()));
    return diff.length ? ['다름', row, diff.join(', ')] : ['맞음', row];
  } catch (e) { return ['열리지 않음', row, e.name]; }
}

// 공지 목록을 공표일로 찾아 그날 나온 공지 번호를 모은다
async function announcedOn(date) {
  const list = 'https://www.safetykorea.kr/recall/recallBoard';
  const day = date.replaceAll('-', '');
  const found = new Set();
  for (let page = 0, pages = 1; page < pages; page++) {
    const body = new URLSearchParams({ selectedOption: '6', startDate: day, endDate: day, pageNo: String(page) });
    const html = await (await fetch(list, { method: 'POST', body, headers: { 'User-Agent': `Mozilla/5.0 (compatible; ${AGENT})` }, signal: AbortSignal.timeout(20e3) })).text();
    pages = Number(html.match(/pageTotal = (\d+)/)?.[1] ?? 1);
    for (const [, no] of html.matchAll(/name="recallUid" value="(\d+)"/g)) found.add(no);
  }
  return found;
}

async function checkDates(rows) {
  if (!allowed(await robotsFor('https://www.safetykorea.kr') ?? 'User-agent: *\nDisallow: /', AGENT, '/recall/recallBoard')) return console.log('recalls.csv 공표일: robots.txt가 막아 견주지 않음');
  const queue = Object.entries(Object.groupBy(rows, (r) => r.announced)).values();
  const wrong = [];
  await Promise.all([0, 1].map(async () => {
    for (const [date, list] of queue) {
      const found = await announcedOn(date);
      wrong.push(...list.filter((r) => !found.has(r.no)));
    }
  }));
  console.log(`recalls.csv 공표일: 맞음 ${rows.length - wrong.length}, 다름 ${wrong.length}`);
  for (const r of wrong) console.log(`  ${r.no} ${r.announced} ${r.url}`);
}

// 화면에 적은 문의처와 전화번호가 공지의 '리콜 문의' 칸과 같은지
async function checkContacts() {
  const { pairs } = await import('../src/recalls.js');
  const wrong = [];
  const list = pairs.filter((p) => p.contact);
  for (const { id, contact, notice } of list) {
    const url = new URL(notice.url);
    const page = allowed(await robotsFor(url.origin) ?? 'User-agent: *\nDisallow: /', AGENT, url.pathname + url.search) ? flat(await (await get(notice.url)).text()) : '';
    if (!page.includes(flat(`문의처${contact.who}연락처${contact.tel}`))) wrong.push(id);
  }
  console.log(`pairs.json 문의처: 맞음 ${list.length - wrong.length}, 다름 ${wrong.length}${wrong.length ? ` (${wrong.join(', ')})` : ''}`);
}

const only = process.argv[2];
if (!only || only === 'contacts') await checkContacts();
if (!only || only === 'dates') await checkDates(read('recalls'));
for (const name of Object.keys(checks).filter((k) => !only || k === only)) {
  // 한 사이트에는 한 번에 요청 두 개까지만 보낸다
  const bySite = Map.groupBy(read(name), (r) => readable(r.url).origin);
  const results = (await Promise.all([...bySite.values()].flatMap((rows) => {
    const queue = rows.values();
    return [0, 1].map(async () => { const out = []; for (const row of queue) out.push(await checkRow(name, row)); return out; });
  }))).flat();
  const count = Object.entries(Object.groupBy(results, ([s]) => s)).map(([s, l]) => `${s} ${l.length}`).join(', ');
  console.log(`${name}.csv ${results.length}줄, 사이트 ${bySite.size}곳: ${count}`);
  for (const [s, row, why] of results) if (s !== '맞음') console.log(`  ${s}${why ? ` (${why})` : ''}: ${row.no ?? row.disclosure} ${row.url}`);
}
