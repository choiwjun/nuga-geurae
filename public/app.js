// 화면은 이 파일 없이도 다 된다. 복사와 보내기 단추, '찾는 중' 표시, 적는 대로 채워지는 번호 반쪽만 여기서 켠다.
for (const form of document.forms) {
  const button = form.querySelector('button:not([type=button])');
  const before = button.textContent;
  form.addEventListener('submit', () => { button.textContent = '찾는 중'; button.setAttribute('aria-busy', 'true'); });
  addEventListener('pageshow', () => { button.textContent = before; button.removeAttribute('aria-busy'); });
}

for (const button of document.querySelectorAll('[data-copy]')) {
  if (!navigator.clipboard) break;
  button.hidden = false;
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
  if (!navigator.share) break;
  button.hidden = false;
  button.addEventListener('click', () => navigator.share({ text: document.getElementById(button.dataset.share).textContent.trim() }).catch(() => {}));
}

// 적는 대로 표의 반쪽을 채운다. 대상인지는 단추를 눌러야 나온다
for (const field of document.querySelectorAll('[data-fills]')) {
  const half = document.getElementById(field.dataset.fills), other = document.getElementById('other-half');
  const places = Number(field.dataset.places), sample = other?.textContent;
  // 값이 없으면 8의 자국만 옅게 남긴다
  const fill = (place, digits) => { place.textContent = digits || '8'.repeat(places); place.closest('.stub').classList.toggle('blank', !digits); };
  field.addEventListener('input', () => {
    const read = field.value.toUpperCase().replace(/[^0-9A-Z]/g, '');
    fill(half, read.length >= places ? read.slice(-places) : read ? '' : sample);
    if (other) fill(other, read ? '' : sample);
  });
}

// 첫 화면에서 물건을 골라 두었으면 그 물건의 부탁 글로 바로 간다
document.querySelector('[data-ask]')?.addEventListener('click', (event) => {
  const picked = document.getElementById('m')?.value;
  if (picked) event.currentTarget.href = `/ask?m=${encodeURIComponent(picked)}`;
});
