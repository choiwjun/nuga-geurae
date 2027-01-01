// 화면은 이 파일 없이도 다 된다. 복사와 보내기 단추, '찾는 중' 표시, 고르고 적는 대로 바뀌는 확인표만 여기서 켠다.
for (const form of document.forms) {
  const button = form.querySelector('button:not([type=button])');
  const before = button.textContent;
  form.addEventListener('submit', () => { button.textContent = '찾는 중'; button.setAttribute('aria-busy', 'true'); });
  addEventListener('pageshow', () => { button.textContent = before; button.removeAttribute('aria-busy'); });
}

for (const button of document.querySelectorAll('[data-copy]')) {
  button.hidden = button.disabled = !navigator.clipboard;
  button.addEventListener('click', async () => {
    const before = button.textContent;
    try {
      await navigator.clipboard.writeText(document.getElementById(button.dataset.copy).textContent.trim());
      button.textContent = '복사했어요';
    } catch { button.textContent = '복사가 안 돼요. 문장을 길게 눌러 주세요'; }
    setTimeout(() => { button.textContent = before; }, 2500);
  });
}

for (const button of document.querySelectorAll('[data-share]')) {
  button.hidden = button.disabled = !navigator.share;
  button.addEventListener('click', () => navigator.share({ text: document.getElementById(button.dataset.share).textContent.trim() }).catch(() => {}));
}

// 적는 대로 표의 반쪽을 채운다. 첫 화면의 도장은 label.js가 찍는다
for (const field of document.querySelectorAll('[data-fills]')) {
  const half = document.getElementById(field.dataset.fills), other = document.getElementById('other-half');
  const places = Number(field.dataset.places), sample = other?.textContent;
  // 값이 없으면 8의 자국만 옅게 남긴다
  const fill = (place, digits) => { place.textContent = digits || '8'.repeat(places); place.closest('.stub').classList.toggle('blank', !digits); };
  field.addEventListener('input', (event) => {
    if (event.isTrusted) delete field.dataset.sample; // 견본을 눌러 본 뒤 직접 적으면 파는 사람의 견본 반쪽을 지운다
    const read = field.value.toUpperCase().replace(/[^0-9A-Z]/g, '');
    fill(half, read.length >= places ? read.slice(-places) : read ? '' : sample);
    if (other) fill(other, read && !('sample' in field.dataset) ? '' : sample);
  });
  // 뒤로 돌아와 브라우저가 칸을 되살려 놓았으면 표도 그 번호에 맞춘다
  addEventListener('pageshow', () => { if (field.value) field.dispatchEvent(new Event('input')); });
}

// 물건을 고르면 표의 첫 줄도 그 물건을 말한 AI 답으로 바뀐다. 수는 서버가 GenRank API의 답에서 세어 칸마다 적어 둔 것이다
const strip = document.querySelector('.hero .ai'), pick = document.getElementById('m');
if (strip && pick) {
  const [name, link, where, said, warned, quote, words, by, ai] = ['.of', 'a', '.where', '.said', '.warned', '.quote', '.quote span', '.quote a', '.by'].map((c) => strip.querySelector(c));
  const all = { of: name.textContent, said: said.textContent, warned: warned.textContent, at: link.href, where: where.textContent };
  const lines = JSON.parse(document.getElementById('lines').dataset.lines), first = { text: words.textContent, ai: ai.textContent, at: by.href };
  pick.addEventListener('input', () => {
    const [option] = pick.selectedOptions, now = option.value ? option.dataset : all;
    [name.textContent, said.textContent, warned.textContent, link.href, where.textContent] = [now.of, now.said, now.warned, now.at, now.where];
    warned.closest('div').hidden = now.said === '0';
    const line = lines[option.value] ?? first;
    [words.textContent, ai.textContent, by.href] = [line.text, line.ai ?? '', line.at ?? link.href];
    [quote.hidden, by.hidden] = [!line.text, !line.ai];
  });
  addEventListener('pageshow', () => { if (pick.value) pick.dispatchEvent(new Event('input')); });
}

// 첫 화면에서 물건을 골라 두었으면 그 물건의 부탁 글로 바로 간다
document.querySelector('[data-ask]')?.addEventListener('click', (event) => {
  event.currentTarget.href = pick?.value ? `/ask?m=${encodeURIComponent(pick.value)}` : '/ask';
});
