# ScratchDrom

![ScratchDrom 티저: Visio 블록 편집을 지원하는 타이밍 편집기](docs/assets/scratchdrom-v3-teaser.webp)

타임라인에 블록을 끌어 놓아 WaveDrom 스타일 타이밍 다이어그램을 만드는 오프라인 편집기입니다.

## 실행

[최신 릴리스](https://github.com/HigherIdeal/ScratchDrom/releases/latest)에서 운영체제에 맞는 파일을 받으세요.

- **Windows x64**: 단일 EXE는 설치 없이 실행합니다. CLI를 쓰려면 Windows ZIP을 통째로 풀고 `ScratchDrom.exe`와 같은 폴더의 DLL·`resources`를 그대로 두세요. EXE는 미서명입니다.
- **RHEL 8 x86-64**: ZIP을 풀고 터미널에서 아래 명령을 실행합니다. 별도 ScratchDrom 설치, Node.js, npm, 인터넷 연결은 필요 없습니다. 데스크톱 앱은 그래픽 세션이 필요합니다.

```sh
unzip ScratchDrom-3.3.0-RHEL8-x64.zip
cd ScratchDrom-3.3.0-RHEL8-x64
./scratchdrom
```

최소 설치 서버에서는 OS 라이브러리가 없을 수 있습니다. `ldd app/scratchdrom | grep 'not found'`로 확인하세요. 화면 없이 CLI를 실행할 때는 `xorg-x11-server-Xvfb`와 `xorg-x11-xauth`가 필요합니다. 라이브러리나 가상 화면이 빠진 경우 시스템 관리자에게 RHEL 8 배포판 패키지 설치를 요청하세요. 기본 라이브러리는 `gtk3`, `nss`, `alsa-lib`, `mesa-libgbm`, `libxkbcommon`, `libXcomposite`, `libXdamage`, `libXrandr`, `cups-libs` 및 해당 패키지의 의존성입니다. 한글 라벨을 그릴 때는 시스템에 한글 글꼴이 필요합니다. 앱은 일반 사용자로 실행하며 Chromium의 사용자 네임스페이스 샌드박스를 사용합니다. 회사 정책에서 사용자 네임스페이스를 막아 둔 경우 샌드박스를 끄지 말고 관리자에게 실행 가능한 환경을 확인하세요.


## 빠른 시작

1. 타임라인 아래의 **+**에서 **신호**를 추가한 뒤, 왼쪽의 **클럭**, **신호**, **데이터 버스** 등의 아이콘을 그 행으로 끌어 놓으세요. 블록 자체는 드래그로 이동하고, 양끝을 끌면 길이가 달라집니다.
2. **신호 행 순서**는 이름 왼쪽 손잡이를 끌어 삽입선에 놓아 바꿉니다. 그룹 막대에 놓으면 그 그룹에 들어가고, 그룹 밖 신호 사이 또는 최상위 **+**에 놓으면 그룹에서 나옵니다. `Ctrl+Z`로 되돌릴 수 있습니다.
3. 블록을 더블클릭해 옵션을 엽니다. 클럭 배수나 분주비를 바꿔도 기준 1T 눈금은 그대로 유지됩니다. 데이터·화살표·텍스트의 글자만 바꾸려면 글자를 더블클릭하세요.
4. 빈 격자를 드래그하면 범위를 선택할 수 있습니다. `Ctrl+C`, `Ctrl+V`, `Delete`로 선택한 블록을 복사·붙여넣기·삭제합니다.

### 행 간격, 그룹, 주석
- 행 사이의 가로 손잡이를 눌러 **위쪽 행 아래의 간격만** 0–72pt 사이에서 조절합니다. 공통 간격은 미리보기의 **파형 표시**에서 따로 설정합니다.
- 맨 아래 **+**로 최상위 신호 또는 그룹을 추가합니다. 신호 왼쪽의 세로 막대가 그룹 범위를 표시합니다. 막대의 **+**로 그 그룹 안에 신호나 하위 그룹을 추가하고, 그룹 이름을 누르면 가로 입력란에서 편집할 수 있습니다.
- 그룹 막대를 다른 그룹 가운데로 끌어 놓으면 중첩되고, 가장자리에 놓으면 앞이나 뒤로 이동합니다. 신호 행 손잡이 또는 그룹 이름을 선택하고 `Ctrl+C`, `Ctrl+V`를 누르면 복제할 수 있습니다. 복제 범위 안의 화살표만 함께 복제됩니다.
- 화살표 모드에선 시작점과 끝점을 차례로 찍습니다. 첫 행 위, 행 사이, 마지막 행 아래도 사용할 수 있고 신호 행을 추가하지 않습니다. 간격에는 텍스트 주석도 놓을 수 있습니다.
- 텍스트는 **Enter**로 줄바꿈하고 인라인 편집은 **Ctrl+Enter**로 적용합니다. 객체를 우클릭하면 테두리나 선 색상을 바꿀 수 있습니다.

### 이름 눈금과 상세 파형
- 아래 **눈금·주석**에서 숫자, 이름 눈금, 숨기기를 선택하세요. 이름과 시간은 `T0 = 0`, `Ta = 1.5`처럼 입력합니다. 같은 메뉴에서 두 행을 덮는 Don't Care 띠, 신호 위 X 마커, 파형 밖에 놓을 수 있는 여러 줄 주석을 추가합니다.
- 데이터 버스 블록의 **데이터 Eye**는 육각형으로 그립니다. **하위 Eye 강조**를 켜면 블록 안에서 영역과 측정 라벨을 지정할 수 있습니다.
- 차동 클럭 블록마다 **클럭 토글**, **둘 다 High**, **둘 다 Low**, **Unknown 격자**를 선택합니다. 차동 신호 행을 우클릭하면 위아래 이름 순서를 바꿀 수 있습니다. 일반 신호 블록의 **전이 폭**은 해당 블록으로 진입하는 0↔1 천이에 적용합니다. 0은 기존 파형, 15는 기준 1T의 15%입니다.

## 테마

상단 **Light / Dark**로 편집기 테마를 전환합니다. 처음에는 Light이고, 마지막 선택은 다음 실행에도 유지됩니다. WaveDrom 미리보기와 내보내기 파일은 테마의 영향을 받지 않습니다.

## 저장과 내보내기

- **저장 / 열기**: 다시 편집할 수 있는 ScratchDrom 프로젝트 `.json`입니다.
- **미리보기**: 아래쪽에 표시됩니다. **새 창에서 보기**로 분리하고, `Ctrl`+휠로 확대·축소하거나 드래그로 이동할 수 있습니다.
- **내보내기**: PNG, SVG, 편집 가능한 Visio (.vsdx), WaveJSON을 지원합니다. 미리보기에서 우클릭해 **PNG 복사**, **SVG 복사**, **Visio 도형 복사**를 고를 수 있습니다. 마지막 선택은 상단 복사 버튼의 기본값이 됩니다. Visio 도형 복사는 Windows 앱에서 Microsoft Visio 데스크톱을 먼저 열어야 하며, 오프라인 HTML에서는 .vsdx 내보내기를 사용하세요.

### WaveDrom JSON 열기

**열기**에서 ScratchDrom 프로젝트 JSON과 WaveDrom JSON 또는 공식 사이트에서 복사한 JSON5 형식의 타이밍 코드를 열 수 있습니다. 코드를 수정할 필요 없이 `.json`이나 `.json5` 파일에 저장해 선택하세요. 일반 WaveDrom JSON은 신호를 편집 가능한 블록으로 변환합니다. 편집 후 **저장**하면 ScratchDrom 프로젝트 JSON이 됩니다. 옮길 수 없는 장식·표시 요소는 상태줄에 안내합니다.

### Visio에서 편집

**내보내기 → 편집 가능한 Visio (.vsdx)**로 저장한 뒤 Visio에서 파일을 먼저 연 다음, 도면 위 블록을 복사해 기존 도면에 붙여넣으세요. 탐색기에서 파일 자체를 끌어넣으면 도형 대신 문서 객체가 삽입됩니다. 데이터 버스의 닫힌 파형과 라벨은 하나의 Visio 도형입니다. 버스, 텍스트 상자, 화살표의 글자는 별도 텍스트 상자가 아니라 해당 도형의 텍스트로 수정합니다. 차동 클럭의 두 선은 같은 블록 그룹에 들어갑니다. 시간 눈금·신호 이름·화살표는 블록과 따로 선택할 수 있습니다. 파형을 다시 계산하는 분주비·위상 편집은 ScratchDrom 프로젝트에서 하세요.

## CLI / AI 에이전트

압축을 푼 폴더에서 실행하세요. GUI를 띄우지 않습니다. 아래 예시는 실제 PNG·SVG와 나중에 다시 편집할 프로젝트 JSON을 생성합니다.

```powershell
.\scratchdrom-cli.cmd --help
.\scratchdrom-cli.cmd schema
.\scratchdrom-cli.cmd apply --request agent-example.json --out demo.json
.\scratchdrom-cli.cmd inspect --project demo.json
.\scratchdrom-cli.cmd export --project demo.json --out demo.png
.\scratchdrom-cli.cmd export --project demo.json --out demo.svg
.\scratchdrom-cli.cmd export --project demo.json --out demo.vsdx
```

Linux:

```sh
./scratchdrom-cli --help
./scratchdrom-cli apply --request agent-example.json --out demo.json
./scratchdrom-cli export --project demo.json --out demo.png
./scratchdrom-cli export --project demo.json --out demo.svg
```

**AI 에이전트 스킬**: 릴리스의 Agent Skill ZIP 안에 있는 `scratchdrom/` 폴더를 VS Code/Copilot은 `.github/skills/`, Codex는 `.agents/skills/` 아래에 놓으세요. 에이전트가 실행되는 환경에 맞는 CLI 경로를 알려주고, 처음에는 “기준 CLK와 CLK÷2, READ 뒤 ⅛T에 바뀌는 DQ를 그려서 PNG와 편집용 JSON으로 저장해 줘”처럼 요청하면 됩니다. 스킬은 로컬 CLI를 호출하며 API 키나 별도 서버가 필요 없습니다. 설치 버전과 요청이 확실하면 `apply`와 포맷별 `export`만 실행합니다. 이미지가 나올 때마다 요청을 바꾸는 절차는 필요 없습니다.

에이전트 호스트는 `ScratchDrom.exe`(Windows) 또는 `./scratchdrom`(Linux)을 `["--cli", "export", "--project", "demo.json", "--out", "demo.png"]`처럼 인자 배열과 stdout/stderr 파이프로 실행하세요. 셸 명령 문자열로 조립할 필요는 없습니다. 정상 응답은 UTF-8 JSON 한 줄입니다.

```json
{"protocol":1,"version":"3.3.0","ok":true,"path":"C:\\work\\demo.png","format":"png","bytes":12345}
```

이미지나 Base64는 stdout으로 나오지 않습니다. 호스트는 모델에 경로만 돌려주거나, 필요하면 파일을 읽어서 첨부하세요. `inspect`는 편집용 프로젝트를 반환합니다. `apply`는 기존 프로젝트를 읽어 새 JSON을 쓰거나 프로젝트 없이 새로 만들며, `--dry-run`으로 먼저 확인할 수 있습니다. 모든 행은 공통 시간축을 쓰고, 겹침/범위 초과는 자동 수정하지 않습니다. `apply`는 기존 파일을 덮어쓰지 않고, `export`도 명시적으로 `--replace`를 주었을 때만 덮어씁니다. 실패 시 종료 코드는 1이며 JSON 오류가 반환됩니다. `schema`에서 명령, 옵션, 분주·지연 샘플을 읽을 수 있습니다.

## 소스에서 빌드

```sh
npm ci
node fluent/build.cjs
npx --no-install electron-builder --projectDir fluent/windows/app --win portable --x64 --publish never
```

단일 EXE는 `fluent/windows/out/`에 생성됩니다. 에이전트·CLI용 폴더가 필요하면 마지막 명령의 `--win portable`을 `--win dir`로 바꾸세요. 결과는 `fluent/windows/out/win-unpacked/`에 생깁니다. 셸용 래퍼와 예제가 필요하면 `fluent/windows/`의 `scratchdrom-cli.cmd`와 `agent-example.json`을 그 폴더에 복사하세요. 기존 2.0.x 소스와 릴리스는 이전 태그에서 확인할 수 있습니다.

Linux x64 ZIP은 Linux x86-64 빌드 호스트에서 `npm ci` 후 `sh fluent/linux/package.sh`로 생성합니다.

[WaveDrom 라이선스 및 저작권 고지](dist/vendor/WaveDrom-LICENSE.txt)

## FSDB의 필요한 구간만 ScratchDrom으로 가져오기 (3.5.0)

Windows PowerShell:

```powershell
Start-Process -Wait -NoNewWindow .\ScratchDrom-3.5.0-Windows-x64.exe -ArgumentList '--cli fsdb-import --fsdb capture.fsdb --start 0ns --clock 50ns --cycles 2 --signals system.clock,system.reset --out window.json --result result.json'
```

Linux x64:

```sh
./scratchdrom-cli fsdb-import --fsdb capture.fsdb --start 0ns --clock 50ns --cycles 2 --signals system.clock,system.reset --out window.json
```

- Windows 포터블의 `--result`는 CLI 응답을 새 파일에 저장합니다. 상대 경로는 포터블 EXE 폴더 기준이며, 다른 작업 폴더는 절대 경로 `--cwd`로 지정할 수 있습니다.
- `--clock`은 선택한 **가장 빠른 클럭의 전체 주기**, 즉 1T입니다. 자동 검출하지 않습니다. `--start`는 원본 덤프의 절대 시간이고 `--cycles`는 정수 T 개수입니다. 한 번에 1–512 T를 가져올 수 있습니다. 두 시간 옵션은 `ns`, `ps`, `ticks` 등을 받습니다.
- 예제는 `[0ns, 100ns)`입니다. 시작 직전 값이 이어지며 끝 경계 변화는 포함되지 않습니다. 분수 단위 전이 및 X/Z는 격자에 반올림하지 않습니다. 출력 JSON을 기존 편집기의 **열기**로 열 수 있습니다. 원본 tick은 가져오기 당시의 기록이며, 이후 블록 편집으로 갱신되지 않습니다.
- `fsdb-signals --fsdb capture.fsdb --filter system.`으로 경로를 찾을 수 있습니다. 덤프가 32개 행보다 크면 `--signals`로 최대 32개의 정확한 경로를 쉼표로 구분해 지정하세요. 신호 조회는 필터당 처음 200개까지 반환합니다.
- 변환은 로컬에서 네이티브 C 엔진으로 진행합니다. Verdi/Python은 필요하지 않습니다. 전체 임시 VCD를 먼저 생성하고 나서 지정 구간만 저장하므로 임시 디스크 여유가 필요합니다. 출력을 덮어쓰지 않으며 미지원 FSDB는 오류를 표시합니다. 헤드리스 RHEL 8에서는 기존 CLI처럼 Xvfb와 xauth가 필요합니다.

위상 지연을 준 클럭은 지연된 앞 구간을 빈 상태로 표시합니다. 직접 놓은 Unknown(X) 값은 그대로 남습니다. 순정 WaveDrom으로 내보낼 때에는 표현 가능한 형식으로 근사하며, ScratchDrom 렌더링과 SVG·PNG·Visio는 빈 구간을 유지합니다.
