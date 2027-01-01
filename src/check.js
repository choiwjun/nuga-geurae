// 라벨에 적힌 값이나 산 날짜를 공지의 대상 범위와 견준다. 서버와 브라우저(라벨 비추기)가 함께 쓴다.
// 결과: target(대상과 맞음) | maybe(조건 하나가 더 필요) | outside(범위 밖) | close(대상 번호와 비슷한데 글자가 다름) | unreadable(판단 못 함)
// '범위 밖'은 안심해도 된다는 말로 읽힌다. 그래서 라벨에 찍히는 모양을 그대로 갖춘 값에만 낸다.

// 번호 앞에 함께 읽히는 말. 'S/N', 'KC 인증번호 :' 같은 것
const CAPTION = /^(?:(?:KC|S\/?N|(?:SERIAL|MODEL)(?:NO|NUMBER|NAME)?|NO(?=[.:])|(?:인증|일련|제조|제품)번호|시리얼(?:번호|넘버)?|모델(?:번호|명)?)[.:#]*)+/;
export const clean = (v) => v.normalize('NFKC').toUpperCase().replace(/\s+/g, '').replace(/[‐-―−]/g, '-').replace(CAPTION, '');

/** 줄표까지 뺀 글자. 사람도 사진도 줄표를 자주 빠뜨린다. */
export const bare = (v) => clean(v).replace(/-/g, '');

// 서로 잘못 읽기 쉬운 글자와 숫자. 숫자끼리(1과 7)는 넣지 않는다. 실제로 다른 번호일 수 있다.
const TWIN = { O: 0, Q: 0, D: 0, I: 1, L: 1, Z: 2, A: 4, S: 5, G: 6, B: 8 };
/** B와 8, O와 0처럼 닮은 글자를 하나로 모은 모양 */
export const blur = (v) => bare(v).replace(/[OQDILZASGB]/g, (c) => TWIN[c]);
/** 대상 번호의 글자가 하나라도 들어 있는가. 숫자뿐인 바코드를 '비슷한 번호'로 보지 않으려고 쓴다. */
const sharesLetter = (value, code) => (code.match(/[A-Z]/g) ?? []).some((c) => bare(value).includes(c));

/** 닮은 글자를 빼면 같거나, 한 글자를 빠뜨렸거나 더 적은 번호인가. 숫자 하나가 다른 숫자인 것은 실제로 다른 번호일 수 있어 넣지 않는다. */
export function nearlySame(a, b) {
  const [short, long] = [blur(a), blur(b)].sort((x, y) => x.length - y.length);
  return short === long || (long.length === short.length + 1 && [...long].some((_, i) => long.slice(0, i) + long.slice(i + 1) === short));
}

/** 번호가 글 속에 따로 떨어져 적혀 있는가 */
export const codeIn = (text, code) => new RegExp(`(?<![A-Za-z0-9-])${code}(?![A-Za-z0-9-])`, 'i').test(text);

/** KC 인증번호 모양인가. 'CB131R214-9001', 'XU103167-25017' */
export const isCert = (v) => /^[A-Z]{1,2}(?:\d{3}[A-Z]\d{3,4}-?|\d{4,6}-)\d{4,5}[A-Z]?$/.test(clean(v));

/** 사람이 적은 날짜 → YYYY-MM-DD. 없는 날짜면 null */
export function isoDate(raw) {
  const m = raw.trim().match(/^(\d{4})\s*(?:[-./]|년)\s*(\d{1,2})\s*(?:[-./]|월)\s*(\d{1,2})\s*[.일]?$/) ?? raw.trim().match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** 대상 앞자리 뒤에 남은 글자. 앞자리가 다르면 null */
export function afterPrefix(rule, raw) {
  const start = rule.prefixes.map(bare).find((p) => bare(raw).startsWith(p));
  return start ? bare(raw).slice(start.length) : null;
}

const checks = {
  serial(rule, raw) {
    const m = bare(raw).match(new RegExp(`^\\d{0,4}([A-Z]{2})(\\d{${rule.digits}})$`));
    if (m) return m[1] === rule.marker && Number(m[2]) < rule.below ? 'target' : 'outside';
    const like = new RegExp(`^\\d{0,4}${blur(rule.marker)}\\d{${rule.digits}}$`).test(blur(raw));
    return like && sharesLetter(raw, rule.marker) ? 'close' : 'unreadable';
  },
  'bought-by'(rule, raw, today) {
    const iso = isoDate(raw);
    if (!iso || iso > today) return 'unreadable';
    return iso <= rule.date ? 'target' : 'outside';
  },
  code(rule, raw) {
    if (bare(raw) === bare(rule.code) || codeIn(raw, rule.code)) return 'target';
    if ((blur(raw).includes(blur(rule.code)) || nearlySame(raw, rule.code)) && sharesLetter(raw, rule.code)) return 'close';
    return new RegExp(rule.pattern).test(clean(raw)) ? 'outside' : 'unreadable';
  },
  prefix(rule, raw) {
    if (afterPrefix(rule, raw) !== null) return 'maybe';
    if (rule.prefixes.some((p) => blur(raw).startsWith(blur(p)))) return 'close';
    return new RegExp(rule.pattern).test(clean(raw)) ? 'outside' : 'unreadable';
  },
};

/** 한국 날짜 YYYY-MM-DD */
export const todayKst = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

export function checkItem(rule, raw, today = todayKst()) {
  if (!rule || !raw?.trim()) return null;
  return checks[rule.type](rule, raw.slice(0, 60), today);
}

/** 대상인지 아닌지 답이 나온 결과인가. close와 unreadable은 라벨을 다시 봐야 한다. */
export const decided = (result) => ['target', 'maybe', 'outside'].includes(result);

/** 답이 나오면 확인표에 찍는 도장. 서버가 만든 화면과 첫 화면의 브라우저가 같은 말을 쓴다. */
export const STAMP = {
  target: { text: '리콜 대상', tone: 'bad' },
  maybe: { text: '대상 번호', tone: 'bad' },
  outside: { text: '대상 범위 밖', tone: 'ok' },
};

/** 적은 값이 이 물건의 번호로 보이는가. 물건을 고르지 않았을 때 어떤 물건인지 짐작하는 데 쓴다. */
export function looksLike(rule, raw) {
  if (!rule || rule.type === 'bought-by') return false;
  const result = checkItem(rule, raw);
  return ['target', 'maybe', 'close'].includes(result) || (rule.type === 'serial' && result === 'outside' && bare(raw).includes(rule.marker));
}
