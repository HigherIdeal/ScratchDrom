# ScratchDrom

![ScratchDrom 티저: DDR 타이밍 편집기](docs/assets/scratchdrom-v2-teaser.webp)

타임라인에 블록을 끌어 놓아 WaveDrom 스타일 타이밍 다이어그램을 만드는 오프라인 편집기입니다.

## 실행

[GitHub Releases](https://github.com/HigherIdeal/ScratchDrom/releases)에서 `ScratchDrom-버전-Windows-x64.exe`를 내려받아 실행하세요. 설치가 필요 없는 포터블 앱입니다. EXE는 서명되지 않아 Windows 보안 정책에 따라 실행이 차단될 수 있습니다. 같은 릴리스의 오프라인 HTML은 브라우저에서 바로 열 수 있습니다.

## 빠른 시작

1. 왼쪽의 **클럭**, **신호**, **데이터 버스** 등의 아이콘을 빈 타임라인으로 끌어 놓으세요. 블록 자체는 드래그로 이동하고, 양끝을 끌면 길이가 달라집니다.
2. **신호 행 순서**를 바꾸려면 행 이름 왼쪽의 점 여섯 개 손잡이를 잡고 위아래로 끌어 파란 삽입선에 놓으세요. 손잡이에 포커스한 뒤 `↑` / `↓`로도 옮길 수 있습니다. 블록과 연결된 화살표가 함께 이동하고, `Ctrl+Z`로 되돌릴 수 있습니다.
3. 블록을 더블클릭해 옵션을 엽니다. 클럭 배수나 분주비를 바꿔도 기준 1T 눈금은 그대로 유지됩니다. 데이터·화살표·텍스트의 글자만 바꾸려면 글자를 더블클릭하세요.
4. 빈 격자를 드래그하면 범위를 선택할 수 있습니다. `Ctrl+C`, `Ctrl+V`, `Delete`로 선택한 블록을 복사·붙여넣기·삭제합니다.

## 저장과 내보내기

- **저장 / 열기**: 다시 편집할 수 있는 ScratchDrom 프로젝트 `.json`입니다.
- **미리보기**: 아래쪽에 표시됩니다. **새 창에서 보기**로 분리하고, `Ctrl`+휠로 확대·축소하거나 드래그로 이동할 수 있습니다.
- **내보내기**: PNG, SVG 또는 WaveJSON입니다. 미리보기에서 우클릭하면 PNG를 클립보드에 복사할 수 있습니다.

## 소스에서 빌드

```sh
npm ci
node fluent/build.cjs
npx --no-install electron-builder --projectDir fluent/windows/app --win portable --x64 --publish never
```

HTML은 `fluent/ScratchDrom-Fluent-Prototype.html`, EXE는 `fluent/windows/out/`에 생성됩니다. 기존 2.0.x 소스와 릴리스는 이전 태그에서 확인할 수 있습니다.

[WaveDrom 라이선스 및 저작권 고지](dist/vendor/WaveDrom-LICENSE.txt)
