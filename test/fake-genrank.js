// 직접 지어낸 답으로 도는 가짜 GenRank. 실제 응답은 저장소에 넣지 않는다.
import http from 'node:http';

const WEEK = '2026-01-04';
const response = (model_id, response_text, { entities = [], citations = [], status = 'ok' } = {}) => ({ model_id, response_text, entities, citations, status });
const cite = (url, type = 'other', title = '') => ({ url, domain: new URL(url).hostname.replace(/^www\./, ''), title, type });

export const answers = {
  'baby-strollers-best-strollers': {
    question: { slug: 'baby-strollers-best-strollers', text: '시험용 유모차 질문', status: 'active', categories: ['products-baby-strollers'] },
    week_start: WEEK,
    models: [],
    responses: [
      response('anthropic/claude-haiku-5.5', '**스토케 요요3**가 가볍습니다. [비교](https://example.com/yoyo5)', {
        entities: [{ name: '둘째 (유아용품 브랜드)', slug: 'b', rank: 2 }, { name: '첫째', slug: 'a', rank: 1 }, { name: '순위 없음', slug: 'c', rank: null }],
        citations: [cite('https://shop.example/1', 'shopping', '<script>alert(1)</script>'), cite('https://blog.example/2?utm_source=x', 'social')],
      }),
      response('google/gemini-3.5-flash-lite', '부가부 드래곤플라이 플러스를 권합니다.', { citations: [cite('https://www.blog.example/2/', 'social')] }),
      response('openai/gpt-6-luna', '[부가부 비교](https://example.com/dragonfly-vs-yoyo3)', {}),
      response('serpapi/naver-ai-overview', '', { status: 'no_answer' }),
    ],
  },
};

const named = (...names) => ({ entities: names.map((n, i) => ({ name: n, slug: n, rank: i + 1 })) });
/** 지난 주 답. 여기 없는 주는 재지 않은 주다. */
const past = {
  '2025-12-28': [
    response('anthropic/claude-haiku-5.5', '스토케 요요3를 권합니다.', { entities: [{ name: '첫째', slug: 'a', rank: 1 }] }),
    response('google/gemini-3.5-flash-lite', '스토케 요요3도 좋습니다.', named('지난이름')),
    response('serpapi/bing-copilot', '줄즈 에어2 어댑터를 권합니다. 스토케 요요3도요.', named('둘째')),
  ],
  '2025-12-21': [response('anthropic/claude-haiku-5.5', '아무 모델도 없습니다.', { entities: [{ name: '첫째', slug: 'a', rank: 1 }] })],
};

export async function startFake() {
  const state = { mode: 'ok', hits: [], etagHits: 0 };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    state.hits.push(url.pathname + url.search);
    const send = (status, body, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(body && JSON.stringify(body)); };
    if (state.mode === 'slow') return void setTimeout(() => { state.mode = 'ok'; server.emit('request', req, res); }, 300);
    if (state.mode === 'down') return send(503, { error: 'x', code: 'UNAVAILABLE' }, { 'Retry-After': '5' });
    if (state.mode === 'broken') return send(200, { message: '점검 중' }, { ETag: '"bad"' });
    if (state.mode === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<h1>점검 중</h1>'); }
    if (state.mode === 'limited') return send(429, { error: 'x', code: 'RATE_LIMITED' }, { 'Retry-After': '30' });
    if (req.headers.authorization !== 'Bearer test-key') return send(401, { error: 'x', code: 'UNAUTHORIZED' });
    const slug = url.pathname.match(/\/questions\/([^/]+)\/results$/)?.[1];
    if (slug) {
      if (!answers[slug]) return send(404, { error: 'x', code: 'NOT_FOUND' });
      const week = url.searchParams.get('week');
      if (week && week !== WEEK) {
        return past[week] ? send(200, { ...answers[slug], week_start: week, responses: past[week] }) : send(404, { error: 'x', code: 'WEEK_NOT_MEASURED' });
      }
      if (req.headers['if-none-match'] === '"v1"') { state.etagHits++; return send(304); }
      return send(200, answers[slug], { ETag: '"v1"' });
    }
    if (url.pathname.endsWith('/categories')) {
      const air = { key: 'products-home-air', name_ko: '냉난방 가전', questions: 2 };
      const found = {
        유모차: [{ key: 'products-baby-strollers', name_ko: '유모차', questions: 2, match: { kind: 'name', score: 1 } }],
        온수매트: [{ ...air, match: { kind: 'question', score: 0.4 } }],
        냉난방: [{ ...air, match: { kind: 'name', score: 0.6 } }],
      };
      return send(200, { categories: found[url.searchParams.get('q')] ?? [] });
    }
    if (url.pathname.endsWith('/categories/products-home-air/questions')) {
      return send(200, { total: 2, questions: [
        { slug: 'humidity', text: '시험용 제습기 질문', status: 'active' },
        { slug: 'heating', text: '시험용 온수매트 질문', status: 'active' },
      ] });
    }
    if (url.pathname.endsWith('/categories/products-baby-strollers/questions')) {
      return send(200, { total: 2, questions: [
        { slug: 'old', text: '끝난 유모차 질문', status: 'retired' },
        { slug: 'baby-strollers-best-strollers', text: '시험용 유모차 질문', status: 'active' },
      ] });
    }
    return send(404, { error: 'x', code: 'NOT_FOUND' });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { state, base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
