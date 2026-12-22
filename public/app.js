// 화면은 이 파일 없이도 다 된다. 복사 단추만 여기서 켠다.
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
