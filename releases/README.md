# ScratchDrom 릴리스

ScratchDrom은 클럭, 신호, 데이터 버스를 편집하고 WaveDrom 스타일의 타이밍도를 내보내는 오프라인 도구입니다.

**[최신 버전 다운로드](https://github.com/HigherIdeal/ScratchDrom/releases/latest)**

## 다운로드 선택

| 목적 | 파일 | 시작 방법 |
| --- | --- | --- |
| Windows 앱만 사용 | `Windows-x64.exe` | 단일 포터블 EXE를 바로 실행합니다. |
| Windows CLI·에이전트 | `Windows-x64.zip` | 전체를 풀고 `ScratchDrom.exe`를 실행합니다. CLI는 같은 폴더의 `scratchdrom-cli.cmd --help`로 시작합니다. |
| VS Code 에이전트 | `Agent-Skill-*.vsix` | `Extensions: Install from VSIX...`로 설치한 뒤 `/scratchdrom`을 선택합니다. Windows 앱은 별도로 필요합니다. |
| 브라우저 편집 | `Offline.html` | 브라우저에서 바로 엽니다. CLI는 포함하지 않습니다. |

## 사용법

- **GUI:** 왼쪽 도구를 타임라인에 끌어 놓고, 블록을 더블클릭해 옵션을 바꿉니다. 아래 미리보기에서 확인한 뒤 PNG/SVG/Visio로 내보냅니다.
- **CLI:** `apply`로 편집 가능한 프로젝트를 만든 뒤 `export`로 이미지를 저장합니다. 성공 시 이미지 내용 대신 절대경로를 포함한 JSON을 반환합니다.
- **VS Code:** 스킬 설치 후 에이전트에 `ScratchDrom.exe`의 전체 경로를 알려주세요. 예: “×8 클럭과 ⅛T 지연 DQ를 그리고 PNG 경로를 알려줘.”

**3.1.1:** [그룹과 간격을 독립적으로 편집하는 왼쪽 UI](v3.1.1.md)로 교체했습니다.

**3.1.0:** [화살표 배치, 행별 간격과 그룹, 여러 줄 편집](v3.1.0.md)을 추가했습니다.

**3.0.6:** Visio의 생략구간 경계 연결, 빈 버스 라벨, 둥근 텍스트 상자를 개선했습니다. 혼합 파형을 Windows 테스트에 추가했습니다.

**3.0.5:** Visio에서 서로 떨어진 Unknown 구간을 각각 선택할 수 있습니다. 예제 차동 클럭은 한 주기 1T입니다.

**3.0.4:** Visio 버스 블록은 각 행의 시작·끝을 기준으로 `<==>` 모양의 독립 도형으로 내보냅니다.

**3.0.3:** 미리보기 우클릭에서 PNG / SVG / Visio 도형 복사 형식을 선택합니다.

**3.0.2:** Visio에서 한 버스 블록을 하나의 파형 도형과 편집 가능한 라벨로 내보냅니다.

**3.0.1:** Microsoft Visio가 내보낸 .vsdx를 열지 못하던 문서 구성 오류를 수정했습니다.

**3.0.0:** [편집 가능한 Visio 내보내기](v3.0.0.md)를 추가했습니다.

**2.3.1:** 차동쌍을 포함한 완만한 클럭의 기본 전이 폭을 기준 1T의 15%로 통일했습니다.

**2.3.0:** GUI와 같은 렌더러를 쓰는 CLI 및 VS Code 스킬을 추가했습니다. 블록·화살표 우클릭 서식과 기존 파형 패치를 포함합니다.

[전체 사용법과 CLI 예시](../README.md#cli--ai-에이전트) · [이전 릴리스](https://github.com/HigherIdeal/ScratchDrom/releases)
