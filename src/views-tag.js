// 확인표 화면. 번호 하나를 가로로 갈라 위쪽 반은 파는 사람이 사기 전에(/ask), 아래쪽 반은 사는 사람이 받는 날에(/tag) 읽는다.
import { html } from './html.js';
import { pairs } from './recalls.js';
import { checkItem, todayKst } from './check.js';
import { joined, perUnit, tailLength, withFixed } from './tag.js';
import { SAMPLE_PAIR, contactLine, day, fallbackNote, kindLink, lookAgain, message, onLabel, out, sampleLabel, saveButton, scan, scanNote } from './parts.js';

const RESULT = {
  target: { stamp: '리콜 대상', tone: 'bad', said: '리콜 대상이에요', told: '리콜 대상으로 나왔어요' },
  maybe: { stamp: '대상 번호', tone: 'bad', said: '공지의 대상 번호예요', told: '공지의 대상 번호로 나왔어요' },
  outside: { stamp: '대상 범위 밖', tone: 'ok', said: '공지의 대상 범위 밖이에요', told: '공지의 대상 범위 밖으로 나왔어요' },
};
const bad = (tag) => RESULT[tag.result].tone === 'bad';

/** 가로로 가른 번호의 한쪽. 화면 낭독기는 옆의 글로 같은 번호를 읽는다. 아직 안 읽은 쪽은 8의 자국만 옅게 보인다. */
const half = (side, { digits, places, id }) => html`<span class="half ${side}" aria-hidden="true"><span${id && html` id="${id}"`}>${digits || '8'.repeat(places)}</span></span>`;

const stub = (side, { words, form, ...rest }) => {
  const [text, box, cut] = [html`<div class="words">${words}</div>`, form && html`<div class="form">${form}</div>`, half(side, rest)];
  return html`<section class="stub ${side}${!rest.digits && ' blank'}">${side === 'up' ? [text, box, cut] : [cut, text, box]}</section>`;
};

/** 확인표 한 장. state는 두 반쪽의 사이: apart(아직), joined(이어짐), differ(다름) */
export const ticket = ({ state = 'joined', big = true, places, up, down }) => html`<div class="ticket ${state}${big && ' big'} p${places}">
${stub('up', { places, ...up })}
${stub('down', { places, ...down })}
</div>`;

export const stamp = ({ result }) => html`<b class="stamp ${RESULT[result].tone}">${RESULT[result].stamp}</b>`;
const dated = (pair) => pair.check.type === 'bought-by';
const thing = (pair) => (pair.part ? `${pair.name} ${pair.part}` : pair.name);

/** 반쪽에 적힌 것을 글로. 인증번호와 산 날짜는 다 적고, 물건마다 다른 번호는 끝자리만 적는다. */
const readOut = ({ check }, { whole, tail }) => {
  if (check.type === 'bought-by') return `산 날짜 ${day(whole)}`;
  if (check.type === 'code') return `${check.code.includes('-') ? '인증번호' : '모델 번호'} ${whole}`;
  return tail ? `끝 세 자리 ${tail}` : '앞자리만 읽음';
};

/** 적은 값으로 표를 만들지 못한 까닭 */
const wrong = ({ check }, typed) => {
  const { head, text, like } = lookAgain(check, checkItem(check, typed));
  return html`<p class="wrong" role="alert"><b>${head}.</b> ${text}${like && html`<br>${like.name}: <b class="nowrap">${like.number}</b>`}</p>`;
};

/** 라벨을 비추거나 번호를 적는 칸. 적은 번호는 판정에만 쓰고, 다음 주소에는 끝자리만 남는다. */
const readForm = (pair, { action, button, typed, fills }) => html`<form method="post" action="${action}">
${onLabel(pair) && scan}
<label for="v">${dated(pair) ? '처음 산 날짜' : pair.check.label}</label>
<input type="hidden" id="m" value="${pair.id}">
<input id="v" name="v" value="${typed ?? ''}" required maxlength="60" autocomplete="off" ${dated(pair) ? html`type="date" min="2010-01-01" max="${todayKst()}"` : html`type="text" autocapitalize="characters" spellcheck="false" placeholder="예: ${pair.check.example}"`} data-fills="${fills}" data-places="${tailLength(pair.check)}">
${typed && wrong(pair, typed)}
<button>${button}</button>
</form>`;

const todo = (pair) => html`<p>${pair.todo.replace(/^대상이면 /, '')}</p>${pair.contact && html`<p><b>공지에 적힌 문의처</b><br>${contactLine(pair.contact)}</p>`}`;

/** 사는 사람이 파는 사람에게 보낼 글. 링크를 못 여는 사람도 답할 수 있게 물어볼 것을 먼저 적는다. */
export const askMessage = (pair, base) => (pair.check
  ? `${pair.ask}\n${dated(pair) ? '날짜를 적으면' : '라벨을 비추면'} 대상인지 바로 나오는 화면이에요: ${base}/ask/${pair.id}\n(안 열리면 ${dated(pair) ? '날짜만' : '번호나 라벨 사진만'} 보내 주셔도 돼요.)`
  : pair.ask);

/** 파는 사람이 사는 사람에게 보낼 글 */
const replyMessage = (pair, tag, token, base) => `${thing(pair)} 확인표예요. ${readOut(pair, tag)}, ${RESULT[tag.result].told}.\n받는 날 라벨로 나머지 반쪽을 맞춰 보세요: ${base}/tag/${pair.id}?r=${token}`;

/** /ask: 어떤 물건인지 고르는 화면 */
export const askList = () => html`
<p class="crumb"><a href="/">처음</a></p>
<h1>사기 전에, <span class="line">파는 사람에게 라벨을 부탁하세요</span></h1>
<p class="lead">궁금한 사람은 나인데 라벨은 파는 사람 집에 있어요. 물건을 고르면 그대로 보낼 글과 링크가 나와요.</p>
<ol class="steps">
<li><b>부탁해요.</b> 채팅에 글과 링크를 붙여 넣어요.</li>
<li><b>파는 사람이 라벨을 비춰요.</b> 대상인지 그 자리에서 나오고, 확인표 반쪽이 링크로 돌아와요.</li>
<li><b>받는 날 맞춰요.</b> 내가 라벨을 비춰 나머지 반쪽을 채워요.</li>
</ol>
<h2>어떤 물건인가요?</h2>
<ul class="links">${pairs.map((p) => html`<li><a href="/m/${p.id}#ask">${p.name}</a> <span class="tag">${p.kind}</span></li>`)}</ul>
<p class="fine">목록에 없는 물건은 <a href="/label">라벨 번호로 공지 찾기</a>에서 찾아보세요.</p>`;

/** 파는 사람 화면 1: 라벨을 읽는다 */
export const askPage = ({ pair, typed }) => html`
<h1>${thing(pair)}의 ${dated(pair) ? '산 날짜를' : '라벨 번호를'} <span class="line">부탁받으셨나요?</span></h1>
<p class="lead">${dated(pair) ? '처음 산 날짜를 적으면' : '라벨을 비추면'} 리콜 대상인지 바로 나와요. 대상이면 어디서 고치거나 바꾸는지도 알려 드려요.</p>
${ticket({
    state: 'apart',
    places: tailLength(pair.check),
    up: { id: 'live', words: html`<h2>파는 사람이 읽는 반쪽</h2>`, form: readForm(pair, { action: `/ask/${pair.id}`, button: '확인표 만들기', typed, fills: 'live' }) },
    down: { words: html`<h2>받는 날, 사는 사람이 읽을 반쪽</h2>` },
  })}
<h2>사는 사람에게 가는 것</h2>
<p>${perUnit(pair.check) ? '번호의 끝 세 자리' : dated(pair) ? '산 날짜' : '라벨의 인증번호나 모델 번호'}, 대상인지 여부, 확인한 날. 보내기 전에 먼저 보여 드려요.</p>
<p class="fine">${perUnit(pair.check) && '번호 전체는 보내지 않아요. '}적은 값은 대상인지 견주는 데만 쓰고 저장하지 않아요.</p>
${onLabel(pair) && scanNote}
<p class="fine">대상: ${pair.target} ${out(pair.notice.url, `${day(pair.notice.announced)} 리콜 공지`)}</p>`;

/** 파는 사람 화면 2: 만든 반쪽을 보낸다 */
export const askedPage = ({ pair, tag, token, base }) => html`
<h1>${thing(pair)}, <span class="line">${RESULT[tag.result].said}</span></h1>
<p class="lead">${bad(tag) ? '팔기 전에 할 일이 있어요. 아래에 적어 두었어요.' : '이제 사는 사람에게 반쪽을 보내세요.'}</p>
${ticket({
    state: 'apart',
    places: tailLength(pair.check),
    up: { digits: tag.tail, words: html`<h2>파는 사람이 읽은 반쪽</h2><p>${stamp(tag)}</p><p>${readOut(pair, tag)}<br><span class="fine">${day(tag.on)} 확인</span></p>` },
    down: { words: html`<h2>받는 날, 사는 사람이 읽을 반쪽</h2>` },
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

/** 네 목소리. AI와 파는 사람은 말하고, 공지는 기준을 정하고, 라벨이 마지막에 정한다. */
const voices = ({ pair, seller, mine, row, week, savedAt }) => {
  const warned = row.answers.filter((a) => a.warned).length;
  return html`<section>
<h2>누가 뭐래?</h2>
<dl class="voices">
<div><dt>AI가 그래</dt><dd>${row.answers.length > 0 ? html`리콜 공지 뒤 이 이름을 말한 AI 답 <b>${row.answers.length}개</b> 중 리콜을 함께 말한 답은 <b>${warned}개</b>예요. <span class="fine">출처: ${kindLink(row.answers[0].category)}</span>` : week ? '최근 네 주 답에서는 이 이름을 찾지 못했어요.' : '지금은 AI 답을 불러오지 못했어요.'}</dd></div>
<div><dt>공지가 그래</dt><dd>대상은 ${pair.target.replace(/\.$/, '')}. <span class="fine">${out(pair.notice.url, `${day(pair.notice.announced)} 리콜 공지`)}</span></dd></div>
<div><dt>파는 사람이 그래</dt><dd>${readOut(pair, seller)}, ${RESULT[seller.result].said}. ${seller.fixed === true && '교환이나 수리를 받았다고 했어요. '}${seller.fixed === false && '교환이나 수리는 아직이라고 했어요. '}<span class="fine">${day(seller.on)}</span></dd></div>
<div class="last"><dt>${dated(pair) ? '영수증이' : '라벨이'} 그래</dt><dd>${mine ? html`${readOut(pair, mine)}, <b>${RESULT[mine.result].said}</b>. <span class="fine">${day(mine.on)}</span>` : '아직 안 읽었어요. 받는 날 읽은 값이 마지막 답이에요.'}</dd></div>
</dl>
${savedAt && fallbackNote(savedAt)}
</section>`;
};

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

const SAMPLE = html`<p class="note"><b>견본이에요.</b> 실제 판매자가 보낸 표가 아니에요. 받은 사람이 되어 맞춰 보세요.</p>`;

/** 사는 사람 화면. 받은 반쪽을 보고, 받는 날 라벨을 읽어 맞춘다. */
export function tagPage({ pair, seller, mine, token, typed, sample, tries, ...rest }) {
  const here = `/tag/${pair.id}?r=${token}${sample ? '&sample=1' : ''}`;
  const both = mine && compared(pair, seller, mine);
  const up = { digits: seller.tail, words: html`<h2>${sample ? '견본 판매자가' : '파는 사람이'} 읽은 반쪽</h2><p>${stamp(seller)}</p><p>${readOut(pair, seller)}<br><span class="fine">${day(seller.on)} 확인</span></p>` };
  const down = mine
    ? { digits: mine.tail, words: html`<h2>내가 읽은 반쪽</h2><p>${stamp(mine)}</p><p>${readOut(pair, mine)}<br><span class="fine">${day(mine.on)} 확인</span></p>` }
    : { id: 'live', words: html`<h2>받는 날, 내가 읽을 반쪽</h2>`, form: readForm(pair, { action: here, button: '맞춰 보기', typed, fills: 'live' }) };
  return html`
${sample && SAMPLE}
<h1>${both ? both.head : html`${thing(pair)}, <span class="line">파는 사람은 ${bad(seller) ? '대상이래요' : '대상이 아니래요'}</span>`}</h1>
<p class="lead">${both ? both.text : `${readOut(pair, seller)}. 받는 날 ${dated(pair) ? '영수증 날짜를 적어' : '라벨을 비춰'} 나머지 반쪽을 맞춰 보세요.`}</p>
${ticket({ state: both?.state ?? 'apart', places: tailLength(pair.check), up, down })}
${sample && html`<div class="try">${!mine && sampleLabel('견본 라벨 비춰 보기')}<p class="fine">견본 라벨의 번호는 142AA0062238이라 다르고, 142AA0062239를 적으면 이어져요.</p><p class="go"><a href="${here}&b=${tries.same}">이어진 표 보기</a><a href="${here}&b=${tries.other}">다른 표 보기</a></p></div>`}
${mine && html`<p class="go"><a href="${here}">다시 맞춰 보기</a>${saveButton({ pair, week: rest.week, result: mine.result })}</p>`}
${bad(mine ?? seller) && html`<section><h2>대상이면 할 일</h2>${seller.fixed === true && html`<p>파는 사람은 교환이나 수리를 받았다고 했어요. 내역을 함께 보여 달라고 하세요.</p>`}${todo(pair)}</section>`}
${voices({ pair, seller, mine, ...rest })}
<p class="fine">받은 반쪽은 보낸 사람이 적은 것이고 저희가 보증하지 않아요. 그래서 받는 날 ${dated(pair) ? '영수증을' : '실물 라벨을'} 한 번 더 읽어요.${!mine && ' 적은 값은 견주는 데만 쓰고 저장하지 않아요.'}</p>
${!mine && onLabel(pair) && scanNote}`;
}

/** 주소가 잘려 온 표 */
export const cutPage = ({ pair }) => html`
<h1>링크가 잘렸어요</h1>
<p class="lead">파는 사람에게 링크를 다시 받아 주세요. 주소 끝까지 복사해야 반쪽이 보여요.</p>
<p class="go"><a href="/m/${pair.id}">${pair.name} 리콜 공지 보기</a><a href="/ask/${pair.id}">라벨을 직접 읽기</a></p>`;
