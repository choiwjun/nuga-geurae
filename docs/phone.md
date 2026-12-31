# 휴대폰 화면을 잰 값

2026-12-31에 공개 주소 https://preview-uiyj--nuga-geurae.amplify.app 를 로그인 없이 열어 쟀습니다.

## 폭에 따라 바뀌는 배치

첫 화면입니다. 자리는 화면 맨 위와 왼쪽에서 잰 값이고, 크기는 가로×세로입니다.

| 폭 | 배치 | 제목 | 노란 확인표 | 라벨 찍기 단추 | 번호 칸과 '대상인지 보기' | 그림 |
|---|---|---|---|---|---|---|
| 320px | 한 칸. 소개 글 15px, 표의 숫자 56px | 25px 글자 | 위 162px, 280×507px | 위 423px, 248×52px | 위 510px, 120×52px 둘 | [320.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/320.png) |
| 360px | 한 칸. 소개 글 16px, 표의 숫자 77px | 27px 글자 | 위 182px, 320×567px | 위 479px, 288×56px | 위 583px, 160×52px와 120×52px | |
| 390px | 한 칸. 소개 글 18px, 표의 숫자 95px | 29px 글자 | 위 202px, 350×567px | 위 500px, 318×56px | 위 604px, 180×52px와 130×52px | [390.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/390.png) |
| 430px | 한 칸. 표의 숫자 105px | 32px 글자 | 위 210px, 390×567px | 위 507px, 358×56px | 위 612px, 220×52px와 130×52px | [430.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/430.png) |
| 768px | 한 칸. 본문 폭 640px, 표의 숫자 150px | 40px 글자 | 위 230px, 640×567px | 위 528px, 608×56px | 위 632px, 470×52px와 130×52px | [768.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/768.png) |
| 1280px | 두 칸. 왼쪽 글 476px, 사이 64px, 오른쪽 표 540px | 44px 글자 | 위 90px, 왼쪽 640px, 540×567px | 위 387px, 508×56px | 위 492px, 370×52px와 130×52px | [1280.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/1280.png) |

- 양옆 여백은 640px보다 좁을 때 20px입니다.
- 900px과 1280px 사이에서는 확인표와 글자가 화면 폭을 따라 함께 커집니다. 900px에서 표 468px에 제목 38px, 1024px에서 532px에 43px입니다. 제목은 어느 폭에서나 두 줄입니다.
- '대상인지 보기'까지 스크롤 없이 보이는지 화면 크기 여덟 가지로 쟀습니다. 단추의 아래 끝은 320×568에서 562px, 360×640에서 635px, 375×667에서 638px, 390×664와 390×844에서 656px, 430×739에서 664px, 768×1024에서 684px, 1280×720에서 544px입니다.
- 표의 첫 줄(검은 띠)은 물건을 고르면 그 모델의 수로 바뀝니다. 모델 이름이 길어 줄이 바뀌면 띠가 그만큼 높아집니다.
- 파는 사람 화면과 받은 표는 어느 폭에서나 한 칸이고, 표가 본문 폭을 다 씁니다.
- 모델 화면은 900px부터 왼쪽 440px에 번호 확인, 오른쪽에 공지와 AI 답을 둡니다. 첫 화면의 'AI가 그래'부터 '다른 물건 찾기'까지는 900px부터 왼쪽 300px에 제목, 오른쪽에 글이 놓입니다.
- 배치는 `public/style.css`의 339, 359, 389px 이하와 560, 640, 900px 이상에서 바뀝니다. 머리말은 390px보다 좁으면 글자를 14px로 줄이고, 360px보다 좁으면 'AI 답'을 빼고 '출처: GenRank.com'만 남깁니다.

![위: 폭 1280px과 390px의 첫 화면. 아래: 폭 390px의 부탁받은 화면, 번호를 맞춘 표, 모델 화면, 질문 화면](screens.png)

## 넘침, 글자 대비, 단추 크기

폭 칸의 숫자는 가로로 넘친 픽셀입니다.

| 화면 | 320 | 360 | 390 | 414 | 430 | 768 | 900 | 1280 | 가장 낮은 글자 대비 (밝은 / 어두운 화면) | 가장 낮은 단추·칸 높이 | 가장 작은 글자 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 첫 화면 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 첫 화면, 저장한 물건 2개 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 질문 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 모델, 번호를 적은 뒤 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.00 / 6.00 | 44px | 14px |
| 종류 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 44px | 14px |
| 브랜드 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 44px | 14px |
| 부탁받은 화면 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 52px | 14px |
| 받은 표, 번호를 맞춘 뒤 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.00 / 6.00 | 44px | 14px |
| 라벨 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 46px | 14px |
| 찾기 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.54 / 7.46 | 44px | 14px |
| 만든 방법 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6.70 / 7.46 | 없음 | 14px |

- 화면 11개를 폭 8가지, 밝은 화면과 어두운 화면으로 모두 176번 쟀습니다. 글자 조각 17,022개의 대비를 계산했고, 기준에 못 미친 것은 0개입니다.
- 기준은 가로 넘침 0px, 글자 대비 4.5 대 1 이상, 이어 붙인 확인표에서 숫자 두 반쪽의 높이 차이 1px 미만입니다. 대비는 WCAG 2의 계산식을 씁니다. 아직 안 읽은 반쪽의 흐린 8은 글자가 아니라 빈자리를 보이는 그림이라 대비 계산에서 뺐습니다.
- '질문'은 [여행용 경량 유모차](https://preview-uiyj--nuga-geurae.amplify.app/q/lightweight-strollers-travel-ko), '모델'은 [스토케 요요3](https://preview-uiyj--nuga-geurae.amplify.app/m/stokke-yoyo3)에 라벨 번호를 적은 뒤, '부탁받은 화면'은 [파는 사람이 여는 화면](https://preview-uiyj--nuga-geurae.amplify.app/ask/stokke-yoyo3), '받은 표'는 [두 번호를 맞춘 뒤](https://preview-uiyj--nuga-geurae.amplify.app/tag/stokke-yoyo3?r=t.238.20261231&b=t.238.20261231)입니다. '종류'와 '브랜드'는 하나씩 골라 쟀습니다.
- 실제 휴대폰이 아니라 Chrome에서 창 폭을 바꿔 가며 쟀습니다.

## GenRank API가 멈췄을 때

[api-down.png](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/api-down.png)의 왼쪽은 저장해 둔 답이 있을 때, 오른쪽은 없을 때입니다. 로컬 서버를 API 키 없이 띄워 찍었고, 왼쪽은 답을 받은 지 6시간이 지난 것으로 시계를 앞당겼습니다. 두 화면 모두 라벨 확인은 그대로 됩니다.

## 다시 재기

```sh
CHROME=/크롬/실행/파일 npm run measure:phone -- https://preview-uiyj--nuga-geurae.amplify.app
```

재는 코드는 `scripts/measure-phone.js`입니다. 주 자료가 바뀌면 글자 조각 수도 달라집니다.
