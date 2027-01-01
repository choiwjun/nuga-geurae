import { html } from './html.js';
import { MAX_CHARS, NUMBERED } from './pasted.js';
import { brandPageOf, brands, kindOf, kinds } from './shelves.js';
import { GROUP_LABEL } from './sources.js';
import { KINDS_BY_CATEGORY, NOTICES_CHECKED_ON, OFFICIAL_SEARCH, notices, pairs, partlyRecalled, saysRecall, unitRules } from './recalls.js';
import { countAnswers } from './weeks.js';
import { STAMP, decided, isoDate, todayKst } from './check.js';
import { GENRANK, RELATION, action, aiSays, contactBox, contactLine, day, fallbackNote, flightLine, flightLinks, flightNote, genrankKind, genrankName, genrankQuestion, heard, heardData, kindLink, kindName, list, lookAgain, message, modelText, noticeName, onLabel, out, receivedNote, SAMPLE_PAIR, sampleLabel, saveButton, scan, scanNote, shortDay, trySample, twins } from './parts.js';
import { pickQuote, quotesByAi, sentenceAbout } from './said.js';
import { RESULT, askMessage, lastWord, sampleTag, stamp, thing, ticket } from './views-tag.js';

export { layout, onLabel } from './parts.js';

const searchForm = (q = '') => html`
<form class="search" action="/find" method="get" role="search">
<label for="q">사려는 물건이나 모델 이름</label>
<div class="row"><input id="q" name="q" value="${q}" maxlength="60" required autocomplete="off" placeholder="예: 유모차, 스토케 요요3" enterkeyhint="search"><button>확인하기</button></div>
</form>`;

/** 공지가 나온 뒤의 주가 둘은 되어야 '몇 주 중 몇 주'라고 적는다 */
const afterNotice = ({ weeks, seen }) => weeks > 1 && `리콜 공지 뒤 최근 ${weeks}주 중 ${seen}주 답에 나왔어요`;

const shelfLinks = (pair) => html`<a href="/b/${brandPageOf(pair).slug}">${brandPageOf(pair).name}</a>, <a href="/k/${kindOf(pair).slug}">${kindOf(pair).name}</a> 모아 보기`;

/** 근거 글 수. 모르는 것(못 연 글, 확인 전 글)도 감추지 않고 따로 적는다. */
const citedLine = (cited) => html`근거 글 ${cited.total}개: <span class="n">파는 곳·만든 회사 ${cited.seller}</span>, <span class="n">수수료 안내 ${cited.commission}</span>${cited.notOpened > 0 && html`, <span class="n">못 열어 봄 ${cited.notOpened}</span>`}${cited.notChecked > 0 && html`, <span class="n">확인 전 ${cited.notChecked}</span>`}`;

/** AI가 한 말은 검은 칸에, 같은 모델의 리콜 공지는 바로 아래 칸에. 옮길 말이 없으면 공지만 둔다. */
const facing = (pair, quote, by) => html`<div class="face">
${quote && html`<p class="quote">“${quote.text}”<br>${by}</p>`}
<p class="notice">${pair.problem}<br>${out(pair.notice.url, `${day(pair.notice.announced)} 리콜 공지`)}</p>
</div>`;
/** 그 말이 나온 답으로 가는 링크 */
const saidIn = (a) => a && out(genrankQuestion(a.slug), `${a.ai} ${shortDay(a.week)} 주`);

/** 센 답을 질문마다 모은 것. 숫자를 누구나 GenRank 원문에서 다시 셀 수 있게 주와 AI까지 적는다. */
const answerList = (answers) => html`<ul class="answers">${[...Map.groupBy(answers, (a) => a.slug)].map(([slug, own]) => html`<li>${out(genrankQuestion(slug), own[0].text)}<br><span class="fine">${[...Map.groupBy(own, (a) => a.week)].map(([week, list]) => `${shortDay(week)} 주 ${list.map((a) => (a.warned ? `${a.ai}(리콜 말함)` : a.ai)).join(', ')}`).join(' / ')}</span></li>`)}</ul>`;

/** 표의 한 줄. 접힌 줄에는 이름과 센 수만 두고, 펼치면 근거와 원문 링크가 나온다. */
const modelRow = ({ pair, brand, ais, questions, after, cited, answers }, week, { shelf, open }) => {
  const said = countAnswers([answers]);
  const category = questions[0]?.category ?? answers[0]?.category, a = pickQuote(answers);
  return html`
<li class="model">
<details ${open && 'open'}><summary class="item"><b class="name">${pair.name}</b><span class="w">${after.weeks > 1 ? `${after.weeks}주 중 ${after.seen}주` : ''}</span><span class="c"><span class="sr">이 이름이 나온 답 </span>${said.total}<span class="sr">개</span></span><span class="c"><span class="sr">그중 리콜을 말한 답 </span>${said.warned}<span class="sr">개</span></span></summary>
<div class="inside">
${RELATION[pair.relation] && html`<p class="fine">${RELATION[pair.relation]}이에요.</p>`}
${facing(pair, a?.quote, saidIn(a))}
<p>${afterNotice(after) && html`<b>${afterNotice(after)}</b><br>`}${cited.total ? citedLine(cited) : ais.length ? '이 모델을 말한 답에는 근거 글이 없어요' : '이번 주에 본 질문에서는 이 이름을 말한 AI를 찾지 못했어요'}</p>
<p class="go"><a class="do" href="/m/${pair.id}">내 물건이 대상인지 확인</a>${ais.length > 0 && html`<a href="/q/${questions[0].slug}#${pair.id}">근거 글 보기</a>`}${saveButton({ pair, week })}</p>
${said.total > 0 && html`<h4>센 답 ${said.total}개의 원문</h4>${answerList(answers)}`}
<p class="fine">${brand ? out(genrankName(brand.slug), `GenRank.com에서 ${brand.name} 보기`) : category && kindLink(category)}${shelf && html`<br>${shelfLinks(pair)}`}</p>
</div></details>
</li>`;
};

/** 브랜드와 종류 화면(shelf: false)은 맨 위 모델을 펼쳐 둔다. 둘까지면 모두 펼친다. */
const modelList = (rows, week, { shelf = true } = {}) => html`<div class="rows"><p class="cols" aria-hidden="true"><span class="name">모델</span><span class="w">공지 뒤</span><span class="c">나온 답</span><span class="c">리콜 말함</span></p>
<ul class="models">${rows.map((r, i) => modelRow(r, week, { shelf, open: !shelf && (i === 0 || rows.length < 3) }))}</ul></div>`;

/** AI가 한 말과 리콜 공지를 마주 놓은 모델. 이름이 꼭 같은 모델만, 센 답이 많은 순서로 둘. 맨 위 표에 나온 견본 모델은 뺀다 */
function sideBySide(rows) {
  const shown = rows.filter((r) => r.pair.relation === 'same' && r.pair.id !== SAMPLE_PAIR && pickQuote(r.answers)).sort((a, b) => b.answers.length - a.answers.length).slice(0, 2);
  return shown.length > 0 && html`<ul class="quotes">${shown.map(({ pair, answers }) => {
    const a = pickQuote(answers);
    return html`<li><h3><a href="/m/${pair.id}">${pair.name}</a></h3>${facing(pair, a.quote, saidIn(a))}</li>`;
  })}</ul>`;
}

/** 찾은 사실. 모두 이번에 받은 답에서 센 값이고, 0이 아니면 그 수가 그대로 나온다. */
function counted({ now, before, said, cited, byKind, asked, week }) {
  const seen = [...now, ...before];
  if (!said.total) return '';
  const span = Math.max(...seen.map((r) => r.after.weeks));
  const steady = now.filter((r) => r.after.weeks === span && r.after.seen === span).length;
  return html`<p class="fact">공지가 나온 뒤${span > 1 && ` 최근 ${span}주 동안`} 리콜된 모델 ${seen.length}개를 말한 AI 답 <b>${said.total}개</b> 중 리콜을 함께 말한 답은 <b>${said.warned}개</b>예요. 라벨 번호나 만든 때를 말한 답은 <b>${said.label}개</b>예요.</p>
<p class="fine">출처: GenRank.com ${byKindLinks(byKind, (k) => k.said.total && `답 ${k.said.total}개 중 ${k.said.warned}개`)}</p>
${countedFrom({ asked, week })}
<details class="from"><summary>${now.length > 0 && `이번 주 모델 ${now.length}개`}${now.length > 0 && cited.total > 0 && ', '}${cited.total > 0 && `근거 글 ${cited.total}개`}</summary>
<ul class="counted">
${now.length > 0 && html`<li>이번 주 답에는 <b>모델 ${now.length}개</b>가 나왔어요.${span > 1 && steady > 0 && html` 그중 <b>${steady}개</b>는 공지 뒤 최근 ${span}주 내내 나왔어요.`}<br><span class="fine">출처: GenRank.com ${byKindLinks(byKind, (k) => k.rows.length && `모델 ${k.rows.length}개${span > 1 ? ` 중 ${k.rows.filter((r) => r.after.weeks === span && r.after.seen === span).length}개` : ''}`)}</span></li>`}
${cited.total > 0 && html`<li>AI 답은 인터넷 글에 기대요. 이번 주 답들의 <b>근거 글 ${cited.total}개</b> 중 파는 곳이나 만든 회사가 쓴 글이 <b>${cited.seller}개</b>, 수수료나 협찬을 받았다고 적은 글이 <b>${cited.commission}개</b>예요.${cited.notOpened > 0 && ` ${cited.notOpened}개는 열어 보지 못했어요.`}${cited.notChecked > 0 && ` ${cited.notChecked}개는 아직 확인하지 않았어요.`}<br><span class="fine">출처: GenRank.com ${byKindLinks(byKind, (k) => k.cited.total && `근거 글 ${k.cited.total}개`)}</span></li>`}
</ul></details>`;
}

/** 어디서 셌는지. 질문마다 답 원문으로, 종류마다 GenRank의 종류 화면으로 이어진다. */
const countedFrom = ({ asked, week }) => html`<details class="from"><summary>센 질문 ${asked.length}개와 답 원문</summary>
<p class="fine">${day(week)} 주까지의 답이에요. 답 하나는 AI 한 곳이 질문 하나에 그 주에 한 답이고, 한 답이 모델 둘을 말하면 합계에는 한 번만 넣었어요. 같은 답 어디에든 리콜, 회수, 결함, 무상 수리, 사용 중지가 있으면 리콜을 말한 답으로 셌어요.</p>
<ul class="links">${asked.map((q) => html`<li>${out(genrankQuestion(q.slug), q.text)}</li>`)}</ul>
</details>`;

/** 합계를 GenRank 종류마다 나눈 수. 수마다 바로 옆에 그 종류 화면으로 가는 링크를 둔다. */
const byKindLinks = (byKind, count) => byKind.filter(count).map((k, i) => html`${i > 0 && ', '}${out(genrankKind(k.key), kindName(k.key))} <span class="n">${count(k)}</span>`);

const pairLinks = () => html`<ul class="links">${pairs.map((p) => html`<li><a href="/m/${p.id}">${p.name}</a> <span class="tag">${p.kind}</span></li>`)}</ul>`;

const byCompany = (n) => n.action_type === '자발적리콜';
/** 공지가 그래: 같은 모델이라도 일부만 대상이라고 적은 공지를 센 것 */
function partly() {
  const every = partlyRecalled(), seats = partlyRecalled((n) => ['유모차', '카시트'].includes(n.kind) && byCompany(n));
  const by = (list, key) => list.filter((r) => r.by === key).length;
  return html`<p class="fact">회사가 스스로 낸 유모차·카시트 리콜 공지 <b>${seats.all}건</b> 중 <b>${seats.some.length}건</b>은 같은 모델이라도 일부만 대상이라고 적었어요.</p>
<p>가르는 기준은 라벨에 적힌 번호가 ${by(seats.some, '번호')}건, 날짜가 ${by(seats.some, '날짜')}건이에요. 모델 이름만 보고는 알 수 없어요.</p>
<p class="fine">출처: ${out(OFFICIAL_SEARCH, '국가기술표준원 리콜 공지')}. 모아 둔 ${every.all}건을 하나씩 읽고 ${day(NOTICES_CHECKED_ON)}에 셌어요.</p>
<p><a href="/about#partly">일부만 대상인 공지 ${every.some.length}건과 그 문장</a></p>
<ul class="counted">${pairs.filter((p) => p.twoSpellings).map((p) => html`<li><b>공지끼리 번호가 다르기도 해요.</b> <a href="/m/${p.id}">${p.name}</a>의 ${p.twoSpellings.text}<br><span class="fine">${[{ name: '한국 공지', url: p.notice.url }, ...p.twoSpellings.links].map((l, i) => html`${i > 0 && ', '}${out(l.url, l.name)}`)}</span></li>`)}
<li><b>비행기에 못 싣기도 해요.</b> 제주항공과 에어서울은 리콜 대상 보조배터리를 싣지 못하게 해요. 타기 전에 내 것이 대상인지 확인하세요. <a href="/k/power-banks">보조배터리 공지 보기</a><br>${flightLinks()}</li></ul>`;
}

/** 첫 화면의 한 목소리. 이름은 왼쪽에, 센 값과 근거는 오른쪽에 둔다. */
const voice = ({ who, id, head, body }) => html`<section class="voice" aria-labelledby="${id}">
<div class="says"><p class="who">${who}</p><h2 id="${id}">${head}</h2></div>
<div class="told">${body}</div>
</section>`;

export function home({ rows, now, before, said, cited, byKind, examples, week, missing, late, savedAt, receivedAt, asked, today }) {
  const named = now.length + before.length;
  const unsaid = said.total > 0 && said.warned === 0;
  const sample = rows.find((r) => r.pair.id === SAMPLE_PAIR);
  return html`
<div class="hero">
<div class="pitch">
<p class="news" id="news" role="status" hidden></p>
<h1>중고 유모차 리콜, <span class="line">둘이 반쪽씩 확인해요</span></h1>
</div>
${ticket({
    ai: week && (sample?.answers.length ? heard(sample, week) : { name: `리콜된 모델 ${pairs.length}개`, week, said: said.total, warned: said.warned }),
    big: false,
    places: 3,
    up: { digits: '238', id: 'other-half', words: html`<div class="whose"><h2>파는 사람이 그래</h2><b class="stamp">견본</b></div><p>사기 전에 읽은 반쪽</p><p><a href="/ask" data-ask>부탁 링크 만들기</a></p>` },
    down: { digits: '238', id: 'live', mark: html`<span id="mark" role="status"></span>`, words: html`<h2>라벨이 그래</h2><p>받는 날 읽은 반쪽</p>`, form: labelForm({ fills: 'live', heardOf: (pair) => heard(rows.find((r) => r.pair === pair), week) }) },
  })}
<div class="aside">
<p class="lead">${unsaid ? html`AI가 말하지 않은 리콜을 라벨 번호로 찾아요. 리콜된 모델을 말한 AI 답 <b>${said.total}개</b> 중 리콜을 말한 답은 <b>${said.warned}개</b>였어요.` : '먼저 파는 사람이, 받는 날 내가 라벨을 읽어요.'}</p>
<p class="fine">확인한 물건은 '내 물건으로 저장'해 두세요. 새 리콜 공지가 나오거나 그 모델이 새 주 AI 답에 또 나오면 이 화면에 표시해요. 저장은 이 브라우저에만 남아요.</p>
${scanNote}
</div>
</div>
<section class="mine" id="mine" aria-label="내 물건" hidden></section>
${voice({
    who: 'AI가 그래',
    id: 'now',
    head: unsaid ? '리콜된 모델을 말하면서, 리콜은 말하지 않아요' : '리콜된 뒤에도 AI 답에 나온 모델',
    body: html`${savedAt && fallbackNote(savedAt)}
${named > 0
    ? html`${sideBySide([...now, ...before])}
${counted({ now, before, said, cited, byKind, asked, week })}
<p class="go"><a href="#models">어떤 모델인지 보기</a></p>
${!savedAt && receivedAt && receivedNote(receivedAt)}`
    : missing ? html`<p class="empty">지금은 AI 답을 불러오지 못했어요. 리콜 대상 확인은 지금도 돼요.</p>${pairLinks()}`
      : html`<p class="empty">이번 주에는 공지와 짝이 맞는 모델을 찾지 못했어요.</p>`}
${missing > 0 && now.length > 0 && html`<p class="note">질문 ${missing}개는 불러오지 못해 빠졌어요.</p>`}
${late && now.length > 0 && html`<p class="note">지난 주 답 일부를 지금 불러오지 못해, 주 수는 모두 받은 주만, 답 수는 받은 답만 셌어요.</p>`}`,
  })}
${voice({ who: '공지가 그래', id: 'partly', head: '같은 모델이라도 일부만 대상이에요', body: partly() })}
${voice({
    who: '파는 사람이 그래',
    id: 'seller',
    head: '라벨은 파는 사람 집에 있어요',
    body: html`<ol class="steps">
<li><b>부탁해요.</b> 채팅에 글과 링크를 붙여 넣어요.</li>
<li><b>파는 사람이 라벨을 비춰요.</b> 대상인지 그 자리에서 나오고, 확인표 반쪽이 링크로 돌아와요.</li>
<li><b>받는 날 맞춰요.</b> 내가 라벨을 비춰 나머지 반쪽을 채워요.</li>
</ol>
<p class="go"><a href="/ask">부탁 링크 만들기</a><a href="${sampleTag(today)}">견본 표 열어 보기</a></p>`,
  })}
${voice({
    who: '라벨이 그래',
    id: 'label',
    head: '번호 하나 차이로 갈려요',
    body: html`<ul class="edge">
<li><a href="/m/stokke-yoyo3?v=142AA0062238#result-stokke-yoyo3"><span class="num">142AA006223<b>8</b></span> <b class="stamp bad">리콜 대상</b></a></li>
<li><a href="/m/stokke-yoyo3?v=142AA0062239#result-stokke-yoyo3"><span class="num">142AA006223<b>9</b></span> <b class="stamp ok">대상 범위 밖</b></a></li>
</ul>
<p>스토케 요요3 공지는 AA 뒤의 숫자가 0062239보다 작은 제품만 대상으로 적었어요. 그래서 네 목소리 중 마지막은 손에 든 라벨이에요.</p>
<p class="fine">${out(pairs[0].notice.url, `${day(pairs[0].notice.announced)} 리콜 공지`)}</p>`,
  })}
${named > 0 && html`<section class="voice" aria-labelledby="models">
<div class="says"><h2 id="models">AI 답에 나온 리콜 모델 ${named}개</h2></div>
<div class="told">
${now.length > 0 && html`<h3>이번 주 답에 나온 모델 ${now.length}개</h3>${modelList(now, week)}`}
${before.length > 0 && html`<h3>지난 세 주에 나온 모델 ${before.length}개</h3>${modelList(before, week)}`}
<p class="fine">이름을 누르면 근거 글과 GenRank의 답 원문이 나와요. 근거 글은 답 전체에 붙은 것이라 이 모델 얘기가 없는 글도 있어요.</p>
</div>
</section>`}
<section class="voice" aria-labelledby="shelves">
<div class="says"><h2 id="shelves">다른 물건 찾기</h2></div>
<div class="told">
${searchForm()}
<nav class="examples" aria-label="바로 보기">${examples.map((e) => html`<a href="/q/${e.slug}">${e.label}</a>`)}</nav>
<h3>종류와 브랜드로 보기</h3>
<nav class="examples" aria-label="물건 종류">${kinds.map((k) => html`<a href="/k/${k.slug}">${k.name}</a>`)}</nav>
<nav class="examples" aria-label="브랜드">${brands.map((b) => html`<a href="/b/${b.slug}">${b.name}</a>`)}</nav>
<p class="or">AI에게 따로 받은 답이 있나요? <a href="/read">그 답에서 리콜 공지 찾기</a></p>
</div>
</section>
${week && html`<div id="lines" data-lines="${JSON.stringify(Object.fromEntries(rows.filter((r) => onLabel(r.pair)).map((r) => [r.pair.id, heard(r, week).line])))}" hidden></div>`}`;
}

/** 공지 목록의 한 줄. 일부만 대상인 공지면 그렇게 적힌 문장도 옮긴다. */
const noticeItem = (n) => {
  const name = noticeName(n), model = modelText(n.model);
  return html`<li>${out(n.url, name)}<br><span class="fine">${model && !name.includes(model) && `모델 ${model.slice(0, 80)}, `}${n.cert && n.cert.split(' ').map((c, i) => html`<span class="n">${i === 0 && '인증번호 '}${c}</span>, `)}<span class="n">${day(n.announced)} 공지</span>${unitRules.filter((r) => r.notice === n).map((r) => html`<br>일부만 대상이에요: “${r.quote}”`)}</span></li>`;
};

const NOTICES_SHOWN = 10;
/** 공지 목록. 열 건이 넘으면 나머지는 접어 둔다. */
const noticeList = (all) => html`<ul class="notices">${all.slice(0, NOTICES_SHOWN).map(noticeItem)}</ul>
${all.length > NOTICES_SHOWN && html`<details><summary>나머지 ${all.length - NOTICES_SHOWN}건</summary><ul class="notices">${all.slice(NOTICES_SHOWN).map(noticeItem)}</ul></details>`}`;

/** 이름만 비슷한 모델. 공지에 그 이름이 없다고만 하고, 안전하다고 하지 않는다. */
const similarList = (similar) => html`<ul class="plain">${similar.map((s) => html`<li><b>${s.name}</b>${s.ais && ` (${list(s.ais)})`}. 리콜 공지는 <a href="/m/${s.pair.id}">${s.pair.name}</a>에 대한 것이고, 공지에 이 이름은 없어요.</li>`)}</ul>`;

export function findPage({ q, found }) {
  const { models, similar, thing, instead, notices: hits, known, questions, categories, near, failed } = found;
  const nothing = !models.length && !similar.length && !hits.length && !questions.length;
  return html`
<h1>'${q}' 찾은 결과</h1>
${searchForm(q)}
${failed && html`<p class="note">지금 GenRank에 연결이 안 돼 AI 질문은 찾지 못했어요. 잠시 뒤 다시 해 보세요.</p>`}
${nothing && html`<div class="empty"><p>${failed ? '모아 둔 공지에서는 이 이름을' : '맞는 질문도, 모아 둔 공지도'} 찾지 못했어요. 공지가 없다는 뜻은 아니에요.</p><p>'유모차'처럼 물건 종류만 적어 보거나 ${out(OFFICIAL_SEARCH, '공식 리콜 검색')}에서 모델 이름으로 찾아보세요.</p></div>`}
${instead && html`<p class="note">이 이름이 적힌 공지는 찾지 못했어요. 대신 '${thing.name}' 공지를 모두 보여 줘요.</p>`}
${known.length > 0 && thing?.count > known.length && html`<p class="note">이 이름이 적힌 공지만 보여 줘요. <a href="/find?q=${encodeURIComponent(thing.name)}">${thing.name} 공지 ${thing.count}건 모두 보기</a></p>`}
${models.length > 0 && html`<section><h2>리콜 공지가 있는 모델</h2><ul class="models">${models.map((p) => html`
<li class="model"><a class="name" href="/m/${p.id}">${p.name}</a>${RELATION[p.relation] && html`<span class="tag">${RELATION[p.relation]}</span>`}
${facing(p)}<p><a class="do" href="/m/${p.id}">내 물건이 대상인지 확인</a></p></li>`)}</ul></section>`}
${similar.length > 0 && html`<section><h2>이름이 비슷하지만 공지에 없는 모델</h2>${similarList(similar)}</section>`}
${questions.length > 0 && html`<section><h2>AI에게 물어본 질문</h2><p class="fine">${near && html`이 이름이 적힌 질문은 찾지 못해 '${categories.map((c) => c.name_ko).join("', '")}' 종류의 질문을 보여 줘요. `}고르면 AI가 답에서 말한 모델과 리콜 공지를 맞춰 보여 줘요.</p><ul class="links">${questions.map((x) => html`<li><a href="/q/${x.slug}">${x.text}</a></li>`)}</ul><p class="fine">${categories.map((c, i) => html`${i > 0 && ', '}${out(genrankKind(c.key), `GenRank.com에서 ${c.name_ko} 보기`)}`)}</p></section>`}
${hits.length > 0 && html`<section><h2>${models.length > 0 && '다른 '}리콜 공지 ${hits.length}건</h2>${noticeList(hits)}<p class="fine">${day(NOTICES_CHECKED_ON)}까지 모은 국내 공지 ${notices.length}건에서 찾았어요. 다른 물건은 ${out(OFFICIAL_SEARCH, '공식 리콜 검색')}에서 찾아보세요.</p></section>`}
${questions.length > 0 && !known.length && !similar.length && html`<p>모아 둔 공지에서는 이 이름을 찾지 못했어요. 공지가 없다는 뜻은 아니에요. ${out(OFFICIAL_SEARCH, '공식 리콜 검색')}에서 모델 이름으로 찾아보세요.</p>`}
<p class="fine">저장해 두면 ${instead ? html`새 ${thing.name} 리콜 공지` : '이 이름의 새 리콜 공지'}가 나올 때 첫 화면 맨 위에 표시해요.</p>
${saveButton({ name: q, thing: instead && thing.name, known })}`;
}

const STATUS = {
  seller: '파는 곳이나 만든 회사의 글',
  commission: '수수료나 협찬을 받았다고 적은 글',
  checked_none: '수수료 안내를 찾지 못한 글',
  not_opened: '열어 보지 못한 글',
  not_checked: '아직 확인하지 않은 글',
};

const describe = (s) => (s.status === 'seller' ? GROUP_LABEL[s.group] : s.group === 'unknown' ? STATUS[s.status] : `${GROUP_LABEL[s.group]}, ${STATUS[s.status]}`);
const sourceItem = (s) => html`<li>${out(s.url, s.title)}<br><span class="fine">${s.title === s.domain ? '' : `${s.domain}, `}${describe(s)}${s.quote && html`: “${s.quote}”`}${s.why && ` (${s.why})`}</span></li>`;

const partsOf = (ais) => [['seller', 'seller'], ['commission', 'commission'], ['checked_none', 'checkedNone'], ['not_opened', 'notOpened'], ['not_checked', 'notChecked']]
  .map(([status, key]) => [status, ais.reduce((n, a) => n + a[key], 0)])
  .filter(([, n]) => n)
  .map(([status, n]) => `${STATUS[status]} ${n}개`)
  .join(', ');

/** 근거 글을 쓴 곳의 종류. 많은 순서로 적고 모르는 것은 마지막에 둔다. */
function groupsOf(ais) {
  const counts = Object.entries(Object.groupBy(ais.flatMap((a) => a.sources), (s) => s.group)).map(([g, l]) => [g, l.length]);
  counts.sort((a, b) => (a[0] === 'unknown') - (b[0] === 'unknown') || b[1] - a[1]);
  return counts.map(([g, n]) => `${GROUP_LABEL[g]} ${n}개`).join(', ');
}

/** 도장을 그렇게 찍은 까닭. 번호 바로 아래에 붙는다 */
const VERDICT = {
  target: '공지에 적힌 대상과 맞아요',
  maybe: '번호는 공지의 대상과 맞아요',
  outside: '공지에 적힌 대상 범위에는 들지 않아요',
};
const written = ({ check }) => (check.type === 'bought-by' ? '적은 날짜' : '적은 번호');

/** 답을 내지 못한 값. 대상 번호와 비슷하면 두 번호를 위아래로 놓고 헷갈리는 글자에 색을 칠한다. */
function unsure(pair, result, value) {
  const { head, text, like } = lookAgain(pair.check, result);
  return html`<div class="verdict" role="status" id="result-${pair.id}">
<p class="fine">${written(pair)}</p><p class="num">${like ? twins(value, like.number) : value}</p>
${like && html`<p class="fine">${like.name}</p><p class="num">${like.number}</p>`}
<p class="head">${head}</p><p>${text}</p>${like && contactBox(pair)}
</div>`;
}

function verdict(pair, result, value, ai) {
  if (!result) return '';
  if (!decided(result)) return unsure(pair, result, value);
  const { tone } = STAMP[result];
  const [first, ...rest] = (result === 'target' ? action(pair) : pair.todo).split(/(?<=\.) /);
  return html`<div class="verdict ${tone}" role="status" id="result-${pair.id}">
${ai && aiSays(ai)}
<div class="got"><h2>${lastWord(pair)}</h2>${stamp({ result })}</div>
<p class="num">${value}</p>
<p class="fine">${VERDICT[result]}</p>
${tone === 'bad' ? html`${result === 'maybe' && pair.check.also && html`<p>${pair.check.also}</p>`}<p class="head">${first}</p>${rest.length > 0 && html`<p>${rest.join(' ')}</p>`}
${contactBox(pair, true)}${flightLine(pair.kind)}
<p class="fine">${out(pair.notice.url, '리콜 공지 원문')}</p>` : html`<p>최종 확인은 판매처나 공지의 문의처에서 하세요. ${pair.check.type === 'bought-by' ? '날짜를 잘못 적으면' : '라벨을 잘못 읽으면'} 결과가 달라져요.</p>${contactBox(pair)}`}
</div>`;
}

/** 파는 사람이 여기서 먼저 확인했으면 같은 번호로 바로 확인표 반쪽을 만든다 */
const sellBox = (pair, value, result) => html`<form method="post" action="/ask/${pair.id}"><input type="hidden" name="v" value="${value}"><button class="second">이 결과를 사는 사람에게 보내기</button></form>`;

/** 적는 칸. 산 날짜는 달력에서 고르게 한다. */
const field = ({ check }, value) => (check.type === 'bought-by'
  ? html`type="date" min="2010-01-01" max="${todayKst()}" value="${isoDate(value ?? '')}"`
  : html`value="${value}" maxlength="60" placeholder="예: ${check.example}" autocapitalize="characters" spellcheck="false"`);

/** 번호로 가리지 않는 공지. 모델 전체가 대상이면 할 일까지 적고, 공지에 번호 범위가 없으면 물어볼 곳을 적는다. */
const noNumber = (pair) => (pair.whole
  ? html`<p>${pair.whole} ${action(pair)}</p>${contactBox(pair, true)}`
  : html`<p>공지에 번호 범위가 적혀 있지 않아 여기서는 가릴 수 없어요. 판매처나 수입사에 물어보세요.</p>`);

/** 라벨 번호를 적는 칸. 질문 화면에서는 action이 그 질문으로 돌아온다. */
const checkForm = (pair, { action, hidden, value }) => html`<form class="check" action="${action}#result-${pair.id}" method="get">
${hidden && html`<input type="hidden" name="m" value="${pair.id}">`}
<label for="v-${pair.id}">${pair.check.label}</label>
<div class="row"><input id="v-${pair.id}" name="v" required autocomplete="off" ${field(pair, value)}><button>대상인지 보기</button></div>
</form>
${onLabel(pair) && html`<p class="or"><a href="/label?m=${pair.id}">라벨 사진에서 번호 읽기</a></p>`}`;
/** 적는 칸과 그 아래 결과 */
const checkBox = (pair, { value, result, ...rest }) => (pair.check ? html`${checkForm(pair, { value, ...rest })}${verdict(pair, result, value)}` : noNumber(pair));

/** 남에게 댈 번호. 라벨에 적힌 이름 그대로 부른다 */
const labelled = ({ check }, value) => `${check.label} ${check.type === 'bought-by' ? day(isoDate(value)) : value}`;
/** 문의처에 할 말. 전화로 읽거나 상담 칸에 붙여 넣는다 */
const callMessage = (pair, value, result) => `${thing(pair)} 리콜 문의드려요.
${day(pair.notice.announced)} 공지로 확인했더니 ${RESULT[result].told}.
${labelled(pair, value)}
어떻게 조치받으면 되나요?`;
/** 아직 사기 전인 사람이 파는 사람에게 할 말 */
const fixedMessage = (pair, value, result) => `${thing(pair)} ${labelled(pair, value)}, ${RESULT[result].told}.
교환이나 수리를 받으셨나요? 받으셨으면 내역을 보여 주세요.
${day(pair.notice.announced)} 공지: ${pair.notice.url}`;

/** 결과 표의 띠에는 센 수만 둔다. 전화 단추까지 한 화면에 들어오고, AI가 한 말은 같은 화면 아래에 모두 있다. 시리즈 이름으로 말했다는 알림은 남긴다 */
const countsOnly = (ai) => ai && { ...ai, line: ai.line.ai ? null : ai.line };
/** 번호가 가려진 뒤의 모델 화면 첫 칸: 결과, 할 일과 전화, 문의할 때 쓸 말, 저장과 보내기 차례 */
const answered = (pair, { value, result, week, ai }) => html`<section class="first answered">
${verdict(pair, result, value, ai)}
${STAMP[result].tone === 'bad' && html`<h2>문의할 때 쓸 말</h2>
${message(`call-${pair.id}`, callMessage(pair, value, result))}
<details><summary>아직 사기 전이면, 파는 사람에게 할 말</summary>
${message(`fixed-${pair.id}`, fixedMessage(pair, value, result))}</details>`}
<div class="keep"><p class="fine">저장해 두면 새 리콜 공지가 나왔을 때 첫 화면에 표시해요. 이 브라우저에만 남아요.</p>${saveButton({ pair, week, result, look: 'second' })}${sellBox(pair, value, result)}</div>
</section>
<section>
<h2>번호를 고치거나, 다른 번호 확인하기</h2>
<p class="fine">대상: ${pair.target}</p>
${checkForm(pair, { action: `/m/${pair.id}`, value })}
</section>`;

const askBox = (pair) => html`<p class="message" id="ask-${pair.id}">${pair.ask}</p>
<button class="second" type="button" data-copy="ask-${pair.id}" hidden>문장 복사</button>`;

/** '공지 뒤에도'는 견준 주가 모두 공지한 날 다음일 때만 쓴다 */
function seenWeeks(pair, trend) {
  const count = trend?.models.find((m) => m.pair.id === pair.id)?.count;
  if (!count || count < 2) return '';
  const after = trend.weeks[0].week > pair.notice.announced;
  const span = trend.weeks.length === count ? `최근 ${count}주 내내` : `최근 ${trend.weeks.length}주 중 ${count}주`;
  return ` ${after ? '공지가 나온 뒤에도 ' : ''}${span} 답에 나왔어요.`;
}

const nameLinks = (names) => names.map((n, i) => html`${i > 0 && ', '}${out(genrankName(n.slug), n.name)}`);
const NAMES_SHOWN = 8;
const nameLine = (label, names) => names.length > 0 && html`<p><b>${label} ${names.length}개</b><br>${nameLinks(names.slice(0, NAMES_SHOWN))}${names.length > NAMES_SHOWN && ` 외 ${names.length - NAMES_SHOWN}개`}</p>`;

/** 지난 주 답과 견주기: 리콜 모델이 주마다 몇 곳의 답에 나왔나, 줄곧 나온 이름과 이번 주에 새로 나온 이름 */
function trendSection({ trend, missing }, slug) {
  const late = missing > 0 && html`<p class="note">지난 주 답 ${missing}개는 지금 불러오지 못해 빠졌어요. 잠시 뒤 다시 열면 보일 수 있어요.</p>`;
  if (!trend) return late && html`<section><h2>지난 주 답과 견주기</h2>${late}</section>`;
  const { weeks, models, steady, fresh } = trend;
  return html`<section>
<h2>최근 ${weeks.length}주 답과 견주기</h2>
<p class="fine">AI 답은 주마다 달라질 수 있어요. 이번 주에도 물은 AI의 답만 견줬어요. ${out(genrankQuestion(slug), '출처: GenRank.com')}</p>
${models.length > 0 && html`<table><caption>리콜 공지가 있는 모델을 말한 AI 수</caption>
<thead><tr><th scope="col">모델</th>${weeks.map((w) => html`<th scope="col">${shortDay(w.week)}</th>`)}</tr></thead>
<tbody>${models.map((m) => html`<tr><th scope="row"><a href="/m/${m.pair.id}">${m.pair.name}</a></th>${m.ais.map((ais) => html`<td>${ais.length ? `${ais.length}곳` : html`<span aria-hidden="true">–</span><span class="sr">없음</span>`}</td>`)}</tr>`)}</tbody>
<tfoot><tr><th scope="row">답한 AI</th>${weeks.map((w) => html`<td>${w.answered}곳</td>`)}</tr></tfoot></table>`}
${nameLine(`${weeks.length}주 내내 나온 이름`, steady)}
${nameLine(`앞선 ${weeks.length - 1}주에는 없던 이름`, fresh)}
${late}
</section>`;
}

/** 질문 화면의 리콜 모델 하나: AI가 한 말과 공지 → 내 물건 확인 → 물어볼 말 → 이 모델을 말한 답의 근거 글 */
function recalledItem({ pair, ais, says, brand, answers }, { slug, week }, checked, open, trend) {
  const mine = checked?.id === pair.id ? checked : null;
  const cited = says.reduce((n, a) => n + a.seen, 0);
  return html`
<li class="model" id="${pair.id}">
<h3 class="name">${pair.name}</h3>${RELATION[pair.relation] && html`<span class="tag">${RELATION[pair.relation]}</span>`}
${aiSays(heard({ pair, answers }, week, { short: false, at: genrankQuestion(slug) }), 'h4')}
<div class="gov"><h4>공지가 그래</h4><p>${out(pair.notice.url, `${day(pair.notice.announced)} 리콜 공지`)}</p>
<p class="what">${pair.problem}</p>
${pair.earlier && html`<p class="what">${pair.earlier.problem}</p><p>${out(pair.earlier.notice.url, `${day(pair.earlier.notice.announced)} 앞선 공지`)}</p>`}
</div>
<p>${list(ais)}의 답에 이 이름이 나왔어요.${seenWeeks(pair, trend)}</p>
<details ${(open || mine) && 'open'}><summary class="do">내 물건이 대상인지 확인하기</summary>
<p class="fine">대상: ${pair.target}</p>
${checkBox(pair, { action: `/q/${slug}`, hidden: true, ...mine })}
<h4>판매자에게 물어볼 말</h4>
${askBox(pair)}
</details>
${cited > 0 && html`<details><summary>이 모델을 말한 답의 근거 글 ${cited}개</summary>
<p class="fine">쓴 곳: ${groupsOf(says)}.<br>수수료 안내: ${partsOf(says)}.<br>근거 글은 답 전체에 붙은 것이라 이 모델 얘기가 없는 글도 있어요.</p>
${says.filter((a) => a.seen).map((a) => html`<h4>${a.ai}</h4><ul class="sources">${a.sources.map(sourceItem)}</ul>`)}</details>`}
<p class="fine"><a href="/m/${pair.id}">이 리콜만 따로 보기</a>${brand && html` · ${out(genrankName(brand.slug), `GenRank.com에서 ${brand.name} 보기`)}`}</p>
</li>`;
}

function aiBlock(a) {
  if (!a.answered) return html`<li><h3>${a.ai}</h3><p class="fine">이번 주에는 답을 받지 못했어요.</p></li>`;
  return html`<li><h3>${a.ai}</h3>
<p>${a.first.length ? html`먼저 말한 이름: ${a.first.map((f, i) => html`${i > 0 && ', '}${out(genrankName(f.slug), f.name)}`)}` : '이름을 뽑지 못한 답이에요.'}</p>
${a.seen > 0 ? html`<details><summary>근거 글 ${a.seen}개</summary><p class="fine">쓴 곳: ${groupsOf([a])}.<br>수수료 안내: ${partsOf([a])}.</p><ul class="sources">${a.sources.map(sourceItem)}</ul></details>` : html`<p class="fine">근거 글이 없어요.</p>`}</li>`;
}

export function questionPage({ a, fallback, savedAt, checked, past }) {
  const saying = new Set(a.recalled.flatMap((r) => r.says.map((s) => s.model_id)));
  const rest = a.ais.filter((x) => !saying.has(x.model_id));
  return html`
<p class="crumb"><a href="/">처음</a></p>
<h1>${a.text}</h1>
<p class="fine">AI ${a.asked}곳에 ${day(a.week)} 주에 물은 답이에요. ${out(genrankQuestion(a.slug), '출처: GenRank.com에서 이 질문 보기')}${a.category && html`<br>${out(genrankKind(a.category), a.kinds.length ? `GenRank.com에서 ${a.kinds.join('·')} 종류 보기` : 'GenRank.com에서 이 물건 종류 보기')}`}</p>
${fallback && fallbackNote(savedAt)}
${!a.active && html`<p class="note">GenRank가 더는 묻지 않는 질문이라 마지막으로 잰 답이에요.</p>`}
<section>
<h2>${a.recalled.length ? `답에 나온 모델 ${a.recalled.length}개에 리콜 공지가 있어요` : '답에 나온 모델의 리콜 공지'}</h2>
${a.recalled.length ? html`<ul class="models">${a.recalled.map((r, i) => recalledItem(r, a, checked, i === 0 && !checked, past.trend))}</ul>`
    : a.kinds.length ? html`<p class="empty">답에 나온 모델과 짝이 맞는 공지를 찾지 못했어요. ${a.kinds.join(', ')} 공지만 견줬고, 못 찾았다고 안전하다는 뜻은 아니에요.</p>`
      : html`<p class="empty">이 물건 종류는 아직 공지를 모으지 않았어요. 살 모델을 정했다면 ${out(OFFICIAL_SEARCH, '공식 리콜 검색')}에서 이름으로 찾아보세요.</p>`}
${a.similar.length > 0 && html`<h3>이름이 비슷하지만 공지에 없는 모델</h3>${similarList(a.similar)}`}
${a.kinds.includes('보조배터리') && html`<p>${flightNote('보조배터리')}</p>`}
${a.otherNotices.length > 0 && html`<details><summary>답에 나온 브랜드의 다른 모델 공지</summary><p class="fine">AI 답에 나온 모델은 아니에요. 중고로 살 때 모델 이름을 견줘 보세요.</p>${a.otherNotices.map((o) => html`<h3>${o.brand}</h3><ul class="notices">${o.list.map(noticeItem)}</ul>`)}</details>`}
${rest.length > 0 && html`<details><summary>${a.recalled.length ? `리콜 공지가 있는 모델을 말하지 않은 AI ${rest.length}곳의 답` : `AI ${rest.length}곳의 답`}</summary><ul class="ais">${rest.map(aiBlock)}</ul></details>`}
</section>
${trendSection(past, a.slug)}`;
}

/** 붙여 넣은 답에서 찾은 리콜 모델 하나. quote는 그 답이 이 모델을 두고 한 말, said는 이번 주 GenRank 답에서 같은 이름이 나온 곳이다. */
const pastedItem = (pair, quote, said, week) => html`
<li class="model">
<h3 class="name">${pair.name}</h3>${RELATION[pair.relation] && html`<span class="tag">${RELATION[pair.relation]}</span>`}
${facing(pair, quote, html`<span class="fine">붙여 넣은 답</span>`)}
${said && html`<p>GenRank가 ${day(week)} 주에 물었을 때는 ${list(said.ais)}도 이 이름을 말했어요. <span class="fine"><a href="/q/${said.questions[0].slug}">그 답 보기</a>, ${out(genrankQuestion(said.questions[0].slug), '출처: GenRank.com')}</span></p>`}
<p class="fine">대상: ${pair.target}</p>
${checkBox(pair, { action: `/m/${pair.id}` })}
<details><summary>판매자에게 물어볼 말</summary>${askBox(pair)}</details>
</li>`;

function pastedResult(text, { read, recalled, week, next }) {
  const { kinds, coded, similar, others, links } = read;
  const found = read.recalled.length;
  return html`
<section id="found">
<h2>${found ? `이 답에 나온 모델 ${found}개에 리콜 공지가 있어요` : '짝이 맞는 리콜 공지를 찾지 못했어요'}</h2>
${found > 0 ? html`<ul class="models">${read.recalled.map((p) => pastedItem(p, saysRecall(text) ? null : sentenceAbout(text, p), recalled.find((r) => r.pair.id === p.id), week))}</ul>`
    : html`<p class="empty">${kinds.length ? `${kinds.join(', ')} 공지와 견줬어요. ` : '모아 둔 공지의 물건 종류가 이 답에는 없어요. '}못 찾았다고 안전하다는 뜻은 아니에요. 살 모델을 정했다면 ${out(OFFICIAL_SEARCH, '공식 리콜 검색')}에서 이름으로 한 번 더 찾아보세요.</p>`}
${coded.length > 0 && html`<h3>같은 번호가 적힌 공지</h3><p class="fine">번호 글자만 같은지 봤어요. 같은 제품인지는 공지에서 확인하세요.</p><ul class="notices">${coded.map(noticeItem)}</ul>`}
${similar.length > 0 && html`<h3>이름이 비슷하지만 공지에 없는 모델</h3>${similarList(similar)}`}
${others.length > 0 && html`<details><summary>답에 나온 브랜드의 다른 모델 공지</summary><p class="fine">이 답에 나온 모델은 아니에요. 중고로 살 때 모델 이름을 견줘 보세요.</p>${others.map((o) => html`<h3>${o.brand}</h3><ul class="notices">${o.list.map(noticeItem)}</ul>`)}</details>`}
${links.total > 0 && html`<h3>답에 붙은 글 ${links.total}개</h3>${links.known.length > 0 && html`<ul class="sources">${links.known.map(sourceItem)}</ul>`}${links.total > links.known.length && html`<p class="fine">${links.total - links.known.length}개는 아직 확인하지 않은 글이에요.</p>`}`}
${next.length > 0 && html`<h3>다른 AI는 뭐라고 했나</h3><ul class="links">${next.map((q) => html`<li><a href="/q/${q.slug}">${q.kind}, AI에게 물은 답 보기</a></li>`)}</ul>`}
</section>`;
}

export function pastePage({ text = '', sample, result }) {
  return html`
<p class="crumb"><a href="/">처음</a></p>
<h1>AI에게 받은 답을<br>통째로 붙여 넣으세요</h1>
<p class="lead">답에 나온 모델에 정부 리콜 공지가 있는지 찾아 드려요. 유모차, 카시트, 보조배터리, 전동킥보드처럼 공지를 모아 둔 물건만 돼요.</p>
<form class="paste" action="/read#found" method="post">
<label for="answer">AI의 답</label>
<textarea id="answer" name="answer" rows="8" maxlength="${MAX_CHARS}" required>${text}</textarea>
<button>리콜 공지 찾기</button>
<p class="fine">${sample ? '지어낸 예시 답이에요. 지우고 받은 답을 넣어 보세요. ' : html`<a href="/read?sample=1">예시 답으로 먼저 보기</a><br>`}붙여 넣은 글은 이번 확인에만 쓰고 저장하지 않아요.</p>
</form>
${result ? pastedResult(text, result) : html`<section><h2>이름으로 찾는 모델</h2><p class="fine">답에 이 이름이 있으면 바로 찾아요. 모델 번호나 인증번호가 적혀 있으면 모아 둔 공지 ${notices.length}건과도 글자 그대로 견줘요.</p>${pairLinks()}</section>`}`;
}

/** 번호가 적힌 공지. 라벨의 다른 번호까지 봐야 하는 모델이면 그 화면으로 보낸다. */
const numbered = (n) => {
  const pair = pairs.find((p) => p.notice === n);
  return pair ? html`<li><a href="/m/${pair.id}">${pair.name}, 대상인지 확인하기</a><br><span class="fine">${pair.check ? `이 번호만으로는 알 수 없어요. ${pair.check.label}${pair.check.type === 'bought-by' ? '도' : '까지'} 봐야 해요.` : `대상: ${pair.target}`}</span></li>` : noticeItem(n);
};

function codeResult(value, { pairs: same, shaped, notices: hits, near }) {
  const count = same.length + hits.length;
  return html`<section id="found-notices" class="first">
<h2>${count ? `이 번호가 적힌 리콜 공지가 ${count}건 있어요` : shaped.length ? '어떤 물건의 번호인지 골라 주세요' : near.length ? '비슷한 번호가 적힌 공지가 있어요' : '이 번호가 적힌 공지를 찾지 못했어요'}</h2>
<p class="fine">적은 값: ${value}</p>
${shaped.length > 0 && html`<p>번호가 아래 공지와 비슷해요. 이 물건이 맞으면 눌러서 확인하세요.</p><ul class="links">${shaped.map((p) => html`<li><a href="/m/${p.id}?v=${value}#result-${p.id}">${p.name}, 대상인지 보기</a></li>`)}</ul>`}
${same.length > 0 && html`<ul class="links">${same.map((p) => html`<li><a href="/m/${p.id}?v=${value}#result-${p.id}">${p.name} 리콜 대상 확인</a><br><span class="fine">${day(p.notice.announced)} 공지</span></li>`)}</ul>`}
${hits.length > 0 && html`<ul class="notices">${hits.map(numbered)}</ul>`}
${near.length > 0 && html`${count + shaped.length > 0 && html`<h3>번호가 비슷한 공지</h3>`}<p>똑같지는 않아요. 라벨을 한 글자씩 견줘 보세요.</p><ul class="notices">${near.map(noticeItem)}</ul>`}
<p class="${count || shaped.length ? 'fine' : 'empty'}">${count ? '번호 글자가 같은지만 봤어요. 같은 제품인지, 대상 기간이 맞는지는 공지에서 확인하세요.' : html`모아 둔 공지 ${notices.length}건의 모델 번호, 인증번호와 견줬어요. 못 찾았다고 안전하다는 뜻은 아니에요. ${out(OFFICIAL_SEARCH, '공식 리콜 검색')}에서 모델 이름으로도 찾아보세요.`}</p>
</section>`;
}

/** 어떤 물건이든 번호로 찾는 칸. 첫 화면과 라벨 화면이 함께 쓴다. fills는 적는 대로 채울 표의 자리, heardOf는 고르면 표의 띠에 옮길 수다. */
const labelForm = ({ pair, value, fills, heardOf }) => html`<form class="label-form" action="/label" method="get">
${scan(fills && trySample)}
<label for="v">라벨에 적힌 번호</label>
<div class="row"><input id="v" name="v" value="${value ?? ''}" maxlength="60" required autocomplete="off" autocapitalize="characters" placeholder="예: ${(pair ?? pairs[0]).check.example}"${fills && html` data-fills="${fills}" data-places="3"`}><button type="submit">대상인지 보기</button></div>
${fills && html`<p class="fine" id="why"></p>
`}<label for="m">어떤 물건인가요?</label>
<select id="m" name="m">
<option value="">잘 모르거나 목록에 없어요</option>
${pairs.filter(onLabel).map((p) => html`<option value="${p.id}"${p === pair && ' selected'}${heardOf && heardData(heardOf(p))}>${p.name}: ${p.check.label}</option>`)}
</select>
</form>`;

export function labelPage({ pair, value, found }) {
  return html`
<p class="crumb"><a href="/">처음</a>${pair && html` › <a href="/m/${pair.id}">${pair.name}</a>`}</p>
<h1>라벨을 찍으면 <span class="line">번호를 대신 읽어 드려요</span></h1>
<p class="lead">같은 모델이라도 라벨 번호에 따라 리콜 대상이 갈려요. 사진에서 번호를 읽어 공지와 견줘요.</p>
${found && codeResult(value, found)}
${labelForm({ pair, value })}
${scanNote}
${sampleLabel('견본 라벨로 먼저 해 보기')}
<p class="fine">모아 둔 공지 ${notices.length}건 중 ${NUMBERED}건은 라벨의 모델 번호나 인증번호로 찾을 수 있어요. 나머지는 공지에 번호가 없어요.</p>
<p class="fine">읽은 번호는 누르기 전에 라벨과 한 글자씩 견줘 보세요. 적은 번호는 저장하지 않아요. <a href="/label/NOTICE.txt">글자 읽는 프로그램 출처와 허가 조건</a></p>`;
}

/** 센 답이 있는 GenRank 종류 화면. 이번 주에 나온 답이 없으면 첫 화면으로 간다. */
const shelfSource = (rows) => {
  const keys = [...new Set(rows.flatMap((r) => r.answers.map((a) => a.category)).filter((k) => KINDS_BY_CATEGORY[k]))];
  return keys.length ? keys.map((k, i) => html`${i > 0 && ', '}${kindLink(k)}`) : out(GENRANK, '출처: GenRank.com');
};

/** 브랜드와 종류 화면의 모델 목록. 첫 화면과 같은 카드라 숫자도 같다. */
const shelfModels = ({ rows, week, missing, late, savedAt }) => html`
${savedAt && fallbackNote(savedAt)}
${week ? html`${modelList(rows, week, { shelf: false })}
<p class="fine">${day(week)} 주 답에서 셌어요. 근거 글은 답 전체에 붙은 것이라 이 모델 얘기가 없는 글도 있어요. ${shelfSource(rows)}</p>`
    : html`<p class="empty">지금은 AI 답을 불러오지 못했어요. 리콜 대상 확인은 지금도 돼요.</p><ul class="links">${rows.map((r) => html`<li><a href="/m/${r.pair.id}">${r.pair.name}</a></li>`)}</ul>`}
${missing > 0 && week && html`<p class="note">질문 ${missing}개는 불러오지 못해 빠졌어요.</p>`}
${late && html`<p class="note">지난 주 답 일부를 지금 불러오지 못해, 모두 받은 주만 셌어요.</p>`}`;

export function brandPage({ brand, kind, rows, said, genrank, week, ...state }) {
  return html`
<p class="crumb"><a href="/">처음</a> › <a href="/k/${kind.slug}">${kind.name}</a></p>
<h1>${brand.name} 모델, <span class="line">리콜 공지 뒤에도 AI 답에 나왔나?</span></h1>
<p class="lead">AI 답에 나온 ${brand.name} 모델을 정부 리콜 공지와 맞춰 봤어요. 물건 하나하나의 공지이고, 브랜드를 평가하는 화면은 아니에요.</p>
<section class="first">
<h2>AI 답과 짝이 맞는 모델</h2>
${shelfModels({ rows, week, ...state })}
</section>
${said.length > 0 && html`<section>
<h2>이번 주에 ${brand.name} 이름이 나온 답</h2>
<ul class="links">${said.map((q) => html`<li><a href="/q/${q.slug}">${q.text}</a><br><span class="fine">${list(q.ais)}. ${out(genrankQuestion(q.slug), '출처: GenRank.com')}</span></li>`)}</ul>
${genrank && html`<p class="fine">${out(genrankName(genrank.slug), `GenRank.com에서 ${genrank.name} 보기`)}</p>`}
</section>`}
<section>
<h2>${brand.name} 이름이 적힌 리콜 공지 ${brand.notices.length}건</h2>
<p class="fine">모아 둔 공지 ${notices.length}건에서 찾았어요. 여기 없다고 안전하다는 뜻은 아니에요.</p>
<ul class="notices">${brand.notices.map(noticeItem)}</ul>
</section>`;
}

export function kindPage({ kind, rows, questions, category, brands: own, week, ...state }) {
  return html`
<p class="crumb"><a href="/">처음</a></p>
<h1>리콜 공지가 있는 ${kind.name}, <span class="line">AI 답에는 몇 주나 나왔나?</span></h1>
<p class="lead">AI 답에 나온 ${kind.name} 모델을 정부 리콜 공지와 맞춰 보고, 그 답이 근거로 든 글을 누가 썼는지 셌어요.</p>
<section class="first">
<h2>AI 답과 짝이 맞는 모델 ${rows.length}개</h2>
${shelfModels({ rows, week, ...state })}
<nav class="examples" aria-label="브랜드">${own.map((b) => html`<a href="/b/${b.slug}">${b.name}</a>`)}</nav>
</section>
${questions.length > 0 && html`<section>
<h2>AI에게 물은 질문</h2>
<ul class="links">${questions.map((q) => html`<li><a href="/q/${q.slug}">${q.text}</a></li>`)}</ul>
${category && html`<p class="fine">${out(genrankKind(category), 'GenRank.com에서 이 물건 종류 보기')}</p>`}
</section>`}
<section>
<h2>${kind.name} 리콜 공지 ${kind.notices.length}건</h2>
<p class="fine">${day(NOTICES_CHECKED_ON)}까지 모은 국내 공지예요.${kind.notices.length > NOTICES_SHOWN && ` 새 공지부터 ${NOTICES_SHOWN}건을 먼저 보여 줘요.`} AI 답에 나오지 않은 모델도 있어요.</p>
${flightNote(kind.name) && html`<p>${flightNote(kind.name)}</p>`}
${noticeList(kind.notices)}
</section>`;
}

export function modelPage({ pair, row, brand, kind, value, result, week, savedAt, base }) {
  const { notice } = pair;
  const said = row.ais.length > 0 && row, quotes = quotesByAi(row.answers), done = decided(result);
  return html`
<p class="crumb"><a href="/">처음</a> › <a href="/k/${kind.slug}">${kind.name}</a> › <a href="/b/${brand.slug}">${brand.name}</a></p>
<h1>${done ? html`${thing(pair)}, <span class="line">${RESULT[result].said}</span>` : pair.part ? `${pair.name}의 ${pair.part}, 리콜 대상일까?` : `${pair.name}, 내 것도 리콜 대상일까?`}</h1>
<p class="lead">${result === 'outside' && '공지에 적힌 문제: '}${pair.problem}</p>
<div class="split">
<div class="side">
${done ? answered(pair, { value, result, week, ai: countsOnly(heard(row, week)) }) : html`<section class="first">
<h2>내 물건 확인하기</h2>
<p class="fine">대상: ${pair.target}</p>
${checkBox(pair, { action: `/m/${pair.id}`, value, result })}
<p class="save">${saveButton({ pair, week, result })}</p>
</section>
<section id="ask">
<h2>사기 전이면, 파는 사람에게 부탁하기</h2>
<p class="fine">${pair.check ? '파는 사람이 링크에서 읽으면 대상인지와 확인표 반쪽이 링크로 돌아와요. 받는 날 나머지 반쪽을 맞춰요.' : '중고 거래나 매장 문의에 그대로 붙여 넣을 수 있어요.'}</p>
${message(`ask-${pair.id}`, askMessage(pair, base), { send: '부탁 보내기', copy: pair.check ? '글과 링크 복사' : '문장 복사' })}
</section>`}
</div>
<div class="flow">
<section class="first">
<h2>리콜 공지</h2>
<dl class="facts">
<div><dt>공지한 날</dt><dd>${day(notice.announced)}</dd></div>
${!done && html`<div><dt>할 일</dt><dd>${pair.todo}</dd></div>`}
${!done && pair.contact && html`<div><dt>문의처</dt><dd>${contactLine(pair.contact)}</dd></div>`}
${flightNote(pair.kind) && html`<div><dt>비행기</dt><dd>${flightNote(pair.kind)}</dd></div>`}
<div><dt>공지 원문</dt><dd>${out(notice.url, noticeName(notice))}</dd></div>
${pair.twoSpellings && html`<div><dt>번호가 두 가지예요</dt><dd>${pair.twoSpellings.text} <span class="fine">${pair.twoSpellings.links.map((l, i) => html`${i > 0 && ', '}${out(l.url, l.name)}`)}</span></dd></div>`}
${pair.earlier && html`<div><dt>앞선 공지</dt><dd>${out(pair.earlier.notice.url, day(pair.earlier.notice.announced))}<br>${pair.earlier.problem}</dd></div>`}
</dl>
</section>
<section>
<h2>이번 주에 이 이름을 말한 AI</h2>
${savedAt && fallbackNote(savedAt)}
${afterNotice(row.after) && html`<p><b>${afterNotice(row.after)}</b>${said && html`<br>${citedLine(row.cited)}`}</p>`}
${row.answers.length > 0 && html`<p>공지가 나온 뒤 이 이름이 나온 답 <b>${row.answers.length}개</b> 중 리콜을 함께 말한 답은 <b>${row.answers.filter((a) => a.warned).length}개</b>예요. <span class="fine">${kindLink(row.answers[0].category)}</span></p>
${quotes.length > 0 && html`<ul class="quotes one">${quotes.map((a) => html`<li class="face"><p class="quote">“${a.quote.text}”<br>${saidIn(a)}</p></li>`)}</ul>
<p class="fine">답에서 이 모델을 두고 한 문장을 하나씩 그대로 옮겼어요. <a href="/about#quotes">문장을 고르는 방법</a></p>`}
<details><summary>센 답 ${row.answers.length}개의 원문</summary>${answerList(row.answers)}</details>`}
${said ? html`<ul class="links">${said.questions.map((x) => html`<li><a href="/q/${x.slug}">${x.text}</a><br><span class="fine">${list(x.ais)}. ${out(genrankQuestion(x.slug), '출처: GenRank.com')}</span></li>`)}</ul>
<p class="fine">GenRank.com에서 ${said.brand && html`${out(genrankName(said.brand.slug), `${said.brand.name} 보기`)}, `}${out(genrankKind(said.category), `${pair.kind} 종류 보기`)}</p>
<p class="fine">${week && `${day(week)} 주에 잰 답이에요. `}AI가 리콜 대상인 물건을 콕 집어 권했다는 뜻은 아니에요. 같은 이름의 모델에 공지가 있다는 뜻이에요.</p>` : html`<p class="empty">${week ? '이번 주에 본 질문에서는 이 이름을 말한 AI를 찾지 못했어요.' : '지금은 AI 답을 불러오지 못했어요. 위의 리콜 대상 확인은 그대로 쓸 수 있어요.'}</p>`}
${pair.lookalikes.length > 0 && html`<p class="fine">이름이 비슷하지만 이 공지에는 없는 모델: ${pair.lookalikes.map((l) => l.name).join(', ')}</p>`}
<p class="fine">${shelfLinks(pair)}</p>
</section>
</div>
</div>`;
}

export function about() {
  const kinds = Object.entries(Object.groupBy(notices, (n) => n.kind)).map(([name, l]) => [name, l.length]).sort((a, b) => b[1] - a[1]);
  const { some } = partlyRecalled(), own = partlyRecalled(byCompany);
  return html`
<h1>방법과 자료</h1>
<h2>확인표</h2>
<p>궁금한 사람은 사는 사람인데 라벨은 파는 사람 집에 있어요. 그래서 번호 하나를 가로로 갈라, 위쪽 반은 파는 사람이 사기 전에, 아래쪽 반은 사는 사람이 받는 날 채워요.</p>
<ul class="plain">
<li>표의 첫 줄 'AI가 그래'는 그 모델을 말한 AI 답의 수와 그중 리콜을 말한 답의 수예요. 화면을 열 때마다 GenRank API가 준 답에서 세요. 답을 못 불러오면 그 줄만 빠지고, 라벨 확인은 그대로 돼요.</li>
<li id="quotes">따옴표 안의 글은 AI 답에서 그 모델을 두고 한 문장을 받은 그대로 옮긴 것이에요. 별표와 주석 번호만 뺐어요. 다른 모델과 묶어 한 말, '안전'이나 '리콜'이 들어간 문장, 90자가 넘는 문장은 한 줄만 떼면 뜻이 달라질 수 있어 옮기지 않아요. 답 전체는 옆의 링크로 GenRank.com에서 볼 수 있어요.</li>
<li>링크에는 번호의 끝 세 자리, 대상인지 여부, 확인한 날만 들어가요. 파는 사람이 고르면 교환이나 수리를 받았는지도 들어가요. 물건마다 다른 번호가 아닌 인증번호, 모델 번호, 산 날짜는 그대로 적어요.</li>
<li>받은 표는 서버에 저장하지 않아요. 채팅에 보이는 미리보기 그림도 링크에 든 끝자리로 그때그때 그려요.</li>
<li>링크는 누구나 고칠 수 있어서 저희가 결과를 보증하지 않아요. 그래서 받는 날 실물 라벨을 한 번 더 읽고, 그 값을 마지막 답으로 봐요.</li>
<li>끝자리가 같으면 '번호가 이어졌어요'라고만 해요. 같은 물건이라고 하지는 않아요.</li>
</ul>
<h2>무엇을 어떻게 맞춰 보나요</h2>
<ul class="plain">
<li>AI 답은 GenRank 공개 API에서 받아요. GenRank는 매주 AI 여섯 곳에 같은 질문을 하고 답과 인용한 글을 공개해요.</li>
<li>답에 나온 모델 이름을 리콜 공지와 견줘요. 짝 ${pairs.length}개는 공지 원문과 하나씩 대조해 고정한 목록이고, 이름만 비슷한 모델은 따로 적어요.</li>
<li>'리콜을 말한 답'은 그 모델 이름이 나온 답 어디에든 리콜, 회수, 결함, 무상 수리, 사용 중지라는 말이 있으면 세요. 공지가 나온 날 뒤에 시작한 주의 답만 보고, 센 답은 모델마다 GenRank 원문으로 이어져요. '라벨 번호나 만든 때를 말한 답'도 같은 방법으로 일련번호, 인증번호, 라벨, 제조일자 같은 말이 있으면 세요.</li>
<li>붙여 넣은 답도 같은 규칙으로 읽어요. 글은 그 자리에서 계산에만 쓰고 저장하지 않아요. 모델 번호나 인증번호가 글자까지 같은 공지는 따로 보여 주고, 같은 제품이라고 단정하지 않아요.</li>
<li>라벨 번호 확인은 공지에 적힌 대상 범위를 그대로 계산한 것이에요. '대상 범위 밖'은 번호가 라벨에 찍히는 모양을 다 갖췄을 때만 말해요. B와 8, O와 0처럼 닮은 글자만 다르면 답을 내지 않고 라벨을 다시 보라고 해요. 적은 값은 저장하지 않아요.</li>
<li>'내 물건으로 저장'은 이 브라우저에만 남아요. 모델 이름, 저장한 때의 주와 공지 번호, 확인 결과만 두고, 적은 번호는 두지 않아요. 무엇을 저장했는지 서버에 보내지 않아요.</li>
<li>라벨 사진은 이 기기 밖으로 나가지 않아요. 글자 읽는 프로그램(PaddleOCR의 공개 글자 모델)을 브라우저가 받아 그 안에서 읽어요. 읽은 번호로 바로 판정하지 않아요. 사진과 견줘 본 뒤 번호를 직접 골라야 확인해요.</li>
<li>화면을 만들 때 AI에게 묻지 않아요. 맞춰 보기와 판정은 정해 둔 규칙으로만 계산해요.</li>
</ul>
<h2>리콜 공지</h2>
<p>${out(OFFICIAL_SEARCH, '국가기술표준원 제품안전정보센터')}의 국내 리콜 공지 ${notices.length}건이에요. ${kinds.map(([name, n]) => `${name} ${n}건`).join(', ')}이에요. 공개된 공지 목록과 상세 화면에서 옮겼고, ${day(NOTICES_CHECKED_ON)}에 원문과 다시 견줬어요. 견주는 검사 프로그램도 저장소에 함께 두었어요. 다른 물건은 공식 검색에서 찾아보세요.</p>
<h2 id="partly">일부만 대상인 공지 ${some.length}건</h2>
<p>같은 모델 안에서도 일련번호나 만든 날, 산 날로 대상을 가른다고 공지 글에 적힌 것만 셌어요. ${notices.length}건을 하나씩 읽었고, 공지에 붙은 그림 속 글자는 읽지 않았어요. 회사가 스스로 낸 공지만 보면 ${own.all}건 중 ${own.some.length}건이에요.</p>
<ul class="notices">${some.map((r) => html`<li>${out(r.url, noticeName(r.notice))}<br><span class="fine">${day(r.notice.announced)} 공지, 가르는 기준: ${r.by}. “${r.quote}”</span></li>`)}</ul>
<h2>근거 글의 다섯 가지 표시</h2>
<p>근거 글은 AI가 답에 붙인 인용 주소예요. 답 전체에 붙어 있어서 어느 모델의 근거인지까지는 알 수 없어요.</p>
<ul class="plain">
<li><b>${STATUS.seller}</b>: 쇼핑몰이거나 제조사 사이트예요.</li>
<li><b>${STATUS.commission}</b>: 글 안의 수수료·협찬 안내 문장을 찾아 그대로 옮겼어요. 그 글이 틀렸다는 뜻은 아니에요.</li>
<li><b>${STATUS.checked_none}</b>: 열어 봤지만 안내 문장을 찾지 못했어요. 그림 속 글자는 읽지 않았고, 광고가 아니라는 뜻도 아니에요.</li>
<li><b>${STATUS.not_opened}</b>: robots.txt가 막았거나, 사이트가 접속을 거절했거나, 열었는데 본문이 오지 않았어요. 까닭을 글 옆에 적었어요. 돌아가는 길은 찾지 않았어요.</li>
<li><b>${STATUS.not_checked}</b>: 아직 열어 보지 않았어요.</li>
</ul>
<p>글은 사이트의 robots.txt가 막지 않은 곳만 열었고, 본문은 저장하지 않았어요. 안내 문장 한 줄과 확인한 날짜만 남겼어요.</p>
<h2>한계</h2>
<ul class="plain">
<li>라벨 글자는 틀리게 읽을 때가 있어요. 공개된 라벨 사진 10장에서 모델·일련번호·날짜를 모두 맞게 읽은 것은 8장이었어요. 서버의 Chrome으로 쟀고, 실제 휴대폰에서는 재지 못했어요.</li>
<li>AI 답은 물을 때마다 달라질 수 있어요. 여기 답은 GenRank가 그 주에 잰 것이고, 질문 화면에서 최근 4주를 견줘 볼 수 있어요.</li>
<li>새 공지가 나와도 목록을 다시 모으기 전에는 보이지 않아요.</li>
<li>공지 글의 번호가 실물과 다를 때도 있어요. 줄즈 에어2 어댑터 공지는 글에 NLL311-, 모델명 칸에 NL311이라고 적었고, 영국·아일랜드·캐나다 공지는 모두 NL311이에요. <a href="/m/joolz-aer2-adapter">그 공지와 다른 나라 공지 보기</a></li>
<li>공지는 물건 하나하나에 대한 것이고, 브랜드 전체를 평가하지 않아요.</li>
</ul>
<h2>글꼴과 그림</h2>
<p>제목과 번호의 글꼴은 IBM Plex Sans KR과 IBM Plex Mono에서 이 화면에 쓰는 글자만 골라 이름을 바꾼 것이에요. <a href="/fonts/OFL.txt">글꼴의 허가 조건(OFL 1.1)</a>을 함께 두었어요. 견본 라벨과 미리보기 그림은 직접 그렸어요.</p>`;
}

export const problem = ({ heading, text, models }) => html`<h1>${heading}</h1><p class="lead">${text}</p>${searchForm()}${models && html`<h2 class="after">지금도 확인할 수 있는 모델</h2>${pairLinks()}`}<p class="or"><a href="/">처음으로</a></p>`;
