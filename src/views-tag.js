// 확인표 화면. 맨 위에는 AI 답에서 센 수(GenRank), 그 아래에는 가로로 가른 번호 하나가 있다.
// 번호의 위쪽 반은 파는 사람이 사기 전에(/ask), 아래쪽 반은 사는 사람이 받는 날에(/tag) 읽는다.
import { html } from './html.js';
import { SAYS } from './genrank.js';
import { pairs } from './recalls.js';
import { STAMP, checkItem, todayKst } from './check.js';
import { joined, perUnit, tailLength, withFixed } from './tag.js';
import { SAMPLE_PAIR, action, aiSays, contactBox, countsOnly, day, fallbackNote, heard, lookAgain, message, noticeLink, onLabel, out, sampleLabel, saveButton, scan, scanNote, unbroken } from './parts.js';

/** 결과를 문장으로. said는 화면에서, told는 남에게 보낼 글에서 쓴다 */
export const RESULT = {
  target: { said: '리콜 대상이에요', told: '리콜 대상으로 나왔어요' },
  maybe: { said: '공지의 대상 번호예요', told: '공지의 대상 번호로 나왔어요' },
  outside: { said: '공지의 대상 범위 밖이에요', told: '공지의 대상 범위 밖으로 나왔어요' },
};
const bad = (tag) => STAMP[tag.result].tone === 'bad';

/** 가로로 가른 번호의 한쪽. 화면 낭독기는 옆의 글로 같은 번호를 읽는다. 아직 안 읽은 쪽은 8의 자국만 옅게 보인다. */
const half = (side, { digits, places, id }) => html`<span class="half ${side}" aria-hidden="true"><span${id && html` id="${id}"`}>${digits || '8'.repeat(places)}</span></span>`;

const stub = (side, { words, form, mark, ...rest }) => {
  const [text, box, cut] = [html`<div class="words">${words}</div>`, form && html`<div class="form">${form}</div>`, half(side, rest)];
  return html`<section class="stub ${side}${!rest.digits && ' blank'}">${side === 'up' ? [text, box, cut] : [cut, text, box]}${mark}</section>`;
};

/** 확인표 한 장: AI가 그래, 파는 사람이 그래, 라벨이 그래. state는 두 반쪽의 사이: apart(아직), joined(이어짐), differ(다름). beside는 휴대폰에서도 숫자를 글 옆에 둔다는 뜻이다 */
export const ticket = ({ ai, state = 'joined', big = true, beside, places, up, down }) => html`<div class="ticket ${state}${big && ' big'}${beside && ' beside'} p${places}">
${ai && aiSays(ai)}
${stub('up', { places, ...up })}
${stub('down', { places, ...down })}
</div>`;

export const stamp = ({ result }) => html`<b class="stamp ${STAMP[result].tone}">${STAMP[result].text}</b>`;
const dated = (pair) => pair.check.type === 'bought-by';
/** 마지막 목소리. 산 날짜는 라벨이 아니라 영수증에 있다. */
export const lastWord = (pair) => (dated(pair) ? '영수증이 그래' : '라벨이 그래');
/** 아직 비어 있는 아래 반쪽을 파는 사람에게 보여 줄 때 */
const waiting = (pair) => html`<h2>${lastWord(pair)}</h2><p>받는 날 사는 사람이 읽을 반쪽이에요.</p>`;
/** 부속품이 대상인 공지는 그 부속품까지 부른다 */
export const thing = (pair) => (pair.part ? `${pair.name} ${pair.part}` : pair.name);

/** 반쪽에 적힌 것을 글로. 인증번호와 산 날짜는 다 적고, 물건마다 다른 번호는 끝자리만 적는다. */
const readOut = ({ check }, { whole, tail }) => {
  if (check.type === 'bought-by') return `산 날짜 ${day(whole)}`;
  if (check.type === 'code') return `${check.code.includes('-') ? '인증번호' : '모델 번호'} ${whole}`;
  return tail ? `끝 세 자리 ${tail}` : '앞자리만 읽음';
};

/** 적은 값으로 표를 만들지 못한 까닭 */
const wrong = ({ check }, typed) => {
  const { head, text, like } = lookAgain(check, checkItem(check, typed));
  return html`<p class="wrong" role="alert"><b>${head}.</b> ${text}${like && html`<br>${like.name}: <b class="n">${like.number}</b>`}</p>`;
};

/** 라벨을 비추거나 번호를 적는 칸. 적은 번호는 판정에만 쓰고, 다음 주소에는 끝자리만 남는다. */
const readForm = (pair, { action, button, typed, fills }) => html`<form method="post" action="${action}">
${onLabel(pair) && scan()}
<label for="v">${dated(pair) ? '처음 산 날짜' : pair.check.label}</label>
<input type="hidden" id="m" value="${pair.id}">
<input id="v" name="v" value="${typed ?? ''}" required maxlength="60" autocomplete="off" ${dated(pair) ? html`type="date" min="2010-01-01" max="${todayKst()}"` : html`type="text" autocapitalize="characters" spellcheck="false" placeholder="예: ${pair.check.example}"`} data-fills="${fills}" data-places="${tailLength(pair.check)}">
${typed && wrong(pair, typed)}
<button>${button}</button>
</form>`;

const todo = (pair) => html`<p>${action(pair)}</p>${contactBox(pair, true)}`;

/** 사는 사람이 파는 사람에게 보낼 글. 링크를 못 여는 사람도 답할 수 있게 물어볼 것을 먼저 적는다. */
export const askMessage = (pair, base) => (pair.check
  ? `${pair.ask}\n${dated(pair) ? '날짜를 적으면' : '라벨을 비추면'} 대상인지 나오는 화면이에요: ${base}/ask/${pair.id}\n(안 열리면 ${dated(pair) ? '날짜만' : '번호나 라벨 사진만'} 보내 주셔도 돼요.)`
  : pair.ask);

/** 파는 사람이 사는 사람에게 보낼 글 */
const replyMessage = (pair, tag, token, base) => `${thing(pair)} 확인표예요. ${readOut(pair, tag)}, ${RESULT[tag.result].told}.\n받는 날 라벨로 나머지 반쪽을 맞춰 보세요: ${base}/tag/${pair.id}?r=${token}`;

/** /ask: 어떤 물건인지 고르는 화면 */
export const askList = () => html`
<p class="crumb"><a href="/">처음</a></p>
<h1>사기 전에, <span class="line">파는 사람에게 라벨을 부탁하세요</span></h1>
<p class="lead">궁금한 사람은 나인데 라벨은 파는 사람 집에 있어요. 물건을 고르면 그대로 보낼 글이 나와요.</p>
<ol class="steps">
<li><b>부탁해요.</b> 채팅에 글과 링크를 붙여 넣어요.</li>
<li><b>파는 사람이 라벨을 비춰요.</b> 대상인지 그 자리에서 나오고, 확인표 반쪽이 링크로 돌아와요.</li>
<li><b>받는 날 맞춰요.</b> 내가 라벨을 비춰 나머지 반쪽을 채워요. 번호가 다르면 그 자리에서 알아요. 사진만 받고 끝내면 모를 일이에요.</li>
</ol>
<h2>어떤 물건인가요?</h2>
<ul class="links">${pairs.map((p) => html`<li><a href="/m/${p.id}#ask">${p.name}</a> <span class="tag">${p.kind}</span></li>`)}</ul>
<p class="fine">목록에 없는 물건은 <a href="/label">라벨 번호로 공지 찾기</a>에서 찾아보세요.</p>`;

/** 파는 사람 화면 1: 라벨을 읽는다 */
export const askPage = ({ pair, typed, ai }) => html`
<h1>${thing(pair)}의 ${dated(pair) ? '산 날짜를' : '라벨 번호를'} <span class="line">부탁받으셨나요?</span></h1>
<p class="lead">${dated(pair) ? '처음 산 날짜를 적으면' : '라벨을 비추면'} 리콜 대상인지 나와요. 대상이면 어디서 고치거나 바꾸는지도 알려 드려요.</p>
${ticket({
    ai,
    state: 'apart',
    places: tailLength(pair.check),
    up: { id: 'live', words: html`<h2>파는 사람이 그래</h2><p>사기 전에 읽는 반쪽이에요.</p>`, form: readForm(pair, { action: `/ask/${pair.id}`, button: '확인표 만들기', typed, fills: 'live' }) },
    down: { words: waiting(pair) },
  })}
<h2>사는 사람에게 가는 것</h2>
<p>${perUnit(pair.check) ? '번호의 끝 세 자리' : dated(pair) ? '산 날짜' : '라벨의 인증번호나 모델 번호'}, 대상인지 여부, 확인한 날. 보내기 전에 먼저 보여 드려요.</p>
<p class="fine">${perUnit(pair.check) && '번호 전체는 보내지 않아요. '}적은 값은 대상인지 견주는 데만 쓰고 저장하지 않아요.</p>
${onLabel(pair) && scanNote}
<p class="fine">대상: ${pair.target} ${noticeLink(pair.notice)}</p>`;

/** 파는 사람 화면 2: 만든 반쪽을 보낸다 */
export const askedPage = ({ pair, tag, token, base, ai }) => html`
<h1>${thing(pair)}, <span class="line">${RESULT[tag.result].said}</span></h1>
<p class="lead">${bad(tag) ? '팔기 전에 할 일이 있어요. 아래에 적어 두었어요.' : '이제 사는 사람에게 반쪽을 보내세요.'}</p>
${ticket({
    ai,
    state: 'apart',
    places: tailLength(pair.check),
    up: { digits: tag.tail, words: html`<div class="whose"><h2>파는 사람이 그래</h2>${stamp(tag)}</div><p>${readOut(pair, tag)}<br><span class="fine">${day(tag.on)}, 사기 전 반쪽</span></p>` },
    down: { words: waiting(pair) },
  })}
${bad(tag) && html`<section>
<h2>대상이면 할 일</h2>
${todo(pair)}
<p id="fixed">교환이나 수리를 이미 받으셨나요?</p>
<p class="pick" role="group" aria-labelledby="fixed">${[['받았어요', true], ['아직이에요', false]].map(([text, fixed]) => html`<a href="/ask/${pair.id}?r=${withFixed(token, fixed)}"${tag.fixed === fixed && html` aria-current="true"`}>${text}</a>`)}</p>
</section>`}
<section>
<h2>사는 사람에게 보내기</h2>
${message(`send-${pair.id}`, replyMessage(pair, tag, token, base), { send: '반쪽 보내기', copy: '글과 링크 복사' })}
<p class="fine">링크에는 ${readOut(pair, tag)}, 결과, 확인한 날만 들어 있어요. 판매 글에 붙여 두어도 돼요.</p>
<p class="go"><a href="/ask/${pair.id}">다시 읽기</a><a href="/tag/${pair.id}?r=${token}">사는 분이신가요? 받은 표 열기</a></p>
</section>`;

/** 대상을 정한 것은 공지다. 표 아래에 그 기준과 원문을 적는다. */
const noticeSays = ({ pair, week, savedAt }) => html`<section>
<h2>공지가 그래</h2>
<p>대상은 ${pair.target.replace(/\.$/, '')}. <span class="fine">${noticeLink(pair.notice)}</span></p>
${savedAt ? fallbackNote(savedAt) : !week && html`<p class="note">${SAYS.noneBut('번호는 그대로 맞춰 볼 수 있어요.')}</p>`}
</section>`;

/** 두 반쪽을 견준 말. 끝자리가 같다는 것까지만 말하고, 같은 물건이라고 하지 않는다. */
function compared(pair, seller, mine) {
  const same = joined(seller, mine);
  const own = `내가 읽은 ${dated(pair) ? '날짜로는' : '번호로는'} ${RESULT[mine.result].said}.`;
  if (same === null) return { state: 'apart', head: '이어 볼 끝자리가 없어요', text: `앞자리만 읽혀 같은 물건인지는 알 수 없어요. ${own}` };
  if (!same) {
    const why = seller.tail === mine.tail ? '끝자리는 같은데 결과가 달라요.' : `파는 사람은 ${seller.tail}, 나는 ${mine.tail}.`;
    return { state: 'differ', head: '번호가 달라요', text: `${why} 잘못 읽었거나 다른 물건일 수 있으니 한 번 더 비춰 보세요. ${own}` };
  }
  if (dated(pair)) return { state: 'joined', head: '날짜가 이어졌어요', text: `파는 사람이 말한 날짜와 같아요. ${own}` };
  const limit = perUnit(pair.check) ? '파는 사람이 읽은 라벨과 끝 세 자리가 같아요.' : '파는 사람이 읽은 번호와 같아요. 같은 모델이면 모두 같은 번호라, 같은 물건인지까지는 알려 주지 않아요.';
  return { state: 'joined', head: '번호가 이어졌어요', text: `${limit} ${own}` };
}

/** 첫 화면에서 눌러 볼 수 있는 견본 표. 판매자가 읽은 번호는 대상 범위 바로 밖의 142AA0062239다. */
export const sampleTag = (today) => `/tag/${SAMPLE_PAIR}?r=o.239.${today.replaceAll('-', '')}&sample=1`;

/** 첫 화면에서 부탁과 답이 채팅에 어떻게 오가는지 보이는 그림. 글과 확인표는 실제로 보내는 것과 같고, 답은 견본이다. */
export function chat(pair, base, today) {
  const sample = sampleTag(today), tag = { tail: '239', result: 'outside' };
  return html`<ol class="chat">
<li class="me"><p class="fine">사기 전에 내가 보내는 글</p>
<p class="bubble">${unbroken(pair.ask.split(/(?<=\?) /)[0])} <a href="/ask/${pair.id}">${base.replace(/^https?:\/\//, '')}/ask/${pair.id}</a></p></li>
<li><p class="fine">파는 사람이 라벨을 비추면 돌아오는 답 (견본)</p>
<div class="bubble"><a href="${sample}"><img src="/og/half/${tag.result}-${tag.tail}.png" width="1200" height="630" decoding="sync" alt="확인표의 위쪽 반. 번호 ${tag.tail}의 윗부분만 보인다"></a>
<p>${thing(pair)} 확인표예요. ${readOut(pair, tag)}, ${RESULT[tag.result].told}.</p></div></li>
<li><b>받는 날</b> 내가 라벨을 비춰 나머지 반쪽을 채워요. 번호가 다르면 그 자리에서 알아요. 사진만 받고 끝내면 모를 일이에요.</li>
</ol>
<p class="go"><a href="/ask">부탁 링크 만들기</a><a href="${sample}">견본 표 맞춰 보기</a></p>`;
}

const SAMPLE = html`<p class="note"><b>견본이에요.</b> 실제 판매자가 보낸 표가 아니에요. 받은 사람이 되어 맞춰 보세요.</p>`;

/** 사는 사람 화면. 받은 반쪽을 보고, 받는 날 라벨을 읽어 맞춘다. */
export function tagPage({ pair, seller, mine, token, typed, sample, tries, ...rest }) {
  const here = `/tag/${pair.id}?r=${token}${sample ? '&sample=1' : ''}`;
  const both = mine && compared(pair, seller, mine);
  const fixed = seller.fixed === null ? '' : seller.fixed ? '교환이나 수리를 받았대요' : '교환이나 수리는 아직이래요';
  const up = { digits: seller.tail, words: html`<div class="whose"><h2>${sample ? '견본 판매자가' : '파는 사람이'} 그래</h2>${stamp(seller)}</div><p>${readOut(pair, seller)}${fixed && html`<br>${fixed}`}<br><span class="fine">${day(seller.on)}, <span class="line">사기 전 반쪽</span></span></p>` };
  const down = mine
    ? { digits: mine.tail, words: html`<div class="whose"><h2>${lastWord(pair)}</h2>${stamp(mine)}</div><p>${readOut(pair, mine)}<br><span class="fine">${day(mine.on)}, 받는 날 반쪽</span></p>` }
    : { id: 'live', words: html`<h2>${lastWord(pair)}</h2><p>받는 날 내가 읽는 마지막 답이에요.</p>`, form: readForm(pair, { action: here, button: '맞춰 보기', typed, fills: 'live' }) };
  return html`
${sample && SAMPLE}
<h1>${both ? both.head : html`${thing(pair)}, <span class="line">파는 사람은 ${bad(seller) ? '대상이래요' : '대상이 아니래요'}</span>`}</h1>
<p class="lead">${both ? both.text : `받는 날 ${dated(pair) ? '영수증 날짜를 적어' : '라벨을 비춰'} 나머지 반쪽을 맞춰 보세요.`}</p>
${ticket({ ai: countsOnly(heard(rest.row, rest.week)), state: both?.state ?? 'apart', beside: !both, places: tailLength(pair.check), up, down })}
${sample && html`<div>${!mine && sampleLabel('견본 라벨 비춰 보기')}<p class="fine">견본 라벨의 번호는 142AA0062238이라 다르고, 142AA0062239를 적으면 이어져요.</p><p class="go"><a href="${here}&b=${tries.same}">이어진 표 보기</a><a href="${here}&b=${tries.other}">다른 표 보기</a></p></div>`}
${mine && html`<p class="go"><a href="${here}">다시 맞춰 보기</a>${saveButton({ pair, week: rest.week, result: mine.result })}</p>`}
${bad(mine ?? seller) && html`<section><h2>대상이면 할 일</h2>${seller.fixed === true && html`<p>파는 사람은 교환이나 수리를 받았다고 했어요. 내역을 함께 보여 달라고 하세요.</p>`}${todo(pair)}</section>`}
${noticeSays({ pair, ...rest })}
<p class="fine">받은 반쪽은 보낸 사람이 적은 것이고 저희가 보증하지 않아요. 그래서 받는 날 ${dated(pair) ? '영수증을' : '실물 라벨을'} 한 번 더 읽어요.${!mine && ' 적은 값은 견주는 데만 쓰고 저장하지 않아요.'}</p>
${!mine && onLabel(pair) && scanNote}`;
}

/** 주소가 잘려 온 표 */
export const cutPage = ({ pair }) => html`
<h1>링크가 잘렸어요</h1>
<p class="lead">파는 사람에게 링크를 다시 받아 주세요. 주소 끝까지 복사해야 반쪽이 보여요.</p>
<p class="go"><a href="/m/${pair.id}">${pair.name} 리콜 공지 보기</a><a href="/ask/${pair.id}">라벨을 직접 읽기</a></p>`;
