# ScratchDrom

블록을 배치해 공식 WaveDrom SVG 타이밍 다이어그램을 만드는 Windows 데스크톱 앱입니다. 설치 후 Python, Node.js, 브라우저 서버 또는 인터넷 연결이 필요하지 않습니다.

## 주요 기능

- High, Low, P-Clock, N-Clock, Data 색상(기본/2–9), Unknown, High-Z, Gap, Rise, Fall 블록
- 1-cycle 고정 배치, 겹침 구간 교체, 끝 경계 자동 확장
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
release\ScratchDrom-Setup-1.0.5.exe
```

## GitHub Actions에서 설치파일 만들기

1. GitHub의 **Actions → Windows installer**를 엽니다.
2. **Run workflow**를 실행합니다.
3. 완료된 실행의 **Artifacts → ScratchDrom-Windows**를 다운로드합니다.

태그를 푸시하면 설치파일이 해당 GitHub Release에도 자동 첨부됩니다.

```powershell
git tag v1.0.3
git push origin v1.0.3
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

## Cycle 배치 규칙

- 새 블록은 항상 정확히 1 cycle을 차지합니다.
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
│  └─ app.js
├─ electron/main.cjs
├─ scripts/copy-vendor.mjs
├─ package.json
├─ package-lock.json
├─ test.mjs
└─ README.md
```

## 기술 구성

- HTML, CSS, JavaScript
- Electron
- electron-builder와 NSIS Windows 설치파일
- 공식 WaveDrom 3.5.0 로컬 포함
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
