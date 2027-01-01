// 리콜된 모델을 말한 답을 모델마다 묶어 보이는 조각. /reach와 모델·브랜드·종류·질문 화면이 함께 쓴다.
import { html } from './html.js';
import { SAYS } from './genrank.js';
import { pickQuote } from './said.js';
import { brandPageOf, kindOf } from './shelves.js';
import { countAnswers } from './weeks.js';
import { CREDIT, RELATION, answerList, genrankKind, genrankName, genrankQuestion, kindLink, kindName, noticeLink, out, saveButton, shortDay, whole } from './parts.js';

/** 합계를 GenRank 종류마다 나눈 수. 수마다 바로 옆에 그 종류 화면으로 가는 링크를 둔다. */
export const byKindLinks = (byKind, count) => byKind.filter(count).map((k, i) => html`${i > 0 && ', '}${out(genrankKind(k.key), whole(kindName(k.key)))} ${whole(count(k))}`);

/** 공지가 나온 뒤의 주가 둘은 되어야 '몇 주 중 몇 주'라고 적는다 */
export const afterNotice = ({ weeks, seen }) => weeks > 1 && `리콜 공지 뒤 최근 ${weeks}주 중 ${seen}주 답에 나왔어요`;

export const shelfLinks = (pair) => html`<a href="/b/${brandPageOf(pair).slug}">${brandPageOf(pair).name}</a>, <a href="/k/${kindOf(pair).slug}">${kindOf(pair).name}</a> 모아 보기`;

/** 근거 글 수. 모르는 것(못 연 글, 확인 전 글)도 감추지 않고 따로 적는다. */
export const citedLine = (cited) => html`근거 글 ${cited.total}개: <span class="n">파는 곳·만든 회사 ${cited.seller}</span>, <span class="n">수수료 안내 ${cited.commission}</span>${cited.notOpened > 0 && html`, <span class="n">못 열어 봄 ${cited.notOpened}</span>`}${cited.notChecked > 0 && html`, <span class="n">확인 전 ${cited.notChecked}</span>`}`;

/** AI가 한 말은 검은 칸에, 같은 모델의 리콜 공지는 바로 아래 칸에. 옮길 말이 없으면 공지만 둔다. */
export const facing = (pair, quote, by) => html`<div class="face">
${quote && html`<p class="quote">“${quote.text}”<br>${by}</p>`}
<p class="notice">${pair.problem}<br>${noticeLink(pair.notice)}</p>
</div>`;
/** 그 말이 나온 답으로 가는 링크 */
export const saidIn = (a) => a && out(genrankQuestion(a.slug), `${a.ai} ${shortDay(a.week)} 주`);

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
<p>${afterNotice(after) && html`<b>${afterNotice(after)}</b><br>`}${cited.total ? citedLine(cited) : ais.length ? '이 모델을 말한 답에는 근거 글이 없어요' : SAYS.nobody}</p>
<p class="go"><a class="do" href="/m/${pair.id}">내 물건이 대상인지 확인</a>${ais.length > 0 && html`<a href="/q/${questions[0].slug}#${pair.id}">근거 글 보기</a>`}${saveButton({ pair, week })}</p>
${said.total > 0 && html`<h4>센 답 ${said.total}개의 원문</h4>${answerList(answers)}`}
<p class="fine">${brand ? out(genrankName(brand.slug), `GenRank.com에서 ${brand.name} 보기`) : category && kindLink(category)}${shelf && html`<br>${shelfLinks(pair)}`}</p>
</div></details>
</li>`;
};

/** 브랜드와 종류 화면(shelf: false)은 맨 위 모델을 펼쳐 둔다. 둘까지면 모두 펼친다. */
export const modelList = (rows, week, { shelf = true } = {}) => html`<div class="rows"><p class="cols" aria-hidden="true"><span class="name">모델</span><span class="w">공지 뒤</span><span class="c">나온 답</span><span class="c">리콜 말함</span></p>
<ul class="models">${rows.map((r, i) => modelRow(r, week, { shelf, open: !shelf && (i === 0 || rows.length < 3) }))}</ul></div>`;

/** AI가 한 말과 리콜 공지를 마주 놓은 모델. 이름이 꼭 같은 모델만, 센 답이 많은 순서로 셋 */
export function sideBySide(rows) {
  const shown = rows.filter((r) => r.pair.relation === 'same' && pickQuote(r.answers)).sort((a, b) => b.answers.length - a.answers.length).slice(0, 3);
  return shown.length > 0 && html`<ul class="quotes">${shown.map(({ pair, answers }) => {
    const a = pickQuote(answers);
    return html`<li><h3><a href="/m/${pair.id}">${pair.name}</a></h3>${facing(pair, a.quote, saidIn(a))}</li>`;
  })}</ul>`;
}

/** 이번 주 답에 나온 모델과 그 답들이 기댄 글. 모두 이번에 받은 답에서 센 값이고, 0이 아니면 그 수가 그대로 나온다. */
export function thisWeek({ now, before, cited, byKind }) {
  if (!now.length) return '';
  const span = Math.max(...[...now, ...before].map((r) => r.after.weeks));
  const steady = (rows) => rows.filter((r) => r.after.weeks === span && r.after.seen === span).length;
  return html`<ul class="counted">
<li>이번 주 답에는 <b>모델 ${now.length}개</b>가 나왔어요.${span > 1 && steady(now) > 0 && html` 그중 <b>${steady(now)}개</b>는 공지 뒤 최근 ${span}주 내내 나왔어요.`}<br><span class="fine">${CREDIT} ${byKindLinks(byKind, (k) => k.rows.length && `모델 ${k.rows.length}개${span > 1 ? ` 중 ${steady(k.rows)}개` : ''}`)}</span></li>
${cited.total > 0 && html`<li>AI 답은 인터넷 글에 기대요. 이번 주 답들의 <b>근거 글 ${cited.total}개</b> 중 파는 곳이나 만든 회사가 쓴 글이 <b>${cited.seller}개</b>, 수수료나 협찬을 받았다고 적은 글이 <b>${cited.commission}개</b>예요.${cited.notOpened > 0 && ` ${cited.notOpened}개는 열어 보지 못했어요.`}${cited.notChecked > 0 && ` ${cited.notChecked}개는 아직 확인하지 않았어요.`}<br><span class="fine">${CREDIT} ${byKindLinks(byKind, (k) => k.cited.total && `근거 글 ${k.cited.total}개`)}</span></li>`}
</ul>`;
}
