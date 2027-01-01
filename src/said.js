// AI 답에서 그 모델을 두고 한 말을 한 문장만 받은 그대로 고른다. 문장을 고치거나 줄이지 않고, 별표와 주석 번호만 뺀다.
import { findPair, plainText } from './recalls.js';

const MARKS = /^(?:\s+|[*•-]\s+|#{1,6}\s+|\d{1,2}[.)]\s+|>\s*)+/; // 줄 앞의 목록과 제목 표시
const NOTE = /^(?:주요 )?(?:특징|장점|강점|추천 이유|평가|설명)\s*:\s*/; // 이름 바로 아래 줄에서 그 모델을 설명하는 말머리
/** '안전한 선택'처럼 뜻을 잘못 옮길 수 있는 문장과 리콜을 다룬 문장은 한 줄만 떼어 보이지 않는다 */
const WHOLE_ONLY = /안전|리콜|회수|결함|무상|사용\s?중지/;
const TOGETHER = /[/,]/; // '드래곤플라이 / 비6'처럼 묶은 이름 아래의 문장은 어느 모델을 말한 것인지 모른다
const [SHORTEST, SHORT, LONGEST] = [12, 46, 90];

/** 답의 한 줄 → 표시를 뺀 글. 표의 줄은 문장이 아니라 뺀다. */
const lineOf = (raw) => (/^\s*\|/.test(raw) ? '' : raw.replace(MARKS, '').replace(/\s*\[\d+(?:,\s*\d+)*\]/g, '').replace(/\\([*_~])/g, '$1').trim());
const sentences = (text) => text.split(/(?<=[.!?])\s+/).map((s) => s.trim());
const whole = (s) => s.length >= SHORTEST && s.length <= LONGEST && /[가-힣][다요죠][.!]$/.test(s) && !/[[\]|`<>]/.test(s) && !WHOLE_ONLY.test(s);
/** 이름이 들어 있지 않은 문장은 모델이 아니라 브랜드를 말한 것일 수 있어 가린다 */
const ofModel = (s) => whole(s) && !/브랜드/.test(s);

/** 답 하나 → { text, named }. named는 문장 안에 모델 이름이 있는지다. 고를 문장이 없으면 null */
export function sentenceAbout(answer, pair) {
  if (pair.relation === 'series') return null; // 시리즈를 말한 문장은 리콜된 그 모델 얘기가 아닐 수 있다
  const lines = plainText(answer).split('\n').map(lineOf);
  const about = (s) => findPair(s, pair).said;
  let best = null;
  const offer = (text, named, rank) => { if (text && (named || pair.relation === 'same') && (!best || rank < best.rank)) best = { text, named, rank }; };
  lines.forEach((line, i) => {
    if (!about(line)) return;
    const [, head, rest] = line.match(/^([^:]{2,60}):\s+(.+)$/) ?? [];
    if (head && about(head)) { if (!TOGETHER.test(head)) offer(sentences(rest).find(ofModel), false, 1); return; }
    const own = sentences(line).filter((s) => whole(s) && about(s));
    if (own.length) { offer(own[0], true, about(own[0].slice(0, 24)) ? 0 : 2); return; }
    // 이름만 적힌 줄이면 바로 아래의 '특징:' 줄을 본다
    const below = lines.slice(i + 1, i + 4).find((l) => NOTE.test(l));
    if (below && !/[.!?]$/.test(line) && !TOGETHER.test(line)) offer(sentences(below.replace(NOTE, '')).find(ofModel), false, 1);
  });
  return best && { text: best.text, named: best.named };
}

/** 센 답들에서 보여 줄 문장 하나. 새 주의 답을 먼저 쓴다. 자리가 좁으면(short) 짧은 문장을, 아니면 이름까지 적힌 문장을 먼저 쓴다. */
export function pickQuote(answers, { short = false } = {}) {
  const long = (a) => short && a.quote.text.length > SHORT;
  return answers.filter((a) => a.quote).sort((a, b) => long(a) - long(b) || b.week.localeCompare(a.week)
    || (!short && b.quote.named - a.quote.named) || a.quote.text.length - b.quote.text.length)[0] ?? null;
}

/** AI마다 가장 새 문장 하나씩 */
export const quotesByAi = (answers) => [...Map.groupBy(answers.filter((a) => a.quote), (a) => a.ai).values()].map((own) => pickQuote(own));
