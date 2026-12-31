# 휴대폰 화면을 잰 값

2026-12-31에 공개 주소 https://preview-uiyj--nuga-geurae.amplify.app 를 로그인 없이 열어 쟀습니다. 폭 칸의 숫자는 가로로 넘친 픽셀입니다.

| 화면 | 320 | 360 | 390 | 414 | 430 | 768 | 900 | 1280 | 가장 낮은 글자 대비 (밝은 / 어두운 화면) | 가장 낮은 단추·칸 높이 | 가장 작은 글자 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 첫 화면 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 첫 화면, 저장한 물건 2개 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 질문 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 모델, 번호를 적은 뒤 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5.94 / 6.63 | 44px | 14px |
| 종류 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 44px | 14px |
| 브랜드 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.09 / 6.63 | 44px | 14px |
| 라벨 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 44px | 14px |
| 찾기 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 44px | 14px |
| 만든 방법 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 없음 | 14px |

- 화면 9개를 폭 8가지, 밝은 화면과 어두운 화면으로 모두 144번 열었습니다. 글자 조각 11,290개의 대비를 계산했고, 기준에 못 미친 것은 0개입니다.
- 기준은 가로 넘침 0px, 글자 대비 4.5 대 1 이상입니다. 대비는 WCAG 2의 계산식을 씁니다.
- '질문'은 [여행용 경량 유모차](https://preview-uiyj--nuga-geurae.amplify.app/q/lightweight-strollers-travel-ko), '모델'은 [스토케 요요3](https://preview-uiyj--nuga-geurae.amplify.app/m/stokke-yoyo3)에 라벨 번호를 적은 뒤의 화면입니다. '종류'와 '브랜드'는 하나씩 골라 쟀습니다.
- 실제 휴대폰이 아니라 Chrome에서 창 폭을 바꿔 가며 쟀습니다.

## 폭에 따라 바뀌는 배치

| 폭 | 배치 | 그림 |
|---|---|---|
| 320px | 한 칸. 번호 칸 아래로 단추가 내려가 긴 번호도 잘리지 않음 | [320.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/320.png) |
| 390px | 한 칸. 라벨 찍기 단추, 번호 칸, '대상인지 보기'가 스크롤 없이 첫 화면에 들어옴 | [390.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/390.png) |
| 430px | 한 칸. 같은 순서이고, 번호 칸과 단추가 한 줄 | [430.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/430.png) |
| 768px | 한 칸. 본문 폭 680px, 모델 목록에 '공지 뒤 4주 중 몇 주' 칸이 더해짐 | [768.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/768.png) |
| 1280px | 두 칸. 왼쪽 400px의 라벨과 찾기는 스크롤해도 그대로, 오른쪽에 숫자와 리콜 모델 목록 | [1280.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/1280.png) |

배치는 `public/style.css`의 359px 이하, 640px 이상, 900px 이상에서 바뀝니다. 머리말은 390px보다 좁으면 글자를 14px로 줄이고, 360px보다 좁으면 'AI 답'을 빼고 '출처: GenRank.com'만 남깁니다. 모델 화면은 900px부터 왼쪽이 번호 확인, 오른쪽이 공지와 AI 답입니다.

GenRank API가 멈췄을 때의 두 화면: [api-down.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/api-down.png). 왼쪽은 저장해 둔 답이 있을 때, 오른쪽은 없을 때입니다. 로컬 서버를 API 키 없이 띄워 찍었습니다.

![위: 폭 1280px과 390px의 첫 화면. 아래: 폭 390px의 저장한 물건이 있는 첫 화면, 질문, 모델, 브랜드 화면](screens.png)

## 다시 재기

```sh
CHROME=/크롬/실행/파일 npm run measure:phone -- https://preview-uiyj--nuga-geurae.amplify.app
```

재는 코드는 `scripts/measure-phone.js`입니다. 주 자료가 바뀌면 글자 조각 수도 달라집니다.
