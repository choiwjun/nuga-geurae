// data/ 의 자료를 원문과 다시 견준다. 사이트마다 robots.txt를 먼저 읽고, 막은 주소는 열지 않는다.
// 결과만 찍는다. 받은 글은 저장하지 않고, 자료 파일도 고치지 않는다.
//   npm run check:data              전부
//   npm run check:data -- recalls   공지 내용만 (unit-rules: 일부만 대상인 공지의 문장만, disclosures: 수수료 안내만, page-recalls: 리콜을 적은 글만, dates: 공표일만, contacts: 문의처만. 전부는 몇 분 걸림)
import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/csv.js';
import { allowed } from '../src/robots.js';
import { AGENT, flat, get, open, readable, robotsFor } from './open.js';

const read = (name) => parseCsv(readFileSync(new URL(`../data/${name}.csv`, import.meta.url), 'utf8'));

// 전화번호는 옮기지 않고 '(전화는 공지 참고)'로 바꿔 두었으므로 그 앞뒤만 견준다
const has = (page, value) => value.split('(전화는 공지 참고)').every((part) => page.includes(flat(part)));

const checks = {
  // 공지 원문에 모델, 인증번호, 업체, 내용이 그대로 있는지 (공표일은 목록에만 있어 announcedOn에서 본다)
  recalls: (r, page) => [...['model', 'brand', 'company', 'defect', 'todo'].filter((k) => r[k] && !has(page, r[k])), ...r.cert.split(' ').filter((c) => !page.includes(c))],
  // 같은 모델 가운데 일부만 대상이라고 적은 문장이 공지에 그대로 있는지
  'unit-rules': (r, page) => (page.includes(flat(r.quote)) ? [] : ['적어 둔 문장이 안 보임']),
  // '안내 있음'이면 적어 둔 문장이 아직 글에 있는지. '못 찾음'이면 흔한 안내 문장이 새로 보이는지
  disclosures: (r, page) => (r.disclosure === 'yes'
    ? (page.includes(flat(r.quote)) ? [] : ['적어 둔 문장이 안 보임'])
    : (/수수료를(제공|지급)?받|원고료를|제품을(제공|협찬)받|earn(a|an)?(affiliate)?commission/i.test(page) ? ['안내 문장이 보임'] : [])),
  // 리콜을 적었다고 센 글에 그 문장이 아직 있는지
  'page-recalls': (r, page) => (page.includes(flat(r.note)) ? [] : ['적어 둔 문장이 안 보임']),
};

async function checkRow(name, row) {
  const { html, why } = await open(row.url);
  if (row.disclosure === 'closed') return why ? ['여전히 못 엶', row, why] : ['이제 열림', row];
  if (why) return [why, row];
  const diff = checks[name](row, flat(html));
  return diff.length ? ['다름', row, diff.join(', ')] : ['맞음', row];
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
  const rows = read(name).filter((r) => name !== 'page-recalls' || r.recalls);
  const bySite = Map.groupBy(rows, (r) => readable(r.url).origin);
  const results = (await Promise.all([...bySite.values()].flatMap((own) => {
    const queue = own.values();
    return [0, 1].map(async () => { const out = []; for (const row of queue) out.push(await checkRow(name, row)); return out; });
  }))).flat();
  const count = Object.entries(Object.groupBy(results, ([s]) => s)).map(([s, l]) => `${s} ${l.length}`).join(', ');
  console.log(`${name}.csv ${results.length}줄, 사이트 ${bySite.size}곳: ${count}`);
  for (const [s, row, why] of results) if (s !== '맞음') console.log(`  ${s}${why ? ` (${why})` : ''}: ${row.no ?? row.disclosure ?? row.recalls} ${row.url}`);
}
