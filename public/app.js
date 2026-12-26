// 화면은 이 파일 없이도 다 된다. 복사 단추와 '찾는 중' 표시만 여기서 켠다.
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
