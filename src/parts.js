// 여러 화면이 함께 쓰는 조각: 문서 틀, 날짜와 링크, 저장 단추, 라벨 비추기
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { html, safeUrl } from './html.js';
import { SAYS } from './genrank.js';
import { KINDS_BY_CATEGORY, NOTICES_CHECKED_ON, OFFICIAL_SEARCH, noticesAbout, pairs } from './recalls.js';
import { pickQuote } from './said.js';
import { bare, blur, clean, decided } from './check.js';

// 파일이 바뀌면 주소도 바뀌게 해, 브라우저가 지난 모양을 쓰지 않게 한다
const file = (name) => `/${name}?${createHash('sha256').update(readFileSync(new URL(`../public/${name}`, import.meta.url))).digest('hex').slice(0, 8)}`;
const [CSS, JS, MINE, LABEL] = ['style.css', 'app.js', 'mine.js', 'label.js'].map(file);

/** 라벨에 적힌 번호로 가리는 모델. 산 날짜는 라벨에 없다. */
export const onLabel = (pair) => Boolean(pair.check) && pair.check.type !== 'bought-by';
/** 사진에서 읽은 번호의 모양을 견줄 규칙. 화면의 글보다 앞서지 않게 문서 맨 끝에 둔다. */
const RULES = JSON.stringify(Object.fromEntries(pairs.filter(onLabel).map((p) => [p.id, p.check])));

export const GENRANK = 'https://www.genrank.com/ko-kr';
export const day = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };
export const list = (names) => names.join(', ');
export const shortDay = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}/${d}`; };
/** 인용한 글에는 광고 글도 있어 nofollow를 붙인다. 자료의 출처인 GenRank와 공지 원문에는 붙이지 않는다. */
const SOURCE = /^https:\/\/(www\.(genrank\.com|safetykorea\.kr|gov\.uk|ccpc\.ie)|recalls-rappels\.canada\.ca)\//;
export const out = (url, text) => html`<a href="${safeUrl(url)}" rel="${SOURCE.test(url) ? 'noopener' : 'noopener nofollow'}" target="_blank">${text}<span class="sr"> (새 창)</span></a>`;
/** 줄 끝에서 갈라지면 안 되는 말: 이름, 날짜, 출처. 보내거나 복사하는 글자는 그대로다. */
export const whole = (text) => html`<span class="n">${text}</span>`;
export const wholes = (names) => names.map((name, i) => html`${i > 0 && ', '}${whole(name)}`);
export const CREDIT = whole('출처: GenRank.com');
/** 'Serial No.를'은 점 뒤에서 갈라진다 */
export const unbroken = (text) => text.split(/(\S*No\.\S*)/).map((part, i) => (i % 2 ? whole(part) : part));
/** 질문 제목의 '인기 있는', '쓸 수 있는', '추천해 줘'가 두 줄로 갈라지지 않게 */
export const together = (text) => text.split(/(\S+(?: 수)? 있는|\S+ 줘)/).map((part, i) => (i % 2 ? whole(part) : part));
/** 공지한 날과 함께 적은 공지 원문 링크 */
export const noticeLink = ({ url, announced }, what = '리콜 공지') => out(url, whole(`${day(announced)} ${what}`));
export const genrankQuestion = (slug) => `${GENRANK}/q/${encodeURIComponent(slug)}`;
export const genrankName = (slug) => `${GENRANK}/e/${encodeURIComponent(slug)}`;
export const genrankKind = (key) => `${GENRANK}/c/${encodeURIComponent(key)}`;
export const RELATION = {
  same: '',
  part: '본체가 아니라 부속품이 대상',
  series: '시리즈 중 일부가 대상',
};

export function layout({ title, description, path, base, body, image = 'home', noindex = false, label = false, wide = false }) {
  const url = `${base}${path}`;
  return html`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
${noindex ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="누가 그래">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${base}/og/${image}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#171715" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/nuga-sans-bold.woff2" as="font" type="font/woff2" crossorigin>
${`${body}`.includes('"half ') && html`<link rel="preload" href="/fonts/nuga-mono-bold.woff2" as="font" type="font/woff2" crossorigin>
`}<link rel="stylesheet" href="${CSS}">
<script src="${JS}" defer></script>
<script src="${MINE}" type="module"></script>
${label && html`<script src="${LABEL}" type="module"></script>`}
</head>
<body${wide && html` class="wide"`}>
<a class="skip" href="#main">본문으로 가기</a>
<header class="top"><a class="logo" href="/">누가 그래</a>${out(GENRANK, html`<span class="more">AI 답 </span>${CREDIT}`)}<a href="/about">방법과 자료</a></header>
<main id="main">
${body}
</main>
<footer>
<p>AI 답과 인용한 글: ${out(GENRANK, CREDIT)}. 리콜 공지: ${out(OFFICIAL_SEARCH, '국가기술표준원 제품안전정보센터')}, ${whole(`${day(NOTICES_CHECKED_ON)}에 확인.`)}</p>
<p>공지를 못 찾았다고 해서 안전하다는 뜻은 아니에요. 지금 파는 제품이 대상인지는 판매처에 확인하세요.</p>
</footer>
${label && html`<div id="rules" data-rules="${RULES}" hidden></div>`}
</body>
</html>`.toString();
}

/** 물건 이름 뒤에 ( )로 붙은 인증 품목. '유모차(유모차)'처럼 앞말을 되풀이할 뿐이라 제목에서는 뺀다. */
const CERT_KIND = /\s*\((?:전지\(충전지만 해당\)|전기담요 및 매트,? 전기침대|전동보드|스케이트보드|이륜자전거|유모차|유아용 침대|유아용 섬유제품|자동차용 어린이 보호장치)\)$/;

/**
 * 공지 목록 한 줄의 이름: 브랜드와 물건. 한쪽에 다른 쪽이 이미 적혀 있으면 한 번만 쓴다.
 * 브랜드가 적히지 않은 공지는 '유모차'만 여러 줄 이어지지 않게 모델을 함께 적는다.
 */
export function noticeName({ brand, item, model, kind }) {
  const misplaced = /^전기(?:자전거|요)/.test(brand); // 브랜드 칸에 물건 이름을 적은 공지가 둘 있다
  const thing = misplaced ? brand : item.replace(CERT_KIND, '');
  if (/\p{L}/u.test(brand) && !misplaced) { // 상표 번호만 적은 칸은 쓰지 않는다
    const [first] = brand.replace(/^\(주\)\s*/, '').split(/[\s(]/);
    return first && thing.toLowerCase().includes(first.toLowerCase()) ? thing : brand.includes(thing) ? brand : `${brand} ${thing}`;
  }
  const own = modelText(model).replace(/\s*\((?:제품|전지)\s*:.*$/, ''); // '(전지 : …)' 같은 덧붙임은 뺀다
  if (!own) return thing;
  const words = [...thing.split(' '), kind].map((w) => w.slice(-2));
  // 모델 칸에 '몽구플러스카시트'처럼 물건 이름까지 적혀 있으면 그것만 쓴다
  return /[가-힣]/.test(own) && words.some((w) => own.includes(w)) ? own : `${thing} ${own}`;
}
/** 공지의 모델 칸. '(품명)' 같은 말머리와 ①②를 떼고, '표시사항 누락'처럼 적히지 않은 칸은 비운다. */
export const modelText = (model) => (/누락|^[^\p{L}\d]*$/u.test(model) ? '' : model.replace(/^\((?:품명|제품명)\)\s*/, '').replace(/[①-⑳]/g, '').replace(/ \| /g, ', '));

/** GenRank의 이 물건 종류 화면. 이름은 우리가 공지를 모은 종류로 적는다. */
export const kindName = (key) => (KINDS_BY_CATEGORY[key] ?? ['이 물건']).join('·');
export const kindLink = (key) => out(genrankKind(key), html`GenRank.com에서 ${whole(kindName(key))} 종류 보기`);

/** 첫 목소리: 이 모델을 말한 AI 답과 그중 리콜을 말한 답. GenRank에서 받은 답이 하나도 없으면 비운다. 공지가 그 주보다 늦게 나왔으면(early) 리콜을 말했는지는 따지지 않는다. */
export const heard = (row, week, { short = true, at } = {}) => week && { name: row.pair.name, week, weeks: row.weeks, at, early: week <= row.pair.notice.announced, said: row.answers.length, warned: row.answers.filter((a) => a.warned).length, kind: row.answers[0]?.category, line: spoken(row, week, short) };
/** 띠의 둘째 줄: AI가 이 모델을 두고 한 말 한 문장. 떼어 보일 문장이 없으면 까닭을 적는다. */
const spoken = ({ pair, answers }, week, short) => {
  const a = pickQuote(answers, { short });
  if (a) return { text: `“${a.quote.text}”`, ai: a.week === week ? a.ai : `${a.ai} ${shortDay(a.week)}`, at: genrankQuestion(a.slug) };
  return { text: !answers.length ? '' : pair.relation === 'series' ? '시리즈 이름으로 말한 답이에요. 리콜된 것은 그중 일부 모델이에요.' : '이 모델만 두고 한 짧은 문장은 없어요. 답 원문은 GenRank.com에 있어요.' };
};
/** 띠에 센 수만 둔다. 결과 화면은 전화 단추까지, 받은 표는 '라벨 찍기'까지 한 화면에 들어온다. 시리즈 이름으로 말했다는 알림은 남긴다 */
export const countsOnly = (ai) => ai && { ...ai, line: ai.line.ai ? null : ai.line };
const heardAt = (kind) => (KINDS_BY_CATEGORY[kind] ? genrankKind(kind) : GENRANK);
/** 그 링크가 여는 화면. 눈에는 'GenRank.com'만 보이고 화면 낭독기가 이 말까지 읽는다 */
const heardIn = (kind) => (KINDS_BY_CATEGORY[kind] ? ` ${kindName(kind)} 종류의 답` : '');
/** 이름에 을이나 를을 붙인다. 숫자나 영어로 끝나는 이름은 모두 모음으로 읽힌다(요요3 쓰리, 에어2 투, FD 에프디). */
const withObject = (name) => {
  const last = name.charCodeAt(name.length - 1) - 0xac00;
  return name + (last >= 0 && last < 11172 && last % 28 ? '을' : '를');
};
/** 몇 주 동안 누구를 말한 답인지. 질문 화면의 띠는 그 주 답만 세므로 주 수가 없다. */
const counted = ({ name, weeks }) => `${weeks > 1 ? `${weeks}주 동안 ` : ''}${withObject(name)}`;
/** 물건을 고르는 칸마다 적어 두는 같은 값. 고르면 첫 화면의 띠가 이 값으로 바뀐다. */
export const heardData = (h) => h && html` data-of="${counted(h)}" data-said="${h.said}" data-warned="${h.warned}" data-at="${heardAt(h.kind)}" data-where="${heardIn(h.kind)}"`;
/** 확인표와 질문 화면의 검은 띠. 화면을 열 때마다 GenRank API의 답에서 센 값이다. swaps는 고른 물건에 따라 app.js가 둘째 줄을 바꿔 쓴다는 뜻이라 빈 줄도 남긴다. */
export const aiSays = ({ name, said, warned, week, weeks, kind, line, at, early, swaps }, h = 'h2') => html`<div class="ai">
<${h}>AI가 그래</${h}><p>${out(at ?? heardAt(kind), html`GenRank.com<span class="sr where">${at ? ' 이 질문의 답' : heardIn(kind)}</span>`)} ${shortDay(week)} 주</p>
${(line?.text || swaps) && html`<p class="quote"${!line?.text && ' hidden'}><span>${line?.text}</span>${(line?.ai || swaps) && html` <a href="${line?.at ?? GENRANK}" rel="noopener" target="_blank"${!line?.ai && ' hidden'}><span class="by">${line?.ai}</span><span class="sr"> 답 원문, GenRank.com (새 창)</span></a>`}</p>
`}<dl><div><dt><span class="of">${counted({ name, weeks })}</span> 말한 답</dt><dd><b class="said">${said}</b>개</dd></div>
<div${(said === 0 || early) && ' hidden'}><dt>그중 리콜을 말한 답</dt><dd><b class="warned">${warned}</b>개</dd></div></dl>
</div>`;

const dayOf = (at) => day(new Date(at + 9 * 3600e3).toISOString().slice(0, 10));
export const fallbackNote = (at) => html`<p class="note">${SAYS.saved(whole(dayOf(at)))}</p>`;
/** 평소에도 언제 받은 값인지, API가 멈추면 무엇이 나오는지 미리 적는다 */
export const receivedNote = (at) => html`<p class="fine">${dayOf(at)}에 GenRank API에서 받은 답이에요. 새 주 답이 나오면 다시 세고, API가 멈추면 마지막으로 받은 답과 그날을 여기에 적어요.</p>`;

/** 센 답을 질문마다 모은 것. 숫자를 누구나 GenRank 원문에서 다시 셀 수 있게 주마다 한 줄씩 AI 이름을 적는다. */
export const answerList = (answers) => html`<ul class="answers">${[...Map.groupBy(answers, (a) => a.slug)].map(([slug, own]) => html`<li>${out(genrankQuestion(slug), own[0].text)}
<ul class="by-week">${[...Map.groupBy(own, (a) => a.week)].sort(([a], [b]) => a.localeCompare(b)).map(([week, said]) => html`
<li><span class="week">${shortDay(week)}<span class="sr"> 주</span></span> <span>${wholes(said.map((a) => (a.warned ? `${a.ai}(리콜 말함)` : a.ai)))}</span></li>`)}</ul></li>`)}</ul>`;

/** 한 목소리. 이름은 왼쪽에, 센 값과 근거는 오른쪽에 둔다. */
export const voice = ({ who, id, head, body }) => html`<section class="voice" aria-labelledby="${id}">
<div class="says"><p class="who">${who}</p><h2 id="${id}">${head}</h2></div>
<div class="told">${body}</div>
</section>`;

/** 저장 단추. 저장하는 순간의 주와 공지 번호를 기준으로 적어 두고, 그 뒤에 달라진 것을 알려 준다. */
export const saveButton = ({ pair, name, thing, week, known, result, look = 'plain' }) => html`<button class="${look}" type="button" data-save data-id="${pair?.id ?? ''}" data-name="${pair?.name ?? name}" data-thing="${thing ?? ''}" data-week="${week ?? ''}" data-checked="${NOTICES_CHECKED_ON}" data-notices="${(pair ? noticesAbout(pair) : known).join(',')}" data-result="${decided(result) ? result : ''}" disabled>내 물건으로 저장</button>`;

// 항공사가 직접 낸 공지. 2026-12-31에 두 글을 열어 읽었다. 두 글 모두 2026년 10월 2일에 올라왔다.
const NO_FLIGHT = [
  { name: '제주항공 공지', url: 'https://www.jejuair.net/ko/customerServiceCenter/noticeDetail.do?billboardNo=0000000773' },
  { name: '에어서울 공지', url: 'https://flyairseoul.com/CW/ko/noticeContent.do?seq=11159&pageNo=1' },
];
const flightLinks = () => html`<span class="fine">${NO_FLIGHT.map((n, i) => html`${i > 0 && ', '}${out(n.url, n.name)}`)} (2026년 10월 2일)</span>`;
/** 리콜 대상 보조배터리는 비행기에 못 싣는다. 직접 읽은 두 항공사만 말하고, 다른 곳은 타기 전에 확인하라고 적는다. */
export const flightNote = (kind) => kind === '보조배터리' && html`<span id="flight">제주항공과 에어서울은 리콜 대상 보조배터리를 비행기에 싣지 못하게 해요. 에어서울은 공항에서 나오면 거둬서 버릴 수 있다고 적었어요. 다른 항공사는 타기 전에 확인하세요.</span> ${flightLinks()}`;
/** 결과 안의 한 줄. 자세한 말은 같은 화면의 flightNote에 있다. */
export const flightLine = (kind) => kind === '보조배터리' && html`<p>제주항공과 에어서울 비행기에는 못 실어요. <a href="#flight">항공사 공지 보기</a></p>`;

export const contactLine = ({ who, tel }) => html`${who} <a href="tel:${tel}">${tel}</a>`;
/** 공지에 적힌 문의처. 대상이면(call) 그 자리에서 걸 수 있게 번호를 단추로 둔다 */
export const contactBox = ({ contact }, call) => contact && (call
  ? html`<div class="call"><p class="fine">공지에 적힌 문의처: ${contact.who}</p>
<a class="button" href="tel:${contact.tel}">전화하기 ${contact.tel}</a></div>`
  : html`<p><b>공지에 적힌 문의처</b><br>${contactLine(contact)}</p>`);
/** 공지에 적힌 조치. 대상인지 이미 가려진 자리에서 쓰므로 '대상이면'을 뺀다 */
export const action = (pair) => pair.todo.replace(/^대상이면 /, '');

const LIKE = { serial: '대상 번호의 예', prefix: '대상 번호의 앞자리', code: '대상 번호' };
/** 답을 내지 못한 값에 하는 말. 대상 번호와 비슷하면 '범위 밖'이라고 하지 않고 그 번호를 옆에 보여 준다. */
export const lookAgain = ({ type, example, hint = '' }, result) => (result === 'close'
  ? { head: '라벨을 한 번 더 봐 주세요', text: '대상 번호와 비슷한데 조금 달라요. 라벨과 한 글자씩 견줘 보세요. 라벨에도 이렇게 적혀 있으면 문의처에 물어보세요.', like: { name: LIKE[type], number: example } }
  : { head: '이 값으로는 가릴 수 없어요', text: `${type === 'bought-by' ? '' : '라벨에 적힌 대로 빠짐없이 적어 주세요. '}예: ${example}${hint && `. ${hint}`}` });

/** 대상 번호와 헷갈리기 쉬운 글자(B와 8, O와 0)에 색을 칠한다 */
export function twins(value, number) {
  const target = bare(number);
  let at = 0;
  return [...clean(value)].map((c) => {
    if (c === '-') return c;
    const t = target[at++];
    return t && c !== t && blur(c) === blur(t) ? html`<mark>${c}</mark>` : c;
  });
}

// 글자 읽는 프로그램의 크기. 받는 만큼 보여 줄 때 쓴다
const READER_BYTES = ['ort-wasm-simd-threaded.wasm.gz', 'ch_PP-OCRv4_det_infer.onnx', 'ch_PP-OCRv4_rec_infer.onnx', 'ch_ppocr_mobile_v2.0_cls_infer.onnx', 'ppocr_keys_v1.txt']
  .reduce((n, name) => n + statSync(new URL(`../public/label/${name}`, import.meta.url)).size, 0);

/** 라벨 비추기. 단추는 처음부터 제자리에 흐리게 있고 label.js가 다 오면 누를 수 있다. 손으로 적는 칸은 어느 화면에나 따로 있다. */
export const scan = (beside) => html`<div id="scan" data-bytes="${READER_BYTES}">
<div class="shoots">
<label class="shoot" for="photo">라벨 찍기${beside ? html`<span class="sr"> 또는 사진 고르기</span>` : ' 또는 사진 고르기'}</label>
<input class="sr" id="photo" type="file" accept="image/*" disabled>
${beside}</div>
<p id="state" role="status"></p>
<p id="step" class="fine"></p>
<p id="slow" class="fine" role="status"></p>
<div id="found"></div>
</div>`;

/** 라벨이 곁에 없는 사람이 눌러 볼 견본. 비추는 칸이 있는 화면에서만 켜진다. */
export const SAMPLE_PAIR = 'stokke-yoyo3';
/** 끝자리 하나만 다른 견본 번호 둘. 앞의 것은 리콜 대상이고 뒤의 것은 대상 범위 밖이다 */
export const SAMPLE_NUMBERS = ['142AA0062238', '142AA0062239'];
/** 첫 화면에서 한 번 누르면 앞의 번호가, 다시 누르면 뒤의 번호가 채워져 도장이 갈린다. */
export const trySample = html`<button class="second" type="button" id="try" data-value="${SAMPLE_NUMBERS[0]}" data-other="${SAMPLE_NUMBERS[1]}" disabled>견본으로 해 보기</button>
`;
export const sampleLabel = (text) => html`<button class="second" type="button" id="sample" data-model="${SAMPLE_PAIR}" data-src="/label/sample.png" disabled>${text}</button>
<figure id="sample-label" hidden><img src="/label/sample.png" width="1200" height="800" loading="lazy" alt="직접 그린 견본 라벨. Serial No. 142AA0062238"><figcaption class="fine">직접 그린 견본이에요. 실제 제품 라벨이 아니에요.</figcaption></figure>`;

/** 사진과 번호를 어떻게 다루는지. 비추는 칸 바로 아래에 늘 함께 둔다. */
export const scanNote = html`<p class="fine"><b>사진은 이 기기 밖으로 나가지 않아요.</b> 처음 한 번은 읽는 프로그램 20MB쯤을 받아요. 한 장 읽는 데 2~18초 걸렸어요(컴퓨터에서 잰 값). 공개된 라벨 사진 10장 중 8장은 모두 맞게 읽었고 2장은 한 글자씩 틀렸어요. 읽은 번호를 사진과 견줘 보고 고르세요.</p>`;

/** 그대로 보낼 글. 보내기와 복사 단추도 처음부터 제자리에 흐리게 있고, app.js가 되는 브라우저에서 켠다. */
export const message = (id, text, { send = '보내기', copy = '문장 복사' } = {}) => html`<p class="message" id="${id}">${unbroken(text)}</p>
<p class="send"><button type="button" data-share="${id}" disabled>${send}</button><button class="second" type="button" data-copy="${id}" disabled>${copy}</button></p>`;
