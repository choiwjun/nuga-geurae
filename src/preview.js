// 채팅에 뜨는 확인표 그림. 링크만 와도 번호 반쪽이 보이게, 파는 사람이 읽은 끝자리를 위쪽 반만 그린다.
// 그림은 색 하나가 1바이트인 PNG다. 미리 그려 둔 글자판에서 글자를 줄마다 종이에 옮기고 다시 눌러 담기만 해서, 그림 프로그램이 필요 없다.
import { readFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BLANK = LETTERS.length; // 글자판의 마지막 칸: 아직 안 읽은 아래쪽 반
const CUT = 330; // 종이가 갈린 높이
const NOTCH = 12; // 갈린 자리에 난 구멍의 높이

function read(name) {
  const file = readFileSync(new URL(`../data/preview/${name}.png`, import.meta.url));
  const parts = {}, body = [];
  for (let at = 8; at < file.length;) {
    const size = file.readUInt32BE(at), kind = file.toString('latin1', at + 4, at + 8), data = file.subarray(at + 8, at + 8 + size);
    if (kind === 'IDAT') body.push(data); else parts[kind] = data;
    at += size + 12;
  }
  // 한 줄은 거르개 1바이트(늘 0)와 픽셀이다
  return { head: parts.IHDR, colors: parts.PLTE, line: parts.IHDR.readUInt32BE(0) + 1, height: parts.IHDR.readUInt32BE(4), rows: inflateSync(Buffer.concat(body)) };
}
const opened = new Map();
const open = (name) => opened.get(name) ?? opened.set(name, read(name)).get(name);

function chunk(kind, data = Buffer.alloc(0)) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(kind, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

/** 받은 반쪽 그림(PNG). tail은 숫자와 영문 대문자 3~5자 */
export function halfPicture(result, tail) {
  const paper = open(result), sheet = open(tail.length > 3 ? 'small' : 'large');
  const rows = Buffer.from(paper.rows), wide = (sheet.line - 1) / 10, high = sheet.height / 4;
  const left = 1 + Math.round((paper.line - 1 - wide * tail.length) / 2);
  const put = (cell, x, y) => {
    const from = Math.floor(cell / 10) * high * sheet.line + 1 + (cell % 10) * wide;
    for (let i = 0; i < high; i++) sheet.rows.copy(rows, (y + i) * paper.line + x, from + i * sheet.line, from + i * sheet.line + wide);
  };
  [...tail].forEach((letter, i) => {
    put(LETTERS.indexOf(letter), left + i * wide, CUT - high);
    put(BLANK, left + i * wide, CUT);
  });
  // 구멍은 숫자 위로도 뚫려 있어야 한다
  const yellow = paper.rows[1];
  for (let i = (CUT - NOTCH) * paper.line; i < CUT * paper.line; i++) if (paper.rows[i] !== yellow) rows[i] = paper.rows[i];
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', paper.head), chunk('PLTE', paper.colors), chunk('IDAT', deflateSync(rows)), chunk('IEND')]);
}
