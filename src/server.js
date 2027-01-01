// 주소를 받아 화면을 내준다. 위에는 주소, 제목, 안내하는 말의 표가 있고 그 아래에서 응답한다.
// 화면에 넣을 값은 pages.js가, 그림과 코드 파일은 files.js가 내준다.
import { SAYS, createClient } from './genrank.js';
import { createCounts } from './counts.js';
import { HEADERS, LABEL_HEADERS, createFiles } from './files.js';
import { createPages } from './pages.js';
import { MAX_CHARS } from './pasted.js';
import { pairs } from './recalls.js';
import { LONGEST, baseUrl, sent } from './request.js';
import { makeTag } from './tag.js';
import { layout, problem } from './views.js';

/** 화면마다 주소가 따로 있어, 링크를 받은 사람이 그 화면을 바로 연다. :id에는 질문, 모델, 브랜드, 종류의 이름이 온다 */
const ADDRESSES = {
  '/': 'home', // 확인표: 파는 사람 반쪽과 내 반쪽
  '/ask': 'askList', // 파는 사람에게 보낼 부탁 글
  '/ask/': 'askList', // 부탁 링크의 뒤가 잘려 온 것
  '/ask/:id': 'ask', // 파는 사람이 라벨을 비추는 화면
  '/tag/:id': 'tag', // 파는 사람이 보낸 반쪽에 내 반쪽을 맞추는 화면
  '/label': 'label', // 라벨 사진에서 번호 읽기
  '/m/:id': 'model', // 모델: 대상인지 확인, 할 일, 문의처
  '/b/:id': 'brand', // 브랜드
  '/k/:id': 'kind', // 종류: 유모차, 카시트, 보조배터리, 전동킥보드
  '/q/:id': 'question', // GenRank 질문 하나에 AI들이 한 답
  '/reach': 'reach', // 리콜 소식이 공지, 근거 글, AI 답 가운데 어디까지 왔나
  '/find': 'find', // 물건 이름으로 찾기
  '/read': 'read', // 다른 데서 받은 AI 답을 붙여 넣기
  '/about': 'about', // 방법과 자료
};
/** 주소에 맞는 화면. 표에 없는 주소는 404로 간다 */
function screenAt(pathname) {
  const [, first, id, more] = pathname.split('/');
  const screen = ADDRESSES[pathname] ?? (id && more === undefined ? ADDRESSES[`/${first}/:id`] : undefined);
  return screen && { screen, id };
}

const half = (result) => (result === 'outside' ? '대상 범위 밖' : '리콜 대상 번호');
/** 화면마다 다른 제목, 설명, 공유 그림(og:image는 /og/<image>.png). 이름과 수는 그 화면이 방금 센 값이고, 제목 뒤에는 ' | 누가 그래'가 붙는다 */
const HEADS = {
  home: () => ({ image: 'home', title: '중고 유모차 리콜 대상, 사기 전에 확인', description: '사기 전에는 파는 사람이, 받는 날에는 내가 라벨을 비춰요. 번호 반쪽 둘이 이어지는지, 유모차·카시트·보조배터리·전동킥보드가 정부 리콜 대상인지 견줘요.' }),
  askList: () => ({ image: 'ask', title: '중고 살 때 파는 사람에게 라벨 부탁하기', description: '사기 전에 파는 사람이 라벨을 비추면 리콜 대상인지 나오고, 받는 날 나머지 반쪽을 맞춰요.' }),
  ask: ({ name, onLabel, result }) => ({
    image: 'ask', title: result ? `${name}, ${half(result)}` : `${name} ${onLabel ? '라벨 번호를' : '산 날짜를'} 봐 주세요`,
    description: `${onLabel ? '라벨을 비추면' : '산 날짜를 적으면'} 리콜 대상인지 나와요. 번호와 사진은 저장하지 않아요.`,
  }),
  tag: ({ name, tail, result }) => ({
    image: tail ? `half/${result}-${tail}` : 'tag', title: `${name} 확인표${tail && `, 끝자리 ${tail}`}`,
    description: `파는 사람이 라벨에서 읽은 반쪽이에요. ${half(result)}. 받는 날 나머지 반쪽을 맞춰 보세요.`,
  }),
  cut: () => ({ image: 'tag', title: '링크가 잘렸어요', description: '파는 사람에게 확인표 링크를 다시 받아 주세요.' }),
  label: () => ({ image: 'label', title: '라벨 사진에서 번호 읽고 리콜 대상 확인', description: '유모차, 카시트, 보조배터리, 전동킥보드 라벨을 찍으면 사진에서 번호를 읽어 리콜 공지의 대상인지 견줘요. 사진은 기기 밖으로 나가지 않아요.' }),
  model: ({ id, name, look, answer }) => ({
    image: id, title: answer || `${name} 리콜 대상 확인`,
    description: `${name} 리콜 공지의 대상과 할 일. ${look ? `확인할 것: ${look}` : '판매자에게 물어볼 문장도 있어요.'}`,
  }),
  brand: ({ slug, name, models }) => ({
    image: `b-${slug}`, title: `${name} 리콜 공지와 AI 답에 나온 주`,
    description: `${models} 리콜 공지가 나온 뒤 AI 답에 몇 주나 나왔는지, 그 답의 근거 글은 누가 썼는지, ${name} 이름이 적힌 공지는 무엇인지 모았어요.`,
  }),
  kind: ({ slug, name, models, notices }) => ({
    image: slug, title: `리콜 공지가 있는 ${name}, AI 답에는 몇 주나 나왔나`,
    description: `${models}. 리콜 공지 뒤 AI 답에 나온 주와 근거 글 수, ${name} 리콜 공지 ${notices}건을 모았어요.`,
  }),
  question: ({ image, text, asked, names }) => ({
    image, title: `${text}${/[?.!]$/.test(text) ? '' : ':'} AI 답과 리콜 공지`,
    description: names.length ? `AI ${asked}곳의 답에 나온 ${names.join(', ')}에 리콜 공지가 있어요. 내 물건이 대상인지 확인하세요.`
      : `'${text}'에 AI ${asked}곳이 먼저 말한 이름과 인용한 글이에요. 이번 주 답에서 리콜 공지와 짝이 맞는 모델은 찾지 못했어요.`,
  }),
  reach: ({ notices, naming, told, total, warned }) => ({
    image: 'reach', title: `리콜 소식은 AI 답까지 왔나${total > 0 ? `, 답 ${total}개 중 ${warned}개` : ''}`,
    description: total > 0 ? `리콜 공지 ${notices}건이 나온 뒤 그 모델을 적은 근거 글 ${naming}개 중 리콜도 적은 글은 ${told}개, 그 모델을 말한 AI 답 ${total}개 중 리콜을 말한 답은 ${warned}개예요. 글과 답을 하나씩 볼 수 있어요.`
      : '리콜 공지에 나온 모델을 말한 AI 답과 그 답이 근거로 든 글을 하나씩 세요.',
  }),
  find: ({ q }) => ({ image: 'home', title: `${q} 찾은 결과`, description: `${q}에 대한 AI 답과 리콜 공지를 찾은 결과` }),
  read: () => ({ image: 'read', title: 'AI 답 붙여 넣고 리콜 공지 찾기', description: 'ChatGPT, Gemini, 클로드에게 받은 추천 답을 붙여 넣으면 그 모델에 정부 리콜 공지가 있는지 찾아 드려요.' }),
  about: () => ({ image: 'about', title: '방법과 자료', description: 'AI 답과 리콜 공지를 어떻게 맞춰 보는지, 자료를 어디서 언제 가져왔는지 적었어요.' }),
};

/** 보여 줄 화면이 없을 때 하는 말. 답이 비었거나 GenRank가 늦고 멈췄을 때 하는 말은 genrank.js의 SAYS에 있다 */
const SORRY = {
  400: ['주소를 읽지 못했어요', '주소를 다시 확인해 주세요.'],
  404: ['없는 화면이에요', '주소가 바뀌었거나 잘못 적혔어요. 물건 이름으로 다시 찾아보세요.'],
  413: ['글이 너무 길어요', `${MAX_CHARS.toLocaleString('ko')}자까지 읽을 수 있어요. 모델 이름이 있는 부분만 붙여 넣어 주세요.`],
  500: ['화면을 만들지 못했어요', '잠시 뒤 다시 열어 주세요.'],
};

export function createApp(api = createClient()) {
  const counts = createCounts(api), pages = createPages(api, counts), fileAt = createFiles(counts);

  return async function handle(req, res) {
    const base = baseUrl(req);
    const send = (status, type, body, extra) => {
      res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const go = (to, extra) => send(303, 'text/plain', '', { Location: to, ...extra });
    const page = (status, p, extra) => send(status, 'text/html; charset=utf-8', layout({ base, path: '/', ...p, title: `${p.title} | 누가 그래` }), { ...(p.label && LABEL_HEADERS), ...extra });
    const sorry = (status, [title, text] = SORRY[status], extra) => page(status, { title, description: text, noindex: true, body: problem({ heading: title, text, models: status === 503 }) }, { 'Cache-Control': 'no-store', ...extra });

    let url;
    try { url = new URL(req.url, 'http://local'); } catch { return sorry(400); }

    // 글을 받는 화면은 셋이다: 라벨 번호를 적는 /ask/이름과 /tag/이름, AI 답을 붙여 넣는 /read
    const reading = /^\/(ask|tag)\/[a-z0-9-]+$/.exec(url.pathname)?.[1], takes = reading || url.pathname === '/read';
    const posting = req.method === 'POST' && takes;
    if (!posting && req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain; charset=utf-8', 'GET만 받아요.', { Allow: takes ? 'GET, HEAD, POST' : 'GET, HEAD' });

    try {
      const at = screenAt(url.pathname);
      let typed;
      if (posting) {
        typed = await sent(req, reading ? 'v' : 'answer', reading ? LONGEST : MAX_CHARS);
        if (typed === null) return sorry(413, reading ? [SORRY[413][0], '라벨 번호 하나만 적어 주세요.'] : SORRY[413], { Connection: 'close' });
        const pair = reading && pairs.find((p) => p.id === at.id && p.check), token = pair && makeTag(pair.check, typed);
        // 번호 전체는 여기서 끝난다. 다음 주소에는 결과, 끝자리, 확인한 날만 남는다
        if (token) return go(reading === 'ask' ? `/ask/${at.id}?r=${token}` : `/tag/${at.id}?${new URLSearchParams([['r', url.searchParams.get('r') ?? ''], ...(url.searchParams.has('sample') ? [['sample', '1']] : []), ['b', token]])}`, { 'Cache-Control': 'private, no-store' });
      } else {
        const file = await fileAt(url.pathname, base);
        if (file) return send(200, file.type, file.body, file.headers);
      }
      const p = at && await pages[at.screen]({ id: at.id, url, base, typed });
      if (!p || (posting && p.redirect)) return sorry(404);
      if (p.redirect) return go(p.redirect);
      const own = posting || ['v', 'r', 'b'].some((name) => url.searchParams.has(name)); // 주소나 화면에 그 사람의 번호가 있다
      return page(200, { path: url.pathname, ...HEADS[p.screen ?? at.screen](p.head), ...p }, { 'Cache-Control': own ? 'private, no-store' : p.partial ? 'no-store' : 'public, max-age=300' });
    } catch (err) {
      if (err.status === 404) return sorry(404, SAYS.gone);
      if (err.status) return sorry(503, SAYS.none, { 'Retry-After': String(err.retryAfter ?? 60) });
      console.error('page error', url.pathname, err.message);
      return sorry(500);
    }
  };
}
