import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parseCsv } from '../src/csv.js';
import { reachPicture } from '../src/preview.js';
import { pageOf, pages, pagesBehind, reach } from '../src/reach.js';
import { exact, pairs } from '../src/recalls.js';
import { sameUrlKey } from '../src/sources.js';
import { reachFigure, reachPage } from '../src/views-reach.js';

const pair = (id) => pairs.find((p) => p.id === id);
const plain = (page) => String(page).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');

test('근거 글 표: 읽은 글은 아는 모델만, 리콜을 적었다고 한 글은 그 문장까지, 못 연 글은 까닭을 적는다', () => {
  const rows = parseCsv(readFileSync(new URL('../data/page-recalls.csv', import.meta.url), 'utf8')), ids = new Set(pairs.map((p) => p.id));
  assert.equal(new Set(rows.map((r) => sameUrlKey(r.url))).size, rows.length, '같은 글을 두 번 적지 않는다');
  for (const r of rows) {
    const models = r.models.split(' ').filter(Boolean), recalls = r.recalls.split(' ').filter(Boolean);
    assert.ok(r.url.startsWith('http') && ['yes', 'no'].includes(r.opened), r.url);
    assert.ok(models.every((id) => ids.has(id)) && recalls.every((id) => models.includes(id)), r.url);
    assert.equal(Boolean(r.note), r.opened === 'no' || recalls.length > 0, r.url);
    assert.ok(r.opened === 'yes' || !models.length, r.url);
    for (const d of [r.written, r.changed].filter(Boolean)) assert.match(d, /^20\d\d-\d\d-\d\d$/, r.url);
    assert.match(r.checked_on, /^20\d\d-\d\d-\d\d$/, r.url);
  }
});

const TOLD = pages.find((p) => p.recalls.includes('joolz-aer2-adapter') && p.on > pair('joolz-aer2-adapter').notice.announced);
const NAMED = pages.find((p) => p.models.includes('stokke-yoyo3') && !p.recalls.length && p.on > pair('stokke-yoyo3').notice.announced);
const CLOSED = pages.find((p) => !p.opened);
const answer = (week, ai, cited, warned = false) => ({ slug: 'q', text: '질문', category: 'products-baby-strollers', week, ai, warned, label: false, cited: cited.map((url) => ({ url, domain: 'x' })) });

test('근거 글 세기: 공지 뒤에 그 모델을 적은 글만, 같은 글은 한 번만, 안 읽은 글과 못 연 글은 따로', () => {
  const answers = [
    answer('2026-12-20', 'Claude', [TOLD.url, NAMED.url, CLOSED.url]),
    answer('2026-12-20', 'Gemini', [`${TOLD.url}?utm_source=x`, 'https://new.example/1']),
  ];
  const got = pagesBehind(answers, [pair('joolz-aer2-adapter'), pair('stokke-yoyo3')]);
  assert.deepEqual([got.total, got.read, got.closed, got.unread, got.naming.length, got.told.length, got.early], [4, 2, 1, 1, 2, 1, 0]);
  assert.deepEqual(got.told[0].answers.map((a) => a.ai), ['Claude', 'Gemini']);
  assert.ok(got.told[0].recalled.some((p) => p.id === 'joolz-aer2-adapter'));
  // 답이 말하지 않은 모델의 이름이 글에 있어도 세지 않는다
  assert.equal(pagesBehind(answers, [pair('stokke-yoyo3')]).told.length, 0);
  // 공지가 글보다 늦으면, 그 글이 리콜을 안 적은 것은 당연하므로 뺀다
  const later = { ...pair('stokke-yoyo3'), notice: { ...pair('stokke-yoyo3').notice, announced: '2099-01-01' } };
  const early = pagesBehind([answers[0]], [later]);
  assert.deepEqual([early.naming.length, early.early], [0, 1]);
});

const ROWS = [
  { pair: pair('stokke-yoyo3'), answers: [answer('2026-12-27', 'Claude', [NAMED.url]), answer('2026-12-20', 'Claude', [TOLD.url]), answer('2026-12-20', 'Gemini', [], true)] },
  { pair: pair('joolz-aer2-adapter'), answers: [answer('2026-12-20', 'Claude', [TOLD.url])] }, // 위의 답이 모델 둘을 말한 것
  { pair: pair('daiichi-allie'), answers: [] },
];
const count = { total: 3, warned: 1, label: 0 };
const NONE = { total: 0, seller: 0, commission: 0, notOpened: 0, notChecked: 0 };
/** 모델 표의 한 줄에 드는 값 */
const row = (id, answers) => ({ pair: pair(id), answers, ais: [], questions: [], after: { weeks: 0, seen: 0 }, cited: NONE });
const GOT = { reach: reach(ROWS), said: count, every: count, now: [], before: [], series: [], cited: NONE, byKind: [], week: '2026-12-27', asked: [{ slug: 'q', text: '질문' }, { slug: 'power-bank', text: '보조배터리 질문' }] };

test('첫 화면의 그림: 칸의 수와 글로 적은 수가 같고, 빨간 칸은 리콜을 말한 수만큼만 있다', () => {
  const got = GOT.reach;
  assert.deepEqual(got.notices.map((r) => r.pair.id), ['stokke-yoyo3', 'joolz-aer2-adapter']);
  assert.deepEqual(got.weeks, [{ name: '2026-12-20', total: 2, warned: 1 }, { name: '2026-12-27', total: 1, warned: 0 }]);
  assert.deepEqual(got.ais, [{ name: 'Claude', total: 2, warned: 0 }, { name: 'Gemini', total: 1, warned: 1 }]);
  const draw = (over) => String(reachFigure({ ...GOT, ...over }));
  const page = draw(), legs = page.split('<li class="leg">').slice(1);
  const boxes = legs.map((leg) => [(leg.match(/<i( class="hit")?>/g) ?? []).length, (leg.match(/class="hit"/g) ?? []).length]);
  assert.deepEqual(boxes, [[2, 2], [2, 1], [3, 1], [0, 0]]);
  assert.match(plain(page), /리콜 소식은 AI 답까지 얼마나 왔을까요/); // 하나라도 말했으면 '오지 못했어요'라고 하지 않는다
  assert.match(plain(page), /AI 답 3개 중 리콜을 함께 말한 답은 1개예요/);
  assert.doesNotMatch(plain(page), /모두 그랬어요/);
  const silent = plain(draw({ said: { ...count, warned: 0 } }));
  assert.match(silent, /리콜 소식은 AI 답까지 오지 못했어요/);
  assert.match(silent, /말한 답은 0개예요\. AI 2곳이 모두 그랬어요/);
  assert.equal(draw({ said: { total: 0, warned: 0, label: 0 } }), '');
});

test('그림의 칸을 푼 화면: 공지, 글, 답이 칸의 수만큼 링크와 함께 있고, 무엇을 뺐는지 적는다', () => {
  const maggo = row('anker-maggo-10k', [answer('2026-12-27', 'Claude', []), answer('2026-12-27', 'Gemini', [])]);
  const page = String(reachPage({ ...GOT, every: { ...count, total: 5 }, series: [maggo] }, 'https://nuga.example'));
  const part = (id, end) => page.slice(page.indexOf(`id="${id}"`), end ? page.indexOf(`id="${end}"`) : undefined);
  for (const { pair: p } of GOT.reach.notices) assert.ok(part('notices', 'pages').includes(`href="/m/${p.id}"`) && part('notices', 'pages').includes(p.notice.url), p.id);
  const pages = part('pages', 'answers');
  for (const c of GOT.reach.pages.naming) assert.ok(pages.includes(c.url.replaceAll('&', '&amp;')), c.url);
  assert.ok(pages.includes(`“${TOLD.note.replaceAll("'", '&#39;')}”`), TOLD.note);
  assert.match(plain(pages), /리콜도 적은 글 1개.*이 글을 근거로 든 답 1개: 질문 \(새 창\) Claude 12\/20 주.*리콜은 적지 않은 글 1개.*이 글을 근거로 든 답 1개: 질문 \(새 창\) Claude 12\/27 주/);
  assert.match(plain(part('answers', 'models')), /12\/20 주 Claude, Gemini\(리콜 말함\) ?12\/27 주 Claude.*센 답이 없던 질문: 보조배터리 질문/);
  // 시리즈 이름으로만 말한 모델은 표에 따로 두고, 합계에 넣지 않았다고 적는다
  assert.match(plain(part('models', 'how')), /리콜 모델 1개.*시리즈 이름으로만 나온 모델 1개.*합계에는 넣지 않았어요.*앤커 맥고.*나온 답 2개/);
  assert.match(plain(part('how')), /질문 2개에 온 답이에요.*시리즈 이름으로만 말한 답 2개는 리콜된 그 모델인지 알 수 없어 뺐어요\(앤커 맥고\)\. .*줄즈 에어2는 본체가 아니라 부속품이 대상이에요/);
  assert.match(plain(reachPage({ ...GOT, said: { total: 0, warned: 0, label: 0 } })), /지금은 셀 답이 없어요/);
});

test('합계 그림: 빨간 칸은 리콜을 말한 수만큼이고, 수가 늘면 칸이 작아져 겹치지 않는다', () => {
  const red = (...legs) => {
    const png = reachPicture({ week: '2026-12-27', legs: legs.map(([hit, all]) => ({ hit, all, unit: all === undefined ? '건' : '개' })) });
    const from = png.indexOf('IDAT') + 4, rows = inflateSync(png.subarray(from, from + png.readUInt32BE(from - 8)));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), rows.length], [1200, 630, 630 * 1201]);
    return rows.reduce((n, color) => n + (color === 3), 0);
  };
  assert.equal(red([0], [0, 0], [0, 0]), 0);
  assert.equal(red([7], [3, 46], [0, 56]), (7 + 3) * 20 * 20);
  for (const many of [57, 120, 203]) {
    const side = Math.sqrt(red([0], [0, 0], [many, many]) / many);
    assert.ok(Number.isInteger(side) && side > 5 && side < 20, `${many}개: 한 변 ${side}`);
  }
});

test('합계에 드는 모델: 시리즈 이름뿐인 공지는 빼고, 부품 공지는 넣는다', () => {
  assert.deepEqual(pairs.filter((p) => !exact(p)).map((p) => p.id).sort(), ['alton-nimo-fd', 'anker-maggo-10k', 'britax-dualfix']);
  assert.ok(exact(pair('joolz-aer2-adapter')));
  assert.equal(pageOf(`${NAMED.url}#댓글`)?.url, NAMED.url);
});
