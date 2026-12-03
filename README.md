# ScratchDrom

![ScratchDrom 2.0.0 티저: DDR Timing Editor](docs/assets/scratchdrom-v2-teaser.webp)

블록을 배치해 공식 WaveDrom SVG 타이밍 다이어그램을 만드는 Windows 데스크톱 앱입니다. 설치 후 Python, Node.js, 브라우저 서버 또는 인터넷 연결이 필요하지 않습니다.

## 주요 기능

- High, Low, P-Clock, N-Clock, Data 색상(기본/2–9), Unknown, High-Z, Gap 블록
- 1 T / ½ T / ¼ T / ⅛ T 배치, 겹침 구간 교체, 끝 경계 자동 확장
- 빈 캔버스는 4 cycle부터 시작하고 `−/＋ cycle`로 안전하게 길이 조절
- 블록 이동, 좌우 길이 조절, 인라인 텍스트 편집
- WaveDrom 연결선 7종과 단방향·양방향·화살촉 없는 모드
- 되돌리기, 앞으로가기, 전체 지우기, 예제 복원
- 공식 WaveDrom 3.5.0 SVG 실시간 미리보기
- `새 창에서 보기`로 SVG 실시간 미리보기
- JSON, SVG, PNG 내보내기
- 오프라인 Windows 설치형 앱

## Windows에 설치

1. GitHub 저장소의 **Releases**에서 `ScratchDrom-Setup-버전.exe`를 다운로드합니다.
2. 설치파일을 실행하고 설치 위치를 선택합니다.
3. 바탕화면 또는 시작 메뉴의 `ScratchDrom`을 실행합니다.

사용자 PC에는 Python과 Node.js가 필요하지 않습니다. 현재 설치파일은 코드 서명이 없으므로 Windows SmartScreen이 표시되면 **추가 정보 → 실행**을 선택해야 할 수 있습니다.

## 개발 환경에서 실행

개발자에게만 Node.js 22 이상과 Git이 필요합니다. PowerShell에서 실행합니다.

```powershell
git clone https://github.com/HigherIdeal/ScratchDrom.git
cd ScratchDrom
npm ci
npm start
```

## Windows 설치파일 직접 만들기

Windows PowerShell에서 실행합니다.

```powershell
cd ScratchDrom
npm ci
npm test
npm run dist:win
```

생성 결과:

```text
release\ScratchDrom-Setup-2.0.1.exe
```

## GitHub Actions에서 설치파일 만들기

1. GitHub의 **Actions → Windows installer**를 엽니다.
2. **Run workflow**를 실행합니다.
3. 완료된 실행의 **Artifacts → ScratchDrom-Windows**를 다운로드합니다.

태그를 푸시하면 설치파일이 해당 GitHub Release에도 자동 첨부됩니다.

```powershell
git tag v2.0.1
git push origin v2.0.1
```

## 기존 소스 업데이트

```powershell
cd ScratchDrom
git pull origin main
npm ci
npm start
```

## 편집 방법

1. 팔레트의 블록을 원하는 신호와 cycle 위치로 드래그합니다.
2. 빈 cycle을 클릭하면 셀을 선택합니다. 빈 격자를 드래그하면 범위를 선택하고, Ctrl+C로 복사한 뒤 대상 셀을 클릭하고 Ctrl+V로 붙여넣을 수 있습니다. 선택 영역에 완전히 포함된 연결선도 함께 복사됩니다.
3. `−/＋ cycle`로 빈 오른쪽 구간을 줄이거나 늘리고, 끝 경계 드래그로 자동 확장합니다.
4. 블록 좌우 핸들을 드래그해 시작 위치와 길이를 변경합니다.
5. 블록을 더블클릭해 내부 텍스트를 편집합니다.
6. 연결선 경로와 방향을 고른 후 `화살표`를 켜고 드래그합니다. Data 색상은 팔레트 설정에서 고르거나 기존 Data 블록을 선택해 바꿉니다.
7. 화살표를 더블클릭해 라벨을 입력하고 끝점 핸들로 모양을 조절합니다.
8. 블록·화살표 또는 격자 범위를 선택하고 `Delete` 또는 `Backspace`로 삭제합니다. 범위와 겹치는 cycle만 지우고, 연결선은 두 끝점이 모두 범위 안에 있을 때 지웁니다. 한 번의 되돌리기로 삭제 전 상태를 복원할 수 있습니다.
9. 하단 파형이나 새 창에서 우클릭하면 전체 다이어그램이 PNG로 클립보드에 복사됩니다. `JSON`, `SVG`, `PNG` 버튼은 파일을 저장합니다.
10. **새 창에서 보기**를 누르면 더 큰 미리보기 창이 열립니다. Ctrl+휠로 커서 중심 확대·축소, 왼쪽 버튼 드래그로 상하좌우 이동, **초기화**로 원래 위치와 크기를 복원합니다.
11. 상단의 **도움말** 버튼을 클릭하면 조작법과 단축키가 팝업으로 열립니다.

## 주파수·위상·DDR

**전이 스냅**에서 한 기준 주기(T)를 2, 4, 8등분할 수 있습니다. 편집기와 SVG는 정수 T에만 번호를 붙이고 기존 1 T 폭을 유지합니다. DQ 등 신호의 전이 시점은 클럭 블록과 독립적으로 편집합니다. 클럭 블록의 **블록 타이밍 설정**에는 다음 값이 있습니다.

- **주파수 배수**: 블록을 놓을 때 ⅛×, ¼×, ½×, 1×, 2×, 4×, 8×, 16×, 32×를 선택합니다. 2×는 1 T 안에 두 주기, ½×는 2 T에 한 주기입니다.
- **에지 화살표**: 원본 WaveDrom의 p/n은 화살표 없음, P/N은 각각 상승/하강 에지 표시입니다.
- **위상**: 블록 시작에 대한 P 클럭의 상승 또는 N 클럭의 하강 에지 오프셋입니다. 클럭 블록을 잘라내도 잘리지 않은 부분의 에지 타이밍은 유지됩니다.
- **High/Low 시간**: P 클럭이면 High, N 클럭이면 Low 시간을 T 단위로 입력합니다. 예를 들어 P 클럭 ÷2, 위상 0.25 T, High 1 T는 시작에서 0.25 T 뒤에 첫 상승, 1.25 T 뒤에 첫 하강하는 50% 듀티입니다.

### 공개 DDR4 예제

상단 **예제 선택**에서 두 BL8 개념도를 비교할 수 있습니다.

| 예제 | DQ 시작 (8개, ½ T 간격) | DQS 에지 (상승·하강 번갈아) |
|---|---|---|
| READ | 3, 3.5, …, 6.5 T | 3, 3.5, …, 6.5 T (DQ 구간 경계) |
| WRITE | 3, 3.5, …, 6.5 T | 3.25, 3.75, …, 6.75 T (DQ 구간 중앙) |

출처: [Intel External Memory Interface Handbook](https://cdrdv2-public.intel.com/737517/emi-16.1-710283-737517.pdf#page=53), [AMD DDR4 Write Calibration Overview](https://docs.amd.com/r/en-US/pg353-versal-acap-soft-ddr4-mem-ip/Write-Calibration-Overview?contentId=TJz2KEfZZR_b5a0~YlIlaA). 예시는 에지 관계를 직접 그린 것으로, 명령→데이터 지연, 프리/포스트앰블, 차동 보수 핀과 PHY 트레이닝/마진은 규격 검증 대상에 포함하지 않습니다.

### 구현 순서와 시간 모델

1. 편집 모델의 기준 주기를 T로 유지하고 ⅛ T까지 시작, 길이, 화살표 좌표를 저장합니다.
2. 분주·위상·듀티에 맞춰 클럭 에지를 계산한 뒤, 모든 레인과 화살표를 같은 시간 격자에 놓습니다. 내부 시간 해상도 S에 맞춰 WaveJSON의 레인별 `period: 1/S`, 전역 `hscale: S`로 변환합니다. 앱의 WaveDrom 포크는 브릭 폭을 1/S로 줄이되, 기준 주기 눈금과 전체 폭은 유지합니다. 좁은 데이터 칸의 글자는 가로로 찌그러뜨리는 대신 글자 크기를 비례 조정합니다. 데이터 버스 끝의 꺾임도 원본 WaveDrom 스킨의 폭을 유지하고, 다음 전이까지 공간이 부족할 때만 줄입니다. 순정 WaveDrom으로 JSON을 열면 이 로컬 렌더링 패치가 없으므로 폭이 넓어질 수 있습니다. 동일한 모양을 옮길 때는 SVG/PNG를 사용하세요.
3. 읽기·쓰기 8개 에지 위치, ⅛ T 분주/위상, 잘린 클럭 붙여넣기, 기존 편집/미리보기 동작을 검증합니다.

## Cycle 배치 규칙

- 새 P/N 클럭 블록의 기본 길이는 1 T이며, 다른 블록은 선택한 격자 한 칸으로 시작합니다. 블록 타이밍 설정에서 시작과 길이를 ⅛ T 단위로 직접 바꿀 수 있습니다.
- 격자는 오른쪽·아래쪽 끝에 가까워지면 늘어납니다. 스크롤과 범위 선택만으로는 파형이나 내보내기 길이가 바뀌지 않습니다. 완전히 비우면 파형의 논리 길이는 4 cycle로 돌아갑니다.
- `− cycle`은 블록이나 화살표가 있는 구간을 자르지 않습니다.
- 블록을 삭제해도 다른 블록은 왼쪽으로 이동하지 않습니다.
- 기존 블록 위에 새 블록을 놓으면 겹친 cycle만 교체됩니다.
- 여러 cycle 블록이 겹치면 좌우의 겹치지 않은 구간은 원래 위치에 남습니다.
- 이동과 길이 조절에도 같은 교체 및 절단 규칙이 적용됩니다.
- 빈 cycle은 WaveDrom 출력에서 High-Z로 유지됩니다.

## 테스트

```powershell
npm ci
npm test
```

## 프로젝트 구조

```text
ScratchDrom/
├─ .github/workflows/windows-installer.yml
├─ dist/
│  ├─ vendor/
│  │  ├─ default.js
│  │  └─ wavedrom.min.js
│  ├─ index.html
│  ├─ styles.css
│  ├─ app.js
│  └─ timing.js
├─ electron/main.cjs
├─ scripts/ (WaveDrom 렌더러 패치와 복사)
├─ package.json
├─ package-lock.json
├─ test.mjs
└─ README.md
```

## 기술 구성

- HTML, CSS, JavaScript
- Electron
- electron-builder와 NSIS Windows 설치파일
- WaveDrom 3.5.0 기반 고정 폭 렌더러 로컬 포함
- 사용자 데이터는 앱 안에서만 처리

## 문제 해결

### Windows SmartScreen 경고

현재 설치파일은 코드 서명이 없습니다. 출처가 `HigherIdeal/ScratchDrom`인지 확인한 후 **추가 정보 → 실행**을 선택합니다.

### 설치파일이 생성되지 않음

Windows에서 Node.js 22 이상을 사용하고 `npm ci`가 성공했는지 확인한 뒤 다시 실행합니다.

```powershell
npm run dist:win
```

### 새 창이 열리지 않음

앱을 최신 버전으로 업데이트한 후 다시 실행합니다. 브라우저에서 소스를 직접 연 경우에는 팝업 허용이 필요할 수 있습니다.

### PHY Serializer 예제와 UNKNOWN

상단 **예제 불러오기 → PHY Serializer · 4:1**에서 병렬 워드와 4배 클럭의 직렬 비트 순서를 비교할 수 있습니다. 신호가 정의되지 않은 구간은 순정 WaveDrom의 사선 X 패턴으로 표시합니다. 정밀 시간축에서도 클럭 선과 화살표의 굵기는 순정 스킨을 유지하며, 배치 위치만 더 세분화됩니다.

## 서드파티 라이선스

번들에 포함된 [WaveDrom 3.5.0](https://github.com/wavedrom/wavedrom/tree/69615358735d6b444314e2c0696d5e47821a36af) 렌더러와 기본 테마는 MIT 라이선스를 따릅니다. [원문 및 저작권 고지](dist/vendor/WaveDrom-LICENSE.txt)는 소스와 새 Windows 빌드의 `dist/vendor`에 포함됩니다.
