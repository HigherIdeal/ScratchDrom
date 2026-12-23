# ScratchDrom 사용 가이드

ScratchDrom은 타이밍도를 블록으로 편집하고, 이미지나 Visio로 내보내는 도구입니다. [최신 릴리스](https://github.com/HigherIdeal/ScratchDrom/releases/latest)에서 운영체제에 맞는 파일을 받으세요.

## 설치와 실행

- **Windows x64 포터블:** `ScratchDrom-3.5.11-Windows-x64.exe`를 실행합니다. 압축 해제나 별도 변환기 설치는 필요 없습니다.
- **Windows x64 설치판:** `ScratchDrom-Setup-3.5.11-Windows-x64.exe`로 설치한 뒤 시작 메뉴에서 엽니다. 두 EXE 모두 미서명입니다. 사내 정책으로 차단되면 정책을 우회하지 말고 관리자에게 문의하세요.
- **Linux x64, RHEL 8 계열:** `ScratchDrom-3.5.11-RHEL8-x64.zip`을 풀고 그 폴더에서 `./scratchdrom`을 실행합니다. 헤드리스 CLI에서 이미지 렌더링을 하려면 Xvfb와 xauth가 필요합니다.

```sh
unzip ScratchDrom-3.5.11-RHEL8-x64.zip
cd ScratchDrom-3.5.11-RHEL8-x64
./scratchdrom
```

## 타이밍도 만들기

1. 왼쪽에서 신호나 그룹을 추가하고 Clock·Signal·Data Bus 블록을 필요한 위치에 놓습니다.
2. 블록을 더블클릭하면 속성을, 버스의 글자를 더블클릭하면 값을 편집할 수 있습니다. 글자는 **Ctrl+Enter**로 적용합니다. 위상 지연은 기준 주기 `T` 단위입니다. 예를 들어 1× 클럭의 90°는 `0.25 T`입니다.
3. 블록과 신호 행의 순서를 끌어서 조정하고, **저장**으로 편집용 JSON을 만듭니다. **열기**는 ScratchDrom JSON과 WaveDrom WaveJSON/JSON5를 지원합니다.
4. 하단 파형에서 내보내거나 **새 창에서 보기**를 선택합니다. 새 창은 편집 내용을 따라가며, Ctrl+휠로 확대하고 드래그로 이동할 수 있습니다.

## 화살표

화살표 도구를 선택하고, 시작과 끝을 차례로 클릭합니다. 더블클릭해 선 모양, 화살촉, 색, 가운데 라벨, 양 끝 이름을 수정합니다. 양 끝을 비워 두어도 됩니다. 자석 스냅에서는 살짝 기운 화살표가 수평으로 붙고, 측정선은 수평 또는 수직으로 맞춰집니다. 의도적으로 기울이려면 끝점을 찍을 때 **Alt**를 누르거나 **자유 배치**를 선택합니다. Visio 도형 복사와 VSDX는 자체 편집 가능한 화살촉을 사용합니다.

측정선 라벨은 기본적으로 흰 배경에 선 중앙에 놓입니다. 라벨 상자만 잡아 끌면 선과 떨어진 곳에도 둘 수 있습니다. 화살표를 클릭하면 양 끝에 손잡이가 나타납니다. 손잡이를 끌면 반대쪽 끝은 그대로 둔 채 길이·위치를 바꾸거나 다른 블록에 연결할 수 있습니다. 끝점을 끌 때 **Alt**를 누르면 연결점에 붙지 않습니다.


| 모양 | WaveDrom 예 | 특징 |
|---|---|---|
| S자 곡선 | `a~>b` | 가운데서 휘는 방향이 바뀝니다. |
| 끝 쪽 곡선 | `a-~>b` | 끝 쪽에서 높이가 바뀌는 모양입니다. |
| 시작 쪽 곡선 | `a~->b` | 시작 쪽에서 높이가 바뀌는 모양입니다. |
| 자유 곡선 | WaveJSON 내보내기에서 `~`로 근사 | 편집기에서 곡률 손잡이를 움직입니다. |

WaveDrom의 소문자 노드 이름은 표시되고, 대문자 노드 이름은 위치만 지정합니다. 선에 붙는 라벨과 양 끝 이름은 서로 독립적입니다. 원본 WaveJSON과 모든 레이아웃·제목·스타일이 일치한다는 의미는 아닙니다.

## FSDB의 필요한 구간만 가져오기

FSDB 파일은 명령으로 편집용 JSON으로 바꾼 뒤 **열기**로 불러옵니다. 변환 엔진은 배포 파일에 들어 있습니다. Verdi, Python, 별도 Converter Source ZIP은 실행에 필요하지 않습니다.

Linux:

```sh
./scratchdrom-cli fsdb-signals --fsdb capture.fsdb --filter top.
./scratchdrom-cli fsdb-import --fsdb capture.fsdb --start 200ns --clock 2ns --cycles 16 --signals top.ck,top.dq --out window.json
```

Windows 포터블 PowerShell, EXE와 FSDB를 같은 폴더에 둔 경우:

```powershell
Start-Process -Wait -NoNewWindow .\ScratchDrom-3.5.11-Windows-x64.exe -ArgumentList '--cli fsdb-import --fsdb capture.fsdb --start 200ns --clock 2ns --cycles 16 --signals top.ck,top.dq --out window.json --result result.json'
```

- `--start`는 원본 덤프의 절대 시작 시각입니다.
- `--clock`은 가장 빠른 기준 클럭의 **전체 주기 1T**입니다. 자동 검출하지 않습니다. 물리 시간이나 `ticks`로 입력합니다.
- `--cycles`는 1–512 T입니다. 이 예는 `[200ns, 232ns)`를 가져옵니다.
- `--signals`는 최대 32개 경로를 쉼표로 구분합니다. 정확한 이름은 `fsdb-signals`로 찾으세요. 공백이 든 경로를 쓸 때는 인수를 따옴표로 묶으세요.
- 창의 시작 직전 값과 X/Z 상태를 보존합니다. 미지원 FSDB는 오류를 알리며, 변환 과정에서 전체 임시 VCD를 쓰므로 디스크 여유가 필요합니다.
- Windows 포터블의 상대 경로는 EXE 폴더 기준입니다. 다른 폴더는 `--cwd`의 절대 경로로 지정합니다. `--result`는 명령 상태를 새 파일로 남깁니다.

## 내보내기와 자동화

GUI 내보내기는 PNG, SVG, Visio VSDX 및 WaveJSON을 지원합니다. Visio에서는 도형의 크기를 변경하면 내부 파형, 그룹 내 도형 및 텍스트 위치도 함께 조정됩니다. 글자 크기는 Visio의 일반 텍스트 편집으로 별도로 변경할 수 있습니다. 편집을 계속하려면 프로젝트 JSON도 따로 저장하세요.

```sh
./scratchdrom-cli --help
./scratchdrom-cli schema
./scratchdrom-cli inspect --project window.json
./scratchdrom-cli export --project window.json --out window.svg
```

Agent용 명령 구조와 입력 예제는 [Agent Skill](../skills/scratchdrom/SKILL.md), CLI 명령 및 출력 포맷은 `schema`를 참고하세요.

### 파형 글꼴과 상단 시간 눈금

미리보기와 내보낸 그림에서 파형 글자는 기본적으로 검은색 Times New Roman으로 표시됩니다. 글꼴이 없는 환경에서는 시스템의 세리프 글꼴로 표시합니다. **파형 표시 → 상단 시간 눈금**에서 숫자, 이름 눈금, 숨기기를 선택합니다. 숫자만 숨겨도 시간 격자와 파형 위치는 그대로 유지되며, 선택은 프로젝트에 저장됩니다.


### 특수 신호: 생략 구간

왼쪽 **특수 신호 → 종류: 생략 구간**에서 **적용 범위 → 모든 행에 적용**을 선택한 뒤 파형 위에 블록을 놓습니다. 블록 중앙 시간에 기존 WaveDrom 생략 기호가 각 행에 따로 나타납니다. 행 사이에는 선을 그리지 않습니다. **이 행만**을 고르면 배치한 행에만 표시합니다. 표시 아래의 토글, 위상, 경사, 시간축은 바뀌지 않습니다. 기존 WaveDrom에서 불러온 `|` 블록은 변환하기 전까지 원래 방식으로 렌더링됩니다.

CLI 예: `{"op":"block.put","id":"break","row":"ck","kind":"special","value":"|","start":2,"end":3,"gapScope":"all"}`은 2.5T에 표시합니다. `gapScope`는 `row` 또는 `all`이고, 생략하면 기존 블록 방식입니다. 새 방식은 순정 WaveDrom의 데이터 구간을 바꾸지 않고 ScratchDrom 확장 데이터에 저장됩니다.
