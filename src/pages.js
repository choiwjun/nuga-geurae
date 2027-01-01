// 화면마다 넣을 값을 모은다. 제목과 설명은 server.js의 표(HEADS)에 있고, 여기서는 그 표에 넣을 값을 head로 넘긴다.
// 돌려주는 것: null(없는 화면), { redirect }(다른 주소로), { head, body, path, label, wide, noindex, partial }
// partial은 지난 답으로 그렸거나 몇 개가 빠진 화면이라 중간에 저장하지 않게 한다는 뜻이다.
import { setTimeout as wait } from 'node:timers/promises';
import { brandOf, readAnswer, saidBrand } from './answer.js';
import { checkItem, decided, todayKst } from './check.js';
import { listed, questions } from './counts.js';
import { find } from './find.js';
import { SAMPLE_PAIR, heard } from './parts.js';
import { SAMPLE, noticesWithCode, readPasted } from './pasted.js';
import { pairs } from './recalls.js';
import { asked } from './request.js';
import { brandPageOf, brands, kindOf, kinds } from './shelves.js';
import { countSources } from './sources.js';
import { readTag } from './tag.js';
import { answersNaming } from './weeks.js';
import * as tagView from './views-tag.js';
import * as view from './views.js';

const SLUG = /^[a-z0-9-]{1,120}$/;
// 부탁받고 온 파는 사람은 라벨만 읽으면 된다. 저장해 둔 답이 있으면 새 답을 0.4초만 기다리고, 그것도 없으면 1.5초 뒤에 AI 줄만 비운다
const SELLER_WAIT_MS = 400, SELLER_LIMIT_MS = 1500;
const byId = (id) => pairs.find((p) => p.id === id);

export function createPages(api, { watched, compared, board, totals }) {
  return {
    async home({ base }) {
      const { partial, ...got } = await totals();
      return {
        label: true, wide: true, partial,
        body: view.home({ ...got, examples: questions.examples, today: todayKst(), base }),
      };
    },

    async reach({ base }) {
      const { partial, ...got } = await totals();
      const { said, reach: { notices, pages: { naming, told } } } = got;
      return {
        head: { notices: notices.length, naming: naming.length, told: told.length, total: said.total, warned: said.warned },
        wide: true, partial: partial || !said.total,
        body: view.reachPage({ ...got, cited: countSources(got.now.flatMap((r) => r.sources)) }, base),
      };
    },

    async find({ url }) {
      const q = (url.searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!q) return { redirect: '/' };
      return { head: { q }, noindex: true, body: view.findPage({ q, found: await find(api, q) }) };
    },

    async question({ id, url }) {
      if (!SLUG.test(id)) return null;
      const { data, fallback, stale, savedAt } = await api.results(id);
      const a = readAnswer(data);
      const past = await compared(data);
      const value = asked(url);
      const picked = a.recalled.find((r) => r.pair.id === url.searchParams.get('m'))?.pair;
      const checked = picked && value ? { id: picked.id, value, result: checkItem(picked.check, value) } : null;
      return {
        head: { text: a.text, asked: a.asked, names: a.recalled.map((r) => r.pair.name), image: listed.has(id) ? `q-${id}` : 'question' },
        partial: fallback || stale || past.missing > 0,
        body: view.questionPage({ a: { ...a, recalled: a.recalled.map((r) => ({ ...r, answers: answersNaming(r.pair, data) })) }, fallback, savedAt, checked, past }),
      };
    },

    async model({ id, url, base }) {
      const pair = byId(id);
      if (!pair) return null;
      const value = asked(url);
      const { week, savedAt, held, late, row } = await board(), result = checkItem(pair.check, value);
      return {
        head: { id, name: pair.name, look: pair.check?.label, answer: decided(result) && `${tagView.thing(pair)}, ${tagView.RESULT[result].said}` },
        wide: true, partial: late || held,
        body: view.modelPage({ pair, row: row(pair), brand: brandPageOf(pair), kind: kindOf(pair), week, savedAt, value, result, base }),
      };
    },

    async brand({ id }) {
      const brand = brands.find((b) => b.slug === id);
      if (!brand) return null;
      const { results, week, missing, savedAt, held, late, row } = await board();
      const [pair] = brand.pairs;
      return {
        head: { slug: id, name: brand.name, models: brand.pairs.map((p) => p.name).join(', ') },
        partial: late || held,
        body: view.brandPage({
          brand, week, missing, savedAt, late, kind: kindOf(pair), rows: brand.pairs.map(row),
          genrank: brandOf(pair, results.flatMap((r) => r.responses.flatMap((x) => x.entities ?? []))), said: saidBrand(pair, results),
        }),
      };
    },

    async kind({ id }) {
      const kind = kinds.find((k) => k.slug === id);
      if (!kind) return null;
      const { results, week, missing, savedAt, held, late, row } = await board();
      const own = results.filter((r) => kind.word.test(r.question.text));
      return {
        head: { slug: id, name: kind.name, models: kind.pairs.map((p) => p.name).join(', '), notices: kind.notices.length },
        partial: late || held,
        body: view.kindPage({
          kind, week, missing, savedAt, late, rows: kind.pairs.map(row), brands: brands.filter((b) => b.pairs.some((p) => kind.pairs.includes(p))),
          questions: own.map(({ question }) => ({ slug: question.slug, text: question.text })), category: own[0]?.question.categories?.[0] ?? null,
        }),
      };
    },

    /** typed: 붙여 넣고 보낸 글. 보낸 것이 없으면 빈 칸이나 예시를 보여 준다 */
    async read({ url, typed }) {
      const sample = typed === undefined && url.searchParams.has('sample'), text = sample ? SAMPLE : typed;
      const read = text ? readPasted(text) : null;
      const next = (read?.kinds ?? []).filter((k) => questions.byKind[k]).map((kind) => ({ kind, slug: questions.byKind[kind] }));
      return { body: view.pastePage({ text, sample, result: read && { read, next, ...(read.recalled.length ? await watched() : { recalled: [], week: null }) } }) };
    },

    async label({ url }) {
      const pair = pairs.find((p) => p.id === url.searchParams.get('m') && view.onLabel(p));
      const value = asked(url);
      if (pair && value) return { redirect: `/m/${pair.id}?v=${encodeURIComponent(value)}#result-${pair.id}` };
      return { label: true, noindex: Boolean(value), body: view.labelPage({ pair, value, found: value && noticesWithCode(value) }) };
    },

    async askList({ url }) {
      const pair = byId(url.searchParams.get('m'));
      return pair ? { redirect: `/m/${pair.id}#ask` } : { path: '/ask', body: tagView.askList() };
    },

    /** 파는 사람 화면. 부탁받고 온 사람을 기다리게 하지 않게, 새 AI 답이 늦으면 저장해 둔 답을 쓴다. */
    async ask({ id, url, base, typed }) {
      const pair = byId(id);
      if (!pair) return null;
      if (!pair.check) return { redirect: `/m/${id}#ask` };
      const token = url.searchParams.get('r'), tag = readTag(pair.check, token), onLabel = view.onLabel(pair);
      if (token && !tag) return { redirect: `/ask/${id}` };
      const known = await Promise.race([board(SELLER_WAIT_MS), wait(SELLER_LIMIT_MS)]);
      const ai = known && heard(known.row(pair), known.week);
      return {
        head: { name: pair.name, onLabel, result: tag?.result },
        path: `/ask/${id}${tag ? `?r=${token}` : ''}`, label: onLabel && !tag, noindex: true, partial: !known || known.late || known.held,
        body: tag ? tagView.askedPage({ pair, tag, token, base, ai }) : tagView.askPage({ pair, typed, ai }),
      };
    },

    /** 사는 사람 화면. 주소의 r은 파는 사람 반쪽, b는 내가 읽은 반쪽이다. */
    async tag({ id, url, typed }) {
      const pair = pairs.find((p) => p.id === id && p.check);
      if (!pair) return null;
      const [r, b] = ['r', 'b'].map((name) => url.searchParams.get(name));
      const seller = readTag(pair.check, r), mine = readTag(pair.check, b), sample = url.searchParams.has('sample') && id === SAMPLE_PAIR;
      if (!seller) return { screen: 'cut', noindex: true, body: tagView.cutPage({ pair }) };
      const { week, savedAt, row } = await board();
      const today = todayKst().replaceAll('-', '');
      return {
        head: { name: pair.name, tail: seller.tail, result: seller.result },
        path: `/tag/${id}?r=${r}`, label: view.onLabel(pair) && !mine, noindex: true,
        body: tagView.tagPage({ pair, seller, mine, token: r, typed, sample, tries: { same: `o.239.${today}`, other: `t.238.${today}` }, week, savedAt, row: row(pair) }),
      };
    },

    about: () => ({ body: view.about() }),
  };
}
