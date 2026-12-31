# 누가 그래

**유모차, 카시트, 보조배터리, 전동킥보드의 라벨 번호를 정부 리콜 공지와 견줘, 내 물건이 리콜 대상인지 알려 주는 웹앱입니다.**

중고 유모차나 전동킥보드를 받은 자리에서 라벨 사진을 고르거나 번호를 적어 씁니다. 아래에는 리콜 공지가 나온 뒤에도 AI 답에 나온 모델이 있습니다. 그 답이 리콜을 함께 말했는지, 그 답이 기댄 글은 누가 썼는지 셉니다.

2026-12-27 주까지 질문 9개의 최근 4주 답에서 센 값입니다.

- 공지가 나온 뒤 그 모델을 말한 AI 답 **68개 중 리콜을 함께 말한 답은 0개**입니다. 같은 답 어디에든 리콜, 회수, 결함, 무상 수리, 사용 중지가 있으면 말한 것으로 셉니다. 답 하나는 AI 한 곳이 질문 하나에 한 주에 한 답입니다. GenRank 원문: [유모차·카시트](https://www.genrank.com/ko-kr/c/products-baby-strollers) 42개 중 0개, [보조배터리](https://www.genrank.com/ko-kr/c/products-electronics-power) 8개 중 0개, [전동킥보드·전기자전거](https://www.genrank.com/ko-kr/c/products-vehicles-micromobility) 18개 중 0개.
- 이번 주 답에 나온 모델은 6개입니다. 그중 5개는 공지 뒤 최근 4주 내내 나왔습니다. GenRank 원문: [유모차·카시트](https://www.genrank.com/ko-kr/c/products-baby-strollers) 4개 중 3개, [보조배터리](https://www.genrank.com/ko-kr/c/products-electronics-power) 1개 중 1개, [전동킥보드·전기자전거](https://www.genrank.com/ko-kr/c/products-vehicles-micromobility) 1개 중 1개.
- 이번 주 그 답들이 근거로 든 글은 116개입니다. 파는 곳이나 만든 회사가 쓴 글이 18개, 수수료나 협찬을 받았다고 적은 글이 25개입니다. 20개는 열어 보지 못했고, 1개는 아직 확인하지 않았습니다. GenRank 원문: [유모차·카시트](https://www.genrank.com/ko-kr/c/products-baby-strollers) 79개, [보조배터리](https://www.genrank.com/ko-kr/c/products-electronics-power) 19개, [전동킥보드·전기자전거](https://www.genrank.com/ko-kr/c/products-vehicles-micromobility) 18개.

세는 코드는 `src/weeks.js`의 `answersAfterNotice`와 `countAnswers`이고, 센 답은 모델마다 GenRank 원문 링크로 이어집니다. 첫 화면의 합계 바로 아래에는 물건 종류마다 나눈 수와 GenRank의 그 종류 화면 링크가 있습니다. 이 숫자는 첫 화면에 있고, 새 주 답이 나오면 다시 셉니다. 리콜을 말한 답이 생기면 그 수가 그대로 나옵니다.

화면에서 하는 일은 이렇습니다.

1. 첫 화면 맨 위에서 라벨 사진을 고르거나 번호를 적습니다. 사진은 기기 밖으로 나가지 않습니다.
2. 내 물건이 공지의 대상 범위에 드는지, 대상이면 무엇을 할지와 문의처가 나옵니다.
3. 중고로 산다면 바로 아래에서 판매자에게 물어볼 문장을 복사합니다.
4. 모델 목록에서 이름을 누르면 어느 AI가 어느 주에 그 모델을 말했는지, 그 답이 든 글을 누가 썼는지 나옵니다.
5. '내 물건으로 저장'을 누르면 첫 화면에 남습니다. 새 주에 그 모델이 또 AI 답에 나오거나 새 공지가 생기면 표시합니다. 저장한 것은 그 브라우저에만 있습니다.

## 화면 배치

폭에 따라 배치가 바뀝니다. 코드는 `public/style.css`의 `@media (max-width: 359px)`, `(min-width: 640px)`, `(min-width: 900px)`입니다.

| 폭 | 배치 | 그림 |
|---|---|---|
| 320px | 한 칸. 번호 칸 아래로 단추가 내려가 긴 번호도 잘리지 않음 | [320px 화면](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/320.png) |
| 390px | 한 칸. 라벨 찍기 단추, 번호 칸, '대상인지 보기'가 스크롤 없이 첫 화면에 들어옴 | [390px 화면](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/390.png) |
| 430px | 한 칸. 같은 순서이고, 번호 칸과 단추가 한 줄 | [430px 화면](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/430.png) |
| 768px | 한 칸. 본문 폭을 680px로 묶고, 모델 목록에 '공지 뒤 4주 중 몇 주' 칸이 더해짐 | [768px 화면](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/768.png) |
| 1280px | 두 칸. 왼쪽 400px의 라벨과 찾기는 스크롤해도 그대로 있고, 오른쪽에 숫자와 리콜 모델 목록 | [1280px 화면](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/1280.png) |

모델 화면도 900px부터 왼쪽은 번호 확인, 오른쪽은 공지와 AI 답으로 나뉩니다. 리콜 모델은 라벨 꼬리표 모양의 한 줄이고, 누르면 근거가 펼쳐집니다.

AI 답과 인용한 글의 출처: [GenRank.com](https://www.genrank.com/ko-kr)

AI에게 따로 받은 답이 있으면 [붙여 넣어서](https://preview-uiyj--nuga-geurae.amplify.app/read) 같은 방법으로 찾을 수도 있습니다. 붙여 넣은 글은 저장하지 않습니다.

써 보기: https://preview-uiyj--nuga-geurae.amplify.app (로그인 없음)

시연 영상(54초, 공개 주소에서 찍음): https://youtu.be/jxpz-GNKpNo

휴대폰 화면: 폭 320~1280px 여덟 가지에서 가로 넘침 0px, 가장 낮은 글자 대비 5.94 대 1 ([잰 값](docs/phone.md), [화면 그림](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens.png))

## 심사 항목마다 볼 곳

| 항목 | 화면 | 내용 | 코드 |
|---|---|---|---|
| 독창성 | [첫 화면](https://preview-uiyj--nuga-geurae.amplify.app/) | 공지가 나온 뒤 그 모델을 말한 AI 답 중 리콜을 함께 말한 답의 수, 그 답의 근거 글을 쓴 곳. 같은 모델이라도 내 라벨 번호에 따라 결과가 다름 | `src/weeks.js`, `src/sources.js`, `src/check.js` |
| 데이터의 새 쓰임 | [여행용 경량 유모차 질문](https://preview-uiyj--nuga-geurae.amplify.app/q/lightweight-strollers-travel-ko) | GenRank의 AI 답을 정부 리콜 공지, 근거 글의 수수료 안내와 이음 | `src/recalls.js`, `data/pairs.json`, `data/disclosures.csv` |
| 사용자와 문제 | [첫 화면](https://preview-uiyj--nuga-geurae.amplify.app/)의 '내 물건' | 중고 물건을 받은 자리에서 열고, 저장한 물건에 새 소식이 있으면 다시 봄 | `public/mine.js` |
| 핵심 기능 | [스토케 요요3](https://preview-uiyj--nuga-geurae.amplify.app/m/stokke-yoyo3), [라벨 비추기](https://preview-uiyj--nuga-geurae.amplify.app/label?m=stokke-yoyo3) | 라벨 번호를 적거나 사진에서 읽으면 대상인지, 할 일, 문의처, 판매자에게 물을 문장이 나옴 | `src/check.js`, `public/label.js`, `public/label-reader.js` |
| 디자인과 만듦새 | 화면 그림 [320](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/320.png), [390](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/390.png), [430](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/430.png), [768](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/768.png), [1280](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/1280.png), [잰 값](docs/phone.md) | 320~899px 한 칸, 900px부터 두 칸. 폭 여덟 가지의 가로 넘침과 글자 대비 | `public/style.css`, `scripts/measure-phone.js` |
| 검색 노출 | [sitemap.xml](https://preview-uiyj--nuga-geurae.amplify.app/sitemap.xml) | 질문 11개, 모델 10개, [물건 종류](https://preview-uiyj--nuga-geurae.amplify.app/k/strollers) 5개, [브랜드](https://preview-uiyj--nuga-geurae.amplify.app/b/stokke) 10개마다 주소, 제목, 설명, 미리보기 그림. 본문은 첫 HTML에 있음 | `src/views.js`, `src/shelves.js`, `src/server.js`, `public/og/` |
| GenRank.com 연결 | [첫 화면](https://preview-uiyj--nuga-geurae.amplify.app/)의 숫자와 모델 목록 | 합계 네 가지(답, 리콜을 말한 답, 모델, 근거 글)마다 바로 아래에 GenRank 물건 종류 화면 링크, 센 답은 모델마다 질문 원문과 측정한 주로, 브랜드 화면이 있는 모델은 브랜드로 이어짐 | `src/views.js` |
| 안정성 | [API가 멈췄을 때 화면](https://raw.githubusercontent.com/choiwjun/nuga-geurae/main/docs/screens/api-down.png) | API가 늦거나 멈추거나 답의 꼴이 다르면 저장해 둔 값을 보여 주고 그날을 적음. 저장한 값도 없으면 라벨 번호 확인은 된다고 적음 | `src/genrank.js`, `test/server.test.js`, `test/mine.test.js` |

## 실행

Node.js 22 이상이면 됩니다. 설치할 패키지는 없습니다.

```sh
GENRANK_API_KEY=내_키 npm start   # http://localhost:3000
npm test                          # 키 없이 돕니다
GENRANK_API_KEY=내_키 npm run verify:live
```

| 환경 변수 | 뜻 |
|---|---|
| `GENRANK_API_KEY` | GenRank 공개 API 키. 서버에서만 읽습니다 |
| `PORT`, `HOST` | 기본 3000, 0.0.0.0 |
| `SITE_URL` | 검색 엔진에 알릴 주소 (선택) |

`npm run build`는 자주 여는 질문의 이번 주와 지난 세 주 답을 미리 받아 `.snapshot/`에 둡니다. API 한도를 지키느라 2분쯤 걸립니다. 키가 없으면 건너뜁니다.

공개 주소는 AWS Amplify Gen 3에 올린 것입니다. 설정은 `amplify.jsonc`에 있고, API 키는 Amplify의 비밀 값으로만 넣습니다. 올릴 때마다 위의 `build`가 먼저 돌아 답을 함께 묶습니다.

## 쓰는 GenRank API

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/questions/{slug}/results` | AI별 답 원문에서 모델 이름 찾기, 먼저 말한 이름, 인용한 글 |
| `GET /api/v2/questions/{slug}/results?week=` | 같은 질문의 지난 세 주 답과 견주기 |
| `GET /api/v2/questions/{slug}/history` | `verify:live`에서 4주 계산을 주별 기록과 견주기 |
| `GET /api/v2/categories?q=` | 적은 말을 물건 종류로 잇기 |
| `GET /api/v2/categories/{key}/questions` | 그 종류로 AI에게 물은 질문 |

받은 답은 6시간 동안 다시 쓰고, 그 뒤에는 `ETag`로 바뀌었는지만 묻습니다. 지난 주 답은 바뀌지 않으므로 한 달 동안 다시 씁니다. 지난 주 답에는 분당 요청 몫의 절반까지만 쓰고, 못 받은 주가 있으면 화면에 적습니다. API가 안 되거나 4초 넘게 늦으면 저장해 둔 값을 보여 주고, 첫 화면과 질문·모델 화면에 언제 저장한 값인지 적습니다. 저장해 둔 값도 없으면 라벨 번호 확인만 먼저 쓸 수 있게 안내합니다.

각 화면은 GenRank.com의 같은 질문(`/q/`), 브랜드(`/e/`), 물건 종류(`/c/`) 화면으로 이어집니다. 주소는 API가 준 이름으로만 만듭니다.

## 어떻게 맞춰 보나

- **모델 이름 찾기** (`src/recalls.js`): 답 원문에서 링크 주소를 지운 뒤, 브랜드 이름이 가까이 있는 모델 이름만 셉니다. '드래곤플라이'와 '드래곤플라이 플러스'처럼 이름만 비슷한 모델은 따로 적습니다.
- **공지와 잇기** (`data/pairs.json`): 짝은 공지 원문과 하나씩 대조해 고정한 목록입니다. 본체가 아니라 부속품이 대상이거나, 시리즈 중 한 모델만 대상이면 화면에 그렇게 나옵니다.
- **최근 4주 견주기** (`src/weeks.js`): 리콜 공지가 있는 모델이 주마다 AI 몇 곳의 답에 나왔는지, 4주 내내 나온 이름과 이번 주에 새로 나온 이름이 무엇인지 셉니다. 묻는 AI가 주마다 달라서 이번 주에도 물은 AI의 답만 견줍니다. 첫 화면의 '공지 뒤 4주 중 몇 주'는 공지일보다 늦게 시작한 주만 셉니다. 한 모델이 여러 질문에 나오면 그 질문을 모두 잰 주만 셉니다.
- **리콜을 말한 답 세기** (`src/weeks.js`, `src/recalls.js`의 `saysRecall`): 공지일보다 늦게 시작한 최근 4주의 답 가운데 그 모델 이름이 나온 답을 모두 모읍니다. 답 원문에서 링크 주소를 지운 뒤 다섯 낱말이 있는지 봅니다. 한 답이 모델 둘을 말하면 합계에는 한 번만 넣습니다. 그래서 모델마다의 수를 더하면 합계보다 큽니다.
- **붙여 넣은 답** (`src/pasted.js`): 위와 같은 규칙으로 모델 이름을 찾습니다. 여기에 공지에 적힌 모델 번호가 글자 그대로 있는지도 봅니다. 답에 붙은 글 주소는 열어 보지 않고, 이미 확인해 둔 글인지만 견줍니다. 답은 20,000자까지 받고, 저장하거나 기록에 남기지 않습니다.
- **대상 확인** (`src/check.js`): 공지에 적힌 일련번호, 인증번호, 구입일 범위를 그대로 계산합니다. 읽을 수 없는 값에는 '판단할 수 없어요'라고 답합니다.
- **인용한 글** (`src/sources.js`): 파는 곳인지, 수수료를 받는다고 적었는지, 블로그인지 언론사인지처럼 쓴 곳이 어디인지 나눕니다. 사이트가 막았거나 열어도 본문이 오지 않은 글은 '열어 보지 못한 글', 아직 열어 보지 않은 새 글은 '확인하지 않은 글'로 둡니다. 첫 화면에서는 같은 글이 여러 답에 나와도 한 번만 셉니다. 근거 글은 답 전체에 붙은 것이라 그 모델 이야기가 없는 글도 있습니다.

실행 중에는 AI에게 묻지 않습니다. 맞춰 보기와 판정은 모두 정해 둔 규칙입니다. 라벨 사진에서 글자를 읽을 때만 아래의 공개 글자 모델을 브라우저 안에서 씁니다.

## 라벨 비추기

첫 화면과 [라벨 비추기](https://preview-uiyj--nuga-geurae.amplify.app/label)는 라벨 사진에서 번호를 찾아 칸에 넣어 줍니다.

- **사진은 기기 밖으로 안 나갑니다.** 글자 모델을 브라우저가 내려받아 그 안에서 읽습니다. 사진을 고른 뒤 나간 요청을 모두 적어 보니 이 주소에서 파일을 받는 요청뿐이었고, 내용을 실어 보낸 요청은 0개였습니다. 라벨 화면의 보안 머리글도 다른 주소로 보내는 것을 막습니다.
- **읽은 번호로 바로 판정하지 않습니다.** 읽은 줄의 사진 조각과 글자를 나란히 보여 주고, 번호를 고르면 칸에 들어갑니다. 고쳐 적은 뒤 단추를 눌러야 판정합니다. 못 읽으면 손으로 적는 칸으로 이어집니다. 어떤 물건인지 고르지 않았으면 번호 모양이 같은 모델을 골라 두고 되묻습니다.
- **잰 값:** 공개된 라벨 사진 10장에서 모델·일련번호·날짜를 모두 맞게 읽은 것은 8장입니다. 틀린 2장은 한 글자씩 잘못 읽었습니다(103X306B를 103X3068로, 160115LG를 160115L0으로). 2026-12-26에 리눅스 서버의 Chrome 159(headless, 휴대폰 화면 흉내, 폭 390px)로 쟀습니다. 실제 휴대폰에서는 재지 못했습니다. 사진은 남의 것이라 저장소에 없습니다.
- **처음 한 번은 20MB쯤 받습니다.** 화면에 크기를 먼저 적고, 사진을 골라야 받기 시작합니다. 읽는 데는 이 서버에서 한 장에 6~28초 걸렸습니다.

## 자료

| 파일 | 내용 | 확인한 날 |
|---|---|---|
| `data/recalls.csv` | [제품안전정보센터](https://www.safetykorea.kr/recall/recallBoard) 국내 리콜 공지 212건 (유모차, 카시트, 보조배터리, 아기침대, 전기·온수매트, 전동킥보드·전기자전거) | 2026-12-31 |
| `data/disclosures.csv` | AI가 인용한 글 321개의 수수료·협찬 안내 문장을 찾은 결과. 열린 글 297개, 못 연 글 24개 | 파일에 적음 |
| `data/pairs.json` | AI가 말한 모델과 공지의 짝 10개와 공지에 적힌 문의처. 공지 원문과 하나씩 대조해 고정 | 공지 번호를 파일에 적음 |

### 모은 방법

- **리콜 공지:** 제품안전정보센터의 공개 화면만 읽었습니다. 공표일은 [공지 목록](https://www.safetykorea.kr/recall/recallBoard)에서, 모델·업체·결함·할 일은 공지마다 있는 상세 화면에서 옮겼고, 줄마다 그 화면 주소를 적었습니다. 전화번호가 든 한 건은 번호를 빼고 '(전화는 공지 참고)'로 적었습니다. 이 사이트의 robots.txt는 모든 수집을 허용합니다(2026-12-23 확인).
- **인용한 글의 수수료 안내:** GenRank API가 준 인용 주소를 열어 '수수료를 제공받습니다' 같은 안내 문장이 있는지만 봤습니다. 그림 속 글자는 읽지 않았습니다. 네이버 블로그는 본문이 있는 모바일 주소를 읽었습니다. 저장한 것은 주소, 찾음/못 찾음, 안내 문장 한 줄, 날짜뿐입니다. 글 본문은 저장하지 않습니다.
- **막은 곳은 열지 않습니다:** 글을 열기 전에 그 사이트의 robots.txt를 읽습니다. 막은 주소는 열지 않고, 열었는데 거절하거나 끊는 곳은 돌아가려 하지 않습니다. AI가 GenRank 화면을 인용한 때도 그 화면은 열지 않습니다. 321개 주소(사이트 150곳) 중 막혔거나 본문이 오지 않은 글이 24개이고, 까닭을 파일의 `quote` 칸에 적었습니다. 화면에는 '열어 보지 못한 글'로 따로 셉니다.
- **다시 확인하기:** `npm run check:data`가 robots.txt를 먼저 읽은 뒤 두 파일을 원문과 다시 견줍니다. 한 사이트에는 한 번에 요청을 두 개까지만 보냅니다. 연결이 끊기면 한 번만 더 엽니다. 2026-12-31에 돌렸을 때 리콜 공지 212건의 내용과 공표일, 문의처 9곳이 모두 원문과 같았습니다. 같은 날 글도 다시 열었습니다. 2개에는 전에 없던 수수료 안내 문장이 있었고 1개는 안내 문장이 바뀌어, 세 줄을 고쳤습니다. 2개는 그날 열리지 않아 전에 읽은 값을 그대로 두었습니다. 나머지 열린 글 292개는 파일과 같았습니다. 일부만 볼 때는 `npm run check:data -- contacts`처럼 적습니다(`recalls`, `disclosures`, `dates`, `contacts`).

GenRank 응답은 저장소에 넣지 않았습니다. 테스트는 직접 지어낸 답으로 돕니다.

## 검사

- `npm test`: 대상 범위의 경계 숫자, 비슷한 이름, 링크 속 글자, API 중단과 한도 초과, 이스케이프, 내 물건 저장과 새 소식 표시를 봅니다.
- `npm run measure:phone`: Chrome으로 화면 9개를 폭 8가지로 열어 가로 넘침, 글자 대비, 단추 높이를 잽니다. `CHROME`에 실행 파일 경로를 적습니다.
- `npm run check:sources`: 이번 주 답이 새로 든 글 가운데 아직 확인하지 않은 것을 찾아 안내 문장이 있는지 봅니다. API 키가 필요합니다.
- `npm run check:data`: 리콜 공지, 문의처, 수수료 안내 자료를 원문과 다시 견줍니다. 키가 필요 없고, 원문 사이트에 접속합니다.
- `npm run verify:live`: 진짜 API로 질문 하나를 받아 앱의 계산을 다른 방법으로 다시 세고, 최근 4주 계산은 GenRank가 따로 주는 주별 기록과 견줘 `통과`나 `불일치`를 찍습니다.

## 비슷한 것과 다른 점

- **[리콜 봉투](https://www.genrank.com/ko-kr/contest/works/dev/0454)**(같은 공모전)**:** 받은 AI 답을 붙여 넣으면 정부 리콜 공표와 대조해 제품마다 도장을 찍어 줍니다. '누가 그래'는 공지 뒤에도 그 모델이 몇 주나 답에 나왔는지, 그 답이 리콜을 말했는지와, 그 답의 근거 글을 누가 썼는지를 셉니다.
- **[입금 전 대조표](https://www.genrank.com/ko-kr/contest/works/dev/0369)**(같은 공모전)**:** AI 답에 나온 코인 거래소가 금융정보분석원 신고 명부에 있는지 표시합니다. '누가 그래'는 물건의 리콜 공지를 다루고, 일련번호나 산 날짜로 내 물건이 대상인지까지 계산합니다.
- **[AI 백체크](https://github.com/luckyminsu30/ai-backcheck):** 브랜드 쪽이 AI가 인용한 출처의 도메인을 확인합니다. '누가 그래'는 사는 사람이 AI가 말한 모델의 리콜 기록과, 그 답이 근거로 든 글의 수수료 안내를 확인합니다.
- **[RecallLink](https://www.news1.kr/it-science/internet-platform/6387207)**(2026 데이터+AI 혁신 챌린지 수상작)**:** 기사에 따르면 해외에서 리콜된 제품이 국내에서 팔리는지 찾습니다. 팔리는 제품에서 시작합니다. '누가 그래'는 AI가 말한 모델 이름에서 시작해, 내 물건의 번호가 공지의 대상 범위에 드는지까지 계산합니다.
- **[공식 리콜 검색](https://www.safetykorea.kr/recall/recallBoard):** 모델 이름을 이미 알 때 찾는 곳입니다. 화면마다 이곳으로 가는 링크를 두었습니다.

## 한계

- 공지를 못 찾았다고 안전하다는 뜻은 아닙니다. 모아 둔 종류와 날짜 안에서만 견줍니다.
- 지금 파는 제품이 대상인지는 판매처나 공지의 문의처가 최종으로 확인합니다.
- 브랜드를 평가하거나 줄 세우지 않습니다. 공지는 물건 하나하나에 대한 것입니다.

## 만든 도구

기획, 코드, 문장, 공지 대조, 시연 영상 편집에 Claude(Claude Code, OpenBot)를 썼습니다. 서버는 외부 라이브러리 없이 돕니다. 라벨 사진 읽기에만 [onnxruntime-web](https://www.npmjs.com/package/onnxruntime-web) 1.31.1(MIT)과 [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)의 PP-OCRv4 글자 모델(Apache-2.0)을 쓰고, 이 주소에서 함께 내보냅니다([출처와 허가 조건](public/label/NOTICE.txt)). 공유 미리보기 그림(`public/og/`)은 [Pretendard](https://github.com/orioncactus/pretendard)(OFL) 글꼴로 직접 그렸습니다. 견본 라벨 그림도 직접 그렸습니다. 받아 온 사진이나 그림은 없습니다.

## 라이선스

코드는 [MIT](LICENSE)입니다. `public/label/`의 글자 모델과 실행 프로그램은 각자의 허가 조건을 따릅니다([NOTICE](public/label/NOTICE.txt)). 리콜 공지와 GenRank 자료의 권리는 각 출처에 있습니다.
