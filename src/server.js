import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { createClient } from './genrank.js';
import { brandOf, readAnswer, recalledAcross, saidBrand } from './answer.js';
import { checkItem, decided, todayKst } from './check.js';
import { find } from './find.js';
import { MAX_CHARS, SAMPLE, noticesWithCode, readPasted } from './pasted.js';
import { KINDS_BY_CATEGORY, NOTICES_CHECKED_ON, exact, notices, noticesAbout, pairs } from './recalls.js';
import { reach } from './reach.js';
import { brandPageOf, brands, kinds, kindOf } from './shelves.js';
import { countSources } from './sources.js';
import { answersAfterNotice, answersNaming, compareWeeks, countAnswers, weeksAfterNotice, weeksBefore } from './weeks.js';
import { halfPicture, reachPicture } from './preview.js';
import { qrSvg } from './qr.js';
import { makeTag, readTag } from './tag.js';
import * as tagView from './views-tag.js';
import { SAMPLE_PAIR, heard } from './parts.js';
import * as view from './views.js';

const questions = JSON.parse(await readFile(new URL('../data/questions.json', import.meta.url), 'utf8'));
const SLUG = /^[a-z0-9-]{1,120}$/;
/** 사이트맵에 넣고 미리보기 그림을 따로 만든 질문 */
const listed = new Set([...questions.examples.map((e) => e.slug), ...questions.watch]);
const FILES = { '/style.css': 'text/css; charset=utf-8', '/app.js': 'text/javascript; charset=utf-8', '/mine.js': 'text/javascript; charset=utf-8', '/icon.svg': 'image/svg+xml', '/icon-180.png': 'image/png', '/icon-512.png': 'image/png', '/site.webmanifest': 'application/manifest+json; charset=utf-8' };
for (const name of ['home', 'question', ...[...listed].map((s) => `q-${s}`), ...pairs.map((p) => p.id), ...brands.map((b) => `b-${b.slug}`), ...kinds.map((k) => k.slug), 'label', 'ask', 'tag', 'read', 'about', 'reach']) FILES[`/og/${name}.png`] = 'image/png';
for (const name of ['nuga-sans-bold', 'nuga-mono-bold']) FILES[`/fonts/${name}.woff2`] = 'font/woff2';
FILES['/fonts/OFL.txt'] = 'text/plain; charset=utf-8';
/** 확인표 링크마다 다른 미리보기 그림. 주소에는 결과와 끝자리만 있다. */
const HALF = /^\/og\/half\/(target|maybe|outside)-([0-9A-Z]{3,5})\.png$/;
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// 라벨 화면만 글자 읽는 프로그램(WebAssembly)을 돌린다. 이 화면에서도 다른 서버로는 아무것도 보낼 수 없다
const LABEL_HEADERS = {
  ...HEADERS,
  'Content-Security-Policy': `${HEADERS['Content-Security-Policy'].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")}; worker-src 'self'`,
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};
const JS = 'text/javascript; charset=utf-8';
const LABEL_FILES = {
  '/label.js': JS, '/label-worker.js': JS, '/label-reader.js': JS, '/check.js': JS, '/label/sample.png': 'image/png',
  '/label/ort.wasm.min.mjs': JS, '/label/ort-wasm-simd-threaded.mjs': JS, '/label/ort-wasm-simd-threaded.wasm.gz': 'application/gzip',
  '/label/ch_PP-OCRv4_det_infer.onnx': 'application/octet-stream', '/label/ch_PP-OCRv4_rec_infer.onnx': 'application/octet-stream',
  '/label/ch_ppocr_mobile_v2.0_cls_infer.onnx': 'application/octet-stream', '/label/ppocr_keys_v1.txt': 'text/plain; charset=utf-8',
  '/label/NOTICE.txt': 'text/plain; charset=utf-8', '/label/LICENSE-Apache-2.0.txt': 'text/plain; charset=utf-8',
};

const PAST_WAIT_MS = 3e3; // 지난 주 답은 덤이라 이만큼만 기다린다. 늦게 온 답은 다음 화면에 쓴다
// 부탁받고 온 파는 사람은 라벨만 읽으면 된다. 저장해 둔 답이 있으면 새 답을 0.4초만 기다리고, 그것도 없으면 1.5초 뒤에 AI 줄만 비운다
const SELLER_WAIT_MS = 400, SELLER_LIMIT_MS = 1500;

/** 보낸 칸 하나의 글. 한글 한 글자는 주소 방식으로 9바이트라 그만큼 받고, 넘으면 null이다. */
async function sent(req, name, chars) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > chars * 9 + 1000) return null;
    parts.push(part);
  }
  return (new URLSearchParams(Buffer.concat(parts).toString('utf8')).get(name) ?? '').trim().slice(0, chars);
}

/** 사람이 적은 라벨 번호나 산 날짜 */
const LONGEST = 60;
const asked = (url) => url.searchParams.get('v')?.trim().slice(0, LONGEST) || null;

function baseUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return '';
  return `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`;
}

export function createApp(api = createClient()) {
  /** 첫 화면과 모델 화면이 함께 보는 질문들. 안 되는 질문은 빼고 센다. */
  async function watched(patience) {
    const got = await Promise.allSettled(questions.watch.map((slug) => api.results(slug, patience)));
    const ok = got.filter((g) => g.status === 'fulfilled').map((g) => g.value);
    const loaded = ok.map((g) => g.data);
    const week = loaded.map((d) => d.week_start).sort().at(-1) ?? null;
    const results = loaded.filter((d) => d.week_start === week);
    // 지금 API가 안 되거나 늦어 지난 값을 쓴 질문이 있으면, 그중 가장 오래된 시각
    const old = ok.filter((g) => g.fallback).map((g) => g.savedAt);
    const held = ok.some((g) => g.fallback || g.stale); // 들고 있던 답으로 그린 화면은 중간에 저장하지 않게 한다
    return { recalled: recalledAcross(results.map(readAnswer)), week, results, missing: questions.watch.length - results.length, savedAt: old.length ? Math.min(...old) : null, held, receivedAt: ok.length ? Math.min(...ok.map((g) => g.savedAt)) : null };
  }

  /** 같은 질문의 지난 세 주 답과 견준 것. 못 불러온 주는 missing으로 센다. */
  async function compared(current) {
    let timer;
    const late = new Promise((done) => { timer = setTimeout(done, PAST_WAIT_MS, undefined); });
    const got = await Promise.all(weeksBefore(current.week_start).map((week) => Promise.race([
      api.pastResults(current.question.slug, week).then((r) => r.data, () => undefined), late,
    ])));
    clearTimeout(timer);
    return { trend: compareWeeks(current, got), rounds: [current, ...got.filter(Boolean)], missing: got.filter((r) => r === undefined).length };
  }

  /** 이번 주 답에 공지 뒤 몇 주나 나왔는지를 더한 것. 첫 화면과 모델·브랜드·종류 화면이 같은 값을 쓴다. */
  async function board(patience) {
    const now = await watched(patience);
    const past = await Promise.all(now.results.map(compared));
    const trends = past.map((p) => p.trend), rounds = past.flatMap((p) => p.rounds);
    const rows = pairs.map((pair) => {
      const said = now.recalled.find((r) => r.pair.id === pair.id);
      return { pair, brand: null, ais: [], questions: [], ...said, after: weeksAfterNotice(pair, trends), cited: countSources(said?.sources ?? []), answers: answersAfterNotice(pair, rounds) };
    });
    return { ...now, late: past.some((p) => p.missing > 0), rows, row: (pair) => rows.find((r) => r.pair.id === pair.id) };
  }

  /** 첫 화면 합계를 GenRank 종류마다 나눈 것. 수 옆에 그 종류 화면을 이어 준다. */
  function byKind(asked, rows, now) {
    const keys = [...new Set(asked.map((q) => q.category).filter((k) => KINDS_BY_CATEGORY[k]))];
    return keys.map((key) => {
      const own = now.filter((r) => r.category === key);
      return { key, rows: own, said: countAnswers(rows.map((r) => r.answers.filter((a) => a.category === key))), cited: countSources(own.flatMap((r) => r.sources)) };
    });
  }

  /** 첫 화면과 그 숫자를 푼 화면(/reach)이 함께 쓰는 합계. 공지에 나온 그 모델을 말한 답만 세고, 시리즈 이름만 말한 답은 따로 둔다 */
  async function totals() {
    const { recalled, week, results, missing, savedAt, receivedAt, held, late, row, rows } = await board();
    const sure = rows.filter((r) => exact(r.pair)), now = recalled.filter((r) => exact(r.pair)).map((r) => row(r.pair));
    const most = (list) => list.filter((r) => r.answers.length > 0).sort((a, b) => b.answers.length - a.answers.length);
    const asked = results.map((r) => ({ slug: r.question.slug, text: r.question.text, category: r.question.categories?.[0] ?? null }));
    return {
      partial: late || held, rows, now, before: most(sure.filter((r) => !now.includes(r))), series: most(rows.filter((r) => !exact(r.pair))),
      said: countAnswers(sure.map((r) => r.answers)), every: countAnswers(rows.map((r) => r.answers)), reach: reach(most(sure)),
      week, asked, byKind: byKind(asked, sure, now), missing, late, savedAt, receivedAt,
    };
  }

  /** /reach의 미리보기 그림을 지금 센 값으로 그린다. 셀 답이 없으면 없다 */
  async function counted() {
    const { partial, week, said, reach: { notices, pages: { naming, told } } } = await totals();
    if (!said.total) return null;
    return { partial, body: reachPicture({ week, legs: [{ hit: notices.length, unit: '건' }, { all: naming.length, hit: told.length, unit: '개' }, { all: said.total, hit: said.warned, unit: '개' }] }) };
  }

  const pages = {
    async home(base) {
      const { partial, ...got } = await totals();
      return {
        title: '중고 유모차 리콜 대상, 사기 전에 확인 | 누가 그래',
        description: '사기 전에는 파는 사람이, 받는 날에는 내가 라벨을 비춰요. 번호 반쪽 둘이 이어지는지, 유모차·카시트·보조배터리·전동킥보드가 정부 리콜 대상인지 견줘요.',
        label: true,
        wide: true,
        partial,
        body: view.home({ ...got, cited: countSources(got.now.flatMap((r) => r.sources)), examples: questions.examples, today: todayKst(), base }),
      };
    },
    async reach(base) {
      const { partial, ...got } = await totals();
      const { said, reach: { notices, pages: { naming, told } } } = got;
      return {
        title: `리콜 소식은 AI 답까지 왔나${said.total > 0 ? `, 답 ${said.total}개 중 ${said.warned}개` : ''} | 누가 그래`,
        description: said.total > 0
          ? `리콜 공지 ${notices.length}건이 나온 뒤 그 모델을 적은 근거 글 ${naming.length}개 중 리콜도 적은 글은 ${told.length}개, 그 모델을 말한 AI 답 ${said.total}개 중 리콜을 말한 답은 ${said.warned}개예요. 글과 답을 하나씩 볼 수 있어요.`
          : '리콜 공지에 나온 모델을 말한 AI 답과 그 답이 근거로 든 글을 하나씩 세요.',
        image: 'reach',
        wide: true,
        partial: partial || !said.total,
        body: view.reachPage(got, base),
      };
    },
    async find(url) {
      const q = (url.searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!q) return { redirect: '/' };
      return {
        title: `${q} 찾은 결과 | 누가 그래`,
        description: `${q}에 대한 AI 답과 리콜 공지를 찾은 결과`,
        noindex: true,
        body: view.findPage({ q, found: await find(api, q) }),
      };
    },
    async question(slug, url) {
      if (!SLUG.test(slug)) return null;
      const { data, fallback, stale, savedAt } = await api.results(slug);
      const a = readAnswer(data);
      const past = await compared(data);
      const names = a.recalled.map((r) => r.pair.name);
      const value = asked(url);
      const picked = a.recalled.find((r) => r.pair.id === url.searchParams.get('m'))?.pair;
      const checked = picked && value ? { id: picked.id, value, result: checkItem(picked.check, value) } : null;
      return {
        title: `${a.text}${/[?.!]$/.test(a.text) ? '' : ':'} AI 답과 리콜 공지 | 누가 그래`,
        description: names.length
          ? `AI ${a.asked}곳의 답에 나온 ${names.join(', ')}에 리콜 공지가 있어요. 내 물건이 대상인지 확인하세요.`
          : `'${a.text}'에 AI ${a.asked}곳이 먼저 말한 이름과 인용한 글이에요. 이번 주 답에서 리콜 공지와 짝이 맞는 모델은 찾지 못했어요.`,
        image: listed.has(slug) ? `q-${slug}` : 'question',
        partial: fallback || stale || past.missing > 0,
        body: view.questionPage({ a: { ...a, recalled: a.recalled.map((r) => ({ ...r, answers: answersNaming(r.pair, data) })) }, fallback, savedAt, checked, past }),
      };
    },
    async model(id, url, base) {
      const pair = pairs.find((p) => p.id === id);
      if (!pair) return null;
      const value = asked(url);
      const { week, savedAt, held, late, row } = await board(), result = checkItem(pair.check, value);
      return {
        title: decided(result) ? `${tagView.thing(pair)}, ${tagView.RESULT[result].said} | 누가 그래` : `${pair.name} 리콜 대상 확인 | 누가 그래`,
        description: `${pair.name} 리콜 공지의 대상과 할 일. ${pair.check ? `확인할 것: ${pair.check.label}` : '판매자에게 물어볼 문장도 있어요.'}`,
        path: `/m/${pair.id}`,
        image: pair.id,
        wide: true,
        partial: late || held,
        body: view.modelPage({ pair, row: row(pair), brand: brandPageOf(pair), kind: kindOf(pair), week, savedAt, value, result, base }),
      };
    },
    async brand(slug) {
      const brand = brands.find((b) => b.slug === slug);
      if (!brand) return null;
      const { results, week, missing, savedAt, held, late, row } = await board();
      const [pair] = brand.pairs;
      return {
        title: `${brand.name} 리콜 공지와 AI 답에 나온 주 | 누가 그래`,
        description: `${brand.pairs.map((p) => p.name).join(', ')} 리콜 공지가 나온 뒤 AI 답에 몇 주나 나왔는지, 그 답의 근거 글은 누가 썼는지, ${brand.name} 이름이 적힌 공지는 무엇인지 모았어요.`,
        image: `b-${brand.slug}`,
        partial: late || held,
        body: view.brandPage({
          brand, week, missing, savedAt, late, kind: kindOf(pair), rows: brand.pairs.map(row),
          genrank: brandOf(pair, results.flatMap((r) => r.responses.flatMap((x) => x.entities ?? []))), said: saidBrand(pair, results),
        }),
      };
    },
    async kind(slug) {
      const kind = kinds.find((k) => k.slug === slug);
      if (!kind) return null;
      const { results, week, missing, savedAt, held, late, row } = await board();
      const asked = results.filter((r) => kind.word.test(r.question.text));
      return {
        title: `리콜 공지가 있는 ${kind.name}, AI 답에는 몇 주나 나왔나 | 누가 그래`,
        description: `${kind.pairs.map((p) => p.name).join(', ')}. 리콜 공지 뒤 AI 답에 나온 주와 근거 글 수, ${kind.name} 리콜 공지 ${kind.notices.length}건을 모았어요.`,
        image: kind.slug,
        partial: late || held,
        body: view.kindPage({
          kind, week, missing, savedAt, late, rows: kind.pairs.map(row), brands: brands.filter((b) => b.pairs.some((p) => kind.pairs.includes(p))),
          questions: asked.map(({ question }) => ({ slug: question.slug, text: question.text })), category: asked[0]?.question.categories?.[0] ?? null,
        }),
      };
    },
    async read(text, sample) {
      const read = text ? readPasted(text) : null;
      const next = (read?.kinds ?? []).filter((k) => questions.byKind[k]).map((kind) => ({ kind, slug: questions.byKind[kind] }));
      return {
        title: 'AI 답 붙여 넣고 리콜 공지 찾기 | 누가 그래',
        description: 'ChatGPT, Gemini, 클로드에게 받은 추천 답을 붙여 넣으면 그 모델에 정부 리콜 공지가 있는지 찾아 드려요.',
        path: '/read',
        image: 'read',
        body: view.pastePage({ text, sample, result: read && { read, next, ...(read.recalled.length ? await watched() : { recalled: [], week: null }) } }),
      };
    },
    async label(url) {
      const pair = pairs.find((p) => p.id === url.searchParams.get('m') && view.onLabel(p));
      const value = asked(url);
      if (pair && value) return { redirect: `/m/${pair.id}?v=${encodeURIComponent(value)}#result-${pair.id}` };
      return {
        title: '라벨 사진에서 번호 읽고 리콜 대상 확인 | 누가 그래',
        description: '유모차, 카시트, 보조배터리, 전동킥보드 라벨을 찍으면 사진에서 번호를 읽어 리콜 공지의 대상인지 견줘요. 사진은 기기 밖으로 나가지 않아요.',
        path: '/label',
        image: 'label',
        label: true,
        noindex: Boolean(value),
        body: view.labelPage({ pair, value, found: value && noticesWithCode(value) }),
      };
    },
    /** 파는 사람 화면. 부탁받고 온 사람을 기다리게 하지 않게, 새 AI 답이 늦으면 저장해 둔 답을 쓴다. */
    async ask(id, url, base, typed) {
      if (!id) {
        const pair = pairs.find((p) => p.id === url.searchParams.get('m'));
        return pair ? { redirect: `/m/${pair.id}#ask` } : {
          title: '중고 살 때 파는 사람에게 라벨 부탁하기 | 누가 그래',
          description: '사기 전에 파는 사람이 라벨을 비추면 리콜 대상인지 나오고, 받는 날 나머지 반쪽을 맞춰요.',
          path: '/ask',
          image: 'ask',
          body: tagView.askList(),
        };
      }
      const pair = pairs.find((p) => p.id === id);
      if (!pair) return null;
      if (!pair.check) return { redirect: `/m/${pair.id}#ask` };
      const token = url.searchParams.get('r'), tag = readTag(pair.check, token);
      if (token && !tag) return { redirect: `/ask/${pair.id}` };
      const known = await Promise.race([board(SELLER_WAIT_MS), wait(SELLER_LIMIT_MS)]);
      const ai = known && heard(known.row(pair), known.week);
      return {
        title: tag ? `${pair.name}, ${tag.result === 'outside' ? '대상 범위 밖' : '리콜 대상 번호'} | 누가 그래` : `${pair.name} ${view.onLabel(pair) ? '라벨 번호를' : '산 날짜를'} 봐 주세요 | 누가 그래`,
        description: `${view.onLabel(pair) ? '라벨을 비추면' : '산 날짜를 적으면'} 리콜 대상인지 나와요. 번호와 사진은 저장하지 않아요.`,
        path: `/ask/${pair.id}${tag ? `?r=${token}` : ''}`,
        image: 'ask',
        label: view.onLabel(pair) && !tag,
        noindex: true,
        partial: !known || known.late || known.held,
        body: tag ? tagView.askedPage({ pair, tag, token, base, ai }) : tagView.askPage({ pair, typed, ai }),
      };
    },
    /** 사는 사람 화면. 주소의 r은 파는 사람 반쪽, b는 내가 읽은 반쪽이다. */
    async tag(id, url, base, typed) {
      const pair = pairs.find((p) => p.id === id && p.check);
      if (!pair) return null;
      const [r, b] = ['r', 'b'].map((name) => url.searchParams.get(name));
      const seller = readTag(pair.check, r), mine = readTag(pair.check, b), sample = url.searchParams.has('sample') && id === SAMPLE_PAIR;
      const common = { path: `/tag/${pair.id}`, image: 'tag', noindex: true };
      if (!seller) return { ...common, title: '링크가 잘렸어요 | 누가 그래', description: '파는 사람에게 확인표 링크를 다시 받아 주세요.', body: tagView.cutPage({ pair }) };
      const { week, savedAt, row } = await board();
      const today = todayKst().replaceAll('-', '');
      return {
        ...common,
        title: `${pair.name} 확인표${seller.tail && `, 끝자리 ${seller.tail}`} | 누가 그래`,
        description: `파는 사람이 라벨에서 읽은 반쪽이에요. ${seller.result === 'outside' ? '대상 범위 밖' : '리콜 대상 번호'}. 받는 날 나머지 반쪽을 맞춰 보세요.`,
        path: `/tag/${pair.id}?r=${r}`,
        image: seller.tail ? `half/${seller.result}-${seller.tail}` : 'tag',
        label: view.onLabel(pair) && !mine,
        body: tagView.tagPage({ pair, seller, mine, token: r, typed, sample, tries: { same: `o.239.${today}`, other: `t.238.${today}` }, week, savedAt, row: row(pair) }),
      };
    },
    async about() {
      return { title: '방법과 자료 | 누가 그래', description: 'AI 답과 리콜 공지를 어떻게 맞춰 보는지, 자료를 어디서 언제 가져왔는지 적었어요.', image: 'about', body: view.about() };
    },
  };

  const route = (url, base) => {
    const [, kind, id, extra] = url.pathname.split('/');
    if (url.pathname === '/') return pages.home(base);
    if (url.pathname === '/find') return pages.find(url);
    if (url.pathname === '/about') return pages.about();
    if (url.pathname === '/reach') return pages.reach(base);
    if (url.pathname === '/label') return pages.label(url);
    if (url.pathname === '/read') return url.searchParams.has('sample') ? pages.read(SAMPLE, true) : pages.read();
    if (kind === 'q' && id && extra === undefined) return pages.question(id, url);
    if (kind === 'm' && id && extra === undefined) return pages.model(id, url, base);
    if (kind === 'ask' && extra === undefined) return pages.ask(id, url, base);
    if (kind === 'tag' && id && extra === undefined) return pages.tag(id, url, base);
    if (kind === 'b' && id && extra === undefined) return pages.brand(id);
    if (kind === 'k' && id && extra === undefined) return pages.kind(id);
    return null;
  };

  /** 저장한 물건을 브라우저에서 견줄 자료. 무엇을 저장했는지는 받지 않는다. */
  async function now() {
    const { recalled, week } = await watched();
    const said = (pair) => recalled.find((r) => r.pair.id === pair.id);
    return {
      week,
      checkedOn: NOTICES_CHECKED_ON,
      models: Object.fromEntries(pairs.map((p) => [p.id, { ais: said(p)?.ais ?? [], slug: said(p)?.questions[0].slug ?? null, notices: noticesAbout(p) }])),
      notices: notices.map(({ no, announced, item, model, cert, brand, also, url }) => ({ no, announced, item, model, cert, brand, also, url })),
    };
  }

  function sitemap(base) {
    const paths = ['/', '/reach', ...[...listed].map((s) => `/q/${s}`), ...pairs.map((p) => `/m/${p.id}`), ...kinds.map((k) => `/k/${k.slug}`), ...brands.map((b) => `/b/${b.slug}`), '/ask', '/label', '/about', '/read'];
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${base}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
  }

  return async function handle(req, res) {
    const send = (status, type, body, extra = {}) => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const base = baseUrl(req);
    const page = (status, p, extra) => send(status, 'text/html; charset=utf-8', view.layout({ base, path: '/', ...p }), p.label ? { ...LABEL_HEADERS, ...extra } : extra);
    const sorry = (status, heading, text, extra) => page(status, { title: `${heading} | 누가 그래`, description: text, noindex: true, body: view.problem({ heading, text, models: status === 503 }) }, { 'Cache-Control': 'no-store', ...extra });

    let url;
    try { url = new URL(req.url, 'http://local'); } catch { return sorry(400, '주소를 읽지 못했어요', '주소를 다시 확인해 주세요.'); }

    const pasting = url.pathname === '/read', reading = /^\/(ask|tag)\/[a-z0-9-]+$/.exec(url.pathname)?.[1];
    const posting = req.method === 'POST' && (pasting || reading);
    if (!posting && req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain; charset=utf-8', 'GET만 받아요.', { Allow: pasting || reading ? 'GET, HEAD, POST' : 'GET, HEAD' });

    try {
      if (posting && reading) {
        const id = url.pathname.split('/')[2], pair = pairs.find((p) => p.id === id && p.check);
        const typed = await sent(req, 'v', LONGEST);
        if (typed === null) return sorry(413, '글이 너무 길어요', '라벨 번호 하나만 적어 주세요.', { Connection: 'close' });
        const token = pair && makeTag(pair.check, typed);
        // 번호 전체는 여기서 끝난다. 다음 주소에는 결과, 끝자리, 확인한 날만 남는다
        if (token) {
          const next = reading === 'ask' ? `/ask/${id}?r=${token}` : `/tag/${id}?${new URLSearchParams([['r', url.searchParams.get('r') ?? ''], ...(url.searchParams.has('sample') ? [['sample', '1']] : []), ['b', token]])}`;
          return send(303, 'text/plain', '', { Location: next, 'Cache-Control': 'private, no-store' });
        }
        const p = await pages[reading](id, new URL(url.pathname + url.search, 'http://local'), base, typed);
        if (!p || p.redirect) return sorry(404, '없는 화면이에요', '주소가 바뀌었거나 잘못 적혔어요. 물건 이름으로 다시 찾아보세요.');
        return page(200, p, { 'Cache-Control': 'private, no-store' });
      }
      if (posting) {
        const text = await sent(req, 'answer', MAX_CHARS);
        if (text === null) return sorry(413, '글이 너무 길어요', `${MAX_CHARS.toLocaleString('ko')}자까지 읽을 수 있어요. 모델 이름이 있는 부분만 붙여 넣어 주세요.`, { Connection: 'close' });
        return page(200, await pages.read(text), { 'Cache-Control': 'private, no-store' });
      }
      if (url.pathname === '/healthz') return send(200, 'text/plain', 'ok', { 'Cache-Control': 'no-store' });
      if (url.pathname === '/robots.txt') return send(200, 'text/plain; charset=utf-8', `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
      if (url.pathname === '/sitemap.xml') return send(200, 'application/xml; charset=utf-8', sitemap(base));
      if (url.pathname === '/now.json') return send(200, 'application/json; charset=utf-8', JSON.stringify(await now()), { 'Cache-Control': 'public, max-age=300' });
      // 그리지 못하면 바로 아래에서 미리 그려 둔 그림이 나간다
      const drawn = url.pathname === '/og/reach.png' && await counted().catch(() => null);
      if (drawn) return send(200, 'image/png', drawn.body, { 'Cache-Control': drawn.partial ? 'no-store' : 'public, max-age=3600' });
      const qr = url.pathname === '/qr.svg' && base && qrSvg(`${base}/`);
      if (qr) return send(200, 'image/svg+xml', qr, { 'Cache-Control': 'public, max-age=3600' });
      if (FILES[url.pathname]) return send(200, FILES[url.pathname], await readFile(new URL(`../public${url.pathname}`, import.meta.url)), { 'Cache-Control': `public, max-age=${url.pathname.startsWith('/fonts/') ? 604800 : 3600}` });
      const half = HALF.exec(url.pathname);
      if (half) return send(200, 'image/png', halfPicture(half[1], half[2]), { 'Cache-Control': 'public, max-age=604800' });
      const type = LABEL_FILES[url.pathname];
      if (type) {
        const body = await readFile(new URL(url.pathname === '/check.js' ? './check.js' : `../public${url.pathname}`, import.meta.url));
        const kept = url.pathname.startsWith('/label/') ? 'public, max-age=2592000' : 'public, max-age=300';
        return send(200, type, body, { ...LABEL_HEADERS, 'Cache-Control': kept });
      }
      const p = await route(url, base);
      if (!p) return sorry(404, '없는 화면이에요', '주소가 바뀌었거나 잘못 적혔어요. 물건 이름으로 다시 찾아보세요.');
      if (p.redirect) return send(303, 'text/plain', '', { Location: p.redirect });
      return page(200, { path: url.pathname, ...p }, { 'Cache-Control': ['v', 'r', 'b'].some((name) => url.searchParams.has(name)) ? 'private, no-store' : p.partial ? 'no-store' : 'public, max-age=300' });
    } catch (err) {
      if (err.status === 404) return sorry(404, 'GenRank에 없는 질문이에요', '질문이 바뀌었을 수 있어요. 물건 이름으로 다시 찾아보세요.');
      if (err.status) return sorry(503, '지금은 AI 답을 불러오지 못했어요', '잠시 뒤 다시 열어 주세요. 리콜 대상 확인은 지금도 돼요.', { 'Retry-After': String(err.retryAfter ?? 60) });
      console.error('page error', url.pathname, err.message);
      return sorry(500, '화면을 만들지 못했어요', '잠시 뒤 다시 열어 주세요.');
    }
  };
}
