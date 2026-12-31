"""화면에 쓰는 글자만 남긴 글꼴 두 벌을 만든다.

  python3 -I scripts/make-fonts.py <IBM Plex Sans KR Bold.ttf> <IBM Plex Mono Bold.ttf> [API 답 사본 폴더]

원본은 IBM Plex(SIL OFL 1.1)이고 'Plex'는 예약된 이름이라, 고친 글꼴은 Nuga Sans와 Nuga Mono로 부른다.
Nuga Sans는 제목과 단추에, Nuga Mono는 라벨 번호에 쓴다. 0과 O, 1과 I와 l이 또렷이 갈리는 글꼴이라 골랐다.
화면 글을 고치면 다시 만든다. 빠진 글자가 있으면 npm test가 알려 준다(data/font-letters.txt와 견준다).
사본 폴더(.snapshot)를 주면 GenRank의 질문과 이름에 나온 글자도 넣는다. 질문 화면과 찾기 화면의 제목이 된다.
fontTools와 brotli가 있어야 한다.
"""
import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'fonts'
ASCII = ''.join(map(chr, range(0x20, 0x7F)))


def used(copies):
    """화면 글과 자료에 나오는 글자. 공지 전문처럼 긴 자료는 본문 글꼴로 보여 주므로 뺀다."""
    texts = [p.read_text(encoding='utf-8') for p in [*sorted((ROOT / 'src').glob('*.js')), *sorted((ROOT / 'public').glob('*.js')),
                                                     ROOT / 'data' / 'pairs.json', ROOT / 'data' / 'questions.json']]
    for p in sorted(pathlib.Path(copies).glob('*.json')) if copies else []:
        texts += re.findall(r'"(?:text|name|name_ko)": ?"((?:[^"\\]|\\.)*)"', p.read_text(encoding='utf-8'))
    code = '\n'.join(texts)
    return ''.join(sorted(set(re.findall(r'[가-힣ㄱ-ㅎㅏ-ㅣ·…“”‘’–—›]', code)) | set(ASCII)))


def make(source, letters, name, file):
    options = subset.Options(flavor='woff2', layout_features=['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk'], notdef_outline=True, name_IDs=['*'], hinting=False)
    font = subset.load_font(source, options)
    cutter = subset.Subsetter(options)
    cutter.populate(text=letters)
    cutter.subset(font)
    keep = {0: None, 13: None, 14: None}
    for record in list(font['name'].names):
        if record.nameID not in keep:
            font['name'].removeNames(nameID=record.nameID)
    for number, text in {1: name, 2: 'Bold', 3: f'{name} Bold 1', 4: f'{name} Bold', 5: 'Version 1.0; subset of an SIL OFL 1.1 font', 6: f'{name.replace(" ", "")}-Bold'}.items():
        font['name'].setName(text, number, 3, 1, 0x409)
    font.flavor = 'woff2'
    font.save(OUT / file)
    return (OUT / file).stat().st_size, len(TTFont(OUT / file).getBestCmap())


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    letters = used(sys.argv[3] if len(sys.argv) > 3 else None)
    print('Nuga Sans', make(sys.argv[1], letters, 'Nuga Sans', 'nuga-sans-bold.woff2'))
    print('Nuga Mono', make(sys.argv[2], '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.? ', 'Nuga Mono', 'nuga-mono-bold.woff2'))
    (ROOT / 'data' / 'font-letters.txt').write_text(letters + '\n', encoding='utf-8')
