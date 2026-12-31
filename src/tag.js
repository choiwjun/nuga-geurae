// 확인 표. 파는 사람이 읽은 라벨 번호를 '결과.끝자리.확인한 날'로 줄여 주소에 담고, 받는 날 사는 사람이 읽은 번호와 견준다.
// 번호 전체는 주소에도 서버에도 남기지 않는다. 주소는 누구나 고칠 수 있어 결과를 보증하지 않는다. 마지막 판단은 실물 라벨이 한다.
import { afterPrefix, bare, checkItem, clean, isoDate, todayKst } from './check.js';

const LETTER = { target: 't', maybe: 'm', outside: 'o' };
const RESULT = { t: 'target', m: 'maybe', o: 'outside' };
const POSSIBLE = { serial: 'to', prefix: 'mo', code: 'to', 'bought-by': 'to' };
const NONE = '-'; // 앞자리만 적혀, 물건 하나를 가리킬 숫자가 없을 때

/** 물건 하나하나에 다르게 붙는 번호인가. 인증번호와 모델 번호는 같은 모델이면 모두 같고, 산 날짜는 라벨에 없다. */
export const perUnit = (rule) => rule?.type === 'serial' || rule?.type === 'prefix';

/** 표에 크게 적는 글자 수. 물건마다 다른 번호는 끝 세 자리, 인증번호는 줄표 뒤 숫자, 날짜는 월과 일 */
export const tailLength = (rule) => (perUnit(rule) ? 3 : rule.type === 'bought-by' ? 4 : rule.code.split('-').at(-1).replace(/\D/g, '').length);

const letters = (v) => v.replace(/[^0-9A-Z]/g, '');
const dashed = (d) => isoDate(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`);

function kept(rule, raw) {
  if (rule.type === 'bought-by') return isoDate(raw).replaceAll('-', '');
  // 대상 번호는 줄표를 빼고 적었어도 공지에 적힌 대로 담는다
  if (rule.type === 'code') return checkItem(rule, raw) === 'target' ? rule.code : clean(raw);
  const rest = rule.type === 'prefix' ? afterPrefix(rule, raw) : null;
  const tail = letters(rest ?? bare(raw)).slice(-3);
  return tail.length === 3 ? tail : NONE;
}

/** 라벨에서 읽은 값 → 주소에 담을 표. 판단할 수 없는 값이면 null */
export function makeTag(rule, raw, today = todayKst()) {
  const letter = LETTER[checkItem(rule, raw, today)];
  return letter ? `${letter}.${kept(rule, raw)}.${today.replaceAll('-', '')}` : null;
}

/** 교환이나 수리를 받았는지(y) 아직인지(n) 덧붙인 표 */
export const withFixed = (token, fixed) => `${token.split('.').slice(0, 3).join('.')}.${fixed ? 'y' : 'n'}`;

/**
 * 주소의 표 → { result, tail, whole, on, fixed }. 잘리거나 꼴이 다르면 null.
 * 인증번호와 산 날짜는 값이 다 들어 있어(whole) 적힌 결과를 믿지 않고 여기서 다시 판정한다. 물건마다 다른 번호는 끝자리만 있다.
 */
export function readTag(rule, token, today = todayKst()) {
  const m = rule && token?.match(/^([tmo])\.([0-9A-Z-]{1,20})\.(\d{8})(?:\.([yn]))?$/);
  if (!m) return null;
  const [, letter, value, day, fixed] = m;
  const on = dashed(day), result = RESULT[letter];
  let whole = null;
  if (!on || on > today || !POSSIBLE[rule.type].includes(letter)) return null;
  if (perUnit(rule)) {
    if (value !== NONE && !(rule.type === 'serial' ? /^\d{3}$/ : /^[0-9A-Z]{3}$/).test(value)) return null;
  } else {
    whole = rule.type === 'bought-by' ? dashed(value) : value;
    if (!whole || checkItem(rule, whole, on) !== result) return null;
  }
  return { result, tail: value === NONE ? '' : letters(value).slice(-tailLength(rule)), whole, on, fixed: fixed ? fixed === 'y' : null };
}

/** 파는 사람이 읽은 반쪽과 실물 라벨이 이어지는가. 끝자리가 같아도 결과가 다르면 다른 번호다. 어느 한쪽이라도 숫자가 없으면 null */
export const joined = (seller, label) => (seller.tail && label.tail ? seller.tail === label.tail && seller.result === label.result : null);
