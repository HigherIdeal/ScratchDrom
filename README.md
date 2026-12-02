# WaveDrom Canvas

WaveDrom 타이밍 다이어그램을 블록 단위로 편집하는 브라우저 기반 캔버스입니다. 별도 빌드 과정 없이 정적 파일만으로 실행되며, 최종 SVG는 공식 WaveDrom 3.5.0 엔진이 생성합니다.

## 주요 기능

- High, Low, P-Clock, N-Clock, Data, Unknown, High-Z, Gap, Rise, Fall 블록
- 1-cycle 단위 고정 배치와 겹침 구간 교체
- 끝 경계 드래그 시 cycle 자동 확장
- 드래그 이동 및 좌우 핸들 길이 조절
- 블록 내부 인라인 텍스트 편집
- 블록 선택 후 `Delete` 또는 `Backspace` 삭제
- 편집 영역 밖으로 드래그해 블록 폐기
- 되돌리기, 앞으로가기, 전체 지우기, 예제 복원
- 동적으로 확장되는 cycle 타임라인
- `＋ cycle` 버튼으로 드래그 없이 타임라인 확장
- PPT 도형처럼 드래그해 만드는 WaveDrom 화살표와 라벨
- 실시간 공식 WaveDrom SVG 미리보기
- 별도 실시간 SVG 창 `OUT`/`IN`
- JSON, SVG, PNG 내보내기

## 요구 사항

- 최신 Chrome, Edge 또는 Firefox
- Python 3: 로컬 정적 서버 실행용
- Git: 저장소 다운로드 및 업데이트용
- 인터넷 연결: WaveDrom 3.5.0을 jsDelivr CDN에서 불러오기 위해 필요
- Node.js: 테스트를 실행할 때만 필요

## Windows에서 처음 실행

PowerShell을 열고 실행합니다.

```powershell
git clone https://github.com/HigherIdeal/ScratchDrom.git
cd ScratchDrom
py -m http.server 3000 --directory dist
```

브라우저에서 <http://localhost:3000>을 엽니다. 서버를 종료하려면 PowerShell에서 `Ctrl+C`를 누릅니다.

`py` 명령을 찾을 수 없다면 다음 명령을 사용합니다.

```powershell
python -m http.server 3000 --directory dist
```

## 기존 저장소 업데이트 후 실행

```powershell
cd ScratchDrom
git pull origin main
py -m http.server 3000 --directory dist
```

## macOS 또는 Linux에서 실행

```bash
git clone https://github.com/HigherIdeal/ScratchDrom.git
cd ScratchDrom
python3 -m http.server 3000 --directory dist
```

브라우저에서 <http://localhost:3000>을 엽니다. 종료는 `Ctrl+C`입니다.

## 편집 방법

1. 팔레트의 블록을 원하는 신호와 cycle 위치로 드래그합니다.
2. 빈 cycle을 클릭하면 현재 선택된 블록이 1 cycle 길이로 배치됩니다.
3. `＋ cycle`을 누르면 상단 숫자와 모든 신호 트랙이 한 칸 늘어납니다.
4. 블록 좌우 핸들을 드래그해 시작 위치와 길이를 변경합니다.
5. 블록을 더블클릭하면 내부 입력칸에서 텍스트를 편집할 수 있습니다.
6. `화살표`를 켠 뒤 시작점에서 끝점까지 드래그하면 WaveDrom edge가 생성됩니다.
7. 화살표를 더블클릭해 라벨을 입력하고, 끝점 핸들을 드래그해 모양을 조절합니다.
8. 블록이나 화살표를 선택한 후 `Delete` 또는 `Backspace`로 삭제합니다.
9. `JSON`, `SVG`, `PNG` 버튼으로 현재 다이어그램을 저장합니다.

## Cycle 배치 규칙

- 새 블록은 항상 정확히 1 cycle을 차지합니다.
- 각 블록은 시작 cycle과 길이를 독립적으로 보관합니다.
- 블록을 삭제해도 다른 블록은 왼쪽으로 이동하지 않습니다.
- 기존 블록 위에 새 블록을 놓으면 겹친 cycle만 교체됩니다.
- 여러 cycle 블록이 겹치면 겹친 구간만 잘리고 좌우 구간은 원래 위치에 남습니다.
- 이동과 길이 조절에도 같은 교체 및 절단 규칙이 적용됩니다.
- 비어 있는 cycle은 WaveDrom 출력에서 High-Z로 유지되어 전체 타이밍이 보존됩니다.

## 테스트

Node.js가 설치된 환경에서 실행합니다.

```powershell
node test.mjs
```

테스트는 WaveDrom 소스 생성, cycle 계산, 블록 겹침 절단, 되돌리기 및 앞으로가기, 내보내기와 팝아웃 구성 요소를 확인합니다.

## 프로젝트 구조

```text
ScratchDrom/
├─ dist/
│  ├─ index.html
│  ├─ styles.css
│  └─ app.js
├─ test.mjs
└─ README.md
```

## 기술 구성

- HTML, CSS, JavaScript
- 공식 WaveDrom 3.5.0
- 외부 프레임워크 및 빌드 도구 없음
- 사용자 데이터는 브라우저 안에서만 처리

## 문제 해결

### WaveDrom SVG가 표시되지 않음

인터넷 연결과 회사 방화벽의 `cdn.jsdelivr.net` 접근 여부를 확인합니다.

### OUT 창이 열리지 않음

브라우저 주소창의 팝업 차단 아이콘에서 현재 사이트의 팝업을 허용합니다.

### PowerShell에서 `py`를 찾을 수 없음

Python 3를 설치하거나 다음 명령을 사용합니다.

```powershell
python -m http.server 3000 --directory dist
```

### 3000 포트가 이미 사용 중임

다른 포트로 실행합니다.

```powershell
py -m http.server 4173 --directory dist
```

브라우저에서 <http://localhost:4173>을 엽니다.
