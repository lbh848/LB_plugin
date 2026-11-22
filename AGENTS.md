# LB_plugin 작업 지침

이 저장소는 RisuAI LightBoard 삽화 상태 플러그인과 호환 모듈의 배포 저장소다.

## 파일과 버전

- Current user override: keep the module and plugin at v74 until the user requests a new version. Rebuild the v74 artifact after preserving its prior local copy under the active task's scratch directory. This overrides the version-increment rules below for the current correction cycle.

- 배포 파일은 루트의 `lightboard_illust_status.js` 하나다. 버전별 새 파일을 만들지 않는다.
- 온라인 업데이트 호환성을 위해 `//@name lightboard-illust-status-v42`를 변경하지 않는다.
- 새 배포마다 `//@version`을 증가시키되 선언을 첫 512바이트 안에 유지한다.
- 새 배포에서는 플러그인 표시 버전을 반드시 증가시킨다. 예: `//@display-name soya comfy manager plugin v1.0.1` → `//@display-name soya comfy manager plugin v1.0.2`.
- 대시보드 제목의 표시 버전도 플러그인 표시 버전과 동일하게 맞춘다. 예: `soya comfy manager v1.0.1` → `soya comfy manager v1.0.2`.
- 대시보드에 표시되는 배포 버전은 `//@version`과 동일하게 맞춘다. 예: `//@version 42.0.9`이면 대시보드에도 `v42.0.9`를 표시하며, `v42.0.8` 같은 이전 값이 남아 있으면 안 된다.
- 모듈 내용이 변경되면 `soya-vNN` 번호를 반드시 다음 정수로 증가시키고 새 배포 파일을 만든다. 예: `module/라이트보드  삽화 3.4.1-soya-v42.module.charx`를 변경한 배포본은 `module/라이트보드  삽화 3.4.1-soya-v43.module.charx`로 만든다.
- 변경된 모듈을 이전 버전 파일에 덮어쓰지 않는다. 파일명과 모듈 내부의 `soya-vNN` 버전 식별자도 같은 번호로 맞추고, 새 배포 파일을 `verify.ps1`의 검증 대상에 반영한다.
- `//@update-url`의 저장소·브랜치·파일 경로를 변경하지 않는다.
- 작업 후 반드시 `verify.ps1`을 실행한다.
- `module/`의 `.charx` 바이너리를 직접 편집하지 않는다. 모듈 변경은 원본 작업 저장소에서 hermes-risuai-skills로 추출·재조립한 뒤 증가된 `soya-vNN` 이름의 새 완성본을 추가한다.
- 백엔드 소스는 이 저장소에 두거나 `backend/`를 다시 만들지 않는다.
- 백엔드 확인 또는 수정이 필요하면 `E:\test3\comfyui_hooking_server`를 작업 대상으로 사용한다.

## 범위

- 플러그인은 설정, 신호 송수신, 서버 상태 표시만 담당한다.
- 채팅 메시지/인덱스, 이미지 파일/슬롯, 인레이 삽입을 플러그인에 구현하지 않는다.
- 생성·컨텍스트 필터·슬롯 삽입은 모듈 책임이다.
- 서버 수정이 필요하면 `E:\test3\comfyui_hooking_server`에서 수행한다. 서버 및 모듈은 사용자가 명시적으로 요청하지 않는 한 수정하지 않는다. 수정할 때는 플러그인 역할 경계를 침범하지 않는지 함께 검증한다.
- import 직후 또는 주소 저장 전 네트워크 요청을 추가하지 않는다.
- 생성 작업이 없을 때 상시 폴링을 추가하지 않는다.
- 대시보드 입력 포커스 중 렌더링으로 입력값을 덮지 않는다.

세부 배경과 회귀 항목은 `DEVELOPMENT.md`를 먼저 읽는다.
