# 개발 규칙과 주의점

### v86 대시보드 만료 주소 폴링 일시 중지 및 입력 보호

만료된 랜덤 터널 주소가 저장된 채 대시보드를 열면 `poll()`이 2초(`discoveryPollMs`)마다 무한 재시도하고, 병렬로 실행된 `loadBotSelection()`·`inspectActiveModuleVersion()`·`checkImageEndpoint()`가 `renderDashboard(true)`로 입력칸 포커스를 빼앗았으며, 입력칸을 비우면 `endpointDraft || baseEndpoint`가 이전 주소를 복원했습니다. `lightboard_illust_status.js` v86은 다음 불변 조건을 유지합니다.

1. **오프라인·편집 중 폴링 및 중계 재시도 중지**: `dashboardOpen && (dashboardPollPaused || isEndpointInputActive())`이면 `shouldContinuePolling()`은 `false`를 반환합니다. 대시보드에서 `poll()` 실패 시(`!watchSawActive` 또는 일시 실패 유예 횟수 초과) `dashboardPollPaused = true`로 전환하며, `공방 LLM 중계` 루프도 미연결·유휴 상태에서는 `waitLlmRelayUntilWake()`로 타이머 없이 대기합니다. 백그라운드 감시(`!dashboardOpen`)의 기존 동작과 `MAX_CONSECUTIVE_BACKGROUND_FAILURES` 규칙은 그대로 유지합니다.
2. **주소 입력값·포커스 보존**: `endpointEditing` 중에는 `endpointDraft`가 빈 문자열이어도 `baseEndpoint`로 되돌리지 않습니다. 대시보드 자동 조회(`openDashboard`·`저장 및 연결 확인`·`새로고침`)는 `forceRender: false` / `renderDashboard()`로 호출해 `#lb-v42-endpoint` 입력 중 `document.body.innerHTML`을 강제로 교체하지 않습니다. 수동 확인 버튼(`모듈 버전 다시 확인`, `최근 전송 주소 확인`)은 기존처럼 `forceRender: true`를 사용합니다.
3. **주소 세대 격리(`endpointGeneration` · `activePollId`)**: `fetchJson()`·`getCompatibleHealth()`·`poll()`·`loadBotSelection()`은 호출 시점의 `targetEndpoint`와 `endpointGeneration`을 캡처해, 만료 주소 요청이 지연 실패하더라도 새 주소로 저장된 상태나 오류 로그를 덮어쓰지 않습니다.
4. **온라인 확인 후 후속 동기화**: `openDashboard()`는 `poll()`이 `state.online`으로 성공한 뒤에만 `persistEndpointForCurrentCharacter()`·`syncSimpleRoster()`·`loadBotSelection()`을 수행해, 만료 주소 진입 시 불필요한 `/bots` 요청과 `dbWrite` 권한 팝업이 새 주소 입력을 막지 않게 합니다.

### v85 / soya-v80 컷 마커 파싱 보강 (사고 블록·미닫힘 오프너·변형 괄호)

LLM이 `<Thoughts>` 등 사고 블록의 개요에 `` `«soya_cut»` ``처럼 닫히지 않은 여는 토큰을 언급하면, `soya-v79`의 단순 `findSimpleCutSpan`이 사고 블록 내부의 `«soya_cut»`부터 본문 첫 실제 컷의 `«/soya_cut»`까지를 하나의 구간으로 묶어 `editDisplay`·`stripContext`·`editRequest`·`filterDisplayContextMapped`에서 `</Thoughts>`와 응답 헤더·초반 문단을 삭제하고 잔여 `-->`를 남겼으며, `extractSimpleCutsForOutput`에서는 `insideThinking(blockStart)` 분기로 첫 컷 전체가 누락되어 실시간 `simple-cut`과 `cut0_signature`가 어긋났습니다.

`soya-v80`(`node module/build_v80_soya_cut_resilience.cjs <fresh-source-folder>`)과 플러그인 `v85`는 다음을 공통 규칙으로 적용합니다.

1. **정확한 사고 블록 범위 탐색(`findThinkingRanges` / `SIMPLE_THINK_BLOCK_RE`)**: `thoughts`, `thought`, `think`, `thinking`, `reasoning`, `scratchpad`를 여는 태그와 같은 이름의 닫는 태그 쌍으로만 매칭하고, `findSimpleCutSpan`·`stripSimpleCutMarkers`·`filterDisplayContextMapped`·`extractSimpleCutsForOutput`가 사고 블록 내부 오프너와 경계를 넘는 구간을 건너뜁니다.
2. **인라인 언급·중첩 오프너·주석 경계 차단**: `` `«soya_cut»` `` 인라인 백틱 언급을 무시하고, `«/soya_cut»`보다 다음 `«soya_cut»`이 먼저 나오거나 HTML 주석이 `-->`로 먼저 닫히면 본문을 가로질러 매칭하지 않습니다. `<!-- «soya_cut» ... -->`처럼 닫는 태그만 빠진 주석 컷과 빈 줄/다음 컷으로 명확히 끝난 미닫힘 베어 컷은 필드가 확인될 때만 복구하고, 스트리밍 미완성 꼬리 숨김도 실제 컷 형태가 이어질 때만 작동합니다.
3. **`SOYA 컷 보정 1~5` 및 실시간 스캐너 동기화**: `<< >>`, `《 》`, `〈 〉`, `⟨ ⟩`, `⟪ ⟫`, `&laquo;`/`&raquo;`를 정규화하고, 필드 보정 후방탐색이 `«soya_cut»`·`-->`·닫는 사고 태그를 넘지 못하게 막으며 값 내부 `[C]` 등 대괄호를 보존합니다. Lua 패턴에는 멀티바이트 UTF-8 문자를 `[...]` 클래스에 넣지 않습니다. 플러그인 `v85`의 `extractClosedSimpleCuts`도 동일한 변형 정규화와 스캐너 규칙을 사용합니다.

### v84 / soya-v79 Yumi Translator 실시간 호환

`Yumi Translator v1.7.0`은 `Yumi Provider Manager`의 `postHook`으로 메인 LLM 출력을 가로채 번역한 뒤 RisuAI로 전달합니다. 비분할 일괄 번역(`splitOutputTranslation: false`)에서는 번역 완료 전까지 RisuAI에 텍스트가 전달되지 않으며, `Provider Manager`의 `//@allowed-ipc`는 PocketRisu에서 정확한 문자열 일치(`.includes`)로 검사하므로 외부 플러그인이 PM 스트림을 직접 구독할 수 없습니다. 따라서 `Yumi Translator` 환경에서 실시간 삽화 생성(스트리밍 중 선행 요청)을 사용하려면 `Yumi Translator`의 **분할 출력 번역(`splitOutputTranslation: true`)**과 기본 **HTML 주석 보호(`builtins.htmlComment: true`)**가 켜져 있어야 합니다.

`soya-v79`(`node module/build_v79_yumi_compat.cjs <fresh-source-folder>`)와 플러그인 `v84`는 다음 4가지 충돌 지점을 호환 토글(모듈 `lb-xnai.compat.yumiTranslator` 또는 플러그인 `설정` 탭 `yumiTranslatorCompat`, 기본값 꺼짐)로 해결합니다.

1. **`editRequest` → `beforeRequest` 가이드 삭제 방지**: PocketRisu는 Lua `editRequest`를 플러그인 `beforeRequest` 치환기보다 먼저 실행합니다. `Yumi Translator`의 기본 `preserveUserExternalData: false`는 `<!-- yumi-tr:v1:...:end -->` 뒤에 덧붙은 텍스트를 버리므로, 호환 모드 또는 `yumi-tr:` 마커 감지 시 가이드를 별도 후행 `{ role = 'system' }` 메시지로 삽입합니다.
2. **HTML 주석 래핑 컷 마커 보호**: 호환 모드에서는 `<!-- «soya_cut»\n...\n«/soya_cut» -->` 출력을 지시해 `Yumi Translator` 기본 `htmlComment` 보호 규칙이 컷 마커와 정규 캐릭터명·`moment`를 원문 그대로 통과시키도록 합니다.
3. **스트림 감시 및 메타데이터 처리**: 플러그인 `v84`의 `startSimpleStrongStreamWatcher`는 `<!-- yumi-tr:v1:... -->`로 감싸진 사용자 입력과 시작 메타데이터 전용 헤더를 구분하고, `extractClosedSimpleCuts`·Lua `findSimpleCutSpan`·`stripSimpleCutMarkers`·`stripContext`는 HTML 주석 래핑 컷과 `yumi-tr` 주석을 안전하게 처리합니다.
4. **`syncBaseline` 일치 유지**: `yumi-tr:v1:` 메시지에서는 `extractSimpleCutsForOutput`이 원본 컷 주석을 `[Slot k]` 직전에 유지해 `<lb-xnai>` 삽입 후에도 `Yumi Translator`의 `Ot`/`Bt` 기준선 비교가 일치(불필요한 `autoModelSync` 방지)하도록 하며, `editDisplay`·`editRequest`·`stripContext`·`filterDisplayContextMapped`가 표시·컨텍스트·편집기에서 이를 숨깁니다.

### soya-v78 본문 삽화·에셋 라이브 레이어 엑박 제거

Chromium(Blink)에서는 크기가 지정된 `<img class="lb-xnai-server-live">`가 서버 주소 만료·오프라인·로컬 네트워크 접근(LNA) 차단 등으로 로드에 실패하면 `font-size: 0` / `text-indent: -100000px` / `overflow: hidden`으로 `alt` 텍스트만 숨겨질 뿐 좌상단 16×16 깨진 이미지 아이콘(엑박)과 외곽선이 아래 Risu fallback 위에 그대로 그려집니다.

`soya-v78`은 `soya-v77`(6개 `SOYA 컷 보정` 정규식 포함)에서 `node module/build_v78_live_bg_layer.cjs <fresh-source-folder>`로 빌드하며, `editDisplay`의 `serverLiveBgDisplayInlay`로 KEYVISUAL(`.lb-xnai-server-live-kv-bg`)뿐 아니라 일반 삽화·에셋(`.lb-xnai-server-live-bg`)의 라이브 `<img>`도 `<span ... style="background-image:url(&#34;...&#34;)">` 레이어로 표시 시점 변환합니다. 저장 채팅 마크업은 수정하지 않으므로 기존 채팅에도 즉시 적용됩니다.

`backgroundHTML.md`와 `INLINE_DISPLAY_STYLE` 양쪽에 `.lb-xnai-server-live.lb-xnai-server-live-bg` 규칙(`position: absolute`, `inset: 0`, `width: 100%`, `height: 100%`, `font-size: inherit`로 `em` 단위 `border-radius` 유지, 본문 `background-size: cover`, `:popover-open` 확대보기 `background-size: contain` + `border-radius: .5em`)을 함께 배치해 배경 CSS 지연 시에도 동일하게 동작합니다. Risu `parser.svelte.ts`의 `hideAllImages` 훅은 인라인 `style`의 `background-image:url(...)`을 제거하므로 이미지 숨기기 설정도 유지됩니다.

### v74 plugin dashboard, image endpoint comparison & module hint

The user has frozen the current release at v74 until they request another version. Keep the module filename, module metadata, and plugin version at v74 during subsequent corrections; retain the previous local v74 artifact as a backup under the active task's scratch directory before rebuilding.

Plugin v74 adds a post-send `RISU 이미지 생성 주소 비교` section plus a reorganized 3-tab responsive dashboard (`메인`: `서버 연결` and `RISU 이미지 생성 주소 비교`, `히스토리`: `삽화 세션`, `설정`: `플로팅 진행창 및 감시`) with a sticky header, ARIA tab keyboard navigation, and accessible slide switches.

Module `soya-v74` is built from `soya-v73` via `node module/build_v74_plugin_check_hint.cjs <fresh-source-folder>` and updates `IMAGE_REQUEST_ERROR` so users who pass the module health gate but fail on Risu's image request are directed to `soya comfy 플러그인 → RISU 이미지 생성 주소 비교 → 최근 전송 주소 확인` alongside the exact Risu settings path (`설정 → 기타 봇 → 이미지 생성 → ComfyUI → ComfyUI 요청 URL`). All v73 assets, CSS, regexes, lorebook, and Lua generation/editor paths are preserved.

Because RisuAI's `allowedDbKeys` does not expose `sdProvider` or `comfyUiUrl`, the plugin inspects `Risuai.getFetchLogs()` only when explicitly requested by the user (and on subsequent refreshes within the same session once permission is granted). On the first check per session, the plugin temporarily calls `hideContainer()` around `getFetchLogs()` and restores `showContainer('fullscreen')` in `finally` so Risu's `AlertComp` (`z-index: 50`) permission prompt is never hidden behind the fullscreen iframe (`z-index: 1000`). Status polls pass `logFetch: false` to `nativeFetch` so polling does not crowd out recent image-generation failures from Risu's 20-entry `fetchLog` buffer. Request bodies are matched only against fixed illustration protocol tokens inside image-prompt fields; chat message contents are never read, stored, or displayed.

### v73 versioning and DRAW POINT

The user has frozen the current release at v73 until they request another version. Keep the module filename, module metadata and plugin version at v73 during these corrections; retain the previous local v73 artifact as a backup under the active task's scratch directory before rebuilding.

Use one release number for the current artifacts: `v73` in display names and `73` in the plugin update header. The existing Risu updater compares dot-separated numeric components and accepts integer versions. Keep the plugin's update identity and persistent storage keys unchanged. Do not require a particular companion version or compare module and plugin release numbers at runtime. The verifier discovers the current module file independently and reads the plugin version from its header.

The module owns the DRAW POINT editor, its draft, filtered text, position mapping, and chat writes. The plugin only recognizes the submit action as a status signal. Closing the editor discards the draft; submission checks that the original response is unchanged before saving markers and entering the existing regeneration path. Keep filtered text and displayed-text positions linked with the existing mapping and restore functions, including hidden XML, LBDATA and existing images. Multiple explicit points join automatic candidates, with explicit points retained first within the existing 64-candidate transport limit. The server identifies marked C anchors separately from prose and supplies them to CHARACTER-RESOLVE as optional candidates.

When checking a new action signal in the running app, inspect the installed companion as well as the local file. The user's installed v1.0.39 companion did not include draw-generate even though the local v73 source did. Update the existing plugin entry under its stable identity; do not introduce a runtime version requirement. The floating window also requires a working configured HTTPS endpoint. Verify connection state separately from image generation, since generation and status requests can use different configured routes. A floating preview verifies its display only, not active-generation discovery.

The editor displays plain text and insertion buttons only at sentence/paragraph boundaries. Reuse the existing boundary scanner on marker-free text and map offsets back to the draft. Validate placement with that same function; do not accept arbitrary word offsets. Manual sentence scanning recognizes closing Markdown emphasis, while automatic candidate selection keeps its existing behavior.

Editor actions rely on Risu's existing message refresh after onButtonClick returns. Do not call reloadChat or reloadDisplay for opening, marker changes or closing: explicit refreshes duplicate display passes, and reloadDisplay additionally invalidates every visible message. Submission is different: after saving the draft and clearing editor state, call reloadChat once before regenerateBatch. Generation awaits network work, so waiting for onButtonClick to return leaves the old modal visible until generation finishes. Read the small active-editor index before decoding its full draft in the display hook. In deployed PocketRisu v1.15.2, removing these redundant refreshes reduced a measured open from about 3.8 seconds to 2.7 seconds. Profiling then identified the dominant remaining cost in LightBoard Backend 5.0.1's editDisplay hook, before the SOYA display hook. With the focused backend lookup correction below, the same response opened in 620 ms; adding and removing a marker took 535 ms and 560 ms. These are individual interactive measurements in the user's long chat, not general performance guarantees. Existing saved markers remained intact; verification drafts were discarded without image generation.

Lua editDisplay hooks run before character display regex and CBS processing. Encode every editor prose code point as an HTML numeric entity, including newlines, so response headers and UI tokens cannot be interpreted again. Hiding only HTML brackets is insufficient. Keep OUTPUT wrappers in stored text but omit them from the editor through the same source-position map. Apply the user's existing context filters before this display encoding.

Manually verified the corrected v73 editor in deployed PocketRisu v1.15.2 through interactive Playwright CLI, with OUTPUT-only mode and the user's existing comment/image/Consol removal patterns. The original LINE UI replacement was reproduced before updating. After updating, the narrative and insertion controls remained intact; two markers could be added, individually removed and cleared, and closing discarded the draft. At 390×844 the dialog had no horizontal overflow and its action footer stayed in view. This check did not submit image generation.

Build with `node module/build_v73_sentence_points.cjs <fresh-source-folder>` using a source folder under the active application's `src/.work/`. The builder extracts v72 through the existing Toolkit and refuses to overwrite artifacts. Existing v69/v70/v71 regression fixtures are historical fixtures, not runtime version dependencies. Do not claim those fixtures validate the new editor's full Risu interaction.

The upstream LightBoard Backend 5.0.1 menu display reads all chat messages through getFullChat, then uses only meta.index + 1. In the user's long chat this dominates every marker click. `node module/backend/build_v73_display.cjs <fresh-source-folder>` builds the focused v73 compatibility artifact with that lookup replaced by getChat(triggerId, meta.index). Preserve the upstream reference, backend identity, generation code, and interaction code. The backend artifact lives under module/backend so the existing main-module verifier continues to discover the SOYA illustration module independently. Apply this to the existing backend entry in Risu; do not add another active backend.

### soya-v71 삽화 종류 선택

설정 그룹의 `종류`는 `작동 모드` 바로 위에 있습니다. `toggle_lb-xnai.workshop`의 `0`(기본)은 `삽화`, `1`은 `감정 삽화`입니다. 공통 Lua `buildPayload`가 모든 CONTEXT 요청에 `workshop=illustration|emotion`을 담으므로 자동 생성과 버튼 전체 재생성은 같은 선택을 사용합니다. 끄기·자동·수동의 기존 값과 동작은 유지합니다.

서버는 명시된 공방으로 런타임 스냅샷을 만들고 세션 metadata에 `workshop`을 보존합니다. 저장 RAW·개별 재생성·에셋 리롤은 해당 세션의 공방을 사용합니다. 종류 필드가 없는 이전 모듈과 세션은 기존 서버 선택 방식을 유지합니다. 이 연결에는 업데이트된 서버와 v71 모듈이 모두 필요합니다. 플러그인에는 채팅·슬롯 처리나 네트워크 요청을 추가하지 않습니다.

`node module/build_v71_workshop.cjs --build`는 v70을 Toolkit으로 추출해 새 파일로 조립하고, `--check`는 배포본 Lua 문법·종류 설정 순서·요청 필드와 기존 에셋·CSS 보존을 확인합니다.

### soya-v70 연결 오류 구분

기존 연결 게이트와 생성 경로에서 오류가 발생한 단계를 구분합니다. 모듈 health 실패는 모듈 서버 주소와 대시보드를 안내하고 WebUI URL을 미확인으로 남깁니다. health 통과 후 실제 generateImage 호출의 실패는 Risu WebUI 설정 위치와 서버 생성·Risu 저장 원인을 안내합니다. manifest·컨텍스트·대상 변경·적용 오류는 기존 단계로 유지합니다. 새 요청·상시 폴링·이미지 진단 생성·설정 변경은 추가하지 않습니다. 현재 배포된 PocketRisu 번들의 API 허용 목록에 sdProvider와 webUiUrl이 없으므로 둘 다 오류라고 추정하지 않습니다.

`node module/build_v69_image_recovery.cjs --check-v70` 및 `--build-v70`은 기존 v69 패치를 재사용합니다. 개발 작업에서 기존 데이터 백업 후 빌드하며 이전 배포 파일은 덮어쓰지 않습니다. `node module/test_v69_image_recovery.cjs --v70 --raw-only`와 `verify.ps1`은 Wasmoon의 실제 onButtonClick 진입점으로 연결 실패·미확인 WebUI·잘못된 이미지 결과·예외·manifest 실패·정상 실행 및 기존 RAW 보존을 검사합니다. 요청과 이미지 운반은 모의 처리하며 실제 사용자 Risu 설정을 바꾸거나 GPU 생성을 수행한 검증은 아닙니다.

## 역할 경계

플러그인의 역할은 다음으로 제한합니다.

- 서버 주소 저장 및 연결 확인
- 백엔드가 최소 범위로 제공한 봇 이름과 현재 활성 봇을 조회·변경
- Risu generation 출력을 바꾸지 않고 그대로 반환하면서 상태 조회를 활성화
- 서버의 세션 진행 상태를 읽어 대시보드와 플로팅 창에 표시
- 모듈의 고유 버튼 동작 코드를 감지하되 payload의 인덱스·슬롯 값은 해석하지 않음

플러그인이 해서는 안 되는 일은 다음과 같습니다.

- 채팅 메시지나 채팅 인덱스 읽기·추정·저장
- 이미지 파일 또는 이미지 슬롯 직접 조회·수신·삽입
- Risu 메시지에 결과를 직접 추가
- 서버 대신 후보 슬롯을 전수 검색
- Risu 내장 LLM을 호출하는 재생성 경로 구현

이미지별 `편하게 수정`은 정적 이미지에서만 노출합니다. 모듈이 입력창·세션·슬롯 교체를 맡고, 백엔드가 기존 LLM 편집과 수정 재생성을 맡습니다. 애니메이션 슬롯은 모듈 UI와 동작 핸들러 및 백엔드에서 모두 거절하며, 플러그인은 노출된 정적 이미지 편집 버튼을 상태 감시 신호로만 취급합니다.

이미지 생성, 컨텍스트 필터 적용, 슬롯 삽입, 인레이 처리는 정상 작동하는 모듈이 담당합니다. 플러그인과 모듈이 각자 채팅 인덱스를 계산하면 메시지 삭제·재전송 뒤 서로 다른 대상을 바라보게 됩니다.

### onOutput 트랜지언션 격리

Risu의 onOutput 모듈 코드는 커밋 전 트랜지언션 클론에서 실행됩니다. 실행 중 모듈의 `addChat`·`setChatVar`는 live DB에서 보이지 않고, live DB에 플러그인이 쓴 값도 모듈의 `getChatVar`에서 보이지 않았습니다. 따라서 다음 설계를 다시 도입하지 마십시오.

- 임시 채팅 메시지를 플러그인이 찾아 세션을 연결하는 방식
- scriptstate를 플러그인과 모듈 사이의 실시간 relay로 쓰는 방식
- 플러그인이 live 채팅 인덱스를 찾은 뒤 onOutput 모듈에 전달하는 방식

v42는 외부 서버와 모듈의 `generateImage(..., 'inlay')` 경로를 사용해 이 격리를 피합니다. 플러그인은 그 과정에 개입하지 않고 상태만 관찰합니다.

## 온라인 업데이트 불변 조건

- 배포 파일 경로는 `main/lightboard_illust_status.js`로 고정합니다.
- `//@name lightboard-illust-status-v42`는 업데이트 식별자이므로 절대 바꾸지 않습니다.
- 표시용 `//@display-name`은 변경해도 되지만 특별한 이유가 없으면 유지합니다.
- `//@version`은 매 배포마다 증가시킵니다. `42.0.5` 다음은 예를 들어 `42.0.6`입니다.
- `//@version` 선언은 파일 첫 512바이트 안에 있어야 합니다.
- `//@update-url`은 HTTPS GitHub raw URL이어야 하며 파일명·브랜치·저장소를 임의로 바꾸지 않습니다.
- 배포 전에 `YOUR_GITHUB_ID`가 남아 있지 않아야 합니다.
- 원격 호스트는 CORS와 HTTP Range 요청을 허용해야 합니다. GitHub raw 주소를 사용합니다.

RisuAI는 업데이트 확인 시 원격 파일의 앞부분을 Range 요청하고 `//@version`을 비교합니다. 원격 버전이 더 높을 때만 녹색 업데이트 `+`를 표시하며, 설치할 때 기존 플러그인의 `//@name`과 원격 파일의 이름이 같은지 검사합니다.

업데이트 import는 플러그인 데이터 객체를 새로 만들기 때문에 `//@arg`에서 사용자가 조절한 값이 초기화될 수 있습니다. 핵심 영속 설정을 헤더 인자에만 두지 마십시오. 현재 서버 주소처럼 플러그인 저장소와 캐릭터 변수에 별도로 저장하는 방식을 유지합니다.

## 과거에 반복된 문제와 방지책

### 42.0.46 중지 후 재시작 감시

이전 작업의 종료 확인 중 새 생성 신호를 받으면 `watchSawActive`와 `inactiveConfirmationPolls`를 초기화하고 `pollNow()`를 호출합니다. 이전 작업의 종료 상태가 잠시 남아 있어도 새 작업에는 온전한 탐색 대기 시간이 필요합니다. 이전 감시가 진행 중이라는 이유로 즉시 조회를 생략하거나, 이전 종료 확인 횟수로 새 `armedUntil`을 지우면 서버에 새 작업이 나타나기 전에 폴링이 중단되어 진행창이 뜨지 않습니다. 이 처리는 팝업 문구와 무관하며 일반 생성과 기존 모듈 버튼 신호가 같은 경로를 사용합니다. 작업이 발견된 뒤의 종료 확인·8초 완료 표시와 탐색 시간 만료 후 폴링 중지는 유지합니다.

`verify.ps1`은 전체 플러그인의 등록된 output handler와 모의 서버 응답·시계로 오류·취소·정상 완료, 동일 세션 재생성·새 세션, 종료 확인 중·확인 후 재시작, 탐색 시간 만료의 19개 회귀 사례를 검사합니다. 별도 Chromium DOM 검사에서는 기존 5가지 모듈 버튼의 pointerdown으로 재시작해 진행창 표시·중복 없음·완료 및 unload 정리를 확인했습니다. 이 검사는 모의 서버 상태를 사용하며 사용자 Risu 설치본에서 실제 이미지 생성을 수행한 검증은 아닙니다.

### 42.0.45 진행 노드 속도

기존 bridge sessions 응답의 `active_llm_nodes`로 현재 LLM 노드 이름과 `t/s`를 표시합니다. 서버는 큐 항목의 세션 ID와 흐름 연결로 해당 세션의 처리 중인 노드만 선택하고 이름·속도만 제공합니다. 병렬 노드는 각각 표시하며, 완료 노드나 다른 세션의 속도를 재사용하지 않습니다. 본문 수신 중 속도는 기존 토큰 추정 방식에 따른 요청 경과 시간 대비 평균이며, 본문 수신 전에는 측정 대기로 표시합니다. 필드가 없는 이전 서버도 허용하고 추가 네트워크 조회나 유휴 폴링을 만들지 않습니다.

### 42.0.43 전체 소요 시간 표시

플러그인은 기존 세션 요약의 `created_at`과 `updated_at`으로 서버 대기·LLM 처리·이미지 생성 시간을 표시합니다. 활성 작업의 경과 시간은 기존 상태 조회 때 갱신하고, 종료된 시간은 고정합니다. 기존 ready 세션의 재생성은 오래된 `created_at`을 재사용하지 않고 최초 감지부터 따로 측정하여 `감지 기준`을 표시합니다. 완료 확인 중 잠시 ready를 거쳐 다음 RAW 슬롯으로 이어지면 시작 시각을 유지합니다.

실제로 추적하던 작업만 종료 후 8초 동안 진행창에 남깁니다. 종료 표시용 타이머는 DOM만 갱신하며 상태 폴링을 연장하지 않습니다. 설정 변경·감시 중지·unload의 기존 창 제거 경로에서 이 타이머도 정리합니다. 서버·모듈, 이미지 운반, 채팅 접근, 영속 설정은 변경하지 않으며 Risu 저장·채팅 반영 완료를 측정했다고 해석하지 않습니다.

### soya-v69 저장본 확대보기와 RAW 대상 선택

v67의 확대보기 dialog는 서버 원본만 사용하여 서버 주소가 끊긴 기존 채팅의 Risu 저장본을 확대하지 못했습니다. v69는 인라인 이미지의 기존 컨테이너 자체를 native popover의 top layer로 올립니다. 정상 서버 원본과 Risu fallback을 그대로 사용하고 확대·닫기 전후에도 같은 DOM media를 유지합니다. fallback 토큰과 서버 이미지를 별도 dialog에 복제하지 않으며, 반복 응답 제목에 대한 보호와 기존 span 저장 마크업 정규화도 유지합니다. 확대 CSS는 표시 HTML에 함께 넣어 배경 CSS가 늦어도 동작합니다. 키비주얼의 라이브 CSS 배경도 확대 시 contain 비율로 표시하고, 이미지 클릭·닫기 버튼·Escape로 돌아옵니다.

RAW 전체 생성은 빈 후보 `<lb-xnai>`까지 수집하던 경로를 수정했습니다. 첫 이미지 요청 전에 기존 `/s/{key}?m=1`을 한 번 조회하고, 현재 내용이 있는 이미지 노드와 ready-session 슬롯을 교차 선택합니다. 서버에서 드롭된 슬롯은 제외하고, 서버에 남아 있어도 사용자가 채팅에서 제거한 이미지는 복구하지 않습니다. 기존 원본 에셋은 `assets` metadata 및 저장 노드로 구분해 보존하고, 에셋만 리롤 경로를 유지합니다. 선택과 적용 모두 빈 노드를 제외하므로 같은 슬롯의 빈 중복 후보도 채워지지 않습니다. 조회·생성 실패 시 채팅을 적용하지 않고 오류와 상태를 출력합니다.

v69는 검증된 v67에서 추출·재조립했습니다. 기존 v68 작업 파일과 바이너리는 변경하지 않았으며, v68 전용 RAW 중단 제어와 서버 기능 요구는 새 완성본에 포함하지 않습니다. 백엔드와 플러그인의 설정·신호·상태 표시 책임은 그대로 유지합니다.

`node module/build_v69_image_recovery.cjs --check`는 원본 v67의 패치와 Lua 문법만 검사합니다. `--build`는 `.work/v69_image_recovery_source`의 새 v67 추출본을 사용하며, 이미 존재하는 배포 바이너리를 덮어쓰지 않습니다. 개발자가 기존 데이터 파일을 백업한 뒤 조립하고, `node module/test_v69_image_recovery.cjs --pocketrisu`로 검증합니다. 테스트는 toolkit 재추출 대조, 이전 v67 해시와 이미지 bytes·설정·정규식 보존, 실제 Lua RAW 생성 루프, 이름·문장·슬롯 번호가 다른 사례, 실패 후 원자적 적용, 35개 브라우저 표시 조합을 검사합니다. PocketRisu 옵션은 접근 가능한 로컬 배포본의 실제 표시 파서를 불러와 키비주얼·일반 삽화·애니메이션 에셋에서 저장본을 클릭해 확대·닫기까지 확인합니다. 사용자 DB에 모듈을 import하는 종단 검증과 실제 GPU 생성은 수행하지 않습니다.

### 가져오자마자 health 요청

플러그인 import 직후 또는 서버 주소 저장 전에는 네트워크 요청을 시작하지 않습니다. 자동 상태 확인은 생성 감지 뒤에만 활성화하고, 작업이 끝나면 중지합니다.

### 생성 시작 전 연결 제한

일반 generation, CALL1 전체 재생성, raw 전체 생성, 이미지별 raw 재생성, 정적 이미지별 편하게 수정은 모듈에서 실제 `generateImage` 호출 전에 서버 health를 확인합니다. 연결 확인은 5초 타이머와 경합시키며, 타임아웃이나 비정상 응답이면 오류를 표시하고 생성 호출로 진행하지 않습니다. 늦게 도착한 응답이 종료된 작업을 다시 시작해서도 안 됩니다.

### 자동·수동 작동 모드

모듈의 `toggle_lb-xnai.illustration.mode` 값은 `0=수동`(기본), `1=자동`, `2=끄기`입니다. `lb-xnai.mode`는 다른 LightBoard 모듈이 이미 사용하는 키이므로 사용하지 않습니다. 새 설치본에서 값이 비어 있으면 수동으로 동작합니다. 이전 키 `toggle_lb-xnai.enabled`는 새 키가 비어 있을 때만 읽으며 `0=끄기`, `1=자동`, `2=수동`으로 해석해 기존 사용자의 선택을 유지합니다. 수동 모드의 `onOutput`은 최신 답장에 `lb-lazy` 삽화 메뉴만 추가하고 서버 health·manifest·이미지 생성을 호출하지 않습니다. 사용자가 메뉴의 생성 버튼을 눌렀을 때만 기존 연결 확인과 CALL1/2/3 생성 경로로 진입합니다.

v73에서는 자동 모드도 대상 답장을 선택한 직후, 연결 확인 전에 같은 `ensureLazyMarker`로 메뉴를 저장합니다. 연결·이미지 생성·결과 회수에 실패해도 메뉴는 남아 수동 재시도할 수 있습니다. 기존 LBDATA 블록을 재사용하고 이미 있는 메뉴는 중복 삽입하지 않습니다. 생성 결과는 기존 대상 보호 검사와 전체 회수 성공 뒤에만 적용합니다.

### 전 슬롯 애니메이션 이미지의 영속 fallback

백엔드 세션 metadata는 디스크에 남지만 이미지 bytes는 메모리에만 있으므로 서버 재시작이나 임시 HTTPS 주소 변경 뒤 직접 이미지 URL은 복원되지 않습니다. 키비주얼과 일반 장면은 애니메이션용 서버 URL만 저장하지 말고, 같은 `generateImage` 결과의 Risu PNG 인레이를 첫 프레임 fallback으로 함께 보존해야 합니다. 서버 URL 이미지는 fallback 위에 겹쳐 표시해 정상일 때 서버가 보낸 PNG/GIF/animated AVIF/WebP를 표시하고, URL 또는 포맷 디코딩이 실패하면 로컬 인레이가 보이게 유지합니다. 서버는 실제 바이트에 맞춰 `image/png`, `image/gif`, `image/avif`, `image/webp` MIME을 반환해야 합니다.

soya-v51은 v50과 마찬가지로 애니메이션 슬롯에만 `loading="eager" decoding="sync"`를 사용하고 정적 이미지는 `lazy/async`를 유지합니다. 모듈의 이미지 URL에는 내용 교체 때마다 바뀌는 `?v=생성시각-실행번호`가 반드시 있어야 합니다. 백엔드는 이 형식의 버전 쿼리가 있는 200 이미지 응답에만 `Cache-Control: private, max-age=3600, immutable`을 반환하며, 버전이 없거나 잘못된 요청과 모든 오류 응답은 `no-store`를 유지해야 합니다. 이 캐시는 공유 CDN이 아닌 사용자 브라우저에만 저장되고 브라우저의 일반 캐시 정리 대상이어야 합니다.

soya-v53은 오래된 채팅의 서버 URL이 실패했을 때 WebView가 그리는 대체 아이콘을 `.lb-xnai-server-live` 레이어 밖으로 들여쓰고 `overflow: hidden`으로 잘라냅니다. 이 처리는 정상 서버 이미지 픽셀과 애니메이션, `loading`·`decoding` 속성을 바꾸지 않으며 아래의 Risu PNG fallback도 가리지 않아야 합니다. 인라인 `onerror`는 Risu의 DOM 정화 과정에서 제거되므로 다시 도입하지 않습니다.

soya-v54는 KEYVISUAL이 일반 장면과 다른 버튼·컨테이너 경로를 사용해 v53의 CSS 잘라내기가 WebView 대체 UI를 완전히 숨기지 못한 예외를 처리합니다. `editDisplay` 렌더 시점에 `slot == '-1'`인 KEYVISUAL의 `.lb-xnai-server-live` HTML `<img>`만 SVG `<image>` 레이어로 바꿉니다. 실패한 SVG 이미지는 엑박 대체 UI를 그리지 않고 투명하게 남아 아래 Risu fallback을 노출합니다. v48~v53이 저장한 기존 마크업의 속성 순서를 호환하며, 저장 채팅을 변경하지 않고 키비주얼 인라인과 전체화면에만 적용해야 합니다. 일반 장면·에셋의 HTML `<img>` 경로는 변경하지 않습니다.

soya-v55는 v54의 SVG `<image>`가 일부 Risu WebView에서 래스터·애니메이션을 비정상적으로 확대·합성하는 회귀를 제거합니다. KEYVISUAL의 라이브 레이어만 `<span style="background-image:...">`으로 변환하고 `background-size: cover`로 기존 크롭을 유지합니다. CSS 배경 URL은 실패해도 대체 아이콘을 생성하지 않으며, 정상 애니메이션은 SVG가 아닌 브라우저의 일반 이미지 디코딩·합성 경로를 사용해야 합니다. Risu의 DOM 정화는 일반 상태에서 `style` 배경 URL을 보존하고 `hideAllImages`일 때는 제거하므로 기존 설정 의미도 유지됩니다.

soya-v56은 표시 이름을 `라이트보드 삽화 4.1.0-soya-v56`으로 갱신하고 채팅 아이콘을 128×128 흰색 `S` 아이콘으로 교체합니다. Lua의 버전 식별자만 v56으로 올리며 생성·컨텍스트 필터·슬롯 삽입·에셋 리롤·KEYVISUAL 렌더링 동작은 v55와 동일하게 유지합니다.

soya-v57은 채팅 메뉴의 CSS 아이콘을 `S`, 버튼 이름을 `SOYA 삽화`, 설정 그룹 이름을 `S SOYA 삽화`로 통일합니다. LightBoard 4.1.0이 미리 만든 마지막 완성 LBDATA 블록이 있으면 `<lb-lazy id="lb-xnai" />`를 그 안에 삽입하고, 없을 때만 독립된 표준 LBDATA 블록을 추가합니다. 4.1.0 코어 트리거로 전체 교체하면 현재 `lb-xnai-*` 서버 직접 생성·전체 재생성·에셋 리롤 핸들러가 사라지므로, 해당 핸들러와 생성 경로는 v56 그대로 보존합니다.

soya-v58은 `S SOYA 삽화` 채팅 메뉴의 `S` 의사 요소만 진한 초록색(`#15803d`) 배경과 흰색 굵은 글자의 작은 배지로 표시합니다. `SOYA 삽화` 버튼 본문, 설정 그룹 이름, 카드 아이콘, LBDATA 4.1 호환 처리와 모든 생성 핸들러는 v57 그대로 유지합니다.

soya-v59는 v58에서 잘못 바꾼 채팅 메뉴를 기존 `✦ 삽화`로 복원하고, 모듈 설정 그룹 제목만 `🌱 SOYA 삽화`로 변경합니다. Risu 그룹 제목은 `Accordion`의 이스케이프된 일반 문자열로 렌더되어 `.charx` 이미지나 부분 HTML/CSS 배지를 삽입할 수 없으므로 씨앗 이모지를 식별자로 사용합니다. 카드 아이콘, LBDATA 4.1 호환 처리와 모든 생성 핸들러는 보존합니다.

### soya-v62 에셋·일반 삽화 초기 겹침

서버 원본을 절대 위치로 겹치고 Risu fallback만 높이를 결정하게 두면, 원본 비율 이미지의 초기 로딩에서 문제가 발생합니다. 공통 삽화 이미지 CSS의 `height: auto !important`가 서버 레이어의 `height: 100% !important`보다 우선하면서, 0~100px 높이의 fallback 영역 밖으로 원본이 그려져 다음 에셋·삽화를 덮습니다.

v62는 `.lb-xnai-inlay > button > .lb-xnai-server-media`에서만 두 레이어를 같은 Grid 칸에 놓고 서버 원본을 일반 흐름으로 돌립니다. 에셋은 공통 `lb-xnai-inlay` 클래스도 가지므로 함께 적용됩니다. 어느 이미지가 먼저 로딩되어도 칸 높이에 반영되며, 각 에셋·삽화의 비율·너비·정렬 설정은 기존 CSS가 계속 결정합니다. 직접 자식 버튼으로 범위를 제한해 KEYVISUAL의 배경 레이어와 전체화면 표시 경로에는 적용하지 않습니다.

저장된 HTML과 Lua 생성·삽입·전송 로직은 그대로이므로 기존 채팅에도 표시 CSS가 적용됩니다. 네트워크 요청·재시도·폴링을 추가하지 않습니다. 원본/고정 비율과 서로 다른 너비의 에셋·삽화 혼합 배치에서 원본 우선, fallback 우선, 원본 실패, fallback 실패를 검증하고 KEYVISUAL 및 전체화면 표시를 이전 버전과 비교합니다.

### soya-v67 반복 응답 제목 표시 필터 충돌

일부 캐릭터 모듈은 뒤쪽에 `# Response`, `# 응답`, `# 応答`, `# 响应`, `# OOC` 제목이 있으면 그 앞에 있는 일반 HTML 태그를 표시 정규식으로 제거합니다. 한 메시지에 응답 제목이 반복되면 삽화 모듈이 먼저 만든 앞쪽 wrapper·button·dialog 태그가 제거되고, 본문용과 확대보기용으로 두 번 들어 있던 동일 Risu fallback 토큰만 나란히 남을 수 있습니다. 이때 툴바 문자도 본문으로 이탈하며 이미지 크기 규칙이 적용되지 않습니다.

v67은 `editDisplay` Lua가 만든 삽화 HTML의 꺾쇠를 전용 private-use 표식으로 잠시 보호하고, 모든 일반 표시 정규식보다 뒤인 order -100/-101에서 다시 복원합니다. 저장된 채팅은 변경하지 않으며 표시 결과만 보호합니다. KEYVISUAL 위쪽 배치는 첫 응답 제목 직후로 옮겨 Yumi `<output>` 래퍼 안에 유지합니다.

Risu fallback 토큰은 인라인 표시 소스에 장면당 한 번만 둡니다. 확대보기 dialog는 같은 서버 원본 레이어를 별도로 표시하되 fallback 토큰을 복제하지 않습니다. 또한 uncached inlay가 100px 블록 placeholder로 확장되어도 부모가 갈라지지 않도록 서버 media/fallback을 `div` 컨테이너로 저장하고, v66 이하의 `span` 저장 마크업은 표시 시점에만 같은 구조로 정규화합니다.

PocketRisu 1.11.2의 실제 활성 모듈 체인과 문제 메시지를 사용한 회귀에서 v66은 20개 fallback이 40개로 늘고 9개 삽화가 wrapper 밖으로 이탈했습니다. v67은 KEYVISUAL 1개와 장면 19개의 fallback을 각각 한 번만 유지하여 총 20개, 중복 0, 이탈 0, 누락 0으로 통과했습니다. 캐시/비캐시 fallback, 기존 span/신규 div 저장 형식, 전체화면 dialog, 표시 변환 멱등성도 함께 검증합니다.

### soya-v66 이미지 내부 빈 줄과 배경 스타일 지연

fallback의 닫는 `</span>`과 서버 `<img>` 사이에 빈 줄이 있으면 마크다운이 서버 이미지를 `<p>`로 감쌉니다. v62의 직접 자식 Grid 선택자가 더 이상 서버 이미지와 일치하지 않아 같은 슬롯의 두 이미지가 위아래로 표시됩니다. 이는 이미지 슬롯이 연속으로 배치되는지와 별개이며, 배경 CSS가 정상 적용된 상태에서도 재현됩니다. 별도로 배경 스타일을 지연시키면 최대 너비와 겹침 규칙이 빠져 원본 크기로 표시되는 현상도 재현됩니다. 실제 사용자 환경에서 배경 스타일 지연이 발생했는지는 확정하지 않습니다.

v66은 `editDisplay`에서 알려진 `lb-xnai-server-media` 마크업의 태그 사이 공백만 정리합니다. 저장된 채팅·본문 문단·슬롯·인레이·URL은 수정하지 않습니다. 일반 삽화와 에셋에 `lb-xnai-inline-layout` 클래스를 붙이고, 각 wrapper의 CSS 변수에 해당 종류의 너비·비율·정렬을 넣습니다. 너비가 비어 있거나 유효한 양수가 아니면 600px을 사용합니다. 최소 레이아웃 CSS는 해당 채팅의 표시 HTML에 한 번만 포함하며, 기존 배경 스타일과 함께 사용합니다. 새 CSS의 직접 자식 버튼 범위는 KEYVISUAL과 확대 보기 이미지를 제외해야 합니다.

작업·추출·조립 위치는 `module/`이며 `.local-tools/risuai-charx-toolkit`과 `.work/v66_display_source`를 사용했습니다. `.work/test_v66_display.cjs --release`는 실제 모듈 Lua를 Wasmoon에서 실행하고, 인레이 치환 → markdown-it → DOMPurify → Risu 방식 CSS 클래스 스코핑을 거쳐 Chromium에서 검증합니다. 빈 줄 유무·인접/문단 사이 슬롯·배경 스타일 지연·원본/fallback 선행 및 실패·320/1140px의 128개 조합과 6개 비율, 개별 정렬·너비, 기존 인레이, 확대 보기·KEYVISUAL 보존을 확인했습니다. 테스트 이미지는 합성 도형이고 외부 요청은 차단합니다. 이는 실제 사용 중인 Risu WebView에 import한 종단 검증을 대신하지 않습니다.

완성본을 toolkit으로 다시 추출하여 원본 소스와 대조하고, 이전 v65의 파일 해시, 기존 이미지 bytes·로어북·정규식·설정·배경 CSS와 표시 이외 Lua 경로가 유지되는지 검사합니다. 플러그인은 배포/표시/호환 버전 식별자만 갱신하며 서버 수정이나 폴링을 추가하지 않습니다.

### soya-v63 OUTPUT만 보존 XML 필터

`XML노드제거` 선택지는 `0=켜기`, `1=끄기`, `2=OUTPUT만 보존`입니다. 새 선택지를 끝에 추가하여 기존 설치본의 저장값 의미를 유지하고, 값이 없거나 알 수 없는 값이면 계속 기본 `켜기`로 처리합니다.

`OUTPUT만 보존`은 ASCII 대소문자와 관계없이 `<output>...</output>` 래퍼와 본문을 유지하고 다른 XML 노드와 내부 내용을 제거합니다. OUTPUT 본문 안의 다른 XML도 제거하며, 이 결과에 사용자가 입력한 컨텍스트 필터를 이어서 적용합니다.

서버 CHAT 정리와 문단·슬롯 후보 계산은 같은 선택값을 사용해야 합니다. 슬롯 계산에서는 OUTPUT 본문 안의 문단을 후보로 사용하고 다른 XML은 가린 뒤, 완성 이미지를 적용할 때 저장된 채팅의 원래 XML을 복원합니다. LBDATA는 세 선택지와 관계없이 항상 컨텍스트와 슬롯 후보에서 제외합니다.

### soya-v64 응답 전체 길이 기반 슬롯 후보

빈 줄 문단 경계가 응답 중간에만 몰리면 문단 순번을 균등 추출해도 응답 앞뒤의 긴 단일 문단에는 슬롯이 생기지 않습니다. v64는 전체 본문 길이와 최대 후보 수로 계산한 허용 간격보다 큰 공백 구간이 있을 때만 문장 종결부 뒤의 공백을 보조 경계로 합칩니다. 이름·장소·상황 단어는 검사하지 않고 구두점과 공백 구조만 사용합니다.

보조 경계가 필요한 경우 최대 64개 후보를 경계 개수 순번이 아니라 실제 UTF-8 본문 바이트 위치에 맞춰 선택합니다. 정상적으로 분리된 문단은 기존 문단 경계와 기존 선택 순서를 그대로 유지합니다. 필터링된 본문과 저장 표시 본문의 위치 매핑을 함께 적용하여 XML과 LBDATA를 슬롯 위치 계산에서 가린 뒤 원문을 복원하는 v63 동작도 유지합니다.

### soya-v65 이어지는 대사 내부 슬롯 방지

v64의 문장 보조 경계는 `“첫 문장. 두 번째 문장.”`처럼 하나의 따옴표 안에서 이어지는 발화의 첫 문장 끝도 후보로 만들 수 있었습니다. v65는 따옴표와 괄호의 열림·닫힘 상태를 구조적으로 추적하여, 아직 닫히지 않은 발화·생각·독백 안의 문장 끝과 빈 줄을 후보에서 제외합니다. 이름·대사 내용·상황 단어를 검사하지 않습니다.

완결된 발화 뒤와 독립된 서술 경계는 계속 허용합니다. 인용 부호가 없는 발화는 서버의 기존 장면 선택 LLM이 전체 문맥에서 완결된 발화인지 판단하도록 지침을 보강합니다. 모듈 후보와 서버 Cxxx 세그먼트는 같은 보호 규칙을 사용하며, v64의 긴 응답 전체 길이 분산과 최대 64개 제한은 유지합니다.

### soya-v61 XML 노드 자동 제거 토글

컨텍스트 필터에 `XML노드제거` 토글을 추가합니다. 선택값은 `0=켜기`, `1=끄기`이며 기존 설치본처럼 값이 없을 때도 켜진 상태로 처리합니다. 켜기에서는 기존 `removeAllNodes()`로 XML 노드와 내부 내용을 제거하고, 끄기에서는 XML을 보존한 채 사용자가 입력한 컨텍스트 필터만 적용합니다.

토글은 서버로 보내는 CHAT 정리와 문단·슬롯 계산에 동일하게 적용해야 합니다. 끄기에서 `<output>본문</output>`처럼 전체 응답이 XML로 감싸져도 내부 문단을 후보로 사용하고 저장 본문과 래퍼를 보존합니다. LBDATA는 토글과 무관하게 항상 컨텍스트와 슬롯 후보에서 제외합니다. 특정 태그 이름을 예외 처리하지 않습니다.

### soya-v60 완성 이미지 전송과 저장 병렬 처리

첫 `generateImage()`가 반환한 인레이는 재사용하고, manifest의 나머지 슬롯은 `receiveCachedInlays`가 최대 3개까지 동시에 회수합니다. `generateImage()` 한 호출에는 다운로드와 Risu 영속 저장이 모두 포함됩니다. 호출별 저장 완료를 기다리는 동안 다른 호출의 전송·저장이 진행되며, 먼저 끝난 작업이 바로 다음 슬롯을 시작합니다. 슬롯 번호를 기준으로 결과를 연결하므로 완료 순서가 달라도 이미지가 섞이지 않아야 합니다.

일반 생성·전체 재생성의 `discoverSessionInlays`와 에셋 리롤의 완성 에셋 회수만 이 경로를 사용합니다. 최초 생성 요청, RAW 전체 생성, 개별 생성·수정의 호출 방식은 유지합니다. 실패를 확인하면 새 슬롯 회수를 멈추고 이미 시작한 호출은 모두 기다린 다음 오류를 전파합니다. 모든 저장이 끝나기 전에 `running` 보호를 풀거나 대상 응답에 결과를 적용하지 마십시오. 실패 로그에는 세션·슬롯·Lua traceback을 남깁니다.

PocketRisu 1.11.2에서 사용 중인 Wasmoon 1.16.0과 해당 배포본의 `async` wrapper로 동시 처리, 완료 순서 역전, 첫 인레이 재사용, 실패 후 진행 중 저장 대기를 검증했습니다. 다운로드·저장 시간은 테스트용 Promise로 재현했으며, 실제 서비스의 성능 개선 수치를 측정한 결과는 아닙니다. 실제 `discoverSessionInlays` 실행에서는 manifest 1회 조회, 슬롯별 서버 URL·영속 fallback, 애니메이션·에셋 metadata, eager/sync 및 lazy/async 속성을 확인했습니다.

### 대시보드 입력 중 화면 갱신

서버 상태 렌더링이 입력칸을 다시 만들면 HTTPS 주소를 타이핑하는 동안 값이 초기화됩니다. 현재의 draft/focus 보호 로직을 제거하지 마십시오. 입력 포커스 중에는 상태 갱신이 폼 값을 덮지 않아야 합니다.

### 채팅 인덱스 결합

플러그인은 메시지 삭제·재전송에 취약한 채팅 인덱스를 전달하지 않습니다. 모듈 버튼은 고정된 동작 식별자만 감지하며 payload의 인덱스를 해석하지 않습니다.

### 내장 LLM 경로 진입

generation 및 regeneration 제어 신호를 Risu가 알고 있는 일반 이미지 메타 타입으로 위장하면 백엔드 또는 내장 LLM 경로로 들어갈 수 있습니다. 백엔드가 해석하지 않는 전용 신호와 모듈의 generation 경로를 유지하십시오.

### 슬롯 전수 조회와 오류 토스트

없는 이미지 슬롯을 Risu 파일 API로 하나씩 읽으면 `cannot read file name` 오류가 플로팅됩니다. 플러그인은 이미지 슬롯을 조회하지 않습니다. 서버가 알려 주는 상태·짧은 조회 키만 다루며, 실제 슬롯 처리는 모듈에 남깁니다.

모듈의 후보 슬롯은 `컨텍스트 필터 → 문단 경계 계산 → 최대 64개 균등 선택` 순서여야 합니다. 필터 전 문단에 먼저 슬롯을 만들면 제외 구간에도 슬롯이 분산되고 후보가 100개 이상으로 불어날 수 있습니다.

### 세션과 슬롯 혼동

서버의 64개 후보 슬롯 압축은 전체 슬롯 번호의 최댓값이 63이라는 뜻이 아닙니다. 실제 슬롯 번호가 70, 75처럼 보여도 후보 목록 개수가 제한 안이면 정상입니다. 모듈은 64자 내부 세션 ID와 별도의 24자 lowercase hex 조회 키를 사용합니다. 짧은 키는 `/s/{key}`에서 실제 슬롯 배열만 가져오기 위한 식별자이며 채팅 인덱스가 아닙니다.

`/s/{key}`의 기존 응답은 이전 모듈 호환용 숫자 배열로 유지합니다. soya-v49 이상은 `/s/{key}?m=1`을 사용하며 `slots`와 `animated`를 검증하고, soya-v51 이상은 여기에 `assets` 슬롯 배열도 검증합니다. 이 조회는 생성·재생성 결과를 적용할 때 한 번만 수행하고 렌더링 중 추가 요청이나 상시 폴링을 만들지 않습니다. 모듈은 `animated` 슬롯에만 `animated="1"`을 저장해 `편하게 수정` 버튼을 숨기고, `assets` 슬롯에만 `asset="1"`을 저장해 별도의 에셋 표시 섹션을 적용합니다. soya-v52의 연결 확인은 bridge protocol 10과 `asset_display_metadata`, `asset_reroll`을 모두 요구해야 합니다.

### 에셋만 리롤 격리

soya-v52의 `에셋만 리롤`은 현재 응답에서 일반 삽화 슬롯을 예약하고, 최초 생성과 동일한 `_select_original_asset_outputs` 및 `illustration_original_asset` LLM 작업으로 업로드 원본 에셋과 위치를 다시 선택합니다. 새 선택이 전부 검증되고 원본 파일 bytes를 읽은 뒤에만 세션과 Risu 메시지를 교체합니다. 일부 실패, 슬롯 충돌, 선택 중 대상 응답 변경 시 기존 표시를 유지합니다.

이 동작의 `generateImage()` 호출은 Risu 로컬 인레이를 만드는 결과 운반 통로일 뿐입니다. 서버는 `action=asset_reroll`을 일반 RAW descriptor 생성보다 먼저 가로채야 하며, `illustration` 타입의 Comfy/hybrid 큐, CALL1/2/3, 저장 RAW 생성으로 폴백해서는 안 됩니다. 일반 삽화 노드는 그대로 보존하고 기존 에셋 노드만 제거한 뒤, 현재 본문의 필터 적용 후 문단 슬롯에 새 에셋을 원자적으로 삽입합니다.

### 플로팅 UI 조건

다음 여섯 동작은 진행창을 표시할 수 있어야 합니다.

- 일반 generation
- CALL1부터 시작하는 응답 전체 재생성
- raw 전체 생성
- 에셋만 리롤
- 이미지별 raw 재생성
- 정적 이미지별 편하게 수정

진행창 설정이 꺼져 있어도 생성 연동 자체는 작동해야 합니다. UI z-index는 provider-manager 플로팅 창과 겹치지 않도록 현재 값을 함부로 통합하지 않습니다.

## 수정 후 최소 회귀 확인

- import 직후 네트워크 요청이 없는가
- 서버 주소 입력 도중 값이 초기화되지 않는가
- 주소 저장 전에는 요청하지 않는가
- 생성 시작 전 연결 확인이 5초 안에 끝나며 실패 시 `generateImage`를 호출하지 않는가
- generation과 전체·raw·에셋 리롤·개별 재생성 모두 필요한 경우 진행창이 뜨는가
- 기존 키 `toggle_lb-xnai.enabled`의 값 `1`이 자동 생성을 계속 수행하는가
- 작동 모드가 비어 있는 새 설치본이 수동으로 동작하고, 수동 모드에서 답장 직후 네트워크·이미지 생성을 시작하지 않고 삽화 메뉴만 추가하는가
- 작동 모드 `끄기`에서 생성 버튼이 모드 설정 안내를 표시하고 서버 요청을 시작하지 않는가
- 수동 모드의 삽화 생성 버튼이 연결 확인 뒤 CALL1/2/3 생성으로 진입하는가
- 에셋만 리롤이 최초 원본 에셋 선택 LLM 경로를 재사용하고 일반 삽화·Comfy 큐에는 진입하지 않는가
- 에셋 리롤 성공 시 일반 삽화를 보존하면서 에셋과 슬롯만 바뀌고, 실패나 대상 응답 변경 시 기존 표시가 유지되는가
- 정적 이미지에는 `편하게 수정` 버튼이 보이고 기존 편집 경로가 작동하는가
- 애니메이션 이미지에는 `편하게 수정` 버튼이 없으며 모듈·백엔드가 직접 호출도 거절하는가
- 키비주얼과 일반 장면 모두 서버 원본 URL과 Risu 로컬 PNG fallback이 함께 저장되는가
- 만료·누락된 서버 URL에서 fallback은 보이되 키비주얼의 인라인·전체화면과 일반 장면에 브라우저 엑박 아이콘이 겹치지 않는가
- 정상 KEYVISUAL의 PNG/GIF/animated AVIF/WebP가 흐림·확대·조각남 없이 표시되고 애니메이션이 실제로 진행하는가
- 애니메이션 이미지는 eager/sync, 정적 이미지는 lazy/async 속성으로 저장되는가
- 버전 쿼리가 있는 정상 이미지 응답만 1시간 private 캐시되고 오류 응답은 `no-store`인가
- 진행창을 꺼도 모듈 동작이 유지되는가
- 완료 후 폴링이 멈추는가
- 메시지·인덱스·이미지 API가 새로 들어가지 않았는가
- 원격 버전이 높을 때만 업데이트 버튼이 뜨는가
