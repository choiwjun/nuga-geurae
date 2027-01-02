// 리콜 소식이 공지에서 근거 글로, 다시 AI 답으로 얼마나 이어졌나. 첫 화면의 그림과, 그 칸을 하나씩 글로 푼 화면(/reach)
// 칸 하나가 공지 한 건, 글 한 개, 답 한 개다. 수는 화면을 열 때 받은 답과 data/page-recalls.csv에서 센다.
import { html } from './html.js';
import { SAYS } from './genrank.js';
import { OFFICIAL_SEARCH } from './recalls.js';
import { CREDIT, RELATION, answerList, day, fallbackNote, genrankQuestion, list, message, noticeLink, out, receivedNote, shortDay, voice, whole, wholes } from './parts.js';
import { byKindLinks, modelList, sideBySide, thisWeek } from './views-models.js';
import { thing } from './views-tag.js';

/** 지금 값이 아니거나 덜 받았으면 숫자 옆에 적는다 */
export const countNotes = ({ savedAt, missing, week, late }) => html`${savedAt && fallbackNote(savedAt)}
${missing > 0 && week && html`<p class="note">${SAYS.missing(missing)}</p>`}
${late && html`<p class="note">${SAYS.counted('주 수는 모두 받은 주만, 답 수는 받은 답만')}</p>`}`;

/** 리콜을 말한 칸(hit)을 앞에 모은다. 같은 수를 옆에 글로도 적어, 화면 낭독기는 칸을 건너뛴다. */
const boxes = (hit, total) => html`<span class="boxes" aria-hidden="true">${Array.from({ length: total }, (_, i) => (i < hit ? html`<i class="hit"></i>` : html`<i></i>`))}</span>`;
/** 주나 AI마다 한 줄 */
const line = (name, { total, warned }) => html`<li><span class="week">${name}<span class="sr"> 답 ${total}개 중 ${warned}개</span></span>${boxes(warned, total)}</li>`;

const leg = ({ name, all, hit, unit, body }) => html`<li class="leg">
<h3>${name} <span class="tally">${all !== undefined && html`<small>${all}${unit} 중</small> `}<b>${hit}</b><small>${unit}</small></span></h3>
${body}
</li>`;

const nextWeek = (week) => new Date(Date.parse(`${week}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10);
const headline = ({ warned }) => html`리콜 소식은 <span class="line">${warned === 0 ? 'AI 답까지 오지 못했어요' : 'AI 답까지 얼마나 왔을까요'}</span>`;

/** 첫 화면과 /reach가 같은 그림을 쓴다. 제목의 크기와, 마지막 칸에서 라벨을 읽으러 가는 곳만 다르다 */
const figure = ({ reach: { notices, pages, weeks, ais }, said, byKind, ...got }, heading, toLabel) => html`${heading}
<p class="fact">리콜 공지에 나온 모델을 말한 AI 답 <b>${said.total}개</b> 중 리콜을 함께 말한 답은 <b>${said.warned}개</b>예요.${said.warned === 0 && ais.length > 1 && html` ${whole(`AI ${ais.length}곳`)}이 모두 그랬어요.`}</p>
<p class="fine">칸 하나가 공지, 글, 답 하나예요. 빨간 칸만 리콜을 말해요. 답에 회수, 결함, 무상 수리, 사용 중지라는 말만 있어도 리콜을 말한 답으로 셌어요.</p>
${countNotes(got)}
<ol class="legs">
${leg({ name: '리콜 공지', hit: notices.length, unit: '건', body: html`${boxes(notices.length, notices.length)}
<p>공지가 나온 뒤에도 AI가 답에서 그 모델을 말했어요.</p>` })}
${leg({
    name: 'AI가 근거로 든 글', all: pages.naming.length, hit: pages.told.length, unit: '개', body: html`${boxes(pages.told.length, pages.naming.length)}
<p>${pages.read > 0 && `근거 글 ${pages.total}개 중 ${pages.read}개를 열어 봤어요. `}${pages.naming.length > 0 ? `공지 뒤에 그 모델을 적은 글은 ${pages.naming.length}개, 그중 리콜도 적은 글은 ${pages.told.length}개예요.` : '공지 뒤에 그 모델을 적은 글은 아직 찾지 못했어요.'}${pages.unread > 0 && ` ${pages.unread}개는 아직 열어 보지 않았어요.`}</p>` })}
${leg({
    name: 'AI 답', all: said.total, hit: said.warned, unit: '개', body: html`<ul class="weekly">${weeks.map((w) => line(html`${shortDay(w.name)}<span class="sr"> 주</span>`, w))}
<li><span class="week">${shortDay(nextWeek(weeks.at(-1).name))}</span><span class="next">새 주 답이 나오면 이어 그려요</span></li></ul>` })}
${leg({ name: '내 물건', hit: html`<span aria-hidden="true">?</span><span class="sr">아직 몰라요</span>`, unit: '', body: html`<p>AI도 글쓴이도 내 물건의 번호는 몰라요. 라벨에 적혀 있어요.</p>
<p><a class="do" href="${toLabel}">내 라벨 번호 넣기</a></p>` })}
</ol>
<p class="fine">${CREDIT} ${byKindLinks(byKind, (k) => k.said.total && `답 ${k.said.total}개 중 ${k.said.warned}개`)}. 리콜 공지는 ${out(OFFICIAL_SEARCH, '국가기술표준원')}. 근거 글을 읽고 세는 일은 우리가 했어요.</p>
${!got.savedAt && got.receivedAt && receivedNote(got.receivedAt)}`;

const on = (date) => whole(`${day(date)}에`);
const written = ({ written, changed }) => (written && changed && written !== changed ? html`${on(written)} 쓰고 ${on(changed)} 고친 글` : written ? html`${on(written)} 쓴 글` : html`${on(changed)} 고친 글`);
/** 그 글을 근거로 든 답. 질문마다 모으고, 질문은 GenRank의 그 화면으로 이어진다 */
const citers = (answers) => html`이 글을 근거로 든 ${whole(`답 ${answers.length}개`)}: ${[...Map.groupBy(answers, (a) => a.slug)].map(([slug, own], i) => html`${i > 0 && html`<br>`}${out(genrankQuestion(slug), own[0].text)} ${[...Map.groupBy(own, (a) => a.ai)].map(([ai, weeks], j) => html`${j > 0 && ', '}${whole(ai)} ${whole(`${weeks.map((a) => a.week).sort().map(shortDay).join('·')} 주`)}`)}`)}`;

/** 리콜을 적은 글: 그 문장 그대로, 글의 날짜, 그 글을 근거로 든 답 */
const toldPages = ({ told }) => html`<ul class="counted">${told.map(({ url, domain, page, answers, recalled }) => html`<li><b>${list(recalled.map(thing))}</b><br><span${!/[가-힣]/.test(page.note) && html` lang="en"`}>“${page.note}”</span><br>
<span class="fine">${out(url, domain)}, ${written(page)}. ${citers(answers)}</span></li>`)}</ul>
<p class="fine">AI가 그 글을 언제 읽었는지는 알 수 없어요. 답이 나온 뒤에 고친 글도 있어요.</p>`;

/** 리콜을 적지 않은 글. 이름은 GenRank가 답에 붙여 준 제목이고, 제목 칸에 사이트 이름만 있으면 그것을 쓴다 */
const quietPages = (pages) => html`<ul class="links">${pages.map(({ url, domain, title, page, answers, models }) => html`<li>${out(url, title || domain)}<br>
<span class="fine">${title && title !== domain && `${domain}, `}${written(page)}, ${wholes(models.map((p) => p.name))}<br>${citers(answers)}</span></li>`)}</ul>`;
/** 접지 않고 보여 줄 글의 수. 여러 답이 근거로 든 글부터 놓여 있다 */
const OPEN = 5;

/** 첫 화면의 그림. 답이 하나도 없으면 그리지 않는다. */
export const reachFigure = (got) => (!got.said.total ? '' : html`<section class="reach" aria-labelledby="reach">
${figure(got, html`<h2 id="reach">${headline(got.said)}</h2>`, '#v')}
<p class="go"><a class="do" href="/reach">칸마다 어떤 글과 답인지 보기</a><a href="/reach#answers">AI가 모델마다 어떻게 말했는지 보기</a></p>
</section>`);

/** 이 사실을 다른 사람에게 그대로 보낼 말. 수 옆에 출처와, 누구나 다시 셀 수 있는 이 화면의 주소를 적는다 */
const tell = ({ said, reach: { pages: { naming, told }, weeks } }, base) => `리콜 공지에 나온 모델을 말한 AI 답 ${said.total}개 중 리콜도 말한 답은 ${said.warned}개예요.${naming.length > 0 ? ` 그 모델을 적은 근거 글 ${naming.length}개 중 리콜도 적은 글은 ${told.length}개예요.` : ''}
중고로 살 때는 라벨 번호를 확인하세요.
하나씩 보기: ${base}/reach
AI 답 출처: GenRank.com, ${day(weeks[0].name)} 주부터 ${day(weeks.at(-1).name)} 주까지`;

/** AI 답에 나온 리콜 모델을 모두 적은 표. 이름을 누르면 근거 글과 답 원문이 나온다 */
const named = ({ now, before, series, week, cited, byKind }) => now.length + before.length + series.length > 0 && html`<section class="voice" aria-labelledby="models">
<div class="says"><h2 id="models">AI 답에 나온 리콜 모델 ${now.length + before.length + series.length}개</h2></div>
<div class="told">
${now.length > 0 && html`${thisWeek({ now, before, cited, byKind })}<h3>이번 주 답에 나온 모델 ${now.length}개</h3>${modelList(now, week)}`}
${before.length > 0 && html`<details class="from"><summary>지난 세 주에 나온 모델 ${before.length}개</summary>${modelList(before, week)}</details>`}
${series.length > 0 && html`<details class="from"><summary>시리즈 이름으로만 나온 모델 ${series.length}개</summary>
<p class="fine">리콜된 것은 그중 일부 모델이에요. AI는 시리즈 이름만 말해, 위의 합계에는 넣지 않았어요.</p>${modelList(series, week)}</details>`}
<p class="fine">이름을 누르면 근거 글과 GenRank의 답 원문이 나와요. 근거 글은 답 전체에 붙은 것이라 이 모델 얘기가 없는 글도 있어요.</p>
</div>
</section>`;

/** 그림의 칸을 하나씩 글로 푼 화면. 누구나 원문을 열어 다시 셀 수 있게 공지, 글, 답마다 링크를 둔다. */
export function reachPage(got, base) {
  const { reach: { notices, pages, weeks, ais, answers }, said, every, series, asked, now, before } = got;
  if (!said.total) return html`<h1>리콜 소식은 AI 답까지 왔을까요</h1><p class="lead">지금은 셀 답이 없어요. 리콜 대상 확인은 그대로 돼요.</p>${named(got)}<p class="or"><a href="/">처음으로</a></p>`;
  const quiet = pages.naming.filter((p) => !p.recalled.length), rest = quiet.slice(OPEN);
  const none = asked.filter((q) => !answers.some((a) => a.slug === q.slug));
  return html`<p class="crumb"><a href="/">처음</a></p>
<section class="reach whole" aria-labelledby="reach">
${figure(got, html`<h1 id="reach">${headline(said)}</h1>`, '/label')}
</section>
${voice({ who: '내가 그래', id: 'tell', head: '다른 사람에게 보낼 말', body: message('tell-text', tell(got, base)) })}
${voice({
    who: '공지가 그래',
    id: 'notices',
    head: `리콜 공지 ${notices.length}건`,
    body: html`<ul class="counted">${notices.map(({ pair, answers: own }) => html`<li><a href="/m/${pair.id}"><b>${thing(pair)}</b></a><br>${pair.problem}<br>
<span class="fine">${noticeLink(pair.notice)}. 그 뒤 이 모델을 말한 ${whole(`답 ${own.length}개`)}</span></li>`)}</ul>`,
  })}
${voice({
    who: '글이 그래',
    id: 'pages',
    head: `공지 뒤에 그 모델을 적은 글 ${pages.naming.length}개`,
    body: html`${pages.told.length > 0 && html`<h3>리콜도 적은 글 ${pages.told.length}개</h3>
${toldPages(pages)}`}
${quiet.length > 0 && html`<h3>리콜은 적지 않은 글 ${quiet.length}개</h3>
<p class="fine">열어 본 날의 글이에요. 공지는 같은 모델의 일부만 대상인 때가 많아서, 안 적었다고 틀린 글은 아니에요. 여러 답이 근거로 든 글부터 놓았어요.</p>
${quietPages(quiet.slice(0, OPEN))}
${rest.length > 0 && html`<details class="from"><summary>나머지 글 ${rest.length}개</summary>${quietPages(rest)}</details>`}`}`,
  })}
${voice({
    who: 'AI가 그래',
    id: 'answers',
    head: `그 모델을 말한 답 ${said.total}개`,
    body: html`${sideBySide([...now, ...before])}
<p>대상을 가르는 라벨 번호나 만든 때를 말한 답은 ${said.total}개 중 ${said.label}개예요.</p>
<ul class="weekly names">${ais.map((a) => line(a.name, a))}</ul>
<p class="fine">AI마다 센 답이에요. 아래는 같은 답을 질문마다 모은 것이고, 질문을 누르면 GenRank.com에서 답 원문이 열려요.</p>
${answerList(answers)}
${none.length > 0 && html`<p class="fine">센 답이 없던 질문: ${none.map((q, i) => html`${i > 0 && ', '}${out(genrankQuestion(q.slug), q.text)}`)}</p>`}`,
  })}
${named(got)}
${voice({
    who: '이렇게 셌어요',
    id: 'how',
    head: '무엇을 하나로 세고 무엇을 뺐는지',
    body: html`<ul class="plain">
<li>${whole(`${day(weeks[0].name)} 주부터`)} ${whole(`${day(weeks.at(-1).name)} 주까지`)}, 질문 ${asked.length}개에 온 답이에요. 답 하나는 AI 한 곳이 질문 하나에 그 주에 한 답이고, 한 답이 모델 둘을 말해도 한 번만 셌어요.</li>
<li>공지가 나온 뒤의 답과 글만 셌어요. 같은 답 어디에든 리콜, 회수, 결함, 무상 수리, 사용 중지가 있으면 리콜을 말한 답이에요.</li>
${every.total > said.total && html`<li>시리즈 이름으로만 말한 답 ${every.total - said.total}개는 리콜된 그 모델인지 알 수 없어 뺐어요(${wholes(series.map((r) => r.pair.name))}). 그중 리콜을 말한 답은 ${every.warned - said.warned}개예요.</li>`}
${notices.filter((r) => r.pair.relation === 'part').map(({ pair, answers: own }) => html`<li>${pair.name}는 ${RELATION.part}이에요. 그 모델을 말한 답 ${own.length}개도 셌어요.</li>`)}
${pages.readOn && html`<li>근거 글은 ${day(pages.readOn)}까지 하나씩 열어 읽었어요.${pages.closed > 0 && ` ${pages.closed}개는 읽지 않았어요. 사이트가 막았거나, 열리지 않았거나, 우리가 열지 않기로 한 글이에요.`}${pages.early > 0 && ` 공지보다 먼저 썼거나 쓴 날을 모르는 글 ${pages.early}개는 뺐어요.`} 쓴 날과 고친 날이 다르면 늦은 날로 봤어요. 다른 글의 제목에만 이름이 나온 글은 넣지 않았어요.</li>`}
</ul>
<p class="go"><a href="/about#reach">글을 읽고 적는 방법</a></p>`,
  })}`;
}
