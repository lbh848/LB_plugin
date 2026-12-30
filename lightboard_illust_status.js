//@name lightboard-illust-status-v42
//@display-name soya comfy manager plugin v90
//@api 3.0
//@version 90
//@author soya
//@update-url https://raw.githubusercontent.com/lbh848/LB_plugin/main/lightboard_illust_status.js
//@link https://drive.proton.me/urls/VCVXPXN18M#pU3alCDwURvh SOYA 삽화 모듈 다운로드
//@arg END_POINT string Dashboard endpoint prefill (default: empty)
//@arg POLL_MS int Active status polling interval in milliseconds (default: 1000)
//@arg DISCOVERY_POLL_MS int Generation-triggered discovery interval in milliseconds (default: 2000)
//@arg SIGNAL_WAIT_MS int Time to wait for an illustration session after generation output (default: 30000)
//@arg DEBUG int Diagnostic logging (1: enabled, 0: state changes only)

// Configuration/status-only companion; module and plugin versions are independent.
// - Importing the plugin never performs a health or status request.
// - The plugin-owned HTTPS endpoint is mirrored to each current character on navigation.
// - Unchanged Risu input/process/output channels sync configuration and arm session discovery.
// - OUTFIT full regeneration, RAW whole/per-slot generation, original-asset
//   reroll, and static-image easy-edit buttons arm discovery without reading
//   their chat-index payloads.
// - Active work switches to the faster POLL_MS interval and stops when it completes.
// - It never reads messages, message indexes, or image data.

(async () => {
  const PLUGIN_ID = 'lightboard-illust-status-v42';
  const ROOT_ID = 'lb-illust-status-v42-root';
  const ROOT_Z_INDEX = 1387;
  const FLOAT_STACK_CLASS = 'lb-illust-v42-floating-stack';
  const FLOAT_CONTAINER_CLASS = 'lb-illust-v42-floating-container';
  const FLOAT_WINDOW_CLASS = 'lb-illust-v42-floating-window';
  const FLOAT_STATUS_CLASS = 'lb-illust-v42-floating-status';
  const FLOAT_LEGACY_PREVIEW_CLASS = 'lb-illust-v42-floating-previews';
  const FLOAT_Z_INDEX = 1261;
  const MODULE_LINK_MODAL_CLASS = 'lb-illust-v42-module-link-modal';
  const MODULE_LINK_MODAL_Z_INDEX = 1290;
  const SETTINGS_KEY = 'lightboard-illust-v42-settings';
  const ENDPOINT_VARIABLE_V2 = 'lb-xnai-server-endpoint-v2';
  const ENDPOINT_VARIABLE_LEGACY = 'lb-xnai-server-endpoint';
  const SIMPLE_ROSTER_VAR = 'lb-xnai-simple-roster-v1';
  const SIMPLE_CUT_OPEN = '«soya_cut»';
  const SIMPLE_CUT_CLOSE = '«/soya_cut»';
  const SIMPLE_CUT_MAX_INNER_CHARS = 4000;
  const SIMPLE_CUT_LOOSE_HINT_RE = /soya[ \t_-]?cut/i;
  const SIMPLE_CUT_CLOSE_HINT_RE = /(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪\[«]|&lt;)[ \t]*(?:\/[ \t]*soya[ \t_-]?cut|soya[ \t_-]?cut[ \t]*\/)[ \t]*(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫\]»]|&gt;)/i;
  const SIMPLE_CUT_NORM_OPEN_RE = /(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪\[«]|&lt;)[ \t]*soya[ \t_-]?cut[ \t]*(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫\]»]|&gt;)/gi;
  const SIMPLE_CUT_NORM_CLOSE_RE = /(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪\[«]|&lt;)[ \t]*(?:\/[ \t]*soya[ \t_-]?cut|soya[ \t_-]?cut[ \t]*\/)[ \t]*(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫\]»]|&gt;)/gi;
  const SIMPLE_CUT_NORM_NEXT = '(?:\\r?\\n|-->|$|(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪\\[«]|&lt;)[ \\t]*(?:chars|new_npcs|moment|\\/[ \\t]*soya))';
  const SIMPLE_CUT_NORM_LB = '(?<=«soya_cut»(?:(?!«\\/soya_cut»|«soya_cut»|-->|<\\/(?:Thoughts|thought|think|thinking|reasoning|scratchpad)\\b)[\\s\\S]){0,1500})';
  const buildSimpleCutFieldNormRe = (field) => {
    const closeAny = '(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫\\]»]|&gt;)';
    const closeNoSq = '(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫»]|&gt;)';
    const openNoSq = '(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪«]|&lt;)';
    const sqBranch = `\\[[ \\t]*${field}[ \\t]*[=:：]${SIMPLE_CUT_NORM_LB}[ \\t]*((?:(?!${closeAny}[ \\t]*${SIMPLE_CUT_NORM_NEXT}|-->)[^\\r\\n])*?)[ \\t]*${closeAny}?(?=[ \\t]*${SIMPLE_CUT_NORM_NEXT})`;
    const otherBranch = `(?:${openNoSq}|(?<=(?:^|\\n)[ \\t]*))[ \\t]*${field}[ \\t]*[=:：]${SIMPLE_CUT_NORM_LB}[ \\t]*((?:(?!${closeNoSq}[ \\t]*${SIMPLE_CUT_NORM_NEXT}|-->)[^\\r\\n])*?)[ \\t]*${closeNoSq}?(?=[ \\t]*${SIMPLE_CUT_NORM_NEXT})`;
    return new RegExp(`${sqBranch}|${otherBranch}`, 'gi');
  };
  const SIMPLE_CUT_NORM_CHARS_RE = buildSimpleCutFieldNormRe('chars');
  const SIMPLE_CUT_NORM_NEW_NPCS_RE = buildSimpleCutFieldNormRe('new_npcs');
  const SIMPLE_CUT_NORM_MOMENT_RE = buildSimpleCutFieldNormRe('moment');
  const SIMPLE_CUT_NORM_SPLIT_RE = /(«(?:soya_cut|chars=[^»\n]*|new_npcs=[^»\n]*|moment=[^»\n]*)»)[ \t]*(?=«(?:chars=|new_npcs=|moment=|\/soya_cut»))/g;
  const SIMPLE_CUT_FIELD_HINT_RE = /(?:chars|new_npcs|moment)\s*[=:：]/i;
  const SIMPLE_CUT_BROKEN_CLOSE_TAIL_RE = /(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪\[«]|&lt;)?\s*\/?\s*soya[ \t_-]?cut\s*(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫\]»]|&gt;)?\s*$/i;
  const YUMI_TR_MARKER_RE = /<!--\s*yumi-tr:v1:[A-Za-z0-9_-]+:(?:start|end)\s*-->/gi;
  const SIMPLE_THINK_BLOCK_RE = /<(Thoughts|thought|think|thinking|reasoning|scratchpad)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
  const SIMPLE_UNCLOSED_THINK_RE = /<(?:Thoughts|thought|think|thinking|reasoning|scratchpad)\b[^>]*>[\s\S]*$/i;
  const SIMPLE_STRONG_WATCH_MS = 2000;
  const SIMPLE_STRONG_WATCH_FALLBACK_MS = 3500;
  const SIMPLE_STRONG_WATCH_MAX_MS = 30 * 60 * 1000;
  const SIMPLE_STRONG_PRE_STREAM_MAX_MS = 5 * 60 * 1000;
  const SIMPLE_STRONG_IDLE_VERIFY_MS = 20000;
  const SIMPLE_STRONG_IDLE_FALLBACK_STOP_MS = 90000;
  const SIMPLE_STRONG_IDLE_FALLBACK_STOP_YUMI_MS = 180000;
  const SIMPLE_STRONG_MAX_CONSECUTIVE_ERRORS = 5;
  const SIMPLE_PROCESS_BURST_MS = 3000;
  const SIMPLE_ROSTER_POLL_INTERVAL_MS = 60000;
  const STREAMING_POLL_MIN_MS = 2500;
  const STREAMING_FLOATING_TICK_MS = 2500;
  const LOOKUP_KEY_LENGTH = 24;
  const SLOT_MEDIA_QUERY_LENGTH = '?m=1'.length;
  const MAX_EXACT_SLOT_COUNT = 65;
  const REQUIRED_SERVER_FEATURES = [
    { label: '이미지 목록 조회', supported: (health) => health?.short_slot_manifest === true },
    { label: '이미지 조회 주소 규격', supported: (health) => safeNumber(health?.lookup_key_length) === LOOKUP_KEY_LENGTH },
    { label: '이미지 목록 크기 규격', supported: (health) => safeNumber(health?.max_slot_manifest_count) === MAX_EXACT_SLOT_COUNT },
    { label: '활성 봇 선택', supported: (health) => health?.bot_selection === true },
    { label: '편하게 수정', supported: (health) => health?.easy_edit === true },
    { label: '애니메이션 이미지 구분', supported: (health) => health?.slot_animation_metadata === true },
    { label: '에셋 표시', supported: (health) => health?.asset_display_metadata === true },
    { label: '에셋만 리롤', supported: (health) => health?.asset_reroll === true },
  ];
  const ACTION_BUTTON_SELECTORS = [
    'button[risu-btn^="lb-xnai-regenerate-all/"]',
    'button[risu-btn^="lb-xnai-draw-generate/"]',
    'button[risu-btn^="lb-xnai-generate-all/"]',
    'button[risu-btn^="lb-xnai-reroll-assets/"]',
    'button[risu-btn^="lb-xnai-gen/"]',
    'button[risu-btn^="lb-xnai-edit/"]',
  ];
  const ACTION_BUTTON_SELECTOR = ACTION_BUTTON_SELECTORS.join(',');
  const ACTION_BUTTON_ACTIVE_SELECTOR = ACTION_BUTTON_SELECTORS
    .map((selector) => `${selector}:active`)
    .join(',');
  const ACTION_BUTTON_HOVER_SELECTOR = ACTION_BUTTON_SELECTORS
    .map((selector) => `${selector}:hover`)
    .join(',');
  const ACTION_BUTTON_FOCUS_SELECTOR = ACTION_BUTTON_SELECTORS
    .map((selector) => `${selector}:focus`)
    .join(',');
  const ACTION_BUTTON_PRIORITY_SELECTOR = [
    '[popover]:popover-open button[risu-btn^="lb-xnai-regenerate-all/"]',
    '[popover]:popover-open button[risu-btn^="lb-xnai-generate-all/"]',
    '[popover]:popover-open button[risu-btn^="lb-xnai-reroll-assets/"]',
    '[popover]:popover-open button[risu-btn^="lb-xnai-gen/"]',
    '[popover]:popover-open button[risu-btn^="lb-xnai-edit/"]',
    'button[risu-btn^="lb-xnai-draw-generate/"]',
  ].join(',');
  const DRAW_GENERATE_BUTTON_SELECTOR = 'button[risu-btn^="lb-xnai-draw-generate/"]';
  const EASY_EDIT_BUTTON_SELECTOR = 'button[risu-btn^="lb-xnai-edit/"]';
  const REGENERATE_MENU_BUTTON_SELECTOR = 'button[risu-btn^="lb-xnai-regenerate-all/"]';
  const ACTION_HIT_TOLERANCE_PX = 4;
  const ACTION_SCAN_BATCH_SIZE = 12;
  const ACTION_SIGNAL_DEDUP_MS = 400;
  const ACTION_BUTTON_SIGNAL_WAIT_MS = 45000;
  const CACHED_ACTION_RECT_TTL_MS = 60000;
  const ACTION_RECT_SNAPSHOT_DEBOUNCE_MS = 60;
  const RECENT_CLICK_MUTATION_WINDOW_MS = 5000;
  const OUTPUT_POLL_THROTTLE_MS = 500;
  const DELAYED_MENU_WATCH_MS = 180000;
  const DELAYED_MENU_DEBOUNCE_MS = 800;
  const EASY_EDIT_PENDING_MS = 5 * 60 * 1000;
  const EASY_EDIT_MODAL_DEBOUNCE_MS = 250;
  const TRANSIENT_FAILURE_KEEP_FLOATING_LIMIT = 3;
  const MAX_CONSECUTIVE_BACKGROUND_FAILURES = 10;
  const SIGNAL_LISTENER_OPTIONS = { capture: true, passive: true };
  const LOG = '[illust-status-v42]';
  const SETTINGS_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v4H4z"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M9 19v2m6-2v2"/></svg>';

  let endpointPrefill = '';
  let baseEndpoint = '';
  let endpointDraft = '';
  let endpointEditing = false;
  let pollMs = 1000;
  let discoveryPollMs = 2000;
  let signalWaitMs = 30000;
  let debugEnabled = false;
  let timer = null;
  let polling = false;
  let dashboardOpen = false;
  let dashboardPollPaused = false;
  let endpointGeneration = 0;
  let activePollId = 0;
  let activePollEndpointGen = 0;
  let watchEnabled = true;
  const isEndpointInputActive = () => (
    endpointEditing || document.activeElement?.id === 'lb-v42-endpoint'
  );
  let armedUntil = 0;
  let watchSawActive = false;
  let inactiveConfirmationPolls = 0;
  let lastSignature = '';
  let cachedMainDoc = null;
  let mainDocPromise = null;
  let mainDomPermissionGranted = false;
  let mainDomPermissionDenied = false;
  let floatingWindow = null;
  let floatingStatusBox = null;
  let floatingDomAttempted = false;
  let floatingDomError = '';
  let floatingUnavailableLogged = false;
  let floatingSignature = '';
  let lastFloatingLayoutKey = '';
  let lastFloatingStatusKey = '';
  let lastFloatingStructKey = '';
  let lastFloatingStatusPaintedAt = 0;
  let floatingRenderPromise = null;
  let floatingRenderQueued = false;
  let floatingRenderAllowPrompt = false;
  let completionTimer = null;
  let healthCheckedAt = 0;
  let generationInputHookRegistered = false;
  let generationProcessHookRegistered = false;
  let generationHookRegistered = false;
  let regenerationObserver = null;
  let signalBridgeInitPromise = null;
  let regenerationBinding = false;
  let illustrationSignalRoot = null;
  let illustrationSignalListenerId = '';
  let illustrationClickListenerId = '';
  let illustrationScrollEndListenerId = '';
  let regenerationBridgeUnavailableLogged = false;
  let lastActionButtonSignalAt = 0;
  let lastDocumentClickAt = 0;
  let cachedActionRects = [];
  let cachedActionRectsAt = 0;
  let actionRectSnapshotTimer = null;
  let lastPollStartedAt = 0;
  let discoveryEpoch = 0;
  let preSignalActiveIds = new Set();
  let consecutivePollFailures = 0;
  let lastOutputSignalAt = 0;
  let lastKnownMenuButtonCount = -1;
  let delayedMenuCheckTimer = null;
  let pendingEasyEditUntil = 0;
  let easyEditInputVisible = false;
  let easyEditModalCheckTimer = null;
  let endpointPersistWarning = '';
  let characterSyncTimer = null;
  let characterSyncPromise = null;
  let lastSynchronizedCharacterId = '';
  let lastSynchronizedCharacterIndex = '';
  let lastCharacterSyncError = '';
  const HEALTH_CACHE_MS = 5 * 60 * 1000;
  const PENDING_RENDER_DELAY_MS = 50;
  const HEALTH_PATH = '/api/illustration_context/bridge/health';
  const REQUIRED_BRIDGE_VERSION = 10;
  const FETCH_TIMEOUT_MS = 10000;
  const FAILED_BODY_LIMIT_CHARS = 16384;
  const FAILED_BODY_TIMEOUT_MS = 3000;
  const HTML_RESPONSE_RE = /^<!doctype\s+html|^<html[\s>]/i;
  // Risu's own server refuses to relay a request with these errors before contacting the address.
  const RISU_AUTH_ERROR_RE = /^(?:No auth header|Token Expired|Unknown Public Key|Unsupported Algorithm|Invalid Signature|Password incorrect)$/i;
  const RISU_LOGIN_STEPS = [
    'Risu 페이지를 새로고침하고, 로그인 화면이 나오면 다시 로그인하세요.',
    '이 화면을 다시 열고 「새로고침」을 누르세요.',
  ];
  const RISU_IMAGE_SETTING_PATH = 'Risu 설정 → 기타 봇 → 이미지 생성 → ComfyUI 요청 URL';
  const CONNECTION_STAGES = [
    { id: 'address', label: '주소 형식' },
    { id: 'reach', label: '외부 주소 응답' },
    { id: 'server', label: 'Comfy공방 서버 응답' },
    { id: 'version', label: '서버 기능 버전' },
    { id: 'data', label: '세션·봇 목록 조회' },
  ];
  const COMPLETION_CONFIRM_POLLS = 3;
  const COMPLETION_DISPLAY_MS = 8000;
  const CHARACTER_SYNC_DEBOUNCE_MS = 500;
  const PLUGIN_VERSION = '90';
  const REQUIRED_MODULE_VERSION = 80;
  const REQUIRED_MODULE_LABEL = `soya-v${REQUIRED_MODULE_VERSION}`;
  const MODULE_DOWNLOAD_URL = 'https://drive.proton.me/urls/VCVXPXN18M#pU3alCDwURvh';
  const LLM_RELAY_POLL_WAIT_MS = 25000;
  const LLM_RELAY_POLL_TIMEOUT_MS = 35000;
  const LLM_RELAY_EVENT_TIMEOUT_MS = 12000;
  const LLM_RELAY_MAX_CONCURRENT = 2;
  const LLM_RELAY_DELTA_FLUSH_MS = 180;
  const LLM_RELAY_DELTA_FLUSH_CHARS = 256;
  const LLM_RELAY_BACKOFF_MIN_MS = 3000;
  const LLM_RELAY_BACKOFF_MAX_MS = 15000;
  const llmRelayClientId = `risu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  let llmRelayGeneration = 0;
  let llmRelayRetryTimer = null;
  let llmRelayRetryResolve = null;
  let llmRelayActiveJobs = 0;
  const llmRelayActiveReaders = new Set();
  let llmRelayState = {
    status: 'off',
    connected: false,
    activeJobs: 0,
    completedCount: 0,
    errorCount: 0,
    lastModel: '',
    lastError: '',
    lastPollAt: 0,
  };
  const COMFY_PROMPT_PATH = '/prompt';
  const COMFY_API_PROMPT_PATH = '/api/prompt';
  const ILLUST_REQUEST_MARKERS = [
    { token: '__LB_ILLUST_CONTEXT_V1__', label: '삽화 생성' },
    { token: '__LB_ILLUST_RESULT_V1__', label: '결과 회수' },
    { token: '__LB_ILLUST_EASY_EDIT_V1__', label: '편하게 수정' },
  ];
  const TERMINAL_SESSION_STATES = new Set(['ready', 'error', 'failed', 'cancelled', 'canceled', 'missing']);
  const DASHBOARD_TABS = ['main', 'history', 'settings'];
  const manifestCache = new Map();
  const manifestFailureCache = new Map();
  const sessionTimings = new Map();
  const sessionCancelInFlight = new Set();
  const sessionCancelErrors = new Map();
  let pollAgainAfterCurrent = false;
  let activeDashboardTab = 'main';
  let lastDashboardHtml = '';
  let dashboardRenderPending = false;
  let dashboardPointerDown = false;
  let botSelectInteracting = false;
  let fetchLogPermissionGranted = false;
  let copyFeedback = '';
  let copyFeedbackTimer = null;
  let connectionCopyFeedback = '';
  let connectionCopyFeedbackTimer = null;
  let connectionDetailOpen = false;
  let moduleLinkCopyFeedback = '';
  let moduleLinkCopyFeedbackTimer = null;
  let moduleLinkModalEl = null;
  let moduleLinkModalRoot = null;
  let moduleLinkModalClickListenerId = null;
  let moduleLinkModalKeyListenerId = null;
  let moduleLinkModalCloseTimer = null;
  const MAX_KNOWN_MODELS = 30;
  let modelCopyFeedbackId = '';
  let modelCopyFeedbackTimer = null;
  let modelLookupState = {
    checking: false,
    checkedAt: 0,
    mainModel: '',
    subModel: '',
    note: '',
    error: '',
  };
  let imageEndpointCheck = {
    checking: false,
    checkedAt: 0,
    status: 'idle',
    detectedUrl: '',
    detectedOrigin: '',
    detectedPathname: '',
    requestKind: '',
    httpStatus: null,
    responseSummary: '',
    logCount: 0,
    error: '',
  };
  let settings = {
    endpoint: '',
    configured: false,
    floatingEnabled: true,
    floatingAlwaysVisible: false,
    floatingZIndex: FLOAT_Z_INDEX,
    floatingOffsetX: 14,
    floatingOffsetY: 14,
    llmRelayEnabled: false,
    yumiTranslatorCompat: false,
    knownModels: [],
  };
  let connectionCheck = {
    running: false,
    phase: '',
    source: '',
    endpoint: '',
    checkedAt: 0,
    responseMs: null,
    diagnosis: null,
  };
  let state = {
    online: false,
    error: '',
    checkedAt: 0,
    health: null,
    sessions: [],
  };
  let botState = {
    loading: false,
    saving: false,
    bots: [],
    selected: '',
    draft: '',
    error: '',
  };
  let simpleRosterState = {
    enabled: false,
    mode: '',
    revision: '',
  };
  let moduleVersionCheck = {
    checking: false,
    checkedAt: 0,
    status: 'idle',
    detectedVersion: null,
    detectedVersions: [],
    legacyBuild: false,
    operationMode: '',
    error: '',
  };
  let lastSyncedSimpleRosterKey = '';
  let lastSyncedSimpleRosterEncoded = '';
  let lastSimpleRosterPayload = null;
  let moduleYumiCompatEnabled = false;
  let lastSimpleRosterPollAt = 0;
  let simpleLiveSessionId = '';
  let simpleLiveDispatchedCount = 0;
  let simpleLiveCut0Raw = '';
  let simpleStrongWatchTimer = null;
  let simpleStrongWatchActive = false;
  let simpleStrongWatchToken = 0;
  let simpleStrongWatchStartedAt = 0;
  let simpleStrongSawStreaming = false;
  let simpleTurnBurstAt = 0;
  let simpleTurnPreparePromise = null;

  const errorText = (error) => String(error?.message || error || 'unknown error')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 500);

  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const safeNumber = (value, fallback = 0) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
  };

  const getArgument = async (name, fallback) => {
    try {
      const value = await Risuai.getArgument(name);
      return value === null || value === undefined || value === '' ? fallback : value;
    } catch (error) {
      console.warn(LOG, 'argument.read_failed', name, errorText(error));
      return fallback;
    }
  };

  const normalizeEndpoint = (value) => {
    const endpoint = String(value || '').trim().replace(/\/+$/, '');
    if (!endpoint) throw new Error('서버 HTTPS 주소를 입력하세요.');
    if (!/^https:\/\//i.test(endpoint)) throw new Error('서버 주소는 https://로 시작해야 합니다.');
    const parsed = new URL(endpoint);
    if (parsed.search || parsed.hash) throw new Error('서버 주소에는 쿼리 또는 # 조각을 넣을 수 없습니다.');
    const manifestLength = endpoint.length + '/s/'.length + LOOKUP_KEY_LENGTH
      + SLOT_MEDIA_QUERY_LENGTH;
    if (manifestLength > 120) {
      throw new Error(`Risu request URL 제한을 넘습니다: ${manifestLength}/120자`);
    }
    return endpoint;
  };

  const loadSettings = async () => {
    try {
      const stored = await Risuai.pluginStorage?.getItem?.(SETTINGS_KEY);
      if (stored && typeof stored === 'object') {
        settings = {
          endpoint: String(stored.endpoint || ''),
          configured: stored.configured === true,
          floatingEnabled: stored.floatingEnabled !== false,
          floatingAlwaysVisible: stored.floatingAlwaysVisible === true,
          floatingZIndex: Number.isFinite(Number(stored.floatingZIndex)) ? Number(stored.floatingZIndex) : FLOAT_Z_INDEX,
          floatingOffsetX: Number.isFinite(Number(stored.floatingOffsetX)) ? Number(stored.floatingOffsetX) : 14,
          floatingOffsetY: Number.isFinite(Number(stored.floatingOffsetY)) ? Number(stored.floatingOffsetY) : 14,
          llmRelayEnabled: stored.llmRelayEnabled === true,
          yumiTranslatorCompat: stored.yumiTranslatorCompat === true,
          knownModels: Array.isArray(stored.knownModels)
            ? [...new Set(stored.knownModels.map((item) => String(item || '').trim()).filter(Boolean))].slice(0, MAX_KNOWN_MODELS)
            : [],
        };
      }
    } catch (error) {
      console.warn(LOG, 'settings.load_failed', errorText(error));
    }
  };

  const saveSettings = async () => {
    try {
      await Risuai.pluginStorage?.setItem?.(SETTINGS_KEY, settings);
    } catch (error) {
      console.warn(LOG, 'settings.save_failed', errorText(error));
    }
  };

  const upsertDefaultVariable = (source, key, value) => {
    const lines = String(source || '').replace(/\r\n/g, '\n').split('\n');
    const prefix = `${key}=`;
    const out = [];
    let replaced = false;
    for (const line of lines) {
      if (line.startsWith(prefix)) {
        if (!replaced) out.push(`${prefix}${value}`);
        replaced = true;
      } else if (line !== '' || out.length > 0) {
        out.push(line);
      }
    }
    if (!replaced) out.push(`${prefix}${value}`);
    return out.join('\n').replace(/^\n+|\n+$/g, '');
  };

  const endpointDefaultVariables = (source, endpoint) => {
    let next = upsertDefaultVariable(source, ENDPOINT_VARIABLE_V2, endpoint);
    next = upsertDefaultVariable(next, ENDPOINT_VARIABLE_LEGACY, endpoint);
    return next;
  };

  const persistEndpointForCurrentCharacter = async (endpoint) => {
    if (typeof Risuai.getCharacter !== 'function' || typeof Risuai.setCharacter !== 'function') {
      throw new Error('현재 Risu에서 캐릭터 설정 저장 API를 사용할 수 없습니다.');
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const character = await Risuai.getCharacter();
      if (!character || typeof character !== 'object') throw new Error('현재 캐릭터를 찾을 수 없습니다.');
      const characterId = String(character.chaId || '');
      if (!characterId) throw new Error('현재 캐릭터의 안정 ID를 찾을 수 없습니다.');
      const next = endpointDefaultVariables(character.defaultVariables, endpoint);
      if (String(character.defaultVariables || '') === next) {
        return { changed: false, characterId };
      }

      // setCharacter() always targets the character selected at call time. Re-read
      // once so a navigation in progress cannot apply the previous snapshot to it.
      const latest = await Risuai.getCharacter();
      if (!latest || String(latest.chaId || '') !== characterId) continue;
      const latestNext = endpointDefaultVariables(latest.defaultVariables, endpoint);
      if (String(latest.defaultVariables || '') === latestNext) {
        return { changed: false, characterId };
      }
      latest.defaultVariables = latestNext;
      await Risuai.setCharacter(latest);
      return { changed: true, characterId };
    }
    throw new Error('캐릭터 전환이 끝나지 않아 서버 주소 동기화를 보류했습니다.');
  };

  const recordSynchronizedCharacter = async (characterId) => {
    lastSynchronizedCharacterId = String(characterId || '');
    if (typeof Risuai.getCurrentCharacterIndex === 'function') {
      try {
        lastSynchronizedCharacterIndex = String(await Risuai.getCurrentCharacterIndex() ?? '');
      } catch (_) {}
    }
  };

  const isCurrentCharacterAlreadySynced = async () => {
    if (!lastSynchronizedCharacterId && !lastSynchronizedCharacterIndex) return false;
    if (typeof Risuai.getCurrentCharacterIndex !== 'function') return false;
    try {
      const selected = String(await Risuai.getCurrentCharacterIndex() ?? '');
      if (!selected) return false;
      return (Boolean(lastSynchronizedCharacterIndex) && selected === lastSynchronizedCharacterIndex)
        || (Boolean(lastSynchronizedCharacterId) && selected === lastSynchronizedCharacterId);
    } catch (_) {
      return false;
    }
  };

  const synchronizeEndpointForCurrentCharacter = async (source) => {
    if (!settings.configured || !baseEndpoint) return false;
    while (characterSyncPromise) await characterSyncPromise;
    const task = (async () => {
      try {
        const result = await persistEndpointForCurrentCharacter(baseEndpoint);
        await recordSynchronizedCharacter(result.characterId);
        lastCharacterSyncError = '';
        endpointPersistWarning = '';
        if (result.changed || debugEnabled) {
          console.log(LOG, 'character_endpoint.synced', JSON.stringify({
            source,
            changed: result.changed,
            characterId: result.characterId,
            key: ENDPOINT_VARIABLE_V2,
          }));
        }
        return result.changed;
      } catch (error) {
        const message = errorText(error);
        if (message !== lastCharacterSyncError) {
          lastCharacterSyncError = message;
          console.warn(LOG, 'character_endpoint.sync_deferred', source, message);
        }
        if (dashboardOpen) {
          endpointPersistWarning = `현재 캐릭터에는 서버 주소를 반영하지 못했습니다: ${message}`;
        }
        return false;
      }
    })();
    characterSyncPromise = task;
    try {
      return await task;
    } finally {
      if (characterSyncPromise === task) characterSyncPromise = null;
    }
  };

  const scheduleEndpointSyncForCurrentCharacter = (source, delay = CHARACTER_SYNC_DEBOUNCE_MS) => {
    if (!settings.configured || !baseEndpoint) return;
    if (simpleStrongWatchActive) return;
    if (characterSyncTimer !== null) clearTimeout(characterSyncTimer);
    characterSyncTimer = setTimeout(async () => {
      characterSyncTimer = null;
      if (simpleStrongWatchActive) return;
      if (await isCurrentCharacterAlreadySynced()) return;
      void synchronizeEndpointForCurrentCharacter(source);
    }, delay);
  };

  const createConnectionError = (message, connection) => (
    Object.assign(new Error(message), { connection: connection || null })
  );

  const parseJsonOrNull = (text) => {
    try { return JSON.parse(text); } catch (_) { return null; }
  };

  // A name cut in half no longer matches the address mask, so drop the last partial word.
  const limitBodyText = (text, complete = true) => (
    complete && text.length <= FAILED_BODY_LIMIT_CHARS
      ? text
      : text.slice(0, FAILED_BODY_LIMIT_CHARS)
        .replace(/[^\s"'<>]*$/, (word) => (/^\d*$/.test(word) ? word : ''))
  );

  const readFailedResponseBody = async (response) => {
    let text = '';
    let payload = null;
    let reader = null;
    let timeoutId = null;
    let complete = false;
    const read = async () => {
      if (typeof TextDecoder === 'function' && typeof response?.body?.getReader === 'function') {
        reader = response.body.getReader();
        const decoder = new TextDecoder();
        while (text.length < FAILED_BODY_LIMIT_CHARS) {
          const { done, value } = await reader.read();
          if (done) {
            complete = true;
            break;
          }
          text += decoder.decode(value, { stream: true });
        }
      } else if (typeof response?.text === 'function') {
        text = String(await response.text() || '');
        complete = true;
      } else if (typeof response?.json === 'function') {
        payload = await response.json();
      }
    };
    try {
      await Promise.race([
        read().catch(() => {}),
        new Promise((resolve) => { timeoutId = setTimeout(resolve, FAILED_BODY_TIMEOUT_MS); }),
      ]);
    } finally {
      clearTimeout(timeoutId);
      if (reader) {
        try { void reader.cancel().catch(() => {}); } catch (_) {}
      }
    }
    payload = payload ?? parseJsonOrNull(text);
    // Text that parses as JSON arrived whole even if the stream never ended.
    return { text: limitBodyText(text, complete || payload !== null), payload };
  };

  const describeConnectionResponse = (response, text, payload, endpoint) => {
    const mask = (value) => maskConnectionText(value, endpoint);
    const header = (name) => {
      try {
        return mask(String(response?.headers?.get?.(name) || '').replace(/[^\x20-\x7e]/g, '')).slice(0, 80);
      } catch (_) {
        return '';
      }
    };
    const trimmed = String(text || '').trim();
    const plain = trimmed.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const statusNumber = Number(response?.status);
    const status = Number.isFinite(statusNumber) && statusNumber > 0 ? statusNumber : null;
    const isHtml = HTML_RESPONSE_RE.test(trimmed) || /text\/html/i.test(header('content-type'));
    const title = (trimmed.match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1] || '').trim();
    const codeMatch = status === null || status < 400
      ? null
      : plain.match(/\berror(?:\s+code)?\s*:?\s*(1\d{3})\b/i)
        || plain.match(/"error_code"\s*:\s*"?(1\d{3})\b/i);
    return {
      status,
      cloudflareCode: codeMatch ? codeMatch[1] : '',
      cfRay: header('cf-ray'),
      isHtml,
      loginPage: isHtml && /log\s?in|sign\s?in|로그인|cloudflare access|authenti|authoriz/i.test(title),
      // Risu's Node proxy reports its own connection failure as Express's plain "Error" page,
      // PocketRisu's as exactly {"error":"fetch failed"}.
      relayConnectFailed: status === 500 && ((isHtml && title === 'Error')
        || (typeof payload?.error === 'string' && Object.keys(payload).length === 1
          && payload.error.trim().toLowerCase() === 'fetch failed')),
      serverError: typeof payload?.error === 'string' ? payload.error.slice(0, 300) : '',
      summary: summarizeResponseText(trimmed || (payload ? JSON.stringify(payload) : ''), 'HTML 응답', mask),
    };
  };

  const fetchJson = async (pathname, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase();
    const targetEndpoint = String(options.endpoint || baseEndpoint || '');
    const requestOptions = {
      method,
      networkRoute: 'local_network',
      requestTimeoutMs: FETCH_TIMEOUT_MS,
      logFetch: false,
    };
    if (options.body !== undefined) {
      requestOptions.headers = { 'Content-Type': 'application/json' };
      requestOptions.body = JSON.stringify(options.body);
    }
    const startedAt = Date.now();
    const connectionInfo = (kind, details) => ({
      kind, pathname, elapsedMs: Date.now() - startedAt, ...details,
    });
    const networkError = (error) => createConnectionError(
      errorText(error),
      connectionInfo('network', {
        message: maskConnectionText(error?.message || error, targetEndpoint).replace(/\s+/g, ' ').slice(0, 300),
      }),
    );
    let response;
    try {
      response = await Risuai.nativeFetch(`${targetEndpoint}${pathname}`, {
        ...requestOptions,
      });
    } catch (error) {
      throw networkError(error);
    }
    if (!response?.ok) {
      const connection = connectionInfo('http');
      const { text, payload } = await readFailedResponseBody(response);
      throw createConnectionError(
        String(payload?.error || '') || `${pathname} HTTP ${response?.status ?? 'unknown'}`,
        { ...connection, ...describeConnectionResponse(response, text, payload, targetEndpoint) },
      );
    }
    let text = '';
    let value = null;
    if (typeof response.text === 'function') {
      try { text = await response.text(); }
      catch (error) { throw networkError(error); }
      value = parseJsonOrNull(text);
    } else {
      try { value = await response.json(); } catch (_) {}
    }
    if (!value || typeof value !== 'object') {
      throw createConnectionError(`${pathname} returned invalid JSON`, connectionInfo(
        'invalid_json',
        describeConnectionResponse(response, limitBodyText(text), value, targetEndpoint),
      ));
    }
    return value;
  };

  const matchIllustrationMarker = (value) => {
    if (typeof value !== 'string' || !value) return '';
    for (const entry of ILLUST_REQUEST_MARKERS) {
      if (value.includes(entry.token)) return entry.label;
    }
    return '';
  };

  const detectIllustrationRequestKind = (rawBody) => {
    let parsed = null;
    if (rawBody && typeof rawBody === 'object') {
      parsed = rawBody;
    } else if (typeof rawBody === 'string' && rawBody.trim()) {
      try {
        parsed = JSON.parse(rawBody);
        if (typeof parsed === 'string' && parsed.trim()) {
          try { parsed = JSON.parse(parsed); } catch (_) {}
        }
      } catch (_) {
        parsed = null;
      }
    }
    if (parsed && typeof parsed === 'object') {
      const direct = matchIllustrationMarker(parsed.prompt)
        || matchIllustrationMarker(parsed.input)
        || matchIllustrationMarker(parsed.instances?.[0]?.prompt);
      if (direct) return direct;
      if (parsed.prompt && typeof parsed.prompt === 'object') {
        try {
          const workflowHit = matchIllustrationMarker(JSON.stringify(parsed.prompt));
          if (workflowHit) return workflowHit;
        } catch (_) {}
      }
      return '';
    }
    if (typeof rawBody === 'string' && rawBody.trim()
      && !/"messages"\s*:/.test(rawBody)
      && !/"contents"\s*:/.test(rawBody)) {
      return matchIllustrationMarker(rawBody);
    }
    return '';
  };

  const summarizeResponseText = (rawText, untitledHtmlLabel, mask = (value) => value) => {
    const shorten = (value) => mask(value.replace(/[\r\n\t]+/g, ' ').trim()).slice(0, 180);
    let text = String(rawText || '').trim();
    if (!text) return '';
    const parsed = parseJsonOrNull(text);
    if (typeof parsed === 'string') {
      text = parsed.trim();
    } else if (parsed && typeof parsed === 'object') {
      const detail = parsed.error || parsed.detail || parsed.message;
      if (typeof detail === 'string' && detail.trim()) {
        return shorten(detail);
      }
      if (detail && typeof detail === 'object' && typeof detail.message === 'string') {
        return shorten(detail.message);
      }
    }
    if (HTML_RESPONSE_RE.test(text)) {
      const titleMatch = text.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
      const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
      return title ? `HTML 응답 (${mask(title)})` : untitledHtmlLabel;
    }
    return shorten(text);
  };

  const summarizeImageEndpointResponse = (rawResponse, httpStatus, rawError = '') => {
    if (httpStatus !== null && httpStatus >= 200 && httpStatus < 300) return '';
    if (rawResponse !== null && rawResponse !== undefined) {
      let text = '';
      if (typeof rawResponse === 'string') {
        text = rawResponse;
      } else {
        try { text = JSON.stringify(rawResponse); }
        catch (_) { text = String(rawResponse); }
      }
      const summary = summarizeResponseText(text, 'HTML 응답 (만료된 터널 또는 잘못된 주소 가능)');
      if (summary) return summary;
    }
    if (rawError) return errorText(rawError).slice(0, 180);
    return '';
  };

  const orderLogsNewestFirst = (logs) => {
    if (!Array.isArray(logs) || logs.length < 2) return Array.isArray(logs) ? logs : [];
    const firstTs = Number(logs[0]?.timestamp);
    const lastTs = Number(logs[logs.length - 1]?.timestamp);
    if (Number.isFinite(firstTs) && Number.isFinite(lastTs) && firstTs < lastTs) {
      return [...logs].reverse();
    }
    return logs;
  };

  const findLatestImageEndpointLog = (logs) => {
    const ordered = orderLogsNewestFirst(logs);
    let fallbackComfy = null;
    for (const entry of ordered) {
      if (!entry || typeof entry.url !== 'string' || !entry.url.trim()) continue;
      let parsedUrl;
      try {
        parsedUrl = new URL(entry.url);
      } catch (_) {
        continue;
      }
      const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
      const statusNumber = Number(entry.status);
      const httpStatus = Number.isFinite(statusNumber) && statusNumber > 0
        ? Math.trunc(statusNumber)
        : null;
      const requestKind = detectIllustrationRequestKind(entry.body);
      if (requestKind) {
        return {
          detectedUrl: `${parsedUrl.origin}${pathname}`,
          detectedOrigin: parsedUrl.origin.toLowerCase(),
          detectedPathname: pathname,
          requestKind,
          httpStatus,
          responseSummary: summarizeImageEndpointResponse(entry.response, httpStatus, entry.error),
        };
      }
      if (!fallbackComfy && (pathname === COMFY_PROMPT_PATH || pathname === COMFY_API_PROMPT_PATH)) {
        fallbackComfy = {
          detectedUrl: `${parsedUrl.origin}${pathname}`,
          detectedOrigin: parsedUrl.origin.toLowerCase(),
          detectedPathname: pathname,
          requestKind: 'ComfyUI 이미지 요청',
          httpStatus,
          responseSummary: summarizeImageEndpointResponse(entry.response, httpStatus, entry.error),
        };
      }
    }
    return fallbackComfy;
  };

  const compareImageEndpoint = (found, logCount) => {
    const base = {
      checking: false,
      checkedAt: Date.now(),
      detectedUrl: found?.detectedUrl || '',
      detectedOrigin: found?.detectedOrigin || '',
      detectedPathname: found?.detectedPathname || '',
      requestKind: found?.requestKind || '',
      httpStatus: found?.httpStatus ?? null,
      responseSummary: found?.responseSummary || '',
      logCount,
      error: '',
    };
    if (!found) return { ...base, status: 'not_found' };
    if (found.detectedPathname !== COMFY_PROMPT_PATH && found.detectedPathname !== COMFY_API_PROMPT_PATH) {
      return { ...base, status: 'wrong_provider' };
    }
    if (!settings.configured || !baseEndpoint) {
      return { ...base, status: 'plugin_unconfigured' };
    }
    let pluginUrl;
    try {
      pluginUrl = new URL(baseEndpoint);
    } catch (_) {
      return { ...base, status: 'plugin_unconfigured' };
    }
    const pluginOrigin = pluginUrl.origin.toLowerCase();
    const pluginPathname = pluginUrl.pathname.replace(/\/+$/, '');
    if (found.detectedPathname === COMFY_API_PROMPT_PATH
      || found.detectedOrigin !== pluginOrigin
      || pluginPathname !== '') {
      return { ...base, status: 'mismatch' };
    }
    if ((found.httpStatus !== null && (found.httpStatus < 200 || found.httpStatus >= 300))
      || (found.httpStatus === null && Boolean(found.responseSummary))) {
      return { ...base, status: 'match_http_error' };
    }
    return { ...base, status: 'match' };
  };

  const readRisuFetchLogs = async () => {
    if (typeof Risuai.getFetchLogs !== 'function') {
      return { supported: false, logs: null };
    }
    // Risu's permission dialog renders below the fullscreen plugin iframe (z-index 50 vs 1000).
    // Hide the iframe on the first check in a session so any consent dialog stays clickable.
    const shouldTemporarilyHide = dashboardOpen
      && !fetchLogPermissionGranted
      && typeof Risuai.hideContainer === 'function'
      && typeof Risuai.showContainer === 'function';
    if (shouldTemporarilyHide) {
      await Risuai.hideContainer();
    }
    try {
      const logs = await Risuai.getFetchLogs();
      if (Array.isArray(logs)) fetchLogPermissionGranted = true;
      return { supported: true, logs };
    } finally {
      if (shouldTemporarilyHide && dashboardOpen) {
        await Risuai.showContainer('fullscreen');
      }
    }
  };

  const checkImageEndpoint = async ({ forceRender = true } = {}) => {
    if (imageEndpointCheck.checking) return;
    imageEndpointCheck = { ...imageEndpointCheck, checking: true, error: '' };
    renderDashboard(forceRender);
    try {
      const result = await readRisuFetchLogs();
      if (!result.supported) {
        imageEndpointCheck = {
          ...imageEndpointCheck,
          checking: false,
          checkedAt: Date.now(),
          status: 'unsupported',
          error: '',
        };
      } else if (result.logs === null) {
        imageEndpointCheck = {
          ...imageEndpointCheck,
          checking: false,
          checkedAt: Date.now(),
          status: 'permission_denied',
          error: '',
        };
      } else {
        const logs = Array.isArray(result.logs) ? result.logs : [];
        const found = findLatestImageEndpointLog(logs);
        imageEndpointCheck = compareImageEndpoint(found, logs.length);
      }
    } catch (error) {
      imageEndpointCheck = {
        ...imageEndpointCheck,
        checking: false,
        checkedAt: Date.now(),
        status: 'error',
        error: errorText(error),
      };
    }
    renderDashboard(forceRender);
  };

  const describeEndpointAddress = (endpoint) => {
    let host = '';
    try { host = new URL(endpoint).hostname.toLowerCase(); } catch (_) {}
    const labels = host.split('.');
    let type = 'custom';
    let typeLabel = '직접 연결한 도메인';
    let suffix = labels.length > 1 ? `.${labels[labels.length - 1]}` : '';
    if (/(^|\.)trycloudflare\.com$/.test(host)) {
      type = 'random';
      typeLabel = '랜덤 주소 (trycloudflare.com)';
      suffix = '.trycloudflare.com';
    } else if (/(^|\.)ts\.net$/.test(host)) {
      type = 'tailscale';
      typeLabel = '고정 주소 (Tailscale ts.net)';
      suffix = '.ts.net';
    } else if (/^[\d.]+$/.test(host) || host.startsWith('[') || host === 'localhost') {
      typeLabel = 'IP 또는 내부 주소';
      suffix = '';
    }
    const visible = labels[0].slice(0, Math.min(2, Math.floor(labels[0].length / 3)));
    // Parent domains also identify a custom address, so mask those names as well.
    const names = type === 'custom' && suffix
      ? labels.slice(0, -1).map((_, index) => labels.slice(index).join('.'))
      : [host].filter(Boolean);
    return { names, type, typeLabel, maskedHost: host ? `${visible}***${suffix}` : '' };
  };

  // The server has no authentication, so shared diagnostics must never reveal its address.
  const maskConnectionText = (value, endpoint) => {
    const { names, maskedHost } = describeEndpointAddress(endpoint);
    let text = String(value || '').replace(/\b(?:https?|wss?):\/\/[^\s"'<>]+/gi, '(주소)');
    for (const name of names) {
      text = text.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), maskedHost);
    }
    return text
      .replace(/[a-z0-9-]+(?:\.[a-z0-9-]+)*(?=\.(?:trycloudflare\.com|ts\.net)\b)/gi, '***')
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '(IP)')
      .replace(/(?:[0-9a-f]{0,4}:){3,}[0-9a-f]{0,4}/gi, '(IP)');
  };

  const isConnectionTimeout = (info) => info?.kind === 'network'
    && (/time[d]?[ -]?out|abort/i.test(info.message || '') || info.elapsedMs >= FETCH_TIMEOUT_MS - 500);

  const isRisuAuthError = (info) => info?.status >= 400 && info.status < 500
    && RISU_AUTH_ERROR_RE.test(info.serverError || '');

  const diagnoseAddressFormat = (error) => {
    const message = errorText(error);
    return {
      stage: 'address',
      code: 'address_format',
      title: '입력한 주소를 사용할 수 없습니다',
      cause: /[가-힣]/.test(message) ? message : '주소 형식이 올바르지 않습니다.',
      steps: [
        'Comfy공방의 삽화 → 외부 연결에서 발급된 주소를 「복사」로 그대로 가져오세요.',
        '위 「서버 HTTPS 주소」에 붙여넣고 「저장 및 연결 확인」을 누르세요.',
      ],
      info: {},
    };
  };

  const diagnoseConnectionData = (failures) => {
    const info = failures[0].error?.connection || {};
    let reason = '서버 응답 형식이 예상과 다릅니다.';
    if (isConnectionTimeout(info)) reason = '제한 시간 안에 응답이 오지 않았습니다.';
    else if (info.kind === 'network' || info.relayConnectFailed) reason = '조회 도중 연결이 끊어졌습니다.';
    else if (isRisuAuthError(info)) reason = 'Risu 서버가 로그인 정보를 확인하지 못해 조회 요청을 보내지 않았습니다.';
    else if (info.status === 404) reason = '서버가 이 조회 기능을 지원하지 않을 가능성이 큽니다. (HTTP 404)';
    else if (info.kind === 'http') reason = `조회 요청이 오류로 끝났습니다. (HTTP ${info.status ?? '알 수 없음'})`;
    return {
      stage: 'data',
      code: `data_${failures.map((failure) => failure.id).join('_')}`,
      title: `서버에는 연결되었지만 ${failures.map((failure) => failure.label).join('과 ')}을 불러오지 못했습니다`,
      cause: `주소와 서버 연결은 정상입니다. ${reason}`,
      steps: isRisuAuthError(info) ? RISU_LOGIN_STEPS : [
        '잠시 후 「새로고침」을 눌러 다시 확인하세요.',
        '계속 실패하면 Comfy공방을 최신 버전으로 업데이트하고 다시 시작하세요.',
        '그래도 같으면 「진단 정보 복사」로 내용을 복사해 도움을 요청하세요.',
      ],
      info,
    };
  };

  const diagnoseConnection = (error, endpoint) => {
    const info = error?.connection || {};
    const { type } = describeEndpointAddress(endpoint);
    const result = (stage, code, title, cause, steps) => ({ stage, code, title, cause, steps, info });
    // Risu's relay or a proxy in front of Risu may have answered, so the address itself stays unconfirmed.
    const unknownResponder = (code, title, cause, steps) => ({
      ...result('server', code, title, cause, steps), reachUnknown: true,
    });
    const retryStep = '「새로고침」을 눌러 다시 확인하세요.';
    // Comfy공방 runs only one of the two addresses at a time.
    const issueStep = '주소가 없으면 「주소 발급」을 누르세요. 고정 주소가 연결되어 있으면 그 「연결 종료」를 먼저 눌러야 합니다.';
    // Older Comfy공방 versions show 「연결됨」 as soon as an address is issued.
    const newAddressStep = '새로 발급한 주소는 접속되기까지 몇 분 걸릴 수 있으니 그동안 「재발급」을 누르지 마세요. Comfy공방의 랜덤 주소에 「등록 대기 중」이 보이면 「연결됨」으로 바뀐 뒤 입력하세요. 이 표시 없이 바로 「연결됨」이 나오는 이전 버전에서는 몇 분 기다린 뒤 입력하세요.';
    const currentAddressSteps = [
      `Comfy공방에서 삽화 → 외부 연결 → 랜덤 주소를 열어 현재 주소를 복사하세요. ${issueStep}`,
      '주소가 그대로이거나 계속 실패하면 「재발급」을 누른 뒤 새 주소를 복사하세요.',
      newAddressStep,
      `복사한 주소를 위 「서버 HTTPS 주소」와 ${RISU_IMAGE_SETTING_PATH}에 붙여넣고 「저장 및 연결 확인」을 누르세요.`,
    ];
    // A new address without a DNS record fails exactly like an expired one, and reissuing restarts the wait.
    const unresolvedRandomTitle = '랜덤 주소에 연결하지 못했습니다';
    const unresolvedRandomCause = '방금 발급한 주소라면 아직 인터넷에 등록되는 중일 수 있고, 예전에 발급한 주소라면 만료되었거나 터널이 꺼져 있을 수 있습니다.';
    const unresolvedRandomSteps = [
      '방금 발급한 주소라면 「재발급」을 누르지 말고 몇 분 기다린 뒤 「새로고침」을 누르세요. 재발급하면 주소가 또 바뀌어 처음부터 다시 기다려야 합니다.',
      `Comfy공방의 삽화 → 외부 연결 → 랜덤 주소에 표시된 현재 주소가 위 「서버 HTTPS 주소」와 같은지 확인하세요. ${issueStep}`,
      `주소가 다르면 현재 주소를 위 「서버 HTTPS 주소」와 ${RISU_IMAGE_SETTING_PATH}에 붙여넣고 「저장 및 연결 확인」을 누르세요.`,
      '10분쯤 지나도 계속 실패할 때만 「재발급」을 누르고, 새 주소를 위 두 곳에 다시 붙여넣으세요.',
      newAddressStep,
    ];
    const restartSteps = type === 'random'
      ? [
        `다시 시작하면 랜덤 주소가 바뀝니다. 삽화 → 외부 연결 → 랜덤 주소에서 새 주소를 복사하세요. ${issueStep}`,
        newAddressStep,
        `새 주소를 위 「서버 HTTPS 주소」와 ${RISU_IMAGE_SETTING_PATH}에 붙여넣고 「저장 및 연결 확인」을 누르세요.`,
      ]
      : ['다시 시작한 뒤 「새로고침」을 누르세요.'];
    const tailscaleHostStep = 'Comfy공방 PC에서 Tailscale이 켜져 있고 로그인되어 있는지, Comfy공방의 삽화 → 외부 연결 → 고정 주소가 발급된 상태인지 확인하세요.';
    const switchToRandomSteps = [
      `웹 버전 Risu에서 계속 실패하면 삽화 → 외부 연결 → 랜덤 주소로 바꿔 보세요. 고정 주소가 연결되어 있으면 「연결 종료」를 먼저 누른 뒤 랜덤 주소에서 「주소 발급」을 누르세요. 새 주소는 위 「서버 HTTPS 주소」와 ${RISU_IMAGE_SETTING_PATH}에 모두 입력해야 합니다.`,
      newAddressStep,
    ];
    const customDnsSteps = [
      '위 「서버 HTTPS 주소」에 오타가 없는지 확인하세요.',
      '도메인을 사용한다면 DNS 설정이 터널을 가리키는지 확인하세요.',
    ];
    let reachSteps = [
      'Comfy공방이 실행 중인지 확인하세요.',
      '이 주소를 연결하는 터널 프로그램이 실행 중인지 확인하세요.',
      '터널이 Comfy공방의 외부 연결 포트(28202)를 가리키는지 확인하세요.',
      retryStep,
    ];
    if (type === 'random') {
      reachSteps = ['Comfy공방이 실행 중인지 확인하세요.', ...currentAddressSteps];
    } else if (type === 'tailscale') {
      reachSteps = [
        tailscaleHostStep,
        '지금 Risu를 여는 기기를 Comfy공방 PC와 같은 Tailscale 네트워크에 연결하세요. Risu를 직접 설치한 서버에서 쓰고 있다면 그 서버도 연결하세요.',
        retryStep,
        ...switchToRandomSteps,
      ];
    }
    const wrongAddressSteps = [
      '위 「서버 HTTPS 주소」가 Comfy공방의 삽화 → 외부 연결에서 발급된 주소와 같은지 확인하세요.',
      ...(type === 'custom' ? ['직접 연결한 도메인이면 Comfy공방의 외부 연결 포트(28202)를 가리키는지 확인하세요.'] : []),
      '주소가 맞다면 Comfy공방을 최신 버전으로 업데이트하고 다시 시작하세요.',
      '「저장 및 연결 확인」을 다시 누르세요.',
    ];

    if (info.kind === 'incompatible') {
      if (!info.recognized) {
        return result('server', 'not_comfy', 'Comfy공방이 아닌 다른 서버가 응답했습니다',
          '주소는 응답했지만 Comfy공방의 응답이 아닙니다. 다른 프로그램의 주소를 입력했을 가능성이 큽니다.',
          wrongAddressSteps);
      }
      const features = info.missingFeatures.join(', ');
      const versionCause = `주소와 서버 연결은 정상입니다. 서버 기능 버전은 ${info.serverVersion}이지만 다음 기능이 없거나 규격이 맞지 않습니다: ${features}.`;
      if (info.serverVersion >= REQUIRED_BRIDGE_VERSION && !features) {
        return result('server', 'not_ready', 'Comfy공방이 정상 상태가 아니라고 응답했습니다',
          '주소와 Comfy공방은 연결되었지만 서버가 아직 준비되지 않았을 가능성이 큽니다.',
          ['잠시 후 「새로고침」을 누르세요.', '계속 실패하면 Comfy공방을 다시 시작하세요.', ...restartSteps]);
      }
      if (info.serverVersion > REQUIRED_BRIDGE_VERSION) {
        return result('version', 'version_mismatch', '플러그인과 서버 버전이 서로 맞지 않습니다',
          `${versionCause} 플러그인 기준 버전은 ${REQUIRED_BRIDGE_VERSION}이며, 플러그인이 오래되었을 가능성이 큽니다.`,
          ['Risu의 플러그인 설정에서 이 플러그인을 업데이트하세요.', retryStep]);
      }
      return result('version', 'server_outdated', 'Comfy공방 업데이트가 필요합니다',
        info.serverVersion >= REQUIRED_BRIDGE_VERSION
          ? versionCause
          : `주소와 서버 연결은 정상입니다. 서버 기능 버전은 ${info.serverVersion || '확인 불가'}이며, 이 플러그인에는 ${REQUIRED_BRIDGE_VERSION} 이상이 필요합니다.${features ? ` 부족하거나 맞지 않는 기능: ${features}.` : ''}`,
        ['Comfy공방을 최신 버전으로 업데이트하세요.', 'Comfy공방을 완전히 종료한 뒤 다시 시작하세요.', ...restartSteps]);
    }

    if (isRisuAuthError(info)) {
      return unknownResponder('risu_auth', 'Risu 로그인을 다시 확인해야 합니다',
        'Risu 서버가 로그인 정보를 확인하지 못해 연결 요청을 보내지 않았고, 그래서 Comfy공방의 응답을 받지 못했습니다. 입력한 서버 주소의 문제가 아닐 가능성이 큽니다.',
        RISU_LOGIN_STEPS);
    }
    const relayTimeout = info.status === 504 && /^Proxy request (?:timed out|aborted)/i.test(info.serverError || '');
    if (relayTimeout || isConnectionTimeout(info)) {
      return result('reach', 'timeout', '제한 시간 안에 응답이 없습니다',
        `${relayTimeout ? 'Risu 중계 서버가 이 주소의 응답을 기다리다 중단했습니다.' : '주소에서 응답이 오지 않아 확인을 중단했습니다.'} 터널이나 Comfy공방이 멈췄거나 인터넷 연결이 느릴 가능성이 큽니다.`,
        reachSteps);
    }
    if (info.kind === 'network' && /사설망 직접 호출 불가/.test(info.message || '')) {
      return result('reach', 'local_blocked', '이 Risu에서는 내부망 주소에 연결할 수 없습니다',
        '웹 버전 Risu는 내부망 주소에 직접 접속할 수 없습니다.', currentAddressSteps);
    }
    if (info.relayConnectFailed) {
      const relayCause = 'Risu 중계 서버가 입력한 주소에 연결하지 못했습니다.';
      if (type === 'random') {
        return result('reach', 'relay_connect', unresolvedRandomTitle,
          `${relayCause} ${unresolvedRandomCause} Risu 서버의 인터넷 연결이나 DNS 문제일 수도 있습니다.`,
          unresolvedRandomSteps);
      }
      if (type === 'tailscale') {
        return result('reach', 'relay_connect', '주소에 접속하지 못했습니다',
          `${relayCause} Risu를 직접 설치한 서버가 Comfy공방 PC와 같은 Tailscale 네트워크에 연결되어 있지 않을 가능성이 큽니다. Comfy공방 PC나 고정 주소가 꺼져 있을 수도 있습니다.`, [
            'Risu를 직접 설치한 서버에서 Tailscale이 켜져 있고 Comfy공방 PC와 같은 네트워크에 연결되어 있는지 확인하세요.',
            tailscaleHostStep,
            retryStep,
            ...switchToRandomSteps,
          ]);
      }
      return result('reach', 'relay_connect', '주소에 접속하지 못했습니다',
        `${relayCause} 주소에 오타가 있거나 도메인(DNS) 또는 터널에 문제가 있을 가능성이 큽니다. Risu 서버의 인터넷 연결 문제일 수도 있습니다.`, [
          ...customDnsSteps,
          ...reachSteps,
        ]);
    }
    if (info.kind === 'network') {
      if (type === 'random') {
        return result('reach', 'network', unresolvedRandomTitle,
          `${unresolvedRandomCause} 인터넷 연결이나 Risu 서버 쪽 문제일 수도 있습니다.`,
          unresolvedRandomSteps);
      }
      let cause = '주소 이름(DNS), 보안 연결(TLS), 인터넷 연결 또는 터널에 문제가 있을 가능성이 큽니다.';
      if (type === 'tailscale') {
        cause = '지금 Risu를 여는 기기(또는 Risu를 직접 설치한 서버)가 같은 Tailscale 네트워크에 없거나 Comfy공방 PC가 꺼져 있을 가능성이 큽니다.';
      }
      return result('reach', 'network', '주소에 접속하지 못했습니다', cause, reachSteps);
    }
    if (info.cloudflareCode === '1016') {
      // Cloudflare could not resolve the name. A Worker-based Risu relay answers this for any unregistered address.
      if (type === 'random') {
        return result('reach', 'name_not_found', '랜덤 주소를 인터넷에서 찾지 못했습니다',
          `입력한 주소를 인터넷에서 찾지 못했습니다. ${unresolvedRandomCause} 주소를 잘못 입력했을 수도 있습니다.`,
          unresolvedRandomSteps);
      }
      if (type === 'tailscale') {
        return result('reach', 'name_not_found', '주소를 인터넷에서 찾지 못했습니다',
          '고정 주소는 보통 같은 Tailscale 네트워크 안에서만 접속되므로, 웹 버전 Risu의 중계 서버가 찾지 못했을 가능성이 큽니다. 주소를 잘못 입력했을 수도 있습니다.', [
            '위 「서버 HTTPS 주소」가 Comfy공방의 삽화 → 외부 연결 → 고정 주소와 같은지 확인하세요.',
            ...switchToRandomSteps,
          ]);
      }
      return result('reach', 'name_not_found', '주소가 Comfy공방까지 연결되지 않습니다',
        'Cloudflare가 이 주소 또는 주소가 가리키는 서버를 DNS에서 찾지 못했습니다. 주소에 오타가 있거나 도메인의 DNS 레코드 또는 터널의 호스트 이름 설정이 잘못되었을 가능성이 큽니다.', [
          ...customDnsSteps,
          '터널에 등록한 호스트 이름이 이 주소와 같은지 확인하세요.',
          retryStep,
        ]);
    }
    if (info.status === 530 || info.cloudflareCode === '1033') {
      if (type === 'random' && info.cloudflareCode !== '1033') {
        return result('reach', 'tunnel_unknown', unresolvedRandomTitle,
          `Cloudflare가 이 주소에 연결하지 못했지만 정확한 원인은 확인할 수 없습니다. ${unresolvedRandomCause}`,
          unresolvedRandomSteps);
      }
      if (type === 'random') {
        return result('reach', 'tunnel_down', '랜덤 주소가 연결되지 않습니다',
          '랜덤 주소가 만료되었거나 터널이 꺼져 있을 가능성이 큽니다. 랜덤 주소는 새로 발급하거나 Comfy공방을 다시 시작하면 바뀝니다.',
          currentAddressSteps);
      }
      return result('reach', 'tunnel_down', '주소가 Comfy공방까지 연결되지 않습니다',
        '터널 또는 원본 서버에 연결할 수 없습니다. 터널 프로그램이나 Comfy공방이 꺼져 있을 가능성이 큽니다.',
        reachSteps);
    }
    if (info.status === 503 && /외부 연결 서버를 종료/.test(info.serverError || '')) {
      return result('server', 'shutting_down', 'Comfy공방이 종료되는 중입니다',
        '주소는 연결되었지만 Comfy공방이 외부 연결을 종료하고 있다고 응답했습니다.',
        ['Comfy공방이 완전히 종료된 뒤 다시 시작하세요.', ...restartSteps]);
    }
    if (info.status === 503 && /삽화 서버에 연결할 수 없습니다/.test(info.serverError || '')) {
      return result('server', 'worker_down', 'Comfy공방의 삽화 서버가 응답하지 않습니다',
        '주소와 Comfy공방은 연결되었지만 내부 삽화 서버가 아직 시작 중이거나 멈췄을 가능성이 큽니다.', [
          '잠시 기다린 뒤 「새로고침」을 누르세요.',
          '계속 실패하면 Comfy공방을 다시 시작하세요.',
          ...(type === 'random' ? restartSteps : []),
        ]);
    }
    if (info.status >= 502 && info.status <= 529) {
      return unknownResponder('origin_down', 'Comfy공방까지 연결하지 못했습니다',
        `Comfy공방이 꺼져 있거나 시작 중일 가능성이 큽니다. Risu 중계 서버 또는 Risu 앞의 프록시에서 생긴 일시 오류일 수도 있습니다. (HTTP ${info.status})`,
        reachSteps);
    }
    if (info.status === 401 || info.status === 403 || (info.status >= 300 && info.status < 400) || info.loginPage) {
      return unknownResponder('access_gate', '로그인 또는 접근 제한에 막혔습니다',
        `입력한 주소나 Risu 서버 앞에 로그인 화면 또는 접근 제한이 있을 가능성이 큽니다. Risu 로그인이 만료되었을 수도 있습니다. (HTTP ${info.status})`, [
          'Risu를 새로고침해 로그인 상태를 확인하세요.',
          wrongAddressSteps[0],
          ...(type === 'custom' ? ['직접 연결한 도메인에 로그인·접근 제한이 걸려 있으면 해제하세요.'] : []),
          retryStep,
        ]);
    }
    if (info.status === 404) {
      return unknownResponder('not_found', 'Comfy공방의 연결 확인 기능을 찾지 못했습니다',
        '다른 서버의 주소이거나 Comfy공방이 오래된 버전일 가능성이 큽니다. Risu 중계 서버의 오류일 수도 있습니다. (HTTP 404)', wrongAddressSteps);
    }
    if (info.kind === 'invalid_json') {
      return unknownResponder('not_comfy', 'Comfy공방이 아닌 응답을 받았습니다',
        `${info.isHtml ? '연결 확인 결과 대신 웹페이지가 돌아왔습니다' : '돌아온 응답을 읽을 수 없습니다'}. 다른 서버의 주소이거나 입력한 주소 또는 Risu 서버 앞에 안내·로그인 화면이 있을 가능성이 큽니다.`,
        wrongAddressSteps);
    }
    return unknownResponder('http_error', 'Comfy공방까지 연결하지 못했습니다',
      `연결 확인 요청이 오류로 끝났습니다. Comfy공방, 입력한 주소의 터널 또는 Risu 중계 서버의 일시 오류일 수 있습니다.${info.status ? ` (HTTP ${info.status})` : ''}`,
      ['잠시 후 「새로고침」을 누르세요.', ...wrongAddressSteps]);
  };

  const beginConnectionCheck = (source) => {
    connectionDetailOpen = false;
    connectionCheck = {
      running: true,
      phase: 'health',
      source,
      endpoint: baseEndpoint,
      checkedAt: 0,
      responseMs: null,
      diagnosis: null,
    };
    return connectionCheck;
  };

  const recordConnectionCheck = ({ manual, diagnosis, responseMs, healthRequested }) => {
    const previous = connectionCheck;
    if (!manual) {
      if (previous.running) return;
      // Repeated background results keep the first record so the open dashboard stays still.
      const unchanged = previous.checkedAt > 0 && previous.endpoint === baseEndpoint
        && previous.diagnosis?.code === diagnosis?.code
        && previous.diagnosis?.info?.status === diagnosis?.info?.status;
      if (unchanged && (diagnosis || !healthRequested)) return;
    }
    connectionCheck = {
      running: false,
      phase: '',
      source: manual ? previous.source : 'auto',
      endpoint: baseEndpoint,
      checkedAt: Date.now(),
      responseMs,
      diagnosis,
    };
  };

  const connectionStageStatuses = () => {
    const { running, phase, diagnosis } = connectionCheck;
    const currentId = running ? (phase === 'data' ? 'data' : 'reach') : diagnosis?.stage;
    const currentIndex = CONNECTION_STAGES.findIndex((stage) => stage.id === currentId);
    return CONNECTION_STAGES.map((stage, index) => {
      if (diagnosis?.reachUnknown && stage.id === 'reach') return { ...stage, tone: '', text: '확인 안 함' };
      if (currentIndex < 0 || index < currentIndex) return { ...stage, tone: 'ok', text: '통과' };
      if (index > currentIndex) return { ...stage, tone: '', text: running ? '대기 중' : '확인 안 함' };
      return running
        ? { ...stage, tone: 'working', text: '확인 중' }
        : { ...stage, tone: 'error', text: '실패' };
    });
  };

  // The sv-SE locale prints local time as YYYY-MM-DD HH:mm:ss.
  const formatConnectionTime = (timestamp) => new Date(timestamp).toLocaleString('sv-SE');

  const buildConnectionReport = () => {
    const { diagnosis, checkedAt, responseMs, endpoint } = connectionCheck;
    const info = diagnosis?.info || {};
    const address = describeEndpointAddress(endpoint);
    const elapsedMs = info.elapsedMs ?? responseMs;
    const failedStage = CONNECTION_STAGES.find((stage) => stage.id === diagnosis?.stage);
    const lines = [
      'soya comfy manager 연결 진단',
      `플러그인 버전: v${PLUGIN_VERSION}`,
      `확인 시각: ${formatConnectionTime(checkedAt)}`,
      `결과: ${failedStage ? `${failedStage.label} 실패 (${diagnosis.title})` : '모두 통과'}`,
      diagnosis?.code ? `진단 코드: ${diagnosis.code}` : '',
      `단계: ${connectionStageStatuses().map((stage) => `${stage.label}=${stage.text}`).join(', ')}`,
      `주소 종류: ${address.typeLabel}`,
      address.maskedHost ? `주소: ${address.maskedHost}` : '',
      Number.isFinite(elapsedMs) ? `소요 시간: ${elapsedMs}ms` : '',
      info.pathname ? `요청: ${info.pathname}` : '',
      info.status ? `HTTP 상태: ${info.status}` : '',
      info.cloudflareCode ? `Cloudflare 코드: ${info.cloudflareCode}` : '',
      info.cfRay ? `cf-ray (입력한 주소 또는 Risu 앞의 Cloudflare): ${info.cfRay}` : '',
      info.serverVersion ? `서버 기능 버전: ${info.serverVersion}` : '',
      info.missingFeatures?.length ? `부족하거나 맞지 않는 기능: ${info.missingFeatures.join(', ')}` : '',
      info.summary || info.message ? `응답 요약: ${info.summary || info.message}` : '',
    ];
    return lines.filter(Boolean).map((line) => maskConnectionText(line, endpoint).slice(0, 300)).join('\n');
  };

  const copyTextToClipboard = async (text) => {
    const value = String(text || '');
    if (!value) return false;
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch (_) {}
    if (!copied && typeof document?.execCommand === 'function') {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        copied = document.execCommand('copy') === true;
      } catch (_) {
        copied = false;
      } finally {
        textarea.remove();
      }
    }
    return copied;
  };

  const copyPluginEndpoint = async () => {
    if (!settings.configured || !baseEndpoint) return;
    const copied = await copyTextToClipboard(baseEndpoint);
    copyFeedback = copied ? '주소 복사됨' : '위 주소칸 선택됨 (Ctrl+C)';
    if (copyFeedbackTimer !== null) clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = setTimeout(() => {
      copyFeedbackTimer = null;
      copyFeedback = '';
      renderDashboard();
    }, 2500);
    renderDashboard(true);
    if (!copied) {
      const endpointInput = document.getElementById('lb-v42-endpoint');
      if (endpointInput && typeof endpointInput.select === 'function') {
        endpointInput.focus();
        endpointInput.select();
      }
    }
  };

  const copyConnectionReport = async () => {
    if (!connectionCheck.checkedAt) return;
    const copied = await copyTextToClipboard(buildConnectionReport());
    connectionCopyFeedback = copied ? '진단 정보 복사됨' : '복사 실패 · 아래 내용 직접 선택';
    if (!copied) connectionDetailOpen = true;
    if (connectionCopyFeedbackTimer !== null) clearTimeout(connectionCopyFeedbackTimer);
    connectionCopyFeedbackTimer = setTimeout(() => {
      connectionCopyFeedbackTimer = null;
      connectionCopyFeedback = '';
      renderDashboard();
    }, 2500);
    renderConnectionCheck();
  };

  const copyModuleDownloadUrl = async (customMessage = '') => {
    const copied = await copyTextToClipboard(MODULE_DOWNLOAD_URL);
    moduleLinkCopyFeedback = customMessage || (copied ? '링크 복사됨' : '복사 실패');
    if (moduleLinkCopyFeedbackTimer !== null) clearTimeout(moduleLinkCopyFeedbackTimer);
    moduleLinkCopyFeedbackTimer = setTimeout(() => {
      moduleLinkCopyFeedbackTimer = null;
      moduleLinkCopyFeedback = '';
      renderDashboard();
    }, 3000);
    renderDashboard(true);
    return copied;
  };

  const closeModuleDownloadModal = async () => {
    if (moduleLinkModalCloseTimer !== null) {
      clearTimeout(moduleLinkModalCloseTimer);
      moduleLinkModalCloseTimer = null;
    }
    const root = moduleLinkModalRoot;
    const clickId = moduleLinkModalClickListenerId;
    const keyId = moduleLinkModalKeyListenerId;
    const modal = moduleLinkModalEl;
    moduleLinkModalRoot = null;
    moduleLinkModalClickListenerId = null;
    moduleLinkModalKeyListenerId = null;
    moduleLinkModalEl = null;
    if (root && clickId) {
      try { await root.removeEventListener('click', clickId, SIGNAL_LISTENER_OPTIONS); } catch (_) {}
    }
    if (root && keyId) {
      try { await root.removeEventListener('keydown', keyId, false); } catch (_) {}
    }
    if (modal) {
      try { await modal.remove(); } catch (_) {}
      releaseSafe(modal);
    }
    const cleanupRoot = root || cachedMainDoc;
    if (cleanupRoot) {
      try {
        const strays = await cleanupRoot.querySelectorAll(`.${MODULE_LINK_MODAL_CLASS}`);
        try {
          const count = await strays.length();
          for (let i = 0; i < count; i += 1) {
            const el = await strays.at(i);
            if (el) {
              try { await el.remove(); } catch (_) {}
              releaseSafe(el);
            }
          }
        } finally {
          releaseSafe(strays);
        }
      } catch (_) {}
    }
  };

  const openModuleDownloadLink = async () => {
    try {
      if (typeof window !== 'undefined' && typeof window.open === 'function') {
        const opened = window.open(MODULE_DOWNLOAD_URL, '_blank', 'noopener,noreferrer');
        if (opened && !opened.closed) return;
      }
    } catch (_) {}

    await closeModuleDownloadModal();
    const root = await getMainDocument({ allowPromptBehindDashboard: true });
    if (!root) {
      const copied = await copyModuleDownloadUrl('새 탭 차단됨 · 링크 복사됨');
      if (!copied) await copyModuleDownloadUrl('권한 필요 · 위 링크 복사');
      return;
    }
    let body = null;
    let modal = null;
    try {
      body = await root.querySelector('body');
      if (!body) throw new Error('main DOM body unavailable');
      modal = await root.createElement('div');
      await modal.addClass(MODULE_LINK_MODAL_CLASS);
      const modalZIndex = Math.max(MODULE_LINK_MODAL_Z_INDEX, safeNumber(settings.floatingZIndex) + 10);
      await Promise.all([
        modal.setStyle('position', 'fixed'),
        modal.setStyle('inset', '0'),
        modal.setStyle('zIndex', String(modalZIndex)),
        modal.setStyle('display', 'flex'),
        modal.setStyle('alignItems', 'center'),
        modal.setStyle('justifyContent', 'center'),
        modal.setStyle('padding', '16px'),
        modal.setStyle('background', 'rgb(5 8 15 / 72%)'),
        modal.setStyle('backdropFilter', 'blur(4px)'),
        modal.setStyle('boxSizing', 'border-box'),
      ]);
      const escapedUrl = escapeHtml(MODULE_DOWNLOAD_URL);
      await modal.setInnerHTML(
        `<div style="width:min(460px,100%);border:1px solid #2b3854;border-radius:14px;background:#121824;color:#e6edf7;padding:18px;box-shadow:0 16px 40px rgb(0 0 0 / 55%);font:13px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;box-sizing:border-box">`
        + `<div style="font-size:15px;font-weight:700;color:#f8fafc;margin-bottom:6px">SOYA 삽화 모듈 다운로드 (${escapeHtml(REQUIRED_MODULE_LABEL)})</div>`
        + `<div style="font-size:12.5px;color:#9eb0cc;margin-bottom:12px">아래 버튼을 누르면 새 탭에서 모듈 다운로드 페이지가 열립니다.</div>`
        + `<div style="padding:9px 11px;border:1px solid #232f45;border-radius:9px;background:#0c111b;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:#cbd5e1;overflow-wrap:anywhere;margin-bottom:14px">${escapedUrl}</div>`
        + `<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">`
        + `<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;padding:9px 14px;border-radius:9px;border:1px solid #3b82f6;background:#2563eb;color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;cursor:pointer">새 탭에서 열기 ↗</a>`
        + `<button type="button" style="padding:9px 14px;border-radius:9px;border:1px solid #33415c;background:#1b2333;color:#e2e8f0;font-size:13px;font-weight:600;cursor:pointer">닫기</button>`
        + `</div></div>`
      );
      await body.appendChild(modal);
      const sanitizedHtml = String(await modal.getInnerHTML() || '');
      if (!/\btarget=["']_blank["']/i.test(sanitizedHtml) || !sanitizedHtml.includes(MODULE_DOWNLOAD_URL)) {
        try { await modal.remove(); } catch (_) {}
        releaseSafe(modal);
        modal = null;
        await copyModuleDownloadUrl('새 탭 미지원 · 링크 복사됨');
        return;
      }
      moduleLinkModalEl = modal;
      moduleLinkModalRoot = root;
      modal = null;

      try {
        const focusLink = await moduleLinkModalEl.querySelector('a');
        if (focusLink) {
          try { await focusLink.focus(); } catch (_) {}
          releaseSafe(focusLink);
        }
      } catch (_) {}

      const clickHandler = async (event) => {
        if (!moduleLinkModalEl) return;
        if (event?.button !== undefined && event.button !== 0) return;
        const clientX = Number(event?.clientX);
        const clientY = Number(event?.clientY);
        if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
        const currentModal = moduleLinkModalEl;
        let closeBtn = null;
        let linkEl = null;
        try {
          closeBtn = await currentModal.querySelector('button');
          if (closeBtn) {
            const closeRect = await closeBtn.getBoundingClientRect().catch(() => null);
            if (pointHitsRect(clientX, clientY, closeRect)) {
              void closeModuleDownloadModal();
              return;
            }
          }
          linkEl = await currentModal.querySelector('a');
          if (linkEl) {
            const linkRect = await linkEl.getBoundingClientRect().catch(() => null);
            if (pointHitsRect(clientX, clientY, linkRect)) {
              if (moduleLinkModalCloseTimer !== null) clearTimeout(moduleLinkModalCloseTimer);
              moduleLinkModalCloseTimer = setTimeout(() => {
                moduleLinkModalCloseTimer = null;
                void closeModuleDownloadModal();
              }, 150);
            }
          }
        } catch (_) {} finally {
          releaseSafe(closeBtn);
          releaseSafe(linkEl);
        }
      };

      const keyHandler = (event) => {
        if (event?.key === 'Escape') {
          void closeModuleDownloadModal();
        }
      };

      moduleLinkModalClickListenerId = await root.addEventListener('click', clickHandler, SIGNAL_LISTENER_OPTIONS);
      moduleLinkModalKeyListenerId = await root.addEventListener('keydown', keyHandler, false);
    } catch (_) {
      if (modal) {
        try { await modal.remove(); } catch (_) {}
        releaseSafe(modal);
      }
      await closeModuleDownloadModal();
      await copyModuleDownloadUrl('새 탭 열기 실패 · 링크 복사됨');
    } finally {
      releaseSafe(body);
    }
  };

  const sanitizeModelIdCandidate = (value) => {
    const clean = String(value || '').trim();
    if (!clean) return '';
    if (clean === '{{model}}' || clean === '{{axmodel}}') return '';
    if (clean === 'Risu 메인 모델' || clean === 'Risu 보조 모델') return '';
    return clean;
  };

  const rememberKnownModels = async (candidates) => {
    const incoming = [];
    for (const raw of Array.isArray(candidates) ? candidates : [candidates]) {
      const clean = sanitizeModelIdCandidate(raw);
      if (clean && !incoming.includes(clean)) incoming.push(clean);
    }
    if (!incoming.length) return 0;
    const current = Array.isArray(settings.knownModels) ? settings.knownModels : [];
    let addedCount = 0;
    for (const id of incoming) {
      if (!current.includes(id)) addedCount += 1;
    }
    const merged = [...incoming, ...current.filter((id) => !incoming.includes(id))].slice(0, MAX_KNOWN_MODELS);
    const changed = merged.length !== current.length || merged.some((id, index) => id !== current[index]);
    if (changed) {
      settings.knownModels = merged;
      await saveSettings();
    }
    return addedCount;
  };

  const copyModelId = async (modelId) => {
    const clean = String(modelId || '').trim();
    if (!clean) return;
    const copied = await copyTextToClipboard(clean);
    modelCopyFeedbackId = copied ? clean : '';
    if (!copied) {
      modelLookupState = {
        ...modelLookupState,
        error: '클립보드 복사에 실패했습니다. 모델 ID 텍스트를 직접 선택해 복사하세요.',
      };
    }
    if (modelCopyFeedbackTimer !== null) clearTimeout(modelCopyFeedbackTimer);
    modelCopyFeedbackTimer = setTimeout(() => {
      modelCopyFeedbackTimer = null;
      modelCopyFeedbackId = '';
      renderDashboard();
    }, 2200);
    renderDashboard(true);
  };

  const removeKnownModel = async (modelId) => {
    const target = String(modelId || '').trim();
    if (!target || !Array.isArray(settings.knownModels)) return;
    const next = settings.knownModels.filter((item) => item !== target);
    if (next.length === settings.knownModels.length) return;
    settings.knownModels = next;
    await saveSettings();
    renderDashboard(true);
  };

  const clearKnownModels = async () => {
    if (!Array.isArray(settings.knownModels) || settings.knownModels.length === 0) return;
    settings.knownModels = [];
    modelLookupState = { ...modelLookupState, note: '기억된 모델 목록을 비웠습니다.', error: '' };
    await saveSettings();
    renderDashboard(true);
  };

  const inspectCurrentRisuModels = async () => {
    if (modelLookupState.checking) return;
    if (typeof Risuai?.parseRisuChat !== 'function') {
      modelLookupState = {
        ...modelLookupState,
        checking: false,
        checkedAt: Date.now(),
        note: '',
        error: '현재 Risu 환경에서 parseRisuChat API를 지원하지 않아 현재 모델 ID를 읽을 수 없습니다.',
      };
      renderDashboard(true);
      return;
    }
    modelLookupState = { ...modelLookupState, checking: true, note: '', error: '' };
    renderDashboard(true);
    try {
      const [rawMain, rawSub] = await Promise.all([
        Risuai.parseRisuChat('{{model}}'),
        Risuai.parseRisuChat('{{axmodel}}'),
      ]);
      const mainModel = sanitizeModelIdCandidate(rawMain);
      const subModel = sanitizeModelIdCandidate(rawSub);
      const found = [mainModel, subModel].filter(Boolean);
      const added = await rememberKnownModels(found);
      modelLookupState = {
        checking: false,
        checkedAt: Date.now(),
        mainModel,
        subModel,
        note: found.length
          ? `현재 Risu 모델 ID를 확인했습니다${added > 0 ? ` (새로 ${added}개 기록됨)` : ''}.`
          : '현재 선택된 모델 ID를 확인할 수 없었습니다.',
        error: '',
      };
    } catch (error) {
      const raw = errorText(error);
      const needsChat = /No character selected|No active chat found/i.test(raw);
      modelLookupState = {
        ...modelLookupState,
        checking: false,
        checkedAt: Date.now(),
        note: '',
        error: needsChat
          ? '캐릭터 채팅을 연 상태에서 누르면 현재 메인·보조 모델의 정확한 ID를 읽을 수 있습니다.'
          : `현재 모델 ID 확인 실패: ${raw}`,
      };
    }
    renderDashboard(true);
  };

  const inspectModelsFromFetchLogs = async () => {
    if (modelLookupState.checking) return;
    modelLookupState = { ...modelLookupState, checking: true, note: '', error: '' };
    renderDashboard(true);
    try {
      const result = await readRisuFetchLogs();
      if (!result.supported) {
        modelLookupState = {
          ...modelLookupState,
          checking: false,
          checkedAt: Date.now(),
          note: '',
          error: '현재 Risu 환경에서 요청 로그 조회(getFetchLogs)를 지원하지 않습니다.',
        };
      } else if (result.logs === null) {
        modelLookupState = {
          ...modelLookupState,
          checking: false,
          checkedAt: Date.now(),
          note: '',
          error: 'Risu 요청 로그 조회 권한이 거부되었습니다. 다시 눌러 권한을 허용해 주세요.',
        };
      } else {
        const ordered = orderLogsNewestFirst(Array.isArray(result.logs) ? result.logs : []);
        const found = [];
        for (const entry of ordered) {
          const rawUrl = String(entry?.url || '').trim();
          if (!rawUrl.startsWith('plugin://')) continue;
          const providerName = rawUrl.slice('plugin://'.length).trim();
          if (!providerName) continue;
          const modelId = providerName.startsWith('pluginmodel:::')
            ? providerName
            : `pluginmodel:::${providerName}`;
          if (!found.includes(modelId)) found.push(modelId);
        }
        const added = await rememberKnownModels(found);
        modelLookupState = {
          ...modelLookupState,
          checking: false,
          checkedAt: Date.now(),
          note: found.length
            ? `최근 호출 로그에서 플러그인 모델 ${found.length}개를 확인했습니다${added > 0 ? ` (새로 ${added}개 기록됨)` : ''}.`
            : '최근 요청 로그에서 플러그인 모델(Provider Manager 등) 호출 기록을 찾지 못했습니다.',
          error: '',
        };
      }
    } catch (error) {
      modelLookupState = {
        ...modelLookupState,
        checking: false,
        checkedAt: Date.now(),
        note: '',
        error: `로그 모델 조회 실패: ${errorText(error)}`,
      };
    }
    renderDashboard(true);
  };

  const normalizeBotPayload = (payload) => {
    const bots = [];
    const seen = new Set();
    for (const raw of Array.isArray(payload?.bots) ? payload.bots : []) {
      const name = String(raw || '').trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      bots.push(name);
    }
    const selected = String(payload?.bot_selected || '').trim();
    return { bots, selected };
  };

  const loadBotSelection = async () => {
    if (!settings.configured || !baseEndpoint) return;
    const myEndpointGen = endpointGeneration;
    const myEndpoint = baseEndpoint;
    botState = { ...botState, loading: true, error: '' };
    renderDashboard();
    try {
      const payload = await fetchJson('/api/illustration_context/bridge/bots', { endpoint: myEndpoint });
      if (myEndpointGen !== endpointGeneration) return;
      const normalized = normalizeBotPayload(payload);
      botState = {
        loading: false,
        saving: false,
        bots: normalized.bots,
        selected: normalized.selected,
        draft: normalized.selected,
        error: '',
      };
      void syncSimpleRoster('bot-selection', { force: true });
    } catch (error) {
      if (myEndpointGen !== endpointGeneration) return;
      botState = { ...botState, loading: false, saving: false, error: errorText(error) };
    }
    renderDashboard();
  };

  const saveBotSelection = async (selected) => {
    const previous = botState.selected;
    botState = { ...botState, saving: true, draft: selected, error: '' };
    renderDashboard(true);
    try {
      const payload = await fetchJson('/api/illustration_context/bridge/bots', {
        method: 'POST',
        body: { bot_selected: selected },
      });
      const normalized = normalizeBotPayload(payload);
      botState = {
        loading: false,
        saving: false,
        bots: normalized.bots,
        selected: normalized.selected,
        draft: normalized.selected,
        error: '',
      };
      void syncSimpleRoster('bot-selection', { force: true });
    } catch (error) {
      botState = {
        ...botState,
        saving: false,
        selected: previous,
        draft: previous,
        error: errorText(error),
      };
    }
    renderDashboard(true);
  };

  const exactSlots = (detail) => {
    if (!Array.isArray(detail?.items)) return [];
    const slots = [];
    const seen = new Set();
    for (const item of detail.items) {
      const slot = Number(item?.slot);
      if (!Number.isInteger(slot) || slot < -1 || seen.has(slot)) continue;
      seen.add(slot);
      slots.push(slot);
    }
    return slots;
  };

  const enrichSession = async (summary) => {
    const sessionId = String(summary?.session_id || '');
    const status = String(summary?.status || 'missing');
    const phase = String(summary?.progress?.phase || '').toLowerCase();
    if (phase === 'regenerating' || phase === 'cancelling') return { ...summary, slots: [] };
    if (!sessionId || status !== 'ready') return { ...summary, slots: [] };
    const updatedAt = safeNumber(summary?.updated_at);
    const cached = manifestCache.get(sessionId);
    if (cached && cached.updatedAt === updatedAt) return { ...summary, slots: cached.slots };
    const detail = await fetchJson(
      `/api/illustration_context/bridge/session/${encodeURIComponent(sessionId)}`,
    );
    const slots = exactSlots(detail);
    if (slots.length < 1 || slots.length > MAX_EXACT_SLOT_COUNT) {
      throw new Error(`invalid exact slot manifest: session=${sessionId} count=${slots.length}`);
    }
    manifestCache.set(sessionId, { updatedAt, slots });
    return { ...summary, status: detail.status || status, progress: detail.progress || summary.progress, slots };
  };

  const enrichSessionSafely = async (summary) => {
    const sessionId = String(summary?.session_id || '');
    try {
      const enriched = await enrichSession(summary);
      manifestFailureCache.delete(sessionId);
      return { ...enriched, manifestError: '' };
    } catch (error) {
      const message = errorText(error);
      const signature = `${safeNumber(summary?.updated_at)}:${message}`;
      if (manifestFailureCache.get(sessionId) !== signature) {
        manifestFailureCache.set(sessionId, signature);
        console.warn(LOG, 'session.manifest_failed', JSON.stringify({ session: sessionId, error: message }));
      }
      return { ...summary, slots: [], manifestError: message };
    }
  };

  const isSessionActive = (session) => {
    const status = String(session?.status || 'missing').toLowerCase();
    const phase = String(session?.progress?.phase || '').toLowerCase();
    // Regeneration and in-progress cancellation keep work active even if
    // the underlying session status is already ready.
    if (phase === 'regenerating' || phase === 'cancelling') return true;
    // Failed/cancelled sessions are terminal just like successful ready sessions.
    // Leaving them active keeps the floating progress window open forever.
    return !TERMINAL_SESSION_STATES.has(status) && !TERMINAL_SESSION_STATES.has(phase);
  };

  const activeSessions = () => state.sessions.filter(isSessionActive);

  const cancelSession = async (sessionId) => {
    const targetId = String(sessionId || '').trim();
    if (!targetId || !settings.configured || !baseEndpoint || sessionCancelInFlight.has(targetId)) return;
    sessionCancelInFlight.add(targetId);
    sessionCancelErrors.delete(targetId);
    renderDashboard(true);
    try {
      const payload = await fetchJson(
        `/api/illustration_context/bridge/session/${encodeURIComponent(targetId)}/cancel`,
        { method: 'POST', body: {} },
      );
      sessionCancelErrors.delete(targetId);
      if (payload && typeof payload === 'object') {
        state = {
          ...state,
          sessions: state.sessions.map((session) => (
            session?.session_id === targetId
              ? {
                ...session,
                status: payload.status || session.status,
                progress: payload.progress || session.progress,
              }
              : session
          )),
        };
      }
    } catch (error) {
      const rawMessage = errorText(error);
      const isRouteMissing = rawMessage.includes('/cancel HTTP 404');
      sessionCancelErrors.set(
        targetId,
        isRouteMissing
          ? '연결된 서버가 아직 세션 취소를 지원하지 않습니다. Comfy 공방 서버를 재시작한 뒤 다시 시도하세요.'
          : rawMessage === 'session_not_found'
            ? '서버에서 해당 세션을 찾을 수 없습니다. 새로고침해 상태를 확인하세요.'
            : rawMessage,
      );
    } finally {
      sessionCancelInFlight.delete(targetId);
      renderDashboard(true);
      await renderFloatingWindow();
      if (polling) {
        pollAgainAfterCurrent = true;
      } else {
        void poll();
      }
    }
  };

  const stopTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const hasRunLlmApi = () => typeof Risuai?.runLLMModel === 'function';

  const clearLlmRelayRetryTimer = () => {
    if (llmRelayRetryTimer !== null) {
      clearTimeout(llmRelayRetryTimer);
      llmRelayRetryTimer = null;
    }
    if (llmRelayRetryResolve) {
      const resolve = llmRelayRetryResolve;
      llmRelayRetryResolve = null;
      resolve();
    }
  };

  const waitLlmRelayDelay = (ms, generation) => new Promise((resolve) => {
    if (generation !== llmRelayGeneration) {
      resolve();
      return;
    }
    clearLlmRelayRetryTimer();
    llmRelayRetryResolve = resolve;
    llmRelayRetryTimer = setTimeout(() => {
      llmRelayRetryTimer = null;
      const done = llmRelayRetryResolve;
      llmRelayRetryResolve = null;
      if (done) done();
    }, Math.max(0, ms));
  });

  const wakeLlmRelay = () => {
    clearLlmRelayRetryTimer();
  };

  const waitLlmRelayUntilWake = (generation) => new Promise((resolve) => {
    if (generation !== llmRelayGeneration) {
      resolve();
      return;
    }
    clearLlmRelayRetryTimer();
    llmRelayRetryResolve = resolve;
  });

  const stopLlmRelay = () => {
    llmRelayGeneration += 1;
    clearLlmRelayRetryTimer();
    for (const reader of llmRelayActiveReaders) {
      try { void reader.cancel(); } catch (_) {}
    }
    llmRelayActiveReaders.clear();
    llmRelayActiveJobs = 0;
    llmRelayState = {
      ...llmRelayState,
      status: 'off',
      connected: false,
      activeJobs: 0,
    };
  };

  const relayFetchJson = async (pathname, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase();
    const requestOptions = {
      method,
      networkRoute: 'local_network',
      requestTimeoutMs: Number(options.timeoutMs) || LLM_RELAY_EVENT_TIMEOUT_MS,
      logFetch: false,
    };
    if (options.body !== undefined) {
      requestOptions.headers = { 'Content-Type': 'application/json' };
      requestOptions.body = JSON.stringify(options.body);
    }
    const response = await Risuai.nativeFetch(`${baseEndpoint}${pathname}`, requestOptions);
    if (!response?.ok) {
      let detail = '';
      try {
        const payload = await response.json();
        detail = String(payload?.error || '');
      } catch (_) {}
      if (response?.status === 404) {
        throw new Error('연결된 Comfy 공방 서버가 LLM 중계 경로를 지원하지 않습니다. 공방 서버를 업데이트·재시작하세요.');
      }
      throw new Error(detail || `${pathname} HTTP ${response?.status ?? 'unknown'}`);
    }
    const value = await response.json();
    if (!value || typeof value !== 'object') throw new Error(`${pathname} returned invalid JSON`);
    return value;
  };

  const relayPostJobEvent = async (jobId, payload) => {
    try {
      return await relayFetchJson(
        `/api/illustration_context/bridge/llm/job/${encodeURIComponent(jobId)}/event`,
        {
          method: 'POST',
          timeoutMs: LLM_RELAY_EVENT_TIMEOUT_MS,
          body: {
            ...payload,
            client_id: llmRelayClientId,
            plugin_version: PLUGIN_VERSION,
          },
        },
      );
    } catch (error) {
      if (debugEnabled) console.warn(LOG, 'llm_relay.event_post_failed', jobId, errorText(error));
      return { ok: false, cancel: false };
    }
  };

  const normalizeRelayMessages = (rawMessages) => {
    if (!Array.isArray(rawMessages)) return [];
    const normalized = [];
    for (const item of rawMessages) {
      if (!item || typeof item !== 'object') continue;
      const roleRaw = String(item.role || 'user').toLowerCase();
      const role = roleRaw === 'model' ? 'assistant'
        : (roleRaw === 'system' || roleRaw === 'user' || roleRaw === 'assistant') ? roleRaw : 'user';
      const entry = {
        role,
        content: String(item.content ?? ''),
      };
      if (Array.isArray(item.multimodals) && item.multimodals.length > 0) {
        const multimodals = [];
        for (const media of item.multimodals) {
          if (media && typeof media === 'object' && typeof media.base64 === 'string' && media.base64.trim()) {
            multimodals.push({
              type: String(media.type || 'image'),
              base64: media.base64.trim(),
            });
          }
        }
        if (multimodals.length > 0) entry.multimodals = multimodals;
      }
      normalized.push(entry);
    }
    return normalized;
  };

  const extractRisuStreamText = (chunk) => {
    if (typeof chunk === 'string') return { text: chunk, cumulative: false };
    if (chunk && typeof chunk === 'object') {
      if (typeof chunk['0'] === 'string') return { text: chunk['0'], cumulative: true };
      if (typeof chunk[0] === 'string') return { text: chunk[0], cumulative: true };
      if (typeof chunk.content === 'string') return { text: chunk.content, cumulative: false };
      if (typeof chunk.text === 'string') return { text: chunk.text, cumulative: false };
    }
    return { text: '', cumulative: false };
  };

  const executeLlmRelayJob = async (job, generation) => {
    const jobId = String(job?.job_id || '').trim();
    if (!jobId) return;
    llmRelayActiveJobs += 1;
    llmRelayState = {
      ...llmRelayState,
      status: 'busy',
      activeJobs: llmRelayActiveJobs,
    };
    if (settings.floatingEnabled && !watchSawActive) {
      armSessionDiscovery('llm-relay-job', Math.min(signalWaitMs, 10000));
    }
    renderDashboard();

    let reader = null;
    try {
      const startAck = await relayPostJobEvent(jobId, { type: 'started' });
      if (startAck?.cancel || generation !== llmRelayGeneration) return;

      const messages = normalizeRelayMessages(job.messages);
      const mode = job.risu_mode === 'submodel' ? 'submodel' : 'model';
      const staticModel = String(job.static_model || '').trim();
      const requestPayload = {
        messages,
        allowPlugins: true,
        mode,
      };
      if (staticModel) requestPayload.staticModel = staticModel;

      const result = await Risuai.runLLMModel(requestPayload);
      if (generation !== llmRelayGeneration) {
        if (result?.type === 'streaming' && typeof result?.result?.cancel === 'function') {
          try { void result.result.cancel(); } catch (_) {}
        }
        return;
      }

      const resolvedModel = String(result?.model || staticModel || (mode === 'submodel' ? 'Risu 보조 모델' : 'Risu 메인 모델'));

      if (result?.type === 'streaming' && result.result && typeof result.result.getReader === 'function') {
        reader = result.result.getReader();
        llmRelayActiveReaders.add(reader);
        let accumulated = '';
        let pendingDelta = '';
        let lastFlushAt = Date.now();
        let cancelled = false;

        const flushDelta = async (force = false) => {
          if (!pendingDelta) return false;
          const now = Date.now();
          if (!force && (now - lastFlushAt) < LLM_RELAY_DELTA_FLUSH_MS && pendingDelta.length < LLM_RELAY_DELTA_FLUSH_CHARS) {
            return false;
          }
          const chunkToSend = pendingDelta;
          pendingDelta = '';
          lastFlushAt = now;
          const ack = await relayPostJobEvent(jobId, {
            type: 'delta',
            text: chunkToSend,
            raw: true,
            model: resolvedModel,
          });
          return Boolean(ack?.cancel);
        };

        while (true) {
          if (generation !== llmRelayGeneration) {
            cancelled = true;
            try { await reader.cancel(); } catch (_) {}
            break;
          }
          const step = await reader.read();
          if (step.done) break;
          const extracted = extractRisuStreamText(step.value);
          if (!extracted.text) continue;

          let delta = '';
          if (extracted.cumulative) {
            if (extracted.text.startsWith(accumulated)) {
              delta = extracted.text.slice(accumulated.length);
              accumulated = extracted.text;
            } else {
              let common = 0;
              const limit = Math.min(accumulated.length, extracted.text.length);
              while (common < limit && accumulated[common] === extracted.text[common]) common += 1;
              delta = extracted.text.slice(common);
              accumulated = extracted.text;
            }
          } else {
            delta = extracted.text;
            accumulated += extracted.text;
          }

          if (delta) {
            pendingDelta += delta;
            const shouldCancel = await flushDelta(false);
            if (shouldCancel || generation !== llmRelayGeneration) {
              cancelled = true;
              try { await reader.cancel(); } catch (_) {}
              break;
            }
          }
        }

        if (!cancelled && generation === llmRelayGeneration) {
          const shouldCancel = await flushDelta(true);
          if (!shouldCancel && generation === llmRelayGeneration) {
            await relayPostJobEvent(jobId, {
              type: 'done',
              text: accumulated,
              raw: true,
              model: resolvedModel,
            });
            llmRelayState = {
              ...llmRelayState,
              completedCount: llmRelayState.completedCount + 1,
              lastModel: resolvedModel,
              lastError: '',
            };
            if (result?.model) void rememberKnownModels([result.model]);
          }
        }
      } else if (result?.type === 'success') {
        await relayPostJobEvent(jobId, {
          type: 'done',
          text: String(result.result ?? ''),
          raw: true,
          model: resolvedModel,
        });
        llmRelayState = {
          ...llmRelayState,
          completedCount: llmRelayState.completedCount + 1,
          lastModel: resolvedModel,
          lastError: '',
        };
        if (result?.model) void rememberKnownModels([result.model]);
      } else {
        const failMessage = String(result?.result || 'RisuAI runLLMModel 호출이 실패했습니다.');
        await relayPostJobEvent(jobId, {
          type: 'error',
          error: failMessage,
          model: resolvedModel,
        });
        llmRelayState = {
          ...llmRelayState,
          errorCount: llmRelayState.errorCount + 1,
          lastError: failMessage.slice(0, 300),
        };
      }
    } catch (error) {
      const message = errorText(error);
      if (generation === llmRelayGeneration) {
        await relayPostJobEvent(jobId, {
          type: 'error',
          error: message,
        });
        llmRelayState = {
          ...llmRelayState,
          errorCount: llmRelayState.errorCount + 1,
          lastError: message,
        };
      }
    } finally {
      if (reader) {
        llmRelayActiveReaders.delete(reader);
        try { reader.releaseLock(); } catch (_) {}
      }
      llmRelayActiveJobs = Math.max(0, llmRelayActiveJobs - 1);
      if (generation === llmRelayGeneration) {
        llmRelayState = {
          ...llmRelayState,
          activeJobs: llmRelayActiveJobs,
          status: llmRelayActiveJobs > 0 ? 'busy' : (llmRelayState.connected ? 'waiting' : llmRelayState.status),
        };
      }
      renderDashboard();
    }
  };

  const runLlmRelayLoop = async (generation) => {
    let backoffMs = LLM_RELAY_BACKOFF_MIN_MS;
    while (generation === llmRelayGeneration && settings.configured && baseEndpoint && settings.llmRelayEnabled) {
      if (!hasRunLlmApi()) {
        llmRelayState = {
          ...llmRelayState,
          status: 'unsupported',
          connected: false,
          lastError: '현재 Risu 환경에서 Risuai.runLLMModel을 지원하지 않습니다.',
        };
        renderDashboard();
        return;
      }
      if (llmRelayActiveJobs >= LLM_RELAY_MAX_CONCURRENT) {
        await waitLlmRelayDelay(400, generation);
        continue;
      }
      if (dashboardOpen && (dashboardPollPaused || isEndpointInputActive())
          && !llmRelayState.connected && llmRelayActiveJobs === 0) {
        await waitLlmRelayUntilWake(generation);
        continue;
      }
      if (!llmRelayState.connected && llmRelayState.status !== 'error') {
        llmRelayState = { ...llmRelayState, status: 'connecting' };
        renderDashboard();
      }
      try {
        const pollPath = `/api/illustration_context/bridge/llm/poll?client_id=${encodeURIComponent(llmRelayClientId)}&wait_ms=${LLM_RELAY_POLL_WAIT_MS}&plugin_version=${encodeURIComponent(PLUGIN_VERSION)}&run_llm_supported=1`;
        const payload = await relayFetchJson(pollPath, {
          method: 'GET',
          timeoutMs: LLM_RELAY_POLL_TIMEOUT_MS,
        });
        if (generation !== llmRelayGeneration) return;
        backoffMs = LLM_RELAY_BACKOFF_MIN_MS;
        llmRelayState = {
          ...llmRelayState,
          connected: true,
          status: llmRelayActiveJobs > 0 ? 'busy' : 'waiting',
          lastPollAt: Date.now(),
          lastError: llmRelayState.status === 'error' ? '' : llmRelayState.lastError,
        };
        renderDashboard();
        if (payload?.job && payload.job.job_id) {
          void executeLlmRelayJob(payload.job, generation);
        }
      } catch (error) {
        if (generation !== llmRelayGeneration) return;
        llmRelayState = {
          ...llmRelayState,
          connected: false,
          status: 'error',
          lastError: errorText(error),
        };
        renderDashboard();
        await waitLlmRelayDelay(backoffMs, generation);
        backoffMs = Math.min(LLM_RELAY_BACKOFF_MAX_MS, backoffMs * 2);
      }
    }
  };

  const syncLlmRelayState = () => {
    if (!settings.configured || !baseEndpoint || !settings.llmRelayEnabled) {
      stopLlmRelay();
      return;
    }
    if (!hasRunLlmApi()) {
      stopLlmRelay();
      llmRelayState = {
        ...llmRelayState,
        status: 'unsupported',
        connected: false,
        lastError: '현재 Risu 환경에서 Risuai.runLLMModel을 지원하지 않습니다.',
      };
      return;
    }
    stopLlmRelay();
    const generation = llmRelayGeneration;
    llmRelayState = {
      ...llmRelayState,
      status: 'connecting',
      connected: false,
      lastError: '',
    };
    void runLlmRelayLoop(generation);
  };

  const shouldContinuePolling = () => {
    if (!settings.configured || !baseEndpoint || !watchEnabled) return false;
    if (dashboardOpen && (dashboardPollPaused || isEndpointInputActive())) return false;
    return (
      dashboardOpen
      || (state.online && activeSessions().length > 0)
      || watchSawActive
      || (!watchSawActive && Date.now() < armedUntil)
    );
  };

  const schedulePoll = () => {
    stopTimer();
    if (!shouldContinuePolling()) return;
    let delay = state.online && (activeSessions().length > 0 || watchSawActive)
      ? pollMs
      : discoveryPollMs;
    if (simpleStrongWatchActive && !dashboardOpen) {
      delay = Math.max(delay, STREAMING_POLL_MIN_MS);
    }
    timer = setTimeout(() => {
      timer = null;
      void poll();
    }, delay);
  };

  const pollNow = () => {
    stopTimer();
    if (!shouldContinuePolling() || (polling && activePollEndpointGen === endpointGeneration)) return;
    timer = setTimeout(() => {
      timer = null;
      void poll();
    }, 0);
  };

  const releaseSafe = (ref) => {
    try {
      if (ref && typeof ref.release === 'function') ref.release();
    } catch (_) {}
  };

  const invalidateMainDocument = () => {
    if (cachedMainDoc) {
      releaseSafe(cachedMainDoc);
      cachedMainDoc = null;
    }
  };

  const getMainDocument = async ({ allowPromptBehindDashboard = false, forceFresh = false } = {}) => {
    if (typeof Risuai?.getRootDocument !== 'function') return null;
    if (forceFresh) invalidateMainDocument();
    if (cachedMainDoc) return cachedMainDoc;
    // Never pop Risu's z-50 mainDom permission dialog behind the z-1000 fullscreen dashboard
    // unless the caller explicitly allows temporarily hiding the fullscreen iframe.
    if (dashboardOpen && !mainDomPermissionGranted && !allowPromptBehindDashboard) {
      return null;
    }
    if (mainDocPromise) return await mainDocPromise;
    const task = (async () => {
      const shouldTemporarilyHide = dashboardOpen
        && !mainDomPermissionGranted
        && !mainDomPermissionDenied
        && allowPromptBehindDashboard
        && typeof Risuai.hideContainer === 'function'
        && typeof Risuai.showContainer === 'function';
      if (shouldTemporarilyHide) {
        await Risuai.hideContainer();
      }
      try {
        const doc = await Risuai.getRootDocument();
        if (doc) {
          cachedMainDoc = doc;
          mainDomPermissionGranted = true;
          mainDomPermissionDenied = false;
          floatingDomError = '';
        } else {
          mainDomPermissionDenied = true;
        }
        return doc || null;
      } finally {
        if (shouldTemporarilyHide && dashboardOpen) {
          await Risuai.showContainer('fullscreen');
        }
      }
    })();
    mainDocPromise = task;
    try {
      return await task;
    } finally {
      if (mainDocPromise === task) mainDocPromise = null;
    }
  };

  const armSessionDiscovery = (source, waitMs = signalWaitMs) => {
    if (settings.configured && baseEndpoint && settings.floatingEnabled) {
      const now = Date.now();
      const wasActive = watchSawActive;
      const wasAlreadyArmed = !watchSawActive && now < armedUntil;
      const currentActive = activeSessions();
      watchEnabled = true;
      discoveryEpoch += 1;
      // Preserve IDs of any session already active when the fresh signal arrives so
      // its completion cannot prematurely wipe armedUntil for the newly requested job.
      preSignalActiveIds = new Set(currentActive.map((session) => session.session_id).filter(Boolean));
      // A fresh signal owns a new discovery window. Previous completion
      // confirmations must not disarm it before the next job reaches the server.
      watchSawActive = false;
      inactiveConfirmationPolls = 0;
      armedUntil = Math.max(armedUntil, now + waitMs);
      if ((!illustrationSignalListenerId || !illustrationClickListenerId || !regenerationObserver)
          && !dashboardOpen && !mainDomPermissionDenied) {
        void initIllustrationActionSignalBridge();
      }
      const throttleStreamingPoll = source === 'generation-output'
        && state.online
        && !wasActive
        && wasAlreadyArmed
        && lastPollStartedAt > 0
        && (now - lastPollStartedAt) < OUTPUT_POLL_THROTTLE_MS;
      if (!throttleStreamingPoll) {
        if (polling) {
          pollAgainAfterCurrent = true;
        } else {
          pollNow();
        }
      }
      if (debugEnabled) console.debug(LOG, 'session.discovery_signal', source);
    }
  };

  const snapshotMenuButtonCount = async () => {
    if (!mainDomPermissionGranted || !cachedMainDoc) return;
    try {
      const list = await cachedMainDoc.querySelectorAll(REGENERATE_MENU_BUTTON_SELECTOR);
      try {
        lastKnownMenuButtonCount = await list.length();
      } finally {
        releaseSafe(list);
      }
    } catch (_) {}
  };

  const scheduleDelayedMenuDiscoveryCheck = () => {
    if (!settings.configured || !baseEndpoint || !settings.floatingEnabled) return;
    if (!lastOutputSignalAt) return;
    const now = Date.now();
    if ((now - lastOutputSignalAt) >= DELAYED_MENU_WATCH_MS) {
      lastOutputSignalAt = 0;
      return;
    }
    if (watchSawActive || now < armedUntil) return;
    if (delayedMenuCheckTimer !== null) return;
    delayedMenuCheckTimer = setTimeout(async () => {
      delayedMenuCheckTimer = null;
      if (!settings.configured || !baseEndpoint || !settings.floatingEnabled) return;
      if (!lastOutputSignalAt || (Date.now() - lastOutputSignalAt) >= DELAYED_MENU_WATCH_MS) {
        lastOutputSignalAt = 0;
        return;
      }
      if (watchSawActive || Date.now() < armedUntil) return;
      try {
        const root = await getMainDocument({ allowPromptBehindDashboard: false });
        if (!root) return;
        const list = await root.querySelectorAll(REGENERATE_MENU_BUTTON_SELECTOR);
        let count = 0;
        try {
          count = await list.length();
        } finally {
          releaseSafe(list);
        }
        const prevCount = lastKnownMenuButtonCount;
        lastKnownMenuButtonCount = count;
        if (prevCount >= 0 && count > prevCount) {
          lastOutputSignalAt = 0;
          armSessionDiscovery('illustration-delayed-output');
        }
      } catch (_) {}
    }, DELAYED_MENU_DEBOUNCE_MS);
  };

  const scheduleEasyEditModalCheck = (delay = EASY_EDIT_MODAL_DEBOUNCE_MS) => {
    if (!settings.configured || !baseEndpoint || !settings.floatingEnabled) return;
    if (!pendingEasyEditUntil) return;
    if (Date.now() >= pendingEasyEditUntil) {
      pendingEasyEditUntil = 0;
      easyEditInputVisible = false;
      return;
    }
    if (easyEditModalCheckTimer !== null) clearTimeout(easyEditModalCheckTimer);
    easyEditModalCheckTimer = setTimeout(async () => {
      easyEditModalCheckTimer = null;
      if (!pendingEasyEditUntil || Date.now() >= pendingEasyEditUntil) {
        pendingEasyEditUntil = 0;
        easyEditInputVisible = false;
        return;
      }
      try {
        const root = await getMainDocument({ allowPromptBehindDashboard: false });
        if (!root) return;
        const inputEl = await root.querySelector('#alert-input');
        if (inputEl) {
          releaseSafe(inputEl);
          easyEditInputVisible = true;
        } else if (easyEditInputVisible) {
          easyEditInputVisible = false;
          pendingEasyEditUntil = 0;
          armSessionDiscovery('illustration-easy-edit-submit');
        }
      } catch (_) {}
    }, delay);
  };

  const isYumiCompatActive = () => Boolean(settings.yumiTranslatorCompat || moduleYumiCompatEnabled);

  const readModuleYumiCompatToggle = async () => {
    if (typeof Risuai?.parseRisuChat !== 'function') return moduleYumiCompatEnabled;
    try {
      const raw = String(await Risuai.parseRisuChat(
        '{{getglobalvar::toggle_lb-xnai.compat.yumiTranslator}}',
        { runVar: false, processRegex: false },
      ) || '').trim();
      moduleYumiCompatEnabled = raw === '1' || raw === 'true';
    } catch (_) {}
    return moduleYumiCompatEnabled;
  };

  const encodeSimpleRosterForCbs = (payload) => {
    const flat = {
      enabled: Boolean(payload?.enabled),
      mode: String(payload?.mode || 'illustration'),
      kind: String(payload?.kind || 'illustration'),
      revision: String(payload?.revision || ''),
      mode_slot: String(payload?.mode_slot || ''),
      roster_text: String(payload?.roster_text || ''),
      yumi_compat: isYumiCompatActive(),
    };
    const rawJson = JSON.stringify(flat);
    const inner = rawJson
      .slice(1, -1)
      .replace(/::/g, '\\u003a\\u003a')
      .replace(/\{/g, '\\u007b')
      .replace(/\}/g, '\\u007d');
    return `{${inner}}`;
  };

  const writeSimpleRosterChatVar = async (encodedValue) => {
    const value = String(encodedValue || '');
    if (typeof Risuai.parseRisuChat === 'function') {
      try {
        // Space before closing "}}" prevents CBS from consuming the JSON's trailing "}".
        await Risuai.parseRisuChat(`{{setvar::${SIMPLE_ROSTER_VAR}::${value} }}`, {
          runVar: true,
          processRegex: false,
        });
        return true;
      } catch (error) {
        if (debugEnabled) console.debug(LOG, 'simple.roster.setvar_fallback', errorText(error));
      }
    }
    if (typeof Risuai.getCharacter === 'function' && typeof Risuai.setCharacter === 'function') {
      try {
        const charObj = await Risuai.getCharacter();
        if (charObj && Array.isArray(charObj.chats)) {
          const page = Number.isInteger(charObj.chatPage) ? charObj.chatPage : 0;
          const activeChat = charObj.chats[page];
          if (activeChat && typeof activeChat === 'object') {
            if (!activeChat.scriptstate || typeof activeChat.scriptstate !== 'object') {
              activeChat.scriptstate = {};
            }
            activeChat.scriptstate[`$${SIMPLE_ROSTER_VAR}`] = value;
            await Risuai.setCharacter(charObj);
            return true;
          }
        }
      } catch (error) {
        if (debugEnabled) console.debug(LOG, 'simple.roster.char_fallback_failed', errorText(error));
      }
    }
    return false;
  };

  const currentSimpleRosterScopePrefix = async () => {
    let charPart = '';
    if (typeof Risuai.getCurrentCharacterIndex === 'function') {
      try { charPart = String(await Risuai.getCurrentCharacterIndex() ?? ''); } catch (_) {}
    }
    return charPart;
  };

  const syncSimpleRoster = async (source, { force = false, ensureHealth = false } = {}) => {
    if (!settings.configured || !baseEndpoint) return false;
    let health = state.health;
    if (ensureHealth && !health) {
      const healthGen = endpointGeneration;
      try {
        health = await getCompatibleHealth();
        if (healthGen !== endpointGeneration) return false;
        state = { ...state, online: true, health };
      } catch (_) {
        return false;
      }
    }
    if (health?.simple_live !== true) return false;
    try {
      await readModuleYumiCompatToggle();
      const canUseConditional = Boolean(simpleRosterState.revision && lastSimpleRosterPayload);
      const rosterPath = canUseConditional
        ? `/api/illustration_context/bridge/simple-roster?revision=${encodeURIComponent(simpleRosterState.revision)}`
        : '/api/illustration_context/bridge/simple-roster';
      const payload = await fetchJson(rosterPath);
      if (!payload || payload.ok !== true) return false;
      const revision = String(payload.revision || '');
      lastSimpleRosterPollAt = Date.now();
      const prevEnabled = simpleRosterState.enabled;
      const prevMode = simpleRosterState.mode;
      if (payload.unchanged !== true) {
        lastSimpleRosterPayload = payload;
      }
      simpleRosterState = {
        enabled: Boolean(payload.enabled),
        mode: String(payload.mode || ''),
        revision,
      };
      if (dashboardOpen && (prevEnabled !== simpleRosterState.enabled || prevMode !== simpleRosterState.mode)) {
        renderDashboard();
      }
      const sourcePayload = payload.unchanged === true && lastSimpleRosterPayload
        ? lastSimpleRosterPayload
        : payload;
      const encoded = encodeSimpleRosterForCbs(sourcePayload);
      lastSyncedSimpleRosterEncoded = encoded;
      const scopePrefix = await currentSimpleRosterScopePrefix();
      const yumiCompatFlag = isYumiCompatActive() ? 'y1' : 'y0';
      const targetKey = `${scopePrefix}:${revision}:${yumiCompatFlag}`;
      if (force || !revision || targetKey !== lastSyncedSimpleRosterKey) {
        const wrote = await writeSimpleRosterChatVar(encoded);
        if (wrote) {
          lastSyncedSimpleRosterKey = targetKey;
          if (debugEnabled) {
            console.debug(LOG, 'simple.roster.synced', JSON.stringify({
              source,
              unchanged: Boolean(payload.unchanged),
              enabled: simpleRosterState.enabled,
              mode: simpleRosterState.mode,
              yumiCompat: isYumiCompatActive(),
              revision,
            }));
          }
        }
      }
      return true;
    } catch (error) {
      if (debugEnabled) console.debug(LOG, 'simple.roster.sync_failed', source, errorText(error));
      return false;
    }
  };

  const stopSimpleStrongStreamWatcher = () => {
    simpleStrongWatchToken += 1;
    simpleStrongWatchActive = false;
    if (simpleStrongWatchTimer !== null) {
      clearTimeout(simpleStrongWatchTimer);
      simpleStrongWatchTimer = null;
    }
    simpleStrongWatchStartedAt = 0;
    simpleStrongSawStreaming = false;
  };

  const cancelCurrentSimpleLiveSession = (reason) => {
    const sid = simpleLiveSessionId;
    const count = simpleLiveDispatchedCount;
    simpleLiveSessionId = '';
    simpleLiveDispatchedCount = 0;
    simpleLiveCut0Raw = '';
    if (!sid || count <= 0 || !settings.configured || !baseEndpoint) return;
    void fetchJson(`/api/illustration_context/bridge/session/${encodeURIComponent(sid)}/cancel`, {
      method: 'POST',
      body: { reason: String(reason || 'live_cut_replaced') },
    }).catch(() => {});
  };

  const stripYumiTrMarkers = (text) => String(text || '').replace(YUMI_TR_MARKER_RE, '');

  const stripSimpleThinkingBlocks = (text) => String(text || '')
    .replace(SIMPLE_THINK_BLOCK_RE, '')
    .replace(SIMPLE_UNCLOSED_THINK_RE, '');

  const normalizeSimpleCutVariants = (text) => String(text || '')
    .replace(SIMPLE_CUT_NORM_OPEN_RE, SIMPLE_CUT_OPEN)
    .replace(SIMPLE_CUT_NORM_CLOSE_RE, SIMPLE_CUT_CLOSE)
    .replace(SIMPLE_CUT_NORM_CHARS_RE, '«chars=$1$2»')
    .replace(SIMPLE_CUT_NORM_NEW_NPCS_RE, '«new_npcs=$1$2»')
    .replace(SIMPLE_CUT_NORM_MOMENT_RE, '«moment=$1$2»')
    .replace(SIMPLE_CUT_NORM_SPLIT_RE, '$1\n');

  const isValidClosedSimpleCutInner = (inner) => {
    const raw = String(inner || '');
    if (raw.length > SIMPLE_CUT_MAX_INNER_CHARS) return false;
    if (SIMPLE_CUT_FIELD_HINT_RE.test(raw)) return true;
    const trimmed = raw.trim();
    return Boolean(trimmed) && trimmed.length <= 600 && !trimmed.includes('\n\n');
  };

  const tryRecoverUnclosedBareCutJs = (text, openEnd, limitEnd) => {
    const stopAt = Number.isInteger(limitEnd) ? limitEnd : text.length;
    let scan = openEnd;
    let lastFieldEnd = -1;
    let sawField = false;
    while (scan < stopAt) {
      let lineStart = scan;
      const tail = text.slice(scan, stopAt);
      const nlMatch = /^[ \t]*\r?\n[ \t]*/.exec(tail);
      if (nlMatch) {
        lineStart = scan + nlMatch[0].length;
      } else if (scan === openEnd) {
        const spMatch = /^[ \t]+/.exec(tail);
        if (spMatch) lineStart = scan + spMatch[0].length;
      } else {
        break;
      }
      if (lineStart >= stopAt) break;
      const nlIdx = text.indexOf('\n', lineStart);
      let lineStop = nlIdx >= 0 && nlIdx < stopAt ? nlIdx : stopAt;
      if (lineStop > lineStart && text[lineStop - 1] === '\r') lineStop -= 1;
      const tLine = text.slice(lineStart, lineStop).trim();
      if (tLine.startsWith('«') && tLine.endsWith('»')) {
        const body = tLine.slice(1, -1);
        if (!body.includes('»') && /^\s*(?:chars|new_npcs|moment)\s*[=:：]/i.test(body)) {
          sawField = true;
          lastFieldEnd = lineStop;
          scan = lineStop;
          continue;
        }
      }
      break;
    }
    if (!sawField || lastFieldEnd < 0) return -1;
    const after = text.slice(lastFieldEnd, stopAt);
    const hasBlankLineFollow = /^[ \t]*\r?\n[ \t]*\r?\n\s*\S/.test(after);
    const hasNextCutFollow = Number.isInteger(limitEnd)
      && (/^[ \t\r\n]*<!--[ \t\r\n]*$/.test(after) || after.trim() === '');
    return (hasBlankLineFollow || hasNextCutFollow) ? lastFieldEnd : -1;
  };

  const findNextClosedSimpleCutSpan = (text, startPos) => {
    let searchPos = startPos || 0;
    let prefixFloor = searchPos;
    const len = text.length;
    while (searchPos < len) {
      const openStart = text.indexOf(SIMPLE_CUT_OPEN, searchPos);
      if (openStart < 0) return null;
      const openEnd = openStart + SIMPLE_CUT_OPEN.length;
      if (openStart > 0 && text[openStart - 1] === '`' && openEnd < len && text[openEnd] === '`') {
        searchPos = openEnd;
        prefixFloor = searchPos;
        continue;
      }
      let blockStart = openStart;
      let hasCommentWrap = false;
      const prefixStart = Math.max(prefixFloor, openStart - 128);
      const prefix = text.slice(prefixStart, openStart);
      const commentOpenMatch = /<!--\s*$/.exec(prefix);
      if (commentOpenMatch) {
        blockStart = prefixStart + commentOpenMatch.index;
        hasCommentWrap = true;
      }
      const closeStart = text.indexOf(SIMPLE_CUT_CLOSE, openEnd);
      const nextOpen = text.indexOf(SIMPLE_CUT_OPEN, openEnd);
      const commentCloseStart = hasCommentWrap ? text.indexOf('-->', openEnd) : -1;

      if (hasCommentWrap && commentCloseStart >= 0
          && (closeStart < 0 || commentCloseStart < closeStart)
          && (nextOpen < 0 || commentCloseStart < nextOpen)) {
        const cleanedInner = text
          .slice(openEnd, commentCloseStart)
          .replace(SIMPLE_CUT_BROKEN_CLOSE_TAIL_RE, '')
          .trim();
        const commentCloseEnd = commentCloseStart + 3;
        if (SIMPLE_CUT_FIELD_HINT_RE.test(cleanedInner)
            && cleanedInner.length <= SIMPLE_CUT_MAX_INNER_CHARS) {
          return { blockStart, blockEnd: commentCloseEnd, inner: cleanedInner };
        }
        searchPos = commentCloseEnd;
        prefixFloor = searchPos;
        continue;
      }

      if (nextOpen >= 0 && (closeStart < 0 || nextOpen < closeStart)) {
        if (!hasCommentWrap) {
          const recoveredEnd = tryRecoverUnclosedBareCutJs(text, openEnd, nextOpen);
          if (recoveredEnd >= 0) {
            return {
              blockStart,
              blockEnd: recoveredEnd,
              inner: text.slice(openEnd, recoveredEnd).trim(),
            };
          }
        }
        searchPos = openEnd;
        prefixFloor = searchPos;
        continue;
      }

      if (closeStart >= 0) {
        const inner = text.slice(openEnd, closeStart);
        if (isValidClosedSimpleCutInner(inner)) {
          let blockEnd = closeStart + SIMPLE_CUT_CLOSE.length;
          if (hasCommentWrap) {
            const afterClose = text.slice(blockEnd);
            const trailMatch = /^(?:\s*«\/soya_cut»)?\s*-->/.exec(afterClose);
            if (trailMatch) {
              blockEnd += trailMatch[0].length;
            }
          }
          return { blockStart, blockEnd, inner: inner.trim() };
        }
        searchPos = openEnd;
        prefixFloor = searchPos;
        continue;
      }

      if (!hasCommentWrap) {
        const recoveredEnd = tryRecoverUnclosedBareCutJs(text, openEnd, null);
        if (recoveredEnd >= 0) {
          return {
            blockStart,
            blockEnd: recoveredEnd,
            inner: text.slice(openEnd, recoveredEnd).trim(),
          };
        }
      }
      searchPos = openEnd;
      prefixFloor = searchPos;
    }
    return null;
  };

  const extractClosedSimpleCuts = (text) => {
    if (typeof text !== 'string' || !SIMPLE_CUT_LOOSE_HINT_RE.test(text)) return [];
    const stripped = stripSimpleThinkingBlocks(text);
    if (!SIMPLE_CUT_LOOSE_HINT_RE.test(stripped)) return [];
    const cleaned = normalizeSimpleCutVariants(stripped);
    if (!cleaned.includes(SIMPLE_CUT_OPEN)) return [];
    const cuts = [];
    let prevEnd = 0;
    const accParts = [];
    while (true) {
      const span = findNextClosedSimpleCutSpan(cleaned, prevEnd);
      if (!span) break;
      const delta = stripYumiTrMarkers(cleaned.slice(prevEnd, span.blockStart))
        .replace(/^\s*-->/, '')
        .replace(/<!--\s*$/, '')
        .trim();
      prevEnd = span.blockEnd;
      if (delta) accParts.push(delta);
      cuts.push({
        cut_index: cuts.length,
        raw: span.inner,
        delta_text: delta,
        accumulated_text: accParts.join('\n\n'),
      });
    }
    return cuts;
  };

  const dispatchSimpleCutsFromText = (text) => {
    if (!settings.configured || !baseEndpoint) return;
    if (typeof text !== 'string' || !SIMPLE_CUT_LOOSE_HINT_RE.test(text)) return;
    const cuts = extractClosedSimpleCuts(text);
    if (!cuts.length) return;
    const firstRaw = cuts[0].raw;
    const cut0Changed = Boolean(simpleLiveCut0Raw) && firstRaw !== simpleLiveCut0Raw;
    const cutCountShrunk = cuts.length < simpleLiveDispatchedCount;
    if (!simpleLiveSessionId || cut0Changed || cutCountShrunk) {
      if (simpleLiveSessionId && simpleLiveCut0Raw && (cut0Changed || cutCountShrunk)) {
        cancelCurrentSimpleLiveSession('reroll_or_new_turn');
      }
      simpleLiveSessionId = `live_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      simpleLiveDispatchedCount = 0;
      simpleLiveCut0Raw = firstRaw;
    }
    if (cuts.length <= simpleLiveDispatchedCount) return;
    const sessionId = simpleLiveSessionId;
    const startIdx = simpleLiveDispatchedCount;
    simpleLiveDispatchedCount = cuts.length;
    for (let idx = startIdx; idx < cuts.length; idx += 1) {
      const cut = cuts[idx];
      void fetchJson('/api/illustration_context/bridge/simple-cut', {
        method: 'POST',
        body: {
          session_id: sessionId,
          cut_index: idx,
          raw: cut.raw,
          delta_text: cut.delta_text,
          accumulated_text: cut.accumulated_text,
        },
      }).catch((error) => {
        if (debugEnabled) console.debug(LOG, 'simple.cut.send_failed', idx, errorText(error));
      });
    }
    armSessionDiscovery('simple-live-cut');
  };

  const readActiveChatStreamingSnapshot = async () => {
    if (typeof Risuai.getCharacter !== 'function') {
      return { known: false, isStreaming: false, lastRole: '', lastData: '' };
    }
    try {
      const charObj = await Risuai.getCharacter();
      const page = Number.isInteger(charObj?.chatPage) ? charObj.chatPage : 0;
      const activeChat = Array.isArray(charObj?.chats) ? charObj.chats[page] : null;
      if (activeChat && typeof activeChat === 'object') {
        const msgs = Array.isArray(activeChat.message) ? activeChat.message : [];
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        return {
          known: true,
          isStreaming: Boolean(activeChat.isStreaming),
          lastRole: String(lastMsg?.role || ''),
          lastData: typeof lastMsg?.data === 'string' ? lastMsg.data : '',
        };
      }
    } catch (_) {}
    return { known: false, isStreaming: false, lastRole: '', lastData: '' };
  };

  const startSimpleStrongStreamWatcher = (
    initialUserText = '',
    baselineMsgId = null,
    { expectUserPush = true, baselineMsgLen = -1, source = '' } = {},
  ) => {
    stopSimpleStrongStreamWatcher();
    if (!simpleRosterState.enabled || state.health?.simple_live !== true) return;
    const useFastCbs = typeof Risuai.parseRisuChat === 'function';
    if (!useFastCbs && typeof Risuai.getCharacter !== 'function') return;
    const token = ++simpleStrongWatchToken;
    simpleStrongWatchActive = true;
    const intervalMs = useFastCbs ? SIMPLE_STRONG_WATCH_MS : SIMPLE_STRONG_WATCH_FALLBACK_MS;
    const userBaseline = stripYumiTrMarkers(initialUserText).trim();
    const initialBaselineLen = Number.isInteger(baselineMsgLen) && baselineMsgLen >= 0
      ? baselineMsgLen
      : -1;
    simpleStrongWatchStartedAt = Date.now();
    simpleStrongSawStreaming = false;
    let lastObservedLen = -1;
    let candidateMsgLen = -1;
    let lastGrowthAt = simpleStrongWatchStartedAt;
    let lastIdleVerifyAt = 0;
    let consecutiveErrors = 0;
    if (debugEnabled) {
      console.debug(LOG, 'simple.strong_watch.started', JSON.stringify({
        source,
        useFastCbs,
        baselineMsgId,
        expectUserPush,
        initialBaselineLen,
      }));
    }

    const tick = async () => {
      simpleStrongWatchTimer = null;
      if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
      if (!settings.configured || !baseEndpoint || !simpleRosterState.enabled) {
        stopSimpleStrongStreamWatcher();
        return;
      }
      const now = Date.now();
      const elapsed = now - simpleStrongWatchStartedAt;
      if (elapsed > SIMPLE_STRONG_WATCH_MAX_MS) {
        stopSimpleStrongStreamWatcher();
        return;
      }
      try {
        if (useFastCbs) {
          let currentMsgId = null;
          let latestText = '';
          if (baselineMsgId !== null && baselineMsgId < 0 && !simpleStrongSawStreaming) {
            // Avoid evaluating {{lastmessage}} while the chat array is still empty (-1),
            // which would throw in RisuAI's CBS handler before the first message is pushed.
            const rawOnlyId = String(await Risuai.parseRisuChat('{{lastmessageid}}', {
              runVar: false,
              processRegex: false,
            }) || '').trim();
            if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
            consecutiveErrors = 0;
            currentMsgId = /^-?\d+$/.test(rawOnlyId) ? Number(rawOnlyId) : null;
            if (currentMsgId !== null && currentMsgId >= 0) {
              const rawLast = String(await Risuai.parseRisuChat('{{lastmessage}}', {
                runVar: false,
                processRegex: false,
              }) || '');
              if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
              latestText = rawLast;
            }
          } else {
            // Read ONLY the single active message id + string via CBS — avoids deep-cloning
            // the entire multi-MB character object via getCharacter() on every tick.
            const combined = String(await Risuai.parseRisuChat('{{lastmessageid}}\n{{lastmessage}}', {
              runVar: false,
              processRegex: false,
            }) || '');
            if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
            consecutiveErrors = 0;
            const nlIdx = combined.indexOf('\n');
            const rawMsgId = nlIdx >= 0 ? combined.slice(0, nlIdx).trim() : '';
            latestText = nlIdx >= 0 ? combined.slice(nlIdx + 1) : combined;
            currentMsgId = /^-?\d+$/.test(rawMsgId) ? Number(rawMsgId) : null;
          }
          const unwrappedLatest = stripYumiTrMarkers(latestText).trim();
          const hasYumiMarker = latestText.includes('yumi-tr:v1:');
          const hasYumiMarkerOnly = hasYumiMarker && unwrappedLatest.length === 0;
          const hasReadableText = Boolean(unwrappedLatest) && unwrappedLatest !== '{{lastmessage}}';
          const idleFallbackStopMs = (hasYumiMarker || isYumiCompatActive())
            ? SIMPLE_STRONG_IDLE_FALLBACK_STOP_YUMI_MS
            : SIMPLE_STRONG_IDLE_FALLBACK_STOP_MS;
          let isAssistantStream = false;
          if (!hasYumiMarkerOnly) {
            if (baselineMsgId !== null && currentMsgId !== null) {
              if (expectUserPush) {
                if (currentMsgId >= baselineMsgId + 2 && hasReadableText) {
                  isAssistantStream = true;
                } else if (currentMsgId === baselineMsgId + 1
                    && hasReadableText
                    && unwrappedLatest !== userBaseline) {
                  if (latestText.includes(SIMPLE_CUT_CLOSE)
                      || SIMPLE_CUT_CLOSE_HINT_RE.test(latestText)
                      || (candidateMsgLen >= 0 && latestText.length !== candidateMsgLen)) {
                    isAssistantStream = true;
                  } else {
                    candidateMsgLen = latestText.length;
                  }
                }
              } else if (currentMsgId >= baselineMsgId + 1 && hasReadableText) {
                isAssistantStream = true;
              } else if (currentMsgId === baselineMsgId
                  && hasReadableText
                  && initialBaselineLen >= 0
                  && latestText.length > initialBaselineLen) {
                // Continue-response mode appends directly onto the existing last message.
                isAssistantStream = true;
              }
            } else {
              isAssistantStream = hasReadableText && unwrappedLatest !== userBaseline;
            }
          }
          if (isAssistantStream) {
            if (!simpleStrongSawStreaming || latestText.length !== lastObservedLen) {
              lastObservedLen = latestText.length;
              lastGrowthAt = now;
              lastIdleVerifyAt = 0;
              simpleStrongSawStreaming = true;
            }
            dispatchSimpleCutsFromText(latestText);
            if (simpleStrongSawStreaming && (now - lastGrowthAt) >= SIMPLE_STRONG_IDLE_VERIFY_MS) {
              if ((now - lastIdleVerifyAt) >= SIMPLE_STRONG_IDLE_VERIFY_MS) {
                lastIdleVerifyAt = now;
                const snapshot = await readActiveChatStreamingSnapshot();
                if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
                if (snapshot.known) {
                  if (snapshot.isStreaming) {
                    if (snapshot.lastRole === 'char' && snapshot.lastData) {
                      if (snapshot.lastData.length !== lastObservedLen) {
                        lastObservedLen = snapshot.lastData.length;
                        lastGrowthAt = Date.now();
                      }
                      dispatchSimpleCutsFromText(snapshot.lastData);
                    }
                  } else {
                    if (snapshot.lastRole === 'char' && snapshot.lastData) {
                      dispatchSimpleCutsFromText(snapshot.lastData);
                    }
                    stopSimpleStrongStreamWatcher();
                    return;
                  }
                } else if ((now - lastGrowthAt) >= idleFallbackStopMs) {
                  stopSimpleStrongStreamWatcher();
                  return;
                }
              }
            }
          } else if (simpleStrongSawStreaming) {
            if ((now - lastGrowthAt) >= SIMPLE_STRONG_IDLE_VERIFY_MS
                && (now - lastIdleVerifyAt) >= SIMPLE_STRONG_IDLE_VERIFY_MS) {
              lastIdleVerifyAt = now;
              const snapshot = await readActiveChatStreamingSnapshot();
              if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
              if (snapshot.known) {
                if (!snapshot.isStreaming) {
                  stopSimpleStrongStreamWatcher();
                  return;
                }
              } else if ((now - lastGrowthAt) >= idleFallbackStopMs) {
                stopSimpleStrongStreamWatcher();
                return;
              }
            }
          } else if (elapsed >= SIMPLE_STRONG_PRE_STREAM_MAX_MS) {
            const snapshot = await readActiveChatStreamingSnapshot();
            if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
            if (snapshot.known && snapshot.isStreaming) {
              simpleStrongSawStreaming = true;
              lastGrowthAt = Date.now();
              if (snapshot.lastRole === 'char' && snapshot.lastData) {
                lastObservedLen = snapshot.lastData.length;
                dispatchSimpleCutsFromText(snapshot.lastData);
              }
            } else {
              stopSimpleStrongStreamWatcher();
              return;
            }
          }
        } else {
          const snapshot = await readActiveChatStreamingSnapshot();
          if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
          consecutiveErrors = 0;
          if (snapshot.known && snapshot.isStreaming) {
            simpleStrongSawStreaming = true;
            lastGrowthAt = now;
            if (snapshot.lastRole === 'char' && snapshot.lastData) {
              dispatchSimpleCutsFromText(snapshot.lastData);
            }
          } else if (simpleStrongSawStreaming || elapsed >= SIMPLE_STRONG_PRE_STREAM_MAX_MS) {
            if (simpleStrongSawStreaming && snapshot.known && snapshot.lastRole === 'char' && snapshot.lastData) {
              dispatchSimpleCutsFromText(snapshot.lastData);
            }
            stopSimpleStrongStreamWatcher();
            return;
          }
        }
      } catch (error) {
        if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
        consecutiveErrors += 1;
        if (debugEnabled) {
          console.debug(LOG, 'simple.strong_watch.tick_error', consecutiveErrors, errorText(error));
        }
        if (consecutiveErrors >= SIMPLE_STRONG_MAX_CONSECUTIVE_ERRORS) {
          stopSimpleStrongStreamWatcher();
          return;
        }
      }
      if (token !== simpleStrongWatchToken || !simpleStrongWatchActive) return;
      simpleStrongWatchTimer = setTimeout(() => { void tick(); }, intervalMs);
    };

    simpleStrongWatchTimer = setTimeout(() => { void tick(); }, intervalMs);
  };

  const prepareGenerationTurn = async (source, { initialUserText = '', expectUserPush = false } = {}) => {
    while (simpleTurnPreparePromise) {
      try { await simpleTurnPreparePromise; } catch (_) {}
    }
    const task = (async () => {
      simpleTurnBurstAt = Date.now();
      if (characterSyncTimer !== null) {
        clearTimeout(characterSyncTimer);
        characterSyncTimer = null;
      }
      const alreadySynchronized = await isCurrentCharacterAlreadySynced();
      if (!alreadySynchronized) {
        await synchronizeEndpointForCurrentCharacter(source);
      }
      if (settings.configured && baseEndpoint) {
        await syncSimpleRoster(source, { force: true, ensureHealth: true });
        simpleLiveSessionId = '';
        simpleLiveDispatchedCount = 0;
        simpleLiveCut0Raw = '';
        if (simpleRosterState.enabled) {
          let baselineMsgId = null;
          let baselineMsgLen = -1;
          if (typeof Risuai.parseRisuChat === 'function') {
            try {
              const rawId = String(await Risuai.parseRisuChat('{{lastmessageid}}', {
                runVar: false,
                processRegex: false,
              }) || '').trim();
              if (/^-?\d+$/.test(rawId)) {
                baselineMsgId = Number(rawId);
                if (!expectUserPush && baselineMsgId >= 0) {
                  const rawLast = String(await Risuai.parseRisuChat('{{lastmessage}}', {
                    runVar: false,
                    processRegex: false,
                  }) || '');
                  if (rawLast !== '{{lastmessage}}') {
                    baselineMsgLen = rawLast.length;
                  }
                }
              }
            } catch (_) {}
          }
          startSimpleStrongStreamWatcher(initialUserText, baselineMsgId, {
            expectUserPush,
            baselineMsgLen,
            source,
          });
        } else {
          stopSimpleStrongStreamWatcher();
        }
      }
      if (settings.configured && baseEndpoint
          && !illustrationSignalListenerId && !dashboardOpen && !mainDomPermissionDenied) {
        void initIllustrationActionSignalBridge();
      }
      if (mainDomPermissionGranted) {
        void snapshotMenuButtonCount();
      }
    })();
    simpleTurnPreparePromise = task;
    try {
      await task;
    } finally {
      if (simpleTurnPreparePromise === task) simpleTurnPreparePromise = null;
      simpleTurnBurstAt = Date.now();
    }
  };

  const generationInputHandler = async (content) => {
    await prepareGenerationTurn('generation-input', {
      initialUserText: content,
      expectUserPush: true,
    });
    return content;
  };

  const generationProcessHandler = (content) => {
    if (!settings.configured || !baseEndpoint) return content;
    const now = Date.now();
    if (simpleTurnPreparePromise) {
      simpleTurnBurstAt = now;
      return content;
    }
    if (simpleTurnBurstAt > 0 && (now - simpleTurnBurstAt) < SIMPLE_PROCESS_BURST_MS) {
      simpleTurnBurstAt = now;
      return content;
    }
    simpleTurnBurstAt = now;
    return prepareGenerationTurn('generation-process', {
      initialUserText: '',
      expectUserPush: false,
    }).then(() => content, () => content);
  };

  const generationOutputHandler = (content) => {
    const now = Date.now();
    const isFreshOutputCycle = (now - lastOutputSignalAt) > 2000;
    lastOutputSignalAt = now;
    simpleTurnBurstAt = 0;
    stopSimpleStrongStreamWatcher();
    dispatchSimpleCutsFromText(content);
    if (mainDomPermissionGranted && (lastKnownMenuButtonCount < 0 || isFreshOutputCycle)) {
      void snapshotMenuButtonCount();
    }
    armSessionDiscovery('generation-output');
    return content;
  };

  const pointHitsRect = (clientX, clientY, rect) => (
    Boolean(rect)
    && rect.width > 0
    && rect.height > 0
    && clientX >= (rect.left - ACTION_HIT_TOLERANCE_PX)
    && clientX <= (rect.right + ACTION_HIT_TOLERANCE_PX)
    && clientY >= (rect.top - ACTION_HIT_TOLERANCE_PX)
    && clientY <= (rect.bottom + ACTION_HIT_TOLERANCE_PX)
  );

  const matchCachedActionRect = (clientX, clientY) => {
    if (!cachedActionRects.length) return null;
    if ((Date.now() - cachedActionRectsAt) > CACHED_ACTION_RECT_TTL_MS) {
      cachedActionRects = [];
      return null;
    }
    for (const entry of cachedActionRects) {
      if (pointHitsRect(clientX, clientY, entry)) {
        return { matched: true, isEasyEdit: entry.isEasyEdit, stage: 'cached-rect' };
      }
    }
    return null;
  };

  const refreshCachedActionRects = async () => {
    if (!settings.configured || !baseEndpoint || !settings.floatingEnabled || !mainDomPermissionGranted) {
      cachedActionRects = [];
      return;
    }
    try {
      const root = await getMainDocument({ allowPromptBehindDashboard: false });
      if (!root) return;
      let buttons = null;
      try {
        buttons = await root.querySelectorAll(ACTION_BUTTON_PRIORITY_SELECTOR);
      } catch (_) {
        buttons = await root.querySelectorAll(DRAW_GENERATE_BUTTON_SELECTOR).catch(() => null);
      }
      if (!buttons) {
        cachedActionRects = [];
        return;
      }
      const nextRects = [];
      try {
        const length = await buttons.length();
        const capped = Math.min(length || 0, 24);
        if (capped > 0) {
          const items = await Promise.all(
            Array.from({ length: capped }, (_, idx) => buttons.at(idx).catch(() => null)),
          );
          try {
            const measured = await Promise.all(items.map(async (btn) => {
              if (!btn) return null;
              const [rect, isEasyEdit] = await Promise.all([
                btn.getBoundingClientRect().catch(() => null),
                typeof btn.matches === 'function'
                  ? btn.matches(EASY_EDIT_BUTTON_SELECTOR).catch(() => false)
                  : Promise.resolve(false),
              ]);
              if (!rect || rect.width <= 0 || rect.height <= 0) return null;
              return {
                left: rect.left,
                right: rect.right,
                top: rect.top,
                bottom: rect.bottom,
                width: rect.width,
                height: rect.height,
                isEasyEdit,
              };
            }));
            for (const entry of measured) {
              if (entry) nextRects.push(entry);
            }
          } finally {
            items.forEach(releaseSafe);
          }
        }
      } finally {
        releaseSafe(buttons);
      }
      cachedActionRects = nextRects;
      cachedActionRectsAt = Date.now();
    } catch (_) {}
  };

  const scheduleActionRectSnapshot = (delay = ACTION_RECT_SNAPSHOT_DEBOUNCE_MS) => {
    if (!settings.configured || !baseEndpoint || !settings.floatingEnabled || !mainDomPermissionGranted) return;
    if (actionRectSnapshotTimer !== null) clearTimeout(actionRectSnapshotTimer);
    actionRectSnapshotTimer = setTimeout(() => {
      actionRectSnapshotTimer = null;
      void refreshCachedActionRects();
    }, delay);
  };

  const inspectButtonCandidate = async (button, clientX, clientY, allowActiveWithoutRect = false) => {
    if (!button) return null;
    const hasCoords = Number.isFinite(clientX) && Number.isFinite(clientY) && (clientX !== 0 || clientY !== 0);
    const [rect, isActive] = await Promise.all([
      hasCoords ? button.getBoundingClientRect().catch(() => null) : Promise.resolve(null),
      allowActiveWithoutRect && typeof button.matches === 'function'
        ? button.matches(':active').catch(() => false)
        : Promise.resolve(false),
    ]);
    const matched = (hasCoords && pointHitsRect(clientX, clientY, rect)) || isActive;
    if (!matched) return null;
    const isEasyEdit = typeof button.matches === 'function'
      ? await button.matches(EASY_EDIT_BUTTON_SELECTOR).catch(() => false)
      : false;
    return { matched: true, isEasyEdit };
  };

  const scanButtonCollection = async (buttons, clientX, clientY, reverse = false) => {
    if (!buttons) return null;
    try {
      const length = await buttons.length();
      if (!length || length <= 0) return null;
      const indices = [];
      if (reverse) {
        for (let index = length - 1; index >= 0; index -= 1) indices.push(index);
      } else {
        for (let index = 0; index < length; index += 1) indices.push(index);
      }
      for (let offset = 0; offset < indices.length; offset += ACTION_SCAN_BATCH_SIZE) {
        const slice = indices.slice(offset, offset + ACTION_SCAN_BATCH_SIZE);
        const batchButtons = await Promise.all(slice.map((idx) => buttons.at(idx).catch(() => null)));
        try {
          const results = await Promise.all(
            batchButtons.map((btn) => inspectButtonCandidate(btn, clientX, clientY, false)),
          );
          const hit = results.find((entry) => entry?.matched);
          if (hit) return hit;
        } finally {
          batchButtons.forEach(releaseSafe);
        }
      }
      return null;
    } finally {
      releaseSafe(buttons);
    }
  };

  const detectActionButtonHit = async (root, event, eventKind) => {
    const clientX = Number(event?.clientX);
    const clientY = Number(event?.clientY);
    const hasCoords = Number.isFinite(clientX) && Number.isFinite(clientY) && (clientX !== 0 || clientY !== 0);

    // Keyboard activation (Enter/Space) fires click with (0, 0) while the button has :focus.
    if (eventKind === 'click' && !hasCoords) {
      const focused = await root.querySelector(ACTION_BUTTON_FOCUS_SELECTOR).catch(() => null);
      if (focused) {
        try {
          const isEasyEdit = typeof focused.matches === 'function'
            ? await focused.matches(EASY_EDIT_BUTTON_SELECTOR).catch(() => false)
            : false;
          return { matched: true, isEasyEdit, stage: 'focus' };
        } finally {
          releaseSafe(focused);
        }
      }
      return null;
    }

    if (!hasCoords) return null;

    // Stage 1A: check :active first (~1-2 RPCs). Matches popover and draw-dialog clicks
    // immediately before popovertarget or reloadChat removes the element from layout.
    const activeBtn = await root.querySelector(ACTION_BUTTON_ACTIVE_SELECTOR).catch(() => null);
    if (activeBtn) {
      try {
        const hit = await inspectButtonCandidate(activeBtn, clientX, clientY, true);
        if (hit) return { ...hit, stage: 'active' };
      } finally {
        releaseSafe(activeBtn);
      }
    }

    // Stage 1B: check :hover (~1-2 RPCs), verified by pointer coordinates.
    const hoverBtn = await root.querySelector(ACTION_BUTTON_HOVER_SELECTOR).catch(() => null);
    if (hoverBtn) {
      try {
        const hit = await inspectButtonCandidate(hoverBtn, clientX, clientY, false);
        if (hit) return { ...hit, stage: 'hover' };
      } finally {
        releaseSafe(hoverBtn);
      }
    }

    // Stage 2: check only buttons inside currently open popovers or the draw-point dialog.
    try {
      const priorityButtons = await root.querySelectorAll(ACTION_BUTTON_PRIORITY_SELECTOR);
      const priorityHit = await scanButtonCollection(priorityButtons, clientX, clientY, true);
      if (priorityHit) return { ...priorityHit, stage: 'priority' };
    } catch (_) {}

    if (eventKind === 'click') return null;

    // Stage 3: scan all action buttons newest-to-oldest in parallel batches.
    const allButtons = await root.querySelectorAll(ACTION_BUTTON_SELECTOR);
    const fallbackHit = await scanButtonCollection(allButtons, clientX, clientY, true);
    return fallbackHit ? { ...fallbackHit, stage: 'reverse-scan' } : null;
  };

  const handleIllustrationActionEvent = async (event, eventKind) => {
    if (!settings.configured || !baseEndpoint || !settings.floatingEnabled) return;
    if (eventKind === 'pointerdown' && (event?.button === 1 || event?.button === 2)) return;
    const now = Date.now();
    if (eventKind === 'click') {
      lastDocumentClickAt = now;
      scheduleActionRectSnapshot(ACTION_RECT_SNAPSHOT_DEBOUNCE_MS);
    }
    if (eventKind === 'click' && (now - lastActionButtonSignalAt) < ACTION_SIGNAL_DEDUP_MS) return;
    if (pendingEasyEditUntil > now && easyEditInputVisible) {
      scheduleEasyEditModalCheck(150);
    }
    const clientX = Number(event?.clientX);
    const clientY = Number(event?.clientY);
    const hasCoords = Number.isFinite(clientX) && Number.isFinite(clientY) && (clientX !== 0 || clientY !== 0);

    // Stage 0 (0ms synchronous, zero RPCs): match against rects pre-snapshotted while the
    // popover or draw-point dialog was open, so even an instant mobile/trackpad tap that
    // closes popovertarget before our iframe receives pointerdown never misses.
    let hit = hasCoords ? matchCachedActionRect(clientX, clientY) : null;
    if (hit?.matched) {
      cachedActionRects = [];
    } else {
      try {
        let root = await getMainDocument({ allowPromptBehindDashboard: false });
        if (!root) return;
        try {
          hit = await detectActionButtonHit(root, event, eventKind);
        } catch (firstError) {
          root = await getMainDocument({ allowPromptBehindDashboard: false, forceFresh: true });
          if (!root) throw firstError;
          hit = await detectActionButtonHit(root, event, eventKind);
        }
      } catch (error) {
        if (debugEnabled) console.debug(LOG, 'illustration.pointer_signal_skipped', errorText(error));
        return;
      }
    }
    if (!hit?.matched) return;
    cachedActionRects = [];
    lastActionButtonSignalAt = Date.now();
    if (hit.isEasyEdit) {
      pendingEasyEditUntil = lastActionButtonSignalAt + EASY_EDIT_PENDING_MS;
      easyEditInputVisible = false;
      scheduleEasyEditModalCheck(300);
    }
    armSessionDiscovery('illustration-action-button', Math.max(signalWaitMs, ACTION_BUTTON_SIGNAL_WAIT_MS));
    if (debugEnabled) {
      console.debug(LOG, 'illustration.action_signal_matched', JSON.stringify({
        eventKind,
        stage: hit.stage,
        isEasyEdit: hit.isEasyEdit,
      }));
    }
  };

  const illustrationActionPointerHandler = (event) => {
    void handleIllustrationActionEvent(event, 'pointerdown');
  };

  const illustrationActionClickHandler = (event) => {
    void handleIllustrationActionEvent(event, 'click');
  };

  const illustrationScrollEndHandler = () => {
    if (cachedActionRects.length > 0) {
      scheduleActionRectSnapshot(ACTION_RECT_SNAPSHOT_DEBOUNCE_MS);
    }
  };

  const bindIllustrationActionSignal = async (body) => {
    if ((illustrationSignalListenerId && illustrationClickListenerId)
        || regenerationBinding || !settings.configured || !baseEndpoint) return;
    regenerationBinding = true;
    try {
      if (!body) throw new Error('main DOM body unavailable');
      const target = illustrationSignalRoot || body;
      if (!illustrationSignalListenerId) {
        illustrationSignalListenerId = await target.addEventListener(
          'pointerdown', illustrationActionPointerHandler, SIGNAL_LISTENER_OPTIONS,
        );
      }
      if (!illustrationClickListenerId) {
        illustrationClickListenerId = await target.addEventListener(
          'click', illustrationActionClickHandler, SIGNAL_LISTENER_OPTIONS,
        );
      }
      if (!illustrationScrollEndListenerId) {
        try {
          illustrationScrollEndListenerId = await target.addEventListener(
            'scrollend', illustrationScrollEndHandler, SIGNAL_LISTENER_OPTIONS,
          );
        } catch (_) {}
      }
      illustrationSignalRoot = target;
      regenerationBridgeUnavailableLogged = false;
    } catch (error) {
      if (!regenerationBridgeUnavailableLogged) {
        regenerationBridgeUnavailableLogged = true;
        console.warn(LOG, 'regeneration.signal_bridge_unavailable', errorText(error));
      }
    } finally {
      regenerationBinding = false;
    }
  };

  const initIllustrationActionSignalBridge = async ({ allowPromptBehindDashboard = false } = {}) => {
    if (!settings.configured || !baseEndpoint) return;
    if (illustrationSignalListenerId && illustrationClickListenerId && regenerationObserver) return;
    if (signalBridgeInitPromise) return await signalBridgeInitPromise;
    const task = (async () => {
      let body = null;
      try {
        const root = await getMainDocument({ allowPromptBehindDashboard });
        if (!root) {
          if (dashboardOpen && !mainDomPermissionGranted && !allowPromptBehindDashboard) return;
          throw new Error('main DOM access denied');
        }
        body = await root.querySelector('body');
        if (!body) throw new Error('main DOM body unavailable');
        await synchronizeEndpointForCurrentCharacter('signal-bridge-init');
        await bindIllustrationActionSignal(body);
        if (!regenerationObserver) {
          if (typeof Risuai.createMutationObserver !== 'function') {
            throw new Error('Risuai.createMutationObserver is unavailable');
          }
          const observer = await Risuai.createMutationObserver((mutations) => {
            releaseSafe(mutations);
            if (simpleStrongWatchActive) return;
            scheduleEndpointSyncForCurrentCharacter('character-navigation');
            scheduleDelayedMenuDiscoveryCheck();
            scheduleEasyEditModalCheck();
            if (lastDocumentClickAt > 0 && (Date.now() - lastDocumentClickAt) < RECENT_CLICK_MUTATION_WINDOW_MS) {
              scheduleActionRectSnapshot(150);
            }
          });
          // Risu's SafeMutationObserver wraps mutation.target as SafeElement. A
          // characterData mutation targets a Text node and crashes that wrapper.
          await observer.observe(body, { childList: true, subtree: true });
          regenerationObserver = observer;
        }
        if (lastKnownMenuButtonCount < 0) void snapshotMenuButtonCount();
      } catch (error) {
        if (!regenerationBridgeUnavailableLogged) {
          regenerationBridgeUnavailableLogged = true;
          console.warn(LOG, 'regeneration.signal_bridge_unavailable', errorText(error));
        }
      } finally {
        if (body && body !== illustrationSignalRoot) {
          releaseSafe(body);
        }
      }
    })();
    signalBridgeInitPromise = task;
    try {
      await task;
    } finally {
      if (signalBridgeInitPromise === task) signalBridgeInitPromise = null;
    }
  };

  const removeFloatingWindowNow = async () => {
    if (completionTimer !== null) clearTimeout(completionTimer);
    completionTimer = null;
    if (floatingStatusBox) {
      releaseSafe(floatingStatusBox);
      floatingStatusBox = null;
    }
    if (floatingWindow) {
      try { await floatingWindow.remove(); } catch (_) {}
      releaseSafe(floatingWindow);
    }
    floatingWindow = null;
    floatingSignature = '';
    lastFloatingLayoutKey = '';
    lastFloatingStatusKey = '';
    lastFloatingStructKey = '';
    lastFloatingStatusPaintedAt = 0;
    if (!floatingDomAttempted && !mainDomPermissionGranted) return;
    try {
      const root = await getMainDocument({ allowPromptBehindDashboard: false });
      if (!root) return;
      const stacks = await root.querySelectorAll(`.${FLOAT_STACK_CLASS}`);
      try {
        const length = await stacks.length();
        for (let index = 0; index < length; index += 1) {
          const stack = await stacks.at(index);
          if (stack) {
            try { await stack.remove(); } catch (_) {}
            releaseSafe(stack);
          }
        }
      } finally {
        releaseSafe(stacks);
      }
    } catch (_) {}
  };

  const removeFloatingWindow = async () => {
    while (floatingRenderPromise) {
      try { await floatingRenderPromise; } catch (_) {}
    }
    await removeFloatingWindowNow();
  };

  const ensureFloatingWindow = async (root) => {
    const layoutKey = `${settings.floatingOffsetX}:${settings.floatingOffsetY}:${settings.floatingZIndex}`;
    if (floatingWindow && floatingStatusBox && lastFloatingLayoutKey === layoutKey) {
      return {
        floating: floatingWindow,
        statusBox: floatingStatusBox,
        created: false,
      };
    }
    const body = await root.querySelector('body');
    if (!body) throw new Error('main DOM body unavailable');
    let stack = null;
    let container = null;
    let win = null;
    let statusBox = null;
    let created = false;
    try {
      const allStacks = await root.querySelectorAll(`.${FLOAT_STACK_CLASS}`);
      try {
        const count = await allStacks.length();
        if (count > 1) {
          for (let index = 1; index < count; index += 1) {
            const extra = await allStacks.at(index);
            if (extra) {
              try { await extra.remove(); } catch (_) {}
              releaseSafe(extra);
            }
          }
        }
      } finally {
        releaseSafe(allStacks);
      }

      stack = await root.querySelector(`body > .${FLOAT_STACK_CLASS}`);
      if (!stack) {
        const stray = await root.querySelector(`.${FLOAT_STACK_CLASS}`);
        if (stray) {
          try { await stray.remove(); } catch (_) {}
          releaseSafe(stray);
        }
        stack = await root.createElement('div');
        await stack.addClass(FLOAT_STACK_CLASS);
        await body.appendChild(stack);
        created = true;
      }
      await Promise.all([
        stack.setStyle('display', 'block'),
        stack.setStyle('visibility', 'visible'),
        stack.setStyle('opacity', '1'),
      ]);

      container = await stack.querySelector(`.${FLOAT_CONTAINER_CLASS}`)
        || await stack.querySelector('div');
      if (!container) {
        container = await root.createElement('div');
        await container.addClass(FLOAT_CONTAINER_CLASS);
        await stack.appendChild(container);
        created = true;
      } else {
        await container.addClass(FLOAT_CONTAINER_CLASS);
      }
      await Promise.all([
        container.setStyle('position', 'fixed'),
        container.setStyle('top', `${settings.floatingOffsetY}px`),
        container.setStyle('right', `${settings.floatingOffsetX}px`),
        container.setStyle('zIndex', String(settings.floatingZIndex)),
        container.setStyle('display', 'flex'),
        container.setStyle('flexDirection', 'column'),
        container.setStyle('gap', '10px'),
        container.setStyle('pointerEvents', 'none'),
        container.setStyle('maxWidth', 'calc(100vw - 24px)'),
        container.setStyle('visibility', 'visible'),
        container.setStyle('opacity', '1'),
      ]);

      win = await container.querySelector(`.${FLOAT_WINDOW_CLASS}`);
      if (!win) {
        win = await root.createElement('div');
        await win.addClass(FLOAT_WINDOW_CLASS);
        await container.appendChild(win);
        created = true;
      }
      await Promise.all([
        win.setStyle('display', 'flex'),
        win.setStyle('flexDirection', 'column'),
        win.setStyle('gap', '8px'),
        win.setStyle('visibility', 'visible'),
        win.setStyle('opacity', '1'),
        win.setStyle('pointerEvents', 'auto'),
      ]);

      statusBox = await win.querySelector(`.${FLOAT_STATUS_CLASS}`);
      const legacyPreviewBox = await win.querySelector(`.${FLOAT_LEGACY_PREVIEW_CLASS}`);
      if (legacyPreviewBox) {
        try { await legacyPreviewBox.remove(); } catch (_) {}
        releaseSafe(legacyPreviewBox);
      }
      if (!statusBox) {
        await win.setInnerHTML('');
        statusBox = await root.createElement('div');
        await statusBox.addClass(FLOAT_STATUS_CLASS);
        await Promise.all([
          statusBox.setStyle('display', 'flex'),
          statusBox.setStyle('flexDirection', 'column'),
          statusBox.setStyle('gap', '8px'),
        ]);
        await win.appendChild(statusBox);
        created = true;
      }
      if (floatingWindow && floatingWindow !== win) releaseSafe(floatingWindow);
      if (floatingStatusBox && floatingStatusBox !== statusBox) releaseSafe(floatingStatusBox);
      floatingWindow = win;
      floatingStatusBox = statusBox;
      lastFloatingLayoutKey = layoutKey;
      floatingDomAttempted = true;
      return { floating: win, statusBox, created };
    } finally {
      releaseSafe(body);
      releaseSafe(stack);
      releaseSafe(container);
    }
  };

  const renderFloatingWindowOnce = async (allowPromptBehindDashboard) => {
    const active = activeSessions();
    const activeIds = new Set(active.map((session) => session.session_id));
    const now = Date.now();
    const completed = state.sessions.filter((session) => !activeIds.has(session.session_id)
      && (sessionTimings.get(session.session_id)?.showUntil || 0) > now);
    const visible = [...active, ...completed];
    const showAlways = settings.floatingEnabled && settings.floatingAlwaysVisible;
    if (!settings.floatingEnabled || (!showAlways && (!state.online || visible.length === 0))) {
      await removeFloatingWindowNow();
      return;
    }
    if (completionTimer !== null) clearTimeout(completionTimer);
    completionTimer = null;
    try {
      let root = await getMainDocument({ allowPromptBehindDashboard });
      if (!root) {
        if (dashboardOpen && !mainDomPermissionGranted && !allowPromptBehindDashboard) {
          return;
        }
        throw new Error('main DOM access denied');
      }
      let ensured;
      try {
        ensured = await ensureFloatingWindow(root);
      } catch (firstError) {
        lastFloatingLayoutKey = '';
        root = await getMainDocument({ allowPromptBehindDashboard, forceFresh: true });
        if (!root) throw firstError;
        ensured = await ensureFloatingWindow(root);
      }
      const { statusBox, created } = ensured;
      let statusHtml = '';
      let structKey = '';
      if (visible.length > 0) {
        const sliced = visible.slice(0, 4);
        statusHtml = sliced.map((session) => {
          const progress = session?.progress || {};
          const timing = sessionTimings.get(session.session_id);
          const finished = !activeIds.has(session.session_id);
          const failed = ['error', 'failed', 'cancelled', 'canceled'].includes(String(progress.phase || '').toLowerCase())
            || ['error', 'failed', 'cancelled', 'canceled'].includes(String(session.status || '').toLowerCase());
          const accent = finished ? (failed ? '#ff647c' : '#42d392') : '#68a7ff';
          const phaseLower = String(progress.phase || '').toLowerCase();
          const phase = phaseLower === 'call1' ? 'OUTFIT'
            : phaseLower === 'call1_backtranslate' ? 'OUTFIT-BACKTRANSLATE'
            : phaseLower === 'simple_cut' ? 'SIMPLE'
            : phaseLower === 'cancelling' ? '취소 중'
            : (phaseLower === 'cancelled' || phaseLower === 'canceled') ? '취소됨'
            : String(progress.phase || session?.status || 'processing');
          const percent = Math.max(0, Math.min(100, safeNumber(progress.value)));
          const done = Math.max(0, Math.trunc(safeNumber(progress.done)));
          const total = Math.max(0, Math.trunc(safeNumber(progress.total)));
          const previewCount = Array.isArray(session?.preview_slots) ? session.preview_slots.length : 0;
          const generatedCount = session?.simple_mode ? Math.max(done, previewCount) : done;
          const countText = session?.simple_mode
            ? (finished
              ? (total > 0 && generatedCount < total ? `${generatedCount}/${total}장` : `총 ${generatedCount}장`)
              : (total > 0 ? `생성 ${generatedCount}/${total}장` : (generatedCount > 0 ? `생성 ${generatedCount}장` : '')))
            : (total > 0 ? `${done}/${total}` : '');
          return `<div style="min-width:230px;max-width:min(310px,calc(100vw - 24px));background:rgb(23 28 39 / 94%);color:#eaf0ff;border:1px solid #39445b;border-left:4px solid ${accent};border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgb(0 0 0 / 35%);font:12px/1.45 Inter,system-ui,sans-serif">
            <div style="display:flex;justify-content:space-between;gap:10px"><strong>LightBoard 삽화</strong><span style="color:#9eabc5">${escapeHtml(phase)}</span></div>
            <div style="margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(progress.label || '서버 처리 중')}</div>
            ${!finished && Array.isArray(session.active_llm_nodes) ? session.active_llm_nodes.map((node) => `<div style="margin-top:4px;color:#c8d3ef;overflow-wrap:anywhere">${escapeHtml(node.label || 'LLM')} · ${Number.isFinite(node.tps) ? `${node.tps.toFixed(1)} t/s` : '속도 측정 대기'}</div>`).join('') : ''}
            <div style="height:5px;background:#293043;border-radius:99px;overflow:hidden;margin-top:8px"><i style="display:block;width:${percent}%;height:100%;background:linear-gradient(90deg,#5e8cff,#55d6be)"></i></div>
            <div style="display:flex;justify-content:space-between;color:#9eabc5;margin-top:5px"><span>${percent.toFixed(1)}%</span><span>${escapeHtml(countText)}</span></div>
            <div style="margin-top:6px;color:#c8d3ef">${finished ? '전체 소요' : '전체 경과'} ${escapeHtml(timing?.text || '확인 중')}${timing?.observed ? ' · 감지 기준' : ''}</div>
          </div>`;
        }).join('');
        structKey = sliced.map((session) => {
          const previewCount = Array.isArray(session?.preview_slots) ? session.preview_slots.length : 0;
          return `${session?.session_id}:${session?.status}:${session?.progress?.phase}:${session?.progress?.label}:${session?.progress?.done}:${session?.progress?.total}:${previewCount}:${Math.round(safeNumber(session?.progress?.value))}`;
        }).join('|');

        const nextFloatingSignature = visible.map((session) => {
          const previewCount = Array.isArray(session?.preview_slots) ? session.preview_slots.length : 0;
          return `${session?.session_id}:${session?.progress?.phase}:${session?.progress?.value}:${session?.progress?.done || 0}:${previewCount}`;
        }).join('|');
        if (nextFloatingSignature !== floatingSignature) {
          floatingSignature = nextFloatingSignature;
          console.log(LOG, 'floating.shown', JSON.stringify({ count: active.length, zIndex: settings.floatingZIndex }));
        }
      } else {
        statusHtml = `<div style="min-width:230px;max-width:min(310px,calc(100vw - 24px));background:rgb(23 28 39 / 94%);color:#eaf0ff;border:1px solid #39445b;border-left:4px solid #9eabc5;border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgb(0 0 0 / 35%);font:12px/1.45 Inter,system-ui,sans-serif">
          <div style="display:flex;justify-content:space-between;gap:10px"><strong>LightBoard 삽화</strong><span style="color:#9eabc5">대기</span></div>
          <div style="margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">위치 확인용 미리보기 (활성 작업 없음)</div>
          <div style="height:5px;background:#293043;border-radius:99px;overflow:hidden;margin-top:8px"></div>
          <div style="display:flex;justify-content:space-between;color:#9eabc5;margin-top:5px"><span>항상 보이기</span><span>z ${settings.floatingZIndex}</span></div>
        </div>`;
        structKey = `idle:${settings.floatingZIndex}`;
        floatingSignature = '';
      }

      const streamingThrottle = simpleStrongWatchActive
        && !dashboardOpen
        && !created
        && structKey === lastFloatingStructKey
        && (now - lastFloatingStatusPaintedAt) < STREAMING_FLOATING_TICK_MS;
      if ((created || statusHtml !== lastFloatingStatusKey) && !streamingThrottle) {
        await statusBox.setInnerHTML(statusHtml);
        lastFloatingStatusKey = statusHtml;
        lastFloatingStructKey = structKey;
        lastFloatingStatusPaintedAt = now;
      }
      if (completed.length > 0) {
        const nextExpiry = Math.min(...completed.map((session) => sessionTimings.get(session.session_id).showUntil));
        // This timer only updates the DOM; completion never adds a server poll.
        completionTimer = setTimeout(() => {
          completionTimer = null;
          void renderFloatingWindow();
        }, Math.max(0, nextExpiry - Date.now()));
      }
      const hadDomError = Boolean(floatingDomError);
      floatingUnavailableLogged = false;
      floatingDomError = '';
      if (hadDomError && dashboardOpen) renderDashboard();
    } catch (error) {
      if (floatingStatusBox) { releaseSafe(floatingStatusBox); floatingStatusBox = null; }
      if (floatingWindow) { releaseSafe(floatingWindow); floatingWindow = null; }
      lastFloatingLayoutKey = '';
      lastFloatingStatusKey = '';
      lastFloatingStructKey = '';
      const message = errorText(error);
      const changed = floatingDomError !== message;
      floatingDomError = message;
      if (!floatingUnavailableLogged) {
        floatingUnavailableLogged = true;
        console.warn(LOG, 'floating.unavailable', message);
      }
      if (changed && dashboardOpen) renderDashboard();
    }
  };

  const renderFloatingWindow = async ({ allowPromptBehindDashboard = false } = {}) => {
    if (allowPromptBehindDashboard) floatingRenderAllowPrompt = true;
    if (floatingRenderPromise) {
      floatingRenderQueued = true;
      return await floatingRenderPromise;
    }
    const runner = (async () => {
      do {
        floatingRenderQueued = false;
        const allowPrompt = floatingRenderAllowPrompt;
        floatingRenderAllowPrompt = false;
        await renderFloatingWindowOnce(allowPrompt);
      } while (floatingRenderQueued);
    })();
    floatingRenderPromise = runner;
    try {
      await runner;
    } finally {
      if (floatingRenderPromise === runner) floatingRenderPromise = null;
    }
  };

  const publishStateChange = () => {
    const signature = JSON.stringify({
      online: state.online,
      error: state.error,
      sessions: state.sessions.map((session) => ({
        id: session?.session_id,
        status: session?.status,
        phase: session?.progress?.phase,
        value: session?.progress?.value,
        done: session?.progress?.done,
        total: session?.progress?.total,
        slots: session?.slots,
        manifestError: session?.manifestError,
      })),
    });
    if (signature !== lastSignature) {
      lastSignature = signature;
      console.log(LOG, 'status.changed', signature);
    } else if (debugEnabled) {
      console.debug(LOG, 'status.unchanged');
    }
  };

  const parseModuleVersionFromLoreEntry = (entry) => {
    if (!entry || typeof entry !== 'object') return null;
    const idText = String(entry.id || '').trim();
    const idMatch = /^lb-xnai-module-v(\d+)$/i.exec(idText);
    if (idMatch) {
      return { version: Number(idMatch[1]), legacyBuild: false };
    }
    const commentText = String(entry.comment || '').trim();
    const commentMatch = /SOYA\s+Simple\s+Cut\s+Guide\s*\[soya-v(\d+)\]/i.exec(commentText);
    if (commentMatch) {
      return { version: Number(commentMatch[1]), legacyBuild: false };
    }
    if (commentText === 'SOYA Simple Cut Guide'
        || String(entry.content || '').includes('⟪soya_simple_lore_start⟫')) {
      return { version: 75, legacyBuild: true };
    }
    return null;
  };

  const readModuleOperationMode = async () => {
    if (typeof Risuai?.parseRisuChat !== 'function') return '';
    try {
      const primary = String(await Risuai.parseRisuChat(
        '{{getglobalvar::toggle_lb-xnai.illustration.mode}}',
        { runVar: false, processRegex: false },
      ) || '').trim();
      if (primary === '0') return 'manual';
      if (primary === '1') return 'auto';
      if (primary === '2') return 'off';
      const legacy = String(await Risuai.parseRisuChat(
        '{{getglobalvar::toggle_lb-xnai.enabled}}',
        { runVar: false, processRegex: false },
      ) || '').trim();
      if (legacy === '1') return 'auto';
      if (legacy === '2') return 'manual';
      if (legacy === '0') return 'off';
    } catch (_) {}
    return '';
  };

  const inspectActiveModuleVersion = async ({ forceRender = true } = {}) => {
    if (moduleVersionCheck.checking) return;
    moduleVersionCheck = { ...moduleVersionCheck, checking: true, error: '' };
    renderDashboard(forceRender);
    try {
      let currentChar = null;
      if (typeof Risuai?.getCharacter === 'function') {
        try { currentChar = await Risuai.getCharacter(); } catch (_) { currentChar = null; }
      }
      if (!currentChar || typeof currentChar !== 'object') {
        moduleVersionCheck = {
          checking: false,
          checkedAt: Date.now(),
          status: 'no_character',
          detectedVersion: null,
          detectedVersions: [],
          legacyBuild: false,
          operationMode: '',
          error: '',
        };
        renderDashboard(forceRender);
        return;
      }

      const operationMode = await readModuleOperationMode();
      await readModuleYumiCompatToggle();
      if (typeof Risuai?.getCurrentLorebookEntries !== 'function') {
        moduleVersionCheck = {
          checking: false,
          checkedAt: Date.now(),
          status: 'unsupported',
          detectedVersion: null,
          detectedVersions: [],
          legacyBuild: false,
          operationMode,
          error: '',
        };
        renderDashboard(forceRender);
        return;
      }

      const entries = await Risuai.getCurrentLorebookEntries();
      const hits = [];
      for (const entry of Array.isArray(entries) ? entries : []) {
        const parsed = parseModuleVersionFromLoreEntry(entry);
        if (parsed) hits.push(parsed);
      }

      if (hits.length > 1) {
        const versions = hits.map((h) => h.version).sort((a, b) => b - a);
        moduleVersionCheck = {
          checking: false,
          checkedAt: Date.now(),
          status: 'duplicate',
          detectedVersion: versions[0],
          detectedVersions: versions,
          legacyBuild: hits.some((h) => h.legacyBuild),
          operationMode,
          error: '',
        };
        renderDashboard(forceRender);
        return;
      }

      if (hits.length === 1) {
        const hit = hits[0];
        const status = hit.legacyBuild || hit.version < REQUIRED_MODULE_VERSION
          ? 'outdated'
          : 'match';
        moduleVersionCheck = {
          checking: false,
          checkedAt: Date.now(),
          status,
          detectedVersion: hit.version,
          detectedVersions: [hit.version],
          legacyBuild: hit.legacyBuild,
          operationMode,
          error: '',
        };
        renderDashboard(forceRender);
        return;
      }

      // No v75+ module lorebook active; check whether a legacy (<=v74) module footprint exists.
      let hasLegacyState = Boolean(operationMode);
      if (!hasLegacyState && Array.isArray(currentChar.chats)) {
        const activePage = Number.isInteger(currentChar.chatPage) ? currentChar.chatPage : 0;
        const activeChat = currentChar.chats[activePage];
        const scriptState = activeChat && typeof activeChat.scriptstate === 'object'
          ? activeChat.scriptstate
          : null;
        if (scriptState) {
          hasLegacyState = Object.keys(scriptState).some((key) => (
            key.includes('lb-xnai-v42-stack') || key.includes('lb_xnai')
          ));
        }
      }
      moduleVersionCheck = {
        checking: false,
        checkedAt: Date.now(),
        status: hasLegacyState ? 'outdated' : 'missing',
        detectedVersion: null,
        detectedVersions: [],
        legacyBuild: false,
        operationMode,
        error: '',
      };
    } catch (error) {
      moduleVersionCheck = {
        checking: false,
        checkedAt: Date.now(),
        status: 'error',
        detectedVersion: null,
        detectedVersions: [],
        legacyBuild: false,
        operationMode: '',
        error: errorText(error),
      };
    }
    renderDashboard(forceRender);
  };

  const renderModuleVersionSection = () => {
    const check = moduleVersionCheck;
    const status = check.checking ? 'checking' : check.status;
    let tone = '';
    let badgeText = '확인 전';
    if (status === 'checking') {
      tone = 'working';
      badgeText = '확인 중...';
    } else if (status === 'match') {
      tone = 'ok';
      badgeText = '버전 일치';
    } else if (status === 'duplicate') {
      tone = 'warn';
      badgeText = '모듈 중복 활성';
    } else if (status === 'outdated') {
      tone = 'error';
      badgeText = check.legacyBuild ? '재임포트 필요' : '업데이트 필요';
    } else if (status === 'missing') {
      tone = 'error';
      badgeText = '모듈 미감지';
    } else if (status === 'no_character') {
      tone = '';
      badgeText = '캐릭터 미선택';
    } else if (status === 'unsupported') {
      tone = 'warn';
      badgeText = '확인 불가';
    } else if (status === 'error') {
      tone = 'error';
      badgeText = '확인 오류';
    }

    const opModeLabel = check.operationMode === 'auto'
      ? '자동'
      : check.operationMode === 'manual'
        ? '수동'
        : check.operationMode === 'off'
          ? '끄기'
          : '';
    const simpleModeLabel = simpleRosterState.enabled
      ? (simpleRosterState.mode === 'manga_simple' ? '일반 만화(심플)' : '일반 삽화(심플)')
      : '';

    const metaParts = [];
    if (opModeLabel) metaParts.push(`삽화 작동 모드: ${opModeLabel}`);
    if (simpleModeLabel) metaParts.push(`서버 심플 모드: ${simpleModeLabel}`);
    const metaText = metaParts.join(' · ');

    let detectedHtml = '<span class="compare-value muted">대시보드를 열면 자동으로 확인합니다.</span>';
    if (status === 'checking') {
      detectedHtml = '<span class="compare-value">활성 SOYA 삽화 모듈을 확인하는 중입니다...</span>';
    } else if (status === 'match') {
      const label = `soya-v${check.detectedVersion}`;
      detectedHtml = `<code class="compare-value">${escapeHtml(label)}</code>${metaText ? `<span class="compare-meta">${escapeHtml(metaText)}</span>` : ''}`;
    } else if (status === 'duplicate') {
      const labels = check.detectedVersions.map((v) => `soya-v${v}`).join(', ');
      detectedHtml = `<code class="compare-value">${escapeHtml(labels)}</code><span class="compare-meta">${check.detectedVersions.length}개 SOYA 모듈이 동시에 활성화되어 있습니다.</span>`;
    } else if (status === 'outdated') {
      if (check.legacyBuild && check.detectedVersion !== null) {
        detectedHtml = `<code class="compare-value">soya-v${check.detectedVersion} (이전 빌드)</code><span class="compare-meta">최신 ${escapeHtml(REQUIRED_MODULE_LABEL)} 파일로 재임포트가 필요합니다.</span>`;
      } else if (check.detectedVersion !== null) {
        detectedHtml = `<code class="compare-value">soya-v${check.detectedVersion}</code><span class="compare-meta">${escapeHtml(REQUIRED_MODULE_LABEL)} 이상이 필요합니다.</span>`;
      } else {
        detectedHtml = `<span class="compare-value">구버전(v74 이하) 또는 ${escapeHtml(REQUIRED_MODULE_LABEL)} 미활성</span>${metaText ? `<span class="compare-meta">${escapeHtml(metaText)}</span>` : ''}`;
      }
    } else if (status === 'missing') {
      detectedHtml = '<span class="compare-value">활성화된 SOYA 삽화 모듈 없음</span>';
    } else if (status === 'no_character') {
      detectedHtml = '<span class="compare-value muted">캐릭터 채팅 화면에서 확인하세요</span>';
    } else if (status === 'unsupported') {
      detectedHtml = '<span class="compare-value">현재 Risu 환경에서 모듈 로어북 조회 API를 지원하지 않습니다.</span>';
    } else if (status === 'error') {
      detectedHtml = `<span class="compare-value">조회 오류: ${escapeHtml(check.error || '알 수 없는 오류')}</span>`;
    }

    let noteText = `현재 플러그인(v${PLUGIN_VERSION})은 ${REQUIRED_MODULE_LABEL} 이상 모듈과 함께 동작하도록 맞춰져 있습니다.`;
    if (status === 'match') {
      noteText = `활성화된 SOYA 삽화 모듈(soya-v${check.detectedVersion})이 플러그인(v${PLUGIN_VERSION}) 요구 버전(${REQUIRED_MODULE_LABEL} 이상)과 일치합니다.`;
    } else if (status === 'duplicate') {
      noteText = `SOYA 삽화 모듈이 여러 버전 동시에 켜져 있으면 중복 실행이나 충돌이 발생할 수 있습니다. Risu 설정 → 모듈에서 구버전을 끄고 ${REQUIRED_MODULE_LABEL} 1개만 활성화하세요.`;
    } else if (status === 'outdated') {
      noteText = check.legacyBuild
        ? `이전 ${REQUIRED_MODULE_LABEL} 빌드가 활성화되어 있습니다. Risu 설정 → 모듈에서 기존 모듈을 삭제하거나 끈 뒤 최신 「라이트보드 삽화 ${REQUIRED_MODULE_LABEL}.module.charx」를 다시 가져와 활성화하세요.`
        : check.detectedVersion !== null
          ? `활성화된 모듈(soya-v${check.detectedVersion})이 플러그인(v${PLUGIN_VERSION}) 요구 버전(${REQUIRED_MODULE_LABEL})보다 낮습니다. 구버전을 끄고 「라이트보드 삽화 ${REQUIRED_MODULE_LABEL}.module.charx」를 활성화하세요.`
          : `플러그인(v${PLUGIN_VERSION})이 요구하는 ${REQUIRED_MODULE_LABEL} 모듈이 감지되지 않았습니다. 구버전(v74 이하)을 끄고 「라이트보드 삽화 ${REQUIRED_MODULE_LABEL}.module.charx」를 활성화하세요.`;
    } else if (status === 'missing') {
      noteText = `현재 캐릭터 또는 전역에서 SOYA 삽화 모듈(${REQUIRED_MODULE_LABEL})이 활성화되어 있지 않습니다. Risu 설정 → 모듈에서 「라이트보드 삽화 ${REQUIRED_MODULE_LABEL}.module.charx」를 가져와 활성화하세요.`;
    } else if (status === 'no_character') {
      noteText = '캐릭터 채팅 화면에 들어간 상태에서 이 화면을 열면 현재 적용된 SOYA 삽화 모듈 버전을 자동으로 점검합니다.';
    } else if (status === 'unsupported') {
      noteText = `Risu 설정 → 모듈에서 「라이트보드 삽화 ${REQUIRED_MODULE_LABEL}.module.charx」가 활성화되어 있는지 직접 확인하세요.`;
    } else if (status === 'error') {
      noteText = '모듈 버전을 읽는 중 오류가 발생했습니다. 아래 버튼으로 다시 확인하세요.';
    }

    const showSimpleAutoWarn = status === 'match'
      && simpleRosterState.enabled
      && Boolean(check.operationMode)
      && check.operationMode !== 'auto';

    return `<section class="card compare ${tone}">
      <div class="card-head"><h2 class="card-title">SOYA 삽화 모듈 버전 확인</h2><span class="status-badge ${tone}">${escapeHtml(badgeText)}</span></div>
      <div class="compare-grid">
        <div class="compare-item"><span class="compare-label">플러그인 요구 모듈</span><code class="compare-value">${escapeHtml(REQUIRED_MODULE_LABEL)} 이상</code><span class="compare-meta">플러그인 v${escapeHtml(PLUGIN_VERSION)} 기준</span></div>
        <div class="compare-item"><span class="compare-label">감지된 활성 모듈</span>${detectedHtml}</div>
      </div>
      <div class="module-download-box">
        <div class="module-download-copy">
          <span class="compare-label">모듈 다운로드 링크</span>
          <a id="lb-v42-module-url-link" class="module-download-link" href="${escapeHtml(MODULE_DOWNLOAD_URL)}" target="_blank" rel="noopener noreferrer">${escapeHtml(MODULE_DOWNLOAD_URL)}</a>
          <span class="compare-meta">플러그인과 모듈은 함께 업데이트됩니다. 다운로드 열기 또는 링크 복사를 이용하세요.</span>
        </div>
        <div class="module-download-actions">
          <button id="lb-v42-open-module-url" class="btn-secondary btn-sm" type="button">다운로드 열기</button>
          <button id="lb-v42-copy-module-url" class="btn-secondary btn-sm" type="button">${escapeHtml(moduleLinkCopyFeedback || '링크 복사')}</button>
        </div>
      </div>
      <div class="btn-row"><button id="lb-v42-check-module-version" class="btn-secondary" ${check.checking ? 'disabled' : ''}>${check.checking ? '확인 중...' : '모듈 버전 다시 확인'}</button></div>
      <p class="compare-note">${escapeHtml(noteText)}</p>
      ${showSimpleAutoWarn ? `<div class="alert warn"><strong>심플 모드 자동 작동 안내</strong><span>서버 출력 모드가 「${escapeHtml(simpleModeLabel)}」이지만 모듈의 「삽화 작동 모드」가 「${escapeHtml(opModeLabel)}」입니다. 실시간 심플 생성을 쓰려면 모듈 설정에서 「자동」으로 변경하세요.</span></div>` : ''}
    </section>`;
  };

  const renderImageEndpointSection = (configured) => {
    const check = imageEndpointCheck;
    const status = check.checking ? 'checking' : check.status;
    let tone = '';
    let badgeText = '확인 전';
    if (status === 'checking') {
      tone = 'working';
      badgeText = '확인 중...';
    } else if (status === 'match') {
      tone = 'ok';
      badgeText = '주소 일치';
    } else if (status === 'match_http_error') {
      tone = 'warn';
      badgeText = check.httpStatus !== null ? `주소 일치 · HTTP ${check.httpStatus}` : '주소 일치 · 응답 오류';
    } else if (status === 'mismatch') {
      tone = 'error';
      badgeText = '주소 다름';
    } else if (status === 'wrong_provider') {
      tone = 'error';
      badgeText = '공급자 다름';
    } else if (status === 'plugin_unconfigured') {
      tone = 'warn';
      badgeText = '플러그인 주소 미설정';
    } else if (status === 'not_found') {
      tone = 'warn';
      badgeText = '전송 기록 없음';
    } else if (status === 'permission_denied') {
      tone = 'warn';
      badgeText = '로그 권한 필요';
    } else if (status === 'unsupported') {
      tone = 'warn';
      badgeText = '확인 불가';
    } else if (status === 'error') {
      tone = 'error';
      badgeText = '확인 오류';
    }

    let pluginOrigin = '';
    let pluginPathname = '';
    if (configured) {
      try {
        const parsedPlugin = new URL(baseEndpoint);
        pluginOrigin = parsedPlugin.origin.toLowerCase();
        pluginPathname = parsedPlugin.pathname.replace(/\/+$/, '');
      } catch (_) {}
    }

    const metaParts = [];
    if (check.detectedPathname && status !== 'wrong_provider') metaParts.push(check.detectedPathname);
    if (check.httpStatus !== null) metaParts.push(`HTTP ${check.httpStatus}`);
    if (check.requestKind) metaParts.push(check.requestKind);
    const metaText = metaParts.join(' · ');

    let detectedHtml = '<span class="compare-value">아직 확인하지 않음</span><span class="compare-meta">삽화 생성을 시도한 뒤 아래 버튼으로 확인하세요.</span>';
    if (status === 'checking') {
      detectedHtml = '<span class="compare-value">Risu 요청 기록을 확인하는 중입니다...</span>';
    } else if (status === 'match' || status === 'match_http_error' || status === 'mismatch' || status === 'plugin_unconfigured') {
      detectedHtml = `<code class="compare-value">${escapeHtml(check.detectedOrigin)}</code>${metaText ? `<span class="compare-meta">${escapeHtml(metaText)}</span>` : ''}`;
    } else if (status === 'wrong_provider') {
      detectedHtml = `<code class="compare-value">${escapeHtml(check.detectedUrl)}</code>${metaText ? `<span class="compare-meta">${escapeHtml(metaText)}</span>` : ''}`;
    } else if (status === 'not_found') {
      detectedHtml = `<span class="compare-value">최근 요청 기록(${check.logCount}건)에서 확인되지 않음</span>`;
    } else if (status === 'permission_denied') {
      detectedHtml = '<span class="compare-value">Risu 요청 로그 조회 권한이 거부되었습니다.</span>';
    } else if (status === 'unsupported') {
      detectedHtml = '<span class="compare-value">현재 Risu에서 요청 로그 조회 API를 지원하지 않습니다.</span>';
    } else if (status === 'error') {
      detectedHtml = `<span class="compare-value">조회 오류: ${escapeHtml(check.error || '알 수 없는 오류')}</span>`;
    }

    let noteText = '리스의 설정 → 기타 봇 → 이미지 생성 주소는 직접 읽을 수 없습니다. 삽화 요청 후 오류가 났다면 아래 버튼으로 Risu가 실제로 보낸 주소가 플러그인 주소와 같은지 확인할 수 있습니다.';
    if (status === 'match') {
      noteText = '플러그인 서버 주소와 Risu 설정 → 기타 봇 → 이미지 생성 → ComfyUI 요청 URL이 같습니다.';
    } else if (status === 'match_http_error') {
      noteText = '두 주소는 같습니다. 주소 불일치가 아니라 서버 응답 오류이므로 아래 응답 요약과 서버 상태를 확인하세요.';
    } else if (status === 'mismatch') {
      if (check.detectedPathname === COMFY_API_PROMPT_PATH && check.detectedOrigin === pluginOrigin) {
        noteText = 'ComfyUI 요청 URL 끝에 /api가 붙어 /api/prompt로 전송되었습니다. 설정 → 기타 봇 → 이미지 생성 → ComfyUI 요청 URL에서 /api를 빼고 플러그인 주소 그대로 입력하세요.';
      } else if (check.detectedOrigin === pluginOrigin && pluginPathname !== '') {
        noteText = `Risu ComfyUI 요청 URL은 하위 경로(${pluginPathname})를 제외한 도메인(/prompt)으로 전송됩니다. 플러그인 서버 HTTPS 주소에서 하위 경로를 제거하세요.`;
      } else {
        noteText = '플러그인 서버 주소와 Risu 설정 → 기타 봇 → 이미지 생성 → ComfyUI → ComfyUI 요청 URL이 서로 다릅니다. 플러그인 주소를 복사해 ComfyUI 요청 URL에 동일하게 붙여넣으세요.';
      }
    } else if (status === 'wrong_provider') {
      noteText = 'ComfyUI(/prompt)가 아닌 다른 이미지 생성 공급자로 요청이 전송되었습니다. 설정 → 기타 봇 → 이미지 생성 → 이미지 생성 공급자를 ComfyUI로 바꾸고 ComfyUI 요청 URL에 플러그인 주소를 입력하세요.';
    } else if (status === 'plugin_unconfigured') {
      noteText = 'Risu 이미지 생성 요청은 감지되었지만 플러그인의 서버 HTTPS 주소가 아직 저장되지 않았습니다. 위 입력칸에 같은 주소를 저장하세요.';
    } else if (status === 'not_found') {
      noteText = '아직 삽화 생성을 시도하지 않았거나, 설정 → 기타 봇 → 이미지 생성의 이미지 생성 공급자가 None이거나, Workflow JSON이 비어 있거나, ComfyUI 요청 URL이 기본값(http://localhost:8188)·차단된 주소여서 요청 기록이 남지 않았을 수 있습니다. 설정을 확인한 뒤 삽화 생성 직후 다시 확인하세요.';
    } else if (status === 'permission_denied') {
      noteText = 'Risu 요청 로그 조회 권한(fetchLogs)이 거부되어 최근 전송 주소를 읽을 수 없습니다. Risu를 새로고침한 뒤 다시 시도해 권한을 허용해 주세요.';
    } else if (status === 'unsupported') {
      noteText = '현재 Risu 환경에서 getFetchLogs API를 지원하지 않아 자동 비교를 사용할 수 없습니다. 위 플러그인 주소와 설정 → 기타 봇 → 이미지 생성 → ComfyUI 요청 URL을 직접 대조하세요.';
    } else if (status === 'error') {
      noteText = 'Risu 요청 로그를 읽는 중 오류가 발생했습니다. 잠시 후 다시 시도하세요.';
    }

    const showResponseSummary = Boolean(check.responseSummary)
      && (status === 'mismatch' || status === 'match_http_error' || status === 'wrong_provider');

    return `<section class="card compare ${tone}">
      <div class="card-head"><h2 class="card-title">RISU 이미지 생성 주소 비교</h2><span class="status-badge ${tone}">${escapeHtml(badgeText)}</span></div>
      <div class="compare-grid">
        <div class="compare-item"><span class="compare-label">플러그인 서버 주소</span>${configured ? `<code class="compare-value">${escapeHtml(baseEndpoint)}</code>` : '<span class="compare-value muted">설정 전</span>'}</div>
        <div class="compare-item"><span class="compare-label">최근 Risu 전송 주소</span>${detectedHtml}</div>
      </div>
      <div class="btn-row"><button id="lb-v42-check-image-endpoint" class="btn-primary" ${check.checking ? 'disabled' : ''}>${check.checking ? '확인 중...' : '최근 전송 주소 확인'}</button><button id="lb-v42-copy-endpoint" class="btn-secondary" ${configured ? '' : 'disabled'}>${copyFeedback ? escapeHtml(copyFeedback) : '플러그인 주소 복사'}</button></div>
      <p class="compare-note">${escapeHtml(noteText)}</p>
      ${showResponseSummary ? `<div class="alert warn"><strong>최근 응답 요약</strong><span>${escapeHtml(check.responseSummary)}</span></div>` : ''}
      <small class="field-help">최근 전송 기록 기준입니다. 설정 → 기타 봇 → 이미지 생성 주소를 수정한 뒤에는 삽화를 한 번 다시 보내야 반영됩니다.</small>
    </section>`;
  };

  const renderConnectionSection = (endpointValue) => {
    const { running, checkedAt, responseMs, diagnosis, source, endpoint } = connectionCheck;
    if (!running && !checkedAt) return '';
    const stageRows = connectionStageStatuses().map((stage, index) => (
      `<li class="check-row"><span>${index + 1}. ${escapeHtml(stage.label)}</span><span class="status-badge ${stage.tone}">${escapeHtml(stage.text)}</span></li>`
    )).join('');
    const summary = running
      ? '연결을 확인하는 중입니다...'
      : `확인 시각 ${formatConnectionTime(checkedAt)}${Number.isFinite(responseMs) ? ` · 응답 시간 ${responseMs}ms` : ''}`;
    let diagnosisHtml = '';
    if (diagnosis) {
      const connected = diagnosis.stage === 'data';
      let saveNote = '';
      if (diagnosis.stage === 'address') {
        saveNote = '주소가 저장되지 않았습니다.';
      } else if (source === 'save') {
        saveNote = connected
          ? '주소는 저장되었고 서버에도 연결되었습니다.'
          : diagnosis.stage === 'version'
            ? '주소는 저장되었고 서버도 응답했지만, 버전이 맞지 않아 연결을 완료하지 못했습니다.'
            : '주소는 저장되었지만 서버 연결에는 실패했습니다.';
      }
      const unsaved = diagnosis.stage !== 'address'
        && String(endpointValue || '').trim().replace(/\/+$/, '') !== endpoint;
      diagnosisHtml = `<div class="alert ${connected ? 'warn' : 'error'}">
          ${saveNote ? `<span>${escapeHtml(saveNote)}</span>` : ''}
          <strong class="check-title">${escapeHtml(diagnosis.title)}</strong>
          <span>${escapeHtml(diagnosis.cause)}</span>
          <strong>이렇게 해 보세요</strong>
          <ol class="check-steps">${diagnosis.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
          ${unsaved ? '<span>입력칸의 주소는 아직 저장되지 않았습니다. 이 결과는 이전에 저장한 주소를 확인한 것입니다.</span>' : ''}
          ${dashboardPollPaused ? '<span>자동 재시도는 일시 중지했습니다. 「저장 및 연결 확인」 또는 「새로고침」으로 다시 시도하세요.</span>' : ''}
        </div>`;
    }
    return `<div class="check-box" aria-busy="${running ? 'true' : 'false'}">
        <span class="field-label">연결 확인 단계</span>
        <ol class="check-list">${stageRows}</ol>
        <small class="field-help" role="status">${escapeHtml(summary)}</small>
        ${diagnosisHtml}
        ${running ? '' : `<div class="btn-row"><button id="lb-v42-copy-connection" type="button" class="btn-secondary btn-sm">${escapeHtml(connectionCopyFeedback || '진단 정보 복사')}</button></div>
        <details id="lb-v42-connection-detail" class="check-detail" ${connectionDetailOpen ? 'open' : ''}><summary>자세한 기술 정보</summary><pre>${escapeHtml(buildConnectionReport())}</pre></details>`}
      </div>`;
  };

  const isDashboardFieldInUse = () => botSelectInteracting
    || /^lb-v42-(?:endpoint|bot-select|float-[zxy])$/.test(String(document.activeElement?.id || ''));

  // Rendering replaces every element, so a press must finish its click before a deferred render runs.
  const flushPendingRender = () => {
    if (!dashboardOpen || !dashboardRenderPending || dashboardPointerDown || isDashboardFieldInUse()) return;
    const focusedId = String(document.activeElement?.id || '');
    renderDashboard(endpointEditing);
    if (focusedId && document.activeElement?.id !== focusedId) {
      document.getElementById(focusedId)?.focus({ preventScroll: true });
    }
  };

  const schedulePendingRender = () => {
    if (dashboardRenderPending && !dashboardPointerDown) setTimeout(flushPendingRender, PENDING_RENDER_DELAY_MS);
  };

  const releaseDashboardPointer = () => {
    document.removeEventListener('pointerup', releaseDashboardPointer, true);
    document.removeEventListener('pointercancel', releaseDashboardPointer, true);
    dashboardPointerDown = false;
    schedulePendingRender();
  };

  const pressDashboardPointer = (event) => {
    // A native select popup may never report pointerup; botSelectInteracting guards it instead.
    if (event.target?.id === 'lb-v42-bot-select') return;
    dashboardPointerDown = true;
    document.addEventListener('pointerup', releaseDashboardPointer, true);
    document.addEventListener('pointercancel', releaseDashboardPointer, true);
  };

  // Show the result of a check the user started unless they are typing, choosing a bot or mid-click.
  const renderConnectionCheck = () => {
    if (dashboardPointerDown) dashboardRenderPending = true;
    else renderDashboard(!isDashboardFieldInUse());
  };

  const renderDashboard = (force = false) => {
    if (!dashboardOpen) return;
    const liveEndpointInput = document.getElementById('lb-v42-endpoint');
    if (liveEndpointInput) {
      endpointDraft = String(liveEndpointInput.value || '');
    }
    const activeEl = document.activeElement;
    const activeId = activeEl && activeEl.id ? String(activeEl.id) : '';
    const editingInput = activeId === 'lb-v42-endpoint'
      || activeId === 'lb-v42-bot-select'
      || activeId === 'lb-v42-float-z'
      || activeId === 'lb-v42-float-x'
      || activeId === 'lb-v42-float-y';
    if (!force && (endpointEditing || editingInput || botSelectInteracting)) {
      dashboardRenderPending = true;
      return;
    }
    const configured = settings.configured && Boolean(baseEndpoint);
    const endpointValue = endpointEditing
      ? endpointDraft
      : (endpointDraft || (configured ? baseEndpoint : (settings.endpoint || endpointPrefill)));
    const dataFailed = state.online && connectionCheck.diagnosis?.stage === 'data';
    const connectionLabel = !configured ? '설정 전'
      : connectionCheck.running ? '연결 확인 중'
        : dataFailed ? '온라인 · 목록 조회 실패'
          : state.online ? '온라인'
            : connectionCheck.diagnosis?.stage === 'version' ? '버전 확인 필요'
              : state.checkedAt ? '연결 실패' : '확인 전';
    const connectionTone = !configured ? ''
      : connectionCheck.running ? 'working'
        : dataFailed ? 'warn'
          : state.online ? 'ok' : state.checkedAt ? 'error' : 'working';
    const armed = !watchSawActive && Date.now() < armedUntil;
    const activeCount = activeSessions().length;
    const mainAlert = Boolean(state.error || connectionCheck.diagnosis)
      || imageEndpointCheck.status === 'mismatch'
      || imageEndpointCheck.status === 'wrong_provider'
      || moduleVersionCheck.status === 'outdated'
      || moduleVersionCheck.status === 'missing'
      || moduleVersionCheck.status === 'duplicate';
    const watchBadgeText = watchSawActive ? '활성 추적 중' : armed ? '세션 대기 중' : '자동 감시';
    const watchBadgeTone = watchSawActive ? 'ok' : armed ? 'working' : '';
    const runLlmSupported = hasRunLlmApi();
    const relayBadgeText = !settings.llmRelayEnabled
      ? '꺼짐'
      : !configured
        ? '서버 미설정'
        : !runLlmSupported || llmRelayState.status === 'unsupported'
          ? '미지원'
          : llmRelayState.status === 'error'
            ? '연결 오류'
            : llmRelayState.activeJobs > 0
              ? `처리 중 ${llmRelayState.activeJobs}건`
              : llmRelayState.connected
                ? '연결됨 · 대기 중'
                : '연결 시도 중';
    const relayBadgeTone = !settings.llmRelayEnabled
      ? ''
      : !configured || !runLlmSupported || llmRelayState.status === 'unsupported'
        ? 'warn'
        : llmRelayState.status === 'error'
          ? 'error'
          : llmRelayState.activeJobs > 0
            ? 'working'
            : llmRelayState.connected
              ? 'ok'
              : 'working';
    const yumiCompatEffective = isYumiCompatActive();
    const yumiCompatBadgeText = settings.yumiTranslatorCompat
      ? '활성'
      : moduleYumiCompatEnabled
        ? '활성 (모듈 토글)'
        : '꺼짐';
    const yumiCompatBadgeTone = yumiCompatEffective ? 'ok' : '';
    const settingsDotClass = llmRelayState.status === 'error' && settings.llmRelayEnabled
      ? 'error'
      : (armed || watchSawActive || (settings.llmRelayEnabled && llmRelayState.connected))
        ? 'working'
        : '';
    const botValue = String(botState.draft || '');
    const botNames = [...botState.bots];
    if (botValue && !botNames.includes(botValue)) botNames.unshift(botValue);
    const botOptions = [
      `<option value="" ${botValue === '' ? 'selected' : ''}>선택 안 함</option>`,
      ...botNames.map((name) => (
        `<option value="${escapeHtml(name)}" ${name === botValue ? 'selected' : ''}>${escapeHtml(name)}</option>`
      )),
    ].join('');
    const rows = state.sessions.map((session) => {
      const sessionId = String(session?.session_id || '');
      const progress = session?.progress || {};
      const percent = Math.max(0, Math.min(100, safeNumber(progress.value)));
      const done = Math.max(0, Math.trunc(safeNumber(progress.done)));
      const total = Math.max(0, Math.trunc(safeNumber(progress.total)));
      const statusLower = String(session?.status || 'missing').toLowerCase();
      const phaseLower = String(progress.phase || '').toLowerCase();
      const active = isSessionActive(session);
      const isCancelling = phaseLower === 'cancelling' || sessionCancelInFlight.has(sessionId);
      const isCancelled = !active && (
        statusLower === 'cancelled'
        || statusLower === 'canceled'
        || phaseLower === 'cancelled'
        || phaseLower === 'canceled'
      );
      const isError = !active && !isCancelled && (
        statusLower === 'error'
        || statusLower === 'failed'
        || phaseLower === 'error'
        || phaseLower === 'failed'
      );
      const phase = phaseLower === 'call1' ? 'OUTFIT'
        : phaseLower === 'call1_backtranslate' ? 'OUTFIT-BACKTRANSLATE'
        : phaseLower === 'simple_cut' ? 'SIMPLE'
        : isCancelling ? '취소 중'
        : isCancelled ? '취소됨'
        : String(progress.phase || session?.status || 'building');
      const sessionTone = active
        ? (isCancelling ? 'warn' : 'working')
        : isCancelled ? 'warn'
        : isError ? 'error'
        : statusLower === 'ready' ? 'ok' : '';
      const sessionClass = active
        ? (isCancelling ? 'cancelling' : 'working')
        : isCancelled ? 'cancelled'
        : isError ? 'error'
        : statusLower === 'ready' ? 'ready' : '';
      const timing = sessionTimings.get(sessionId);
      const cancelError = sessionCancelErrors.get(sessionId) || '';
      const canCancel = active && configured && Boolean(sessionId);
      const llmChips = Array.isArray(session.active_llm_nodes) && session.active_llm_nodes.length
        ? `<div class="node-chips">${session.active_llm_nodes.map((node) => `<span class="node-chip">${escapeHtml(node.label || 'LLM')} · ${Number.isFinite(node.tps) ? `${node.tps.toFixed(1)} t/s` : '속도 측정 대기'}</span>`).join('')}</div>`
        : '';
      return `<article class="session ${sessionClass}">
        <div class="session-head"><code class="session-id">${escapeHtml(sessionId)}</code><div class="session-head-right"><span class="status-badge ${sessionTone}">${escapeHtml(phase)}</span>${canCancel ? `<button type="button" class="btn-danger btn-sm lb-v42-cancel-session" data-session-id="${escapeHtml(sessionId)}" aria-label="세션 ${escapeHtml(sessionId)} 취소" ${isCancelling ? 'disabled' : ''}>${isCancelling ? '취소 중...' : '취소'}</button>` : ''}</div></div>
        <div class="session-label">${escapeHtml(progress.label || '처리 중')}</div>
        ${llmChips}
        <div class="bar"><i style="width:${percent}%"></i></div>
        <div class="session-meta"><span>${percent.toFixed(1)}%${total > 0 ? ` · ${done} / ${total}` : ''}</span><span>${timing?.finishedAt ? '전체 소요' : '전체 경과'} ${escapeHtml(timing?.text || '확인 중')}${timing?.observed ? ' · 감지 기준' : ''}</span></div>
        ${Array.isArray(session?.slots) && session.slots.length ? `<div class="slots">slots: ${escapeHtml(session.slots.join(', '))}</div>` : ''}
        ${cancelError ? `<div class="alert error compact"><span>취소 실패: ${escapeHtml(cancelError)}</span></div>` : ''}
        ${session?.manifestError ? `<div class="alert warn compact"><span>슬롯 메타데이터 경고: ${escapeHtml(session.manifestError)}</span></div>` : ''}
      </article>`;
    }).join('');

    const nextHtml = `
      <style>
        #${ROOT_ID}{position:fixed;inset:0;z-index:${ROOT_Z_INDEX};overflow:auto;background:#0b0f17;color:#f1f5f9;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
        #${ROOT_ID},#${ROOT_ID} *{box-sizing:border-box}
        #${ROOT_ID} .topbar{position:sticky;top:0;z-index:10;background:rgb(11 15 23 / 92%);backdrop-filter:blur(10px);border-bottom:1px solid #1e2739}
        #${ROOT_ID} .topbar-inner{max-width:820px;margin:0 auto;padding:14px 20px 10px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
        #${ROOT_ID} .tabs-wrap{max-width:820px;margin:0 auto;padding:0 20px 12px}
        #${ROOT_ID} .tabs-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;border-radius:11px;background:#0c111b;border:1px solid #202a3f}
        #${ROOT_ID} .tab-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:8px 12px;border-radius:8px;border:1px solid transparent;background:transparent;color:#94a3b8;font-size:13px;font-weight:600;cursor:pointer;transition:background-color .15s ease,color .15s ease,border-color .15s ease}
        #${ROOT_ID} .tab-btn:hover{color:#e2e8f0;background:#151d2d}
        #${ROOT_ID} .tab-btn[aria-selected="true"]{background:#1c2638;border-color:#33415c;color:#f8fafc;box-shadow:0 1px 2px rgb(0 0 0 / 28%)}
        #${ROOT_ID} .tab-count{font-size:11px;font-weight:650;padding:1px 7px;border-radius:999px;background:#172033;border:1px solid #2a3752;color:#94a3b8;font-variant-numeric:tabular-nums}
        #${ROOT_ID} .tab-btn[aria-selected="true"] .tab-count{background:#25334d;border-color:#3d5074;color:#e2e8f0}
        #${ROOT_ID} .tab-count.active{background:rgb(59 130 246 / 18%);border-color:rgb(96 165 250 / 45%);color:#93c5fd}
        #${ROOT_ID} .tab-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
        #${ROOT_ID} .tab-dot.error{background:#fb7185}
        #${ROOT_ID} .tab-dot.working{background:#60a5fa}
        #${ROOT_ID} .tab-panel{display:flex;flex-direction:column;gap:14px}
        #${ROOT_ID} .title-group{display:flex;flex-direction:column;gap:4px;min-width:0}
        #${ROOT_ID} .title-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
        #${ROOT_ID} h1{font-size:19px;font-weight:700;letter-spacing:-0.01em;margin:0;color:#f8fafc}
        #${ROOT_ID} .sub{font-size:12px;color:#8fa0bc}
        #${ROOT_ID} .topbar-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
        #${ROOT_ID} .shell{max-width:820px;margin:0 auto;padding:18px 20px 36px;display:flex;flex-direction:column;gap:14px}
        #${ROOT_ID} .card{border:1px solid #232d42;border-radius:14px;background:#121824;padding:16px 18px;box-shadow:0 1px 2px rgb(0 0 0 / 24%)}
        #${ROOT_ID} .card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px}
        #${ROOT_ID} .card-title{font-size:14px;font-weight:650;margin:0;color:#f1f5f9;letter-spacing:-0.01em}
        #${ROOT_ID} .divider{height:1px;background:#1f293d;margin:14px 0}
        #${ROOT_ID} .field{display:flex;flex-direction:column;gap:7px}
        #${ROOT_ID} .field-label{font-size:12px;font-weight:600;color:#cbd5e1}
        #${ROOT_ID} .field-help{display:block;font-size:12px;line-height:1.45;color:#8fa0bc;margin-top:4px}
        #${ROOT_ID} .input-row{display:flex;gap:8px;align-items:stretch}
        #${ROOT_ID} .input-row input{flex:1;min-width:0}
        #${ROOT_ID} .btn-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
        #${ROOT_ID} input[type=text],#${ROOT_ID} input[type=number],#${ROOT_ID} select{width:100%;border:1px solid #2f3c56;background:#0c111b;color:#f1f5f9;border-radius:9px;padding:9px 12px;font-size:13px;line-height:1.4;transition:border-color .15s ease,box-shadow .15s ease}
        #${ROOT_ID} input[type=text]:hover,#${ROOT_ID} input[type=number]:hover,#${ROOT_ID} select:hover{border-color:#445678}
        #${ROOT_ID} input:disabled,#${ROOT_ID} select:disabled{opacity:.55;cursor:not-allowed}
        #${ROOT_ID} button{border-radius:9px;padding:9px 14px;font-size:13px;font-weight:600;line-height:1.25;cursor:pointer;white-space:nowrap;transition:background-color .15s ease,border-color .15s ease,opacity .15s ease}
        #${ROOT_ID} .btn-primary{border:1px solid #3b82f6;background:#2563eb;color:#fff}
        #${ROOT_ID} .btn-primary:hover:not(:disabled){background:#3b82f6;border-color:#60a5fa}
        #${ROOT_ID} .btn-secondary{border:1px solid #33415c;background:#1b2333;color:#e2e8f0}
        #${ROOT_ID} .btn-secondary:hover:not(:disabled){background:#243047;border-color:#4a5d80}
        #${ROOT_ID} .btn-danger{border:1px solid #6b2938;background:#321720;color:#fda4af}
        #${ROOT_ID} .btn-danger:hover:not(:disabled){background:#441e2a;border-color:#94384c}
        #${ROOT_ID} .btn-sm{padding:5px 10px;font-size:12px;border-radius:8px}
        #${ROOT_ID} button:disabled{opacity:.45;cursor:not-allowed}
        #${ROOT_ID} button:focus-visible,#${ROOT_ID} a:focus-visible,#${ROOT_ID} summary:focus-visible,#${ROOT_ID} input:focus-visible,#${ROOT_ID} select:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}
        #${ROOT_ID} .status-badge{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:650;padding:3px 9px;border-radius:999px;border:1px solid #313e59;background:#1c2538;color:#cbd5e1;font-variant-numeric:tabular-nums}
        #${ROOT_ID} .status-badge .dot{width:7px;height:7px;border-radius:50%;background:#7e8ba3;flex-shrink:0}
        #${ROOT_ID} .status-badge.ok{background:rgb(16 185 129 / 13%);border-color:rgb(52 211 153 / 38%);color:#6ee7b7}
        #${ROOT_ID} .status-badge.ok .dot{background:#34d399}
        #${ROOT_ID} .status-badge.warn{background:rgb(245 158 11 / 13%);border-color:rgb(251 191 36 / 38%);color:#fcd34d}
        #${ROOT_ID} .status-badge.warn .dot{background:#fbbf24}
        #${ROOT_ID} .status-badge.error{background:rgb(244 63 94 / 14%);border-color:rgb(251 113 133 / 40%);color:#fda4af}
        #${ROOT_ID} .status-badge.error .dot{background:#fb7185}
        #${ROOT_ID} .status-badge.working{background:rgb(59 130 246 / 15%);border-color:rgb(96 165 250 / 40%);color:#93c5fd}
        #${ROOT_ID} .status-badge.working .dot{background:#60a5fa}
        #${ROOT_ID} .alert{display:flex;flex-direction:column;gap:4px;margin-top:10px;padding:10px 12px;border-radius:10px;font-size:12px;line-height:1.5;overflow-wrap:anywhere}
        #${ROOT_ID} .alert.compact{margin-top:8px;padding:8px 10px}
        #${ROOT_ID} .alert strong{font-size:11px;letter-spacing:.01em}
        #${ROOT_ID} .alert.error{background:rgb(244 63 94 / 11%);border:1px solid rgb(251 113 133 / 35%);color:#fecdd3}
        #${ROOT_ID} .alert.warn{background:rgb(245 158 11 / 11%);border:1px solid rgb(251 191 36 / 34%);color:#fde68a}
        #${ROOT_ID} .check-box{margin-top:14px}
        #${ROOT_ID} .check-list{list-style:none;margin:8px 0 0;padding:0;border:1px solid #232f45;border-radius:10px;background:#0c111b}
        #${ROOT_ID} .check-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;font-size:12.5px;color:#e2e8f0}
        #${ROOT_ID} .check-row + .check-row{border-top:1px solid #1f293d}
        #${ROOT_ID} .check-row .status-badge{flex-shrink:0}
        #${ROOT_ID} .alert .check-title{font-size:13px}
        #${ROOT_ID} .check-steps{margin:0;padding-left:20px}
        #${ROOT_ID} .check-steps li + li{margin-top:3px}
        #${ROOT_ID} .check-detail{margin-top:10px;font-size:12px;color:#8fa0bc}
        #${ROOT_ID} .check-detail summary{cursor:pointer}
        #${ROOT_ID} .check-detail pre{margin:8px 0 0;padding:10px 12px;border:1px solid #232f45;border-radius:9px;background:#0c111b;color:#cbd5e1;font-size:11.5px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}
        #${ROOT_ID} .compare{border-left:4px solid #3a4866}
        #${ROOT_ID} .compare.ok{border-left-color:#34d399}
        #${ROOT_ID} .compare.warn{border-left-color:#fbbf24}
        #${ROOT_ID} .compare.error{border-left-color:#fb7185}
        #${ROOT_ID} .compare.working{border-left-color:#60a5fa}
        #${ROOT_ID} .compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        #${ROOT_ID} .compare-item{border:1px solid #232f45;border-radius:10px;background:#0c111b;padding:10px 12px;min-width:0}
        #${ROOT_ID} .module-download-box{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px;padding:10px 12px;border:1px solid #232f45;border-radius:10px;background:#0c111b}
        #${ROOT_ID} .module-download-copy{min-width:0;flex:1}
        #${ROOT_ID} .module-download-link{display:inline-block;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;color:#60a5fa;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}
        #${ROOT_ID} .module-download-link:hover{color:#93c5fd}
        #${ROOT_ID} .module-download-actions{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap}
        #${ROOT_ID} .compare-label{display:block;font-size:11px;font-weight:600;color:#8fa0bc;margin-bottom:5px}
        #${ROOT_ID} .compare-value{display:block;font-size:12px;color:#f1f5f9;overflow-wrap:anywhere}
        #${ROOT_ID} .compare-value.muted{color:#8fa0bc}
        #${ROOT_ID} .compare-meta{display:block;font-size:11px;color:#8fa0bc;margin-top:4px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
        #${ROOT_ID} .compare-note{margin:12px 0 0;font-size:12.5px;line-height:1.55;color:#d6e0f0}
        #${ROOT_ID} .compare .field-help{margin-top:10px}
        #${ROOT_ID} .setting-row{display:flex;align-items:center;justify-content:space-between;gap:16px}
        #${ROOT_ID} .setting-row.dimmed,#${ROOT_ID} .setting-block.dimmed{opacity:.62}
        #${ROOT_ID} .setting-copy{display:flex;flex-direction:column;gap:3px;min-width:0}
        #${ROOT_ID} .setting-title{font-size:13px;font-weight:600;color:#f1f5f9;cursor:pointer}
        #${ROOT_ID} .setting-desc{font-size:12px;line-height:1.45;color:#8fa0bc}
        #${ROOT_ID} .switch{position:relative;display:inline-flex;align-items:center;flex-shrink:0;cursor:pointer}
        #${ROOT_ID} .switch input{position:absolute;opacity:0;width:42px;height:24px;margin:0;cursor:pointer}
        #${ROOT_ID} .switch-track{width:42px;height:24px;border-radius:999px;background:#273249;border:1px solid #3c4b6b;position:relative;transition:background-color .16s ease,border-color .16s ease}
        #${ROOT_ID} .switch-track::after{content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#e2e8f0;transition:transform .16s ease,background-color .16s ease}
        #${ROOT_ID} .switch input:checked + .switch-track{background:#2563eb;border-color:#60a5fa}
        #${ROOT_ID} .switch input:checked + .switch-track::after{transform:translateX(18px);background:#fff}
        #${ROOT_ID} .switch input:focus-visible + .switch-track{outline:2px solid #60a5fa;outline-offset:2px}
        #${ROOT_ID} .setting-block{display:flex;flex-direction:column;gap:8px}
        #${ROOT_ID} .float-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
        #${ROOT_ID} .float-field{display:flex;flex-direction:column;gap:5px;font-size:11px;font-weight:600;color:#94a3b8}
        #${ROOT_ID} .float-field input{font-variant-numeric:tabular-nums}
        #${ROOT_ID} .session-list{display:flex;flex-direction:column;gap:10px}
        #${ROOT_ID} .session{border:1px solid #243047;border-left:4px solid #60a5fa;border-radius:11px;padding:13px 14px;background:#0c111b}
        #${ROOT_ID} .session.ready{border-left-color:#34d399}
        #${ROOT_ID} .session.error{border-left-color:#fb7185}
        #${ROOT_ID} .session.cancelled,#${ROOT_ID} .session.cancelling{border-left-color:#fbbf24}
        #${ROOT_ID} .session-head,#${ROOT_ID} .session-meta{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
        #${ROOT_ID} .session-head-right{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}
        #${ROOT_ID} .session-id{font-size:11.5px;color:#94a3b8}
        #${ROOT_ID} .session-label{margin:8px 0 6px;font-size:13px;font-weight:500;color:#e2e8f0;overflow-wrap:anywhere}
        #${ROOT_ID} .node-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 8px}
        #${ROOT_ID} .node-chip{font-size:11px;padding:2px 8px;border-radius:999px;background:#192336;border:1px solid #2b3a57;color:#cbd5e1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        #${ROOT_ID} .bar{height:6px;border-radius:999px;overflow:hidden;background:#1e293b;margin-top:8px}
        #${ROOT_ID} .bar i{display:block;height:100%;background:linear-gradient(90deg,#3b82f6,#34d399);transition:width .2s ease}
        #${ROOT_ID} .session-meta,#${ROOT_ID} .slots{font-size:12px;color:#8fa0bc;margin-top:8px;font-variant-numeric:tabular-nums}
        #${ROOT_ID} .model-id-list{display:flex;flex-direction:column;gap:6px;margin-top:4px}
        #${ROOT_ID} .model-id-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid #232f45;border-radius:9px;background:#0c111b}
        #${ROOT_ID} .model-id-row code{flex:1;min-width:0;user-select:all}
        #${ROOT_ID} .model-id-actions{display:inline-flex;align-items:center;gap:6px;flex-shrink:0}
        #${ROOT_ID} .compare-item-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px}
        #${ROOT_ID} .compare-item-head .compare-label{margin-bottom:0}
        #${ROOT_ID} code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;color:#cbd5e1;overflow-wrap:anywhere}
        #${ROOT_ID} .empty{color:#8fa0bc;font-size:13px;padding:26px 14px;text-align:center;border:1px dashed #2b3750;border-radius:10px;background:#0d1320}
        @media(max-width:640px){
          #${ROOT_ID} .model-id-row,#${ROOT_ID} .module-download-box{flex-direction:column;align-items:stretch}
          #${ROOT_ID} .model-id-actions,#${ROOT_ID} .module-download-actions{justify-content:flex-end}
          #${ROOT_ID} .topbar-inner{padding:10px 14px 8px;gap:8px}
          #${ROOT_ID} .tabs-wrap{padding:0 14px 10px}
          #${ROOT_ID} .tab-btn{padding:7px 8px;font-size:12.5px;gap:5px}
          #${ROOT_ID} h1{font-size:17px}
          #${ROOT_ID} .topbar-actions{width:100%;justify-content:flex-end}
          #${ROOT_ID} .shell{padding:14px 14px 28px;gap:12px}
          #${ROOT_ID} .tab-panel{gap:12px}
          #${ROOT_ID} .card{padding:14px}
          #${ROOT_ID} .input-row{flex-direction:column}
          #${ROOT_ID} .btn-row{flex-direction:column}
          #${ROOT_ID} .btn-row button,#${ROOT_ID} .input-row button{width:100%}
          #${ROOT_ID} .compare-grid{grid-template-columns:1fr}
          #${ROOT_ID} .float-grid{grid-template-columns:repeat(auto-fit,minmax(100px,1fr))}
        }
      </style>
      <main id="${ROOT_ID}">
        <header class="topbar">
          <div class="topbar-inner">
            <div class="title-group">
              <div class="title-row">
                <h1>soya comfy manager v90</h1>
                <span class="status-badge ${connectionTone}"><span class="dot"></span>${escapeHtml(connectionLabel)}</span>
              </div>
              <div class="sub">삽화 서버 연결 · 주소 비교 · 진행 상태 · LLM 중계</div>
            </div>
            <div class="topbar-actions">
              <button id="lb-v42-refresh" class="btn-secondary" ${configured && !connectionCheck.running ? '' : 'disabled'}>새로고침</button>
              <button id="lb-v42-close" class="btn-secondary">닫기</button>
            </div>
          </div>
          <div class="tabs-wrap">
            <div class="tabs-list" role="tablist" aria-label="대시보드 탭">
              <button id="lb-v42-tab-main" class="tab-btn" role="tab" type="button" aria-selected="${activeDashboardTab === 'main' ? 'true' : 'false'}" aria-controls="lb-v42-panel-main" tabindex="${activeDashboardTab === 'main' ? '0' : '-1'}"><span>메인</span>${mainAlert ? '<span class="tab-dot error" aria-hidden="true"></span>' : ''}</button>
              <button id="lb-v42-tab-history" class="tab-btn" role="tab" type="button" aria-selected="${activeDashboardTab === 'history' ? 'true' : 'false'}" aria-controls="lb-v42-panel-history" tabindex="${activeDashboardTab === 'history' ? '0' : '-1'}"><span>히스토리</span><span class="tab-count ${activeCount > 0 ? 'active' : ''}">${state.sessions.length}</span></button>
              <button id="lb-v42-tab-settings" class="tab-btn" role="tab" type="button" aria-selected="${activeDashboardTab === 'settings' ? 'true' : 'false'}" aria-controls="lb-v42-panel-settings" tabindex="${activeDashboardTab === 'settings' ? '0' : '-1'}"><span>설정</span>${settingsDotClass ? `<span class="tab-dot ${settingsDotClass}" aria-hidden="true"></span>` : ''}</button>
            </div>
          </div>
        </header>
        <div class="shell">
          ${activeDashboardTab === 'main' ? `<div id="lb-v42-panel-main" class="tab-panel" role="tabpanel" aria-labelledby="lb-v42-tab-main">
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">서버 연결</h2>
              </div>
              <div class="field">
                <label class="field-label" for="lb-v42-endpoint">서버 HTTPS 주소</label>
                <div class="input-row">
                  <input id="lb-v42-endpoint" type="text" value="${escapeHtml(endpointValue)}" placeholder="https://example.trycloudflare.com">
                  <button id="lb-v42-save-check" class="btn-primary">저장 및 연결 확인</button>
                </div>
                <small class="field-help">한 번 저장하면 같은 서버 주소를 캐릭터 전환 시 자동 반영합니다. 짧은 슬롯 URL은 120자 이하여야 합니다.</small>
              </div>
              ${renderConnectionSection(endpointValue)}
              ${endpointPersistWarning ? `<div class="alert warn"><strong>캐릭터 주소 반영 안내</strong><span>${escapeHtml(endpointPersistWarning)}</span></div>` : ''}
              <div class="divider"></div>
              <div class="field">
                <label class="field-label" for="lb-v42-bot-select">백엔드 활성 봇</label>
                <select id="lb-v42-bot-select" ${!configured || !state.online || botState.loading || botState.saving ? 'disabled' : ''}>${botOptions}</select>
                <small class="field-help">${!configured ? '서버 주소를 먼저 저장하세요.' : botState.loading ? '백엔드 봇 목록을 불러오는 중입니다.' : botState.saving ? '활성 봇을 저장하는 중입니다.' : !state.online ? '서버에 연결되면 봇 목록을 불러와 선택할 수 있습니다.' : botState.error && !botState.bots.length ? '봇 목록을 확인할 수 없습니다.' : `${botState.bots.length}개 봇 · 선택 즉시 백엔드에 저장됩니다.`}</small>
              </div>
              ${botState.error ? `<div class="alert warn"><span>${escapeHtml(botState.error)}</span></div>` : ''}
            </section>
            ${renderModuleVersionSection()}
            ${renderImageEndpointSection(configured)}
          </div>` : ''}
          ${activeDashboardTab === 'history' ? `<div id="lb-v42-panel-history" class="tab-panel" role="tabpanel" aria-labelledby="lb-v42-tab-history">
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">삽화 세션</h2>
                <span class="status-badge ${activeCount > 0 ? 'working' : ''}">${activeCount > 0 ? `진행 중 ${activeCount} · ` : ''}전체 ${state.sessions.length}건</span>
              </div>
              ${rows ? `<div class="session-list">${rows}</div>` : '<div class="empty">조회된 삽화 세션이 없습니다.</div>'}
            </section>
          </div>` : ''}
          ${activeDashboardTab === 'settings' ? `<div id="lb-v42-panel-settings" class="tab-panel" role="tabpanel" aria-labelledby="lb-v42-tab-settings">
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">플로팅 진행창 및 감시</h2>
                <span class="status-badge ${watchBadgeTone}">${escapeHtml(watchBadgeText)}</span>
              </div>
              <div class="setting-row">
                <div class="setting-copy">
                  <label class="setting-title" for="lb-v42-floating-enabled">플로팅 진행창 활성화</label>
                  <span class="setting-desc">활성 삽화 작업이 감지되면 화면 모서리에 진행창을 표시합니다.</span>
                </div>
                <label class="switch">
                  <input id="lb-v42-floating-enabled" type="checkbox" role="switch" ${settings.floatingEnabled ? 'checked' : ''}>
                  <span class="switch-track"></span>
                </label>
              </div>
              <div class="divider"></div>
              <div class="setting-row ${settings.floatingEnabled ? '' : 'dimmed'}">
                <div class="setting-copy">
                  <label class="setting-title" for="lb-v42-float-always">항상 보이기 (위치 잡기용)</label>
                  <span class="setting-desc">활성 작업이 없어도 미리보기 창을 띄워 둡니다. 위치를 잡은 뒤 끄면 됩니다.</span>
                </div>
                <label class="switch">
                  <input id="lb-v42-float-always" type="checkbox" role="switch" ${settings.floatingAlwaysVisible ? 'checked' : ''}>
                  <span class="switch-track"></span>
                </label>
              </div>
              <div class="divider"></div>
              <div class="setting-block ${settings.floatingEnabled ? '' : 'dimmed'}">
                <span class="field-label">플로팅 창 위치 · z-index</span>
                <div class="float-grid">
                  <label class="float-field">z-index<input id="lb-v42-float-z" type="number" min="0" max="99999" value="${settings.floatingZIndex}"></label>
                  <label class="float-field">오른쪽 여백 (px)<input id="lb-v42-float-x" type="number" min="0" max="4000" value="${settings.floatingOffsetX}"></label>
                  <label class="float-field">위쪽 여백 (px)<input id="lb-v42-float-y" type="number" min="0" max="4000" value="${settings.floatingOffsetY}"></label>
                </div>
                <small class="field-help">다른 플러그인과 겹칠 때 z-index를 낮추세요. 대시보드를 닫아야 플로팅 창이 보입니다.</small>
              </div>
              ${settings.floatingEnabled && floatingDomError ? `<div class="alert warn"><strong>플로팅 진행창 표시 불가</strong><span>${escapeHtml(/main DOM access denied/i.test(floatingDomError) ? 'RisuAI의 메인 DOM 접근 권한이 거부되어 플로팅 진행창을 표시할 수 없습니다. RisuAI를 새로고침한 뒤 권한 확인창에서 허용을 선택해 주세요.' : floatingDomError)}</span></div>` : ''}
              <div class="divider"></div>
              <div class="setting-block">
                <span class="field-label">세션 감시 제어</span>
                <div class="btn-row" style="margin-top:0">
                  <button id="lb-v42-arm" class="btn-secondary" ${configured ? '' : 'disabled'}>수동 감시 (10분)</button>
                  <button id="lb-v42-disarm" class="btn-danger" ${armed || watchSawActive ? '' : 'disabled'}>감시 중지</button>
                </div>
                <small class="field-help">${armed ? '삽화 세션을 기다리는 중입니다.' : watchSawActive ? '활성 삽화 세션을 추적 중입니다.' : '일반 생성과 모듈의 전체·개별 생성 버튼을 자동 감지합니다.'} · 대기 중 요청 없음 (감지 ${Math.round(discoveryPollMs / 1000)}초 / 활성 ${Math.round(pollMs / 1000)}초 · Health 5분 캐시)</small>
              </div>
            </section>
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">Yumi Translator 실시간 호환</h2>
                <span class="status-badge ${yumiCompatBadgeTone}"><span class="dot"></span>${escapeHtml(yumiCompatBadgeText)}</span>
              </div>
              <div class="setting-row">
                <div class="setting-copy">
                  <label class="setting-title" for="lb-v42-yumi-compat-enabled">Yumi Translator 실시간 호환 활성화</label>
                  <span class="setting-desc">Yumi Translator 사용 시 심플 모드 컷 가이드를 별도 시스템 메시지로 분리하고 컷 마커를 HTML 주석(&lt;!-- «soya_cut» ... «/soya_cut» --&gt;)으로 감싸 번역 중 마커 손상·삭제를 방지합니다.</span>
                </div>
                <label class="switch">
                  <input id="lb-v42-yumi-compat-enabled" type="checkbox" role="switch" ${settings.yumiTranslatorCompat ? 'checked' : ''}>
                  <span class="switch-track"></span>
                </label>
              </div>
              ${moduleYumiCompatEnabled && !settings.yumiTranslatorCompat ? '<div class="alert ok"><strong>모듈 토글 활성화됨</strong><span>Risu 모듈 토글(🌱 SOYA 삽화 → Yumi Translator 실시간 호환)이 켜져 있어 호환 모드가 이미 적용 중입니다.</span></div>' : ''}
              <small class="field-help">실시간 생성(글을 받아오며 즉시 삽화 요청)을 위해서는 Yumi Translator의 「분할 출력 번역」과 기본 「HTML 주석」 보호 규칙이 켜져 있어야 하며, SOYA 삽화 모듈 v79 이상이 필요합니다. 분할 청크 크기(splitMinChunkChars)가 작을수록 첫 삽화 요청이 빨라지며, 비분할 일괄 번역 모드에서는 번역 완료 후 삽화가 생성됩니다.</small>
            </section>
            <section class="card">
              <div class="card-head">
                <h2 class="card-title">공방 LLM 중계</h2>
                <span class="status-badge ${relayBadgeTone}"><span class="dot"></span>${escapeHtml(relayBadgeText)}</span>
              </div>
              <div class="setting-row ${configured && runLlmSupported ? '' : 'dimmed'}">
                <div class="setting-copy">
                  <label class="setting-title" for="lb-v42-llm-relay-enabled">공방 LLM 중계 활성화</label>
                  <span class="setting-desc">켜면 Comfy 공방의 「RisuAI 연동 LLM」 슬롯 요청을 이 RisuAI 탭의 모델(Provider Manager · Copilot Manager 포함)로 실행해 돌려줍니다.</span>
                </div>
                <label class="switch">
                  <input id="lb-v42-llm-relay-enabled" type="checkbox" role="switch" ${settings.llmRelayEnabled ? 'checked' : ''} ${!runLlmSupported ? 'disabled' : ''}>
                  <span class="switch-track"></span>
                </label>
              </div>
              ${!runLlmSupported ? '<div class="alert warn"><strong>Risu API 미지원</strong><span>현재 RisuAI 환경에서 Plugin API v3 runLLMModel을 지원하지 않습니다.</span></div>' : ''}
              ${settings.llmRelayEnabled && !configured ? '<div class="alert warn"><strong>서버 주소 필요</strong><span>메인 탭에서 서버 HTTPS 주소를 저장하면 LLM 중계가 자동으로 연결됩니다.</span></div>' : ''}
              ${settings.llmRelayEnabled && llmRelayState.lastError ? `<div class="alert error"><strong>최근 중계 오류</strong><span>${escapeHtml(llmRelayState.lastError)}</span></div>` : ''}
              <small class="field-help">${settings.llmRelayEnabled
                ? `롱폴링 방식(최대 ${Math.round(LLM_RELAY_POLL_WAIT_MS / 1000)}초 대기 · 동시 ${LLM_RELAY_MAX_CONCURRENT}건) · 완료 ${llmRelayState.completedCount}건 · 오류 ${llmRelayState.errorCount}건${llmRelayState.lastModel ? ` · 최근 모델: ${escapeHtml(llmRelayState.lastModel)}` : ''}`
                : '기본값은 꺼짐입니다. 끄면 대기 중 LLM 중계 요청을 전혀 보내지 않습니다.'}</small>
              <div class="divider"></div>
              <div class="setting-block">
                <span class="field-label">모델 ID 확인 · 복사</span>
                <span class="setting-desc">공방의 「고정 모델 ID (선택)」에 붙여 넣을 정확한 Risu 모델 ID를 조회·복사합니다.</span>
                <div class="btn-row" style="margin-top:0">
                  <button id="lb-v42-inspect-models" type="button" class="btn-primary" ${modelLookupState.checking ? 'disabled' : ''}>${modelLookupState.checking ? '확인 중...' : '현재 모델 ID 확인'}</button>
                  <button id="lb-v42-inspect-log-models" type="button" class="btn-secondary" ${modelLookupState.checking ? 'disabled' : ''}>최근 호출 로그에서 불러오기</button>
                  ${Array.isArray(settings.knownModels) && settings.knownModels.length > 0 ? '<button id="lb-v42-clear-models" type="button" class="btn-danger">목록 비우기</button>' : ''}
                </div>
                ${(modelLookupState.mainModel || modelLookupState.subModel) ? `<div class="compare-grid">
                  <div class="compare-item">
                    <div class="compare-item-head"><span class="compare-label">현재 메인 모델</span>${modelLookupState.mainModel ? `<button type="button" class="btn-secondary btn-sm lb-v42-copy-model" data-model-id="${escapeHtml(modelLookupState.mainModel)}">${modelCopyFeedbackId === modelLookupState.mainModel ? '복사됨' : '복사'}</button>` : ''}</div>
                    ${modelLookupState.mainModel ? `<code class="compare-value" style="user-select:all">${escapeHtml(modelLookupState.mainModel)}</code>` : '<span class="compare-value muted">미확인</span>'}
                  </div>
                  <div class="compare-item">
                    <div class="compare-item-head"><span class="compare-label">현재 보조 모델</span>${modelLookupState.subModel ? `<button type="button" class="btn-secondary btn-sm lb-v42-copy-model" data-model-id="${escapeHtml(modelLookupState.subModel)}">${modelCopyFeedbackId === modelLookupState.subModel ? '복사됨' : '복사'}</button>` : ''}</div>
                    ${modelLookupState.subModel ? `<code class="compare-value" style="user-select:all">${escapeHtml(modelLookupState.subModel)}</code>` : '<span class="compare-value muted">미확인</span>'}
                  </div>
                </div>` : ''}
                ${modelLookupState.note ? `<small class="field-help">${escapeHtml(modelLookupState.note)}</small>` : ''}
                ${modelLookupState.error ? `<div class="alert warn"><span>${escapeHtml(modelLookupState.error)}</span></div>` : ''}
                ${Array.isArray(settings.knownModels) && settings.knownModels.length > 0 ? `<div class="model-id-list" aria-label="기억된 Risu 모델 ID 목록">${settings.knownModels.map((modelId) => `<div class="model-id-row"><code>${escapeHtml(modelId)}</code><div class="model-id-actions"><button type="button" class="btn-secondary btn-sm lb-v42-copy-model" data-model-id="${escapeHtml(modelId)}">${modelCopyFeedbackId === modelId ? '복사됨' : '복사'}</button><button type="button" class="btn-danger btn-sm lb-v42-remove-model" data-model-id="${escapeHtml(modelId)}" aria-label="${escapeHtml(modelId)} 삭제">삭제</button></div></div>`).join('')}</div>` : ''}
                <small class="field-help">원하는 모델을 Risu 메인·보조 모델로 선택해 둔 뒤 「현재 모델 ID 확인」을 누르거나, 한 번 호출한 뒤 「최근 호출 로그에서 불러오기」를 누르면 정확한 ID가 목록에 기록됩니다.</small>
              </div>
            </section>
          </div>` : ''}
        </div>
      </main>`;

    if (!force && nextHtml === lastDashboardHtml) {
      dashboardRenderPending = false;
      return;
    }
    const prevScrollTop = document.getElementById(ROOT_ID)?.scrollTop || 0;
    document.documentElement.style.cssText = 'margin:0;width:100%;height:100%;overflow:hidden;';
    document.body.style.cssText = 'margin:0;width:100%;height:100%;overflow:hidden;background:#0b0f17;';
    document.body.innerHTML = nextHtml;
    lastDashboardHtml = nextHtml;
    dashboardRenderPending = false;
    const nextRoot = document.getElementById(ROOT_ID);
    if (nextRoot && prevScrollTop > 0) nextRoot.scrollTop = prevScrollTop;
    nextRoot?.addEventListener('pointerdown', pressDashboardPointer, true);

    const selectDashboardTab = (nextTab, { focusTab = false } = {}) => {
      if (!DASHBOARD_TABS.includes(nextTab) || nextTab === activeDashboardTab) return;
      botSelectInteracting = false;
      const focusedId = document.activeElement?.id || '';
      if (focusedId === 'lb-v42-float-z' || focusedId === 'lb-v42-float-x' || focusedId === 'lb-v42-float-y') {
        void saveSettings();
        void renderFloatingWindow({ allowPromptBehindDashboard: true });
      }
      activeDashboardTab = nextTab;
      renderDashboard(true);
      if (focusTab) document.getElementById(`lb-v42-tab-${nextTab}`)?.focus();
    };
    DASHBOARD_TABS.forEach((tab, index) => {
      const button = document.getElementById(`lb-v42-tab-${tab}`);
      if (!button) return;
      button.addEventListener('click', () => selectDashboardTab(tab));
      button.addEventListener('keydown', (event) => {
        let nextIndex = -1;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % DASHBOARD_TABS.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + DASHBOARD_TABS.length) % DASHBOARD_TABS.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = DASHBOARD_TABS.length - 1;
        if (nextIndex >= 0) {
          event.preventDefault();
          selectDashboardTab(DASHBOARD_TABS[nextIndex], { focusTab: true });
        }
      });
    });

    document.getElementById('lb-v42-endpoint')?.addEventListener('focus', () => {
      stopTimer();
    });
    document.getElementById('lb-v42-endpoint')?.addEventListener('input', (event) => {
      endpointDraft = String(event.currentTarget?.value || '');
      endpointEditing = true;
      stopTimer();
    });
    document.getElementById('lb-v42-endpoint')?.addEventListener('blur', () => {
      schedulePendingRender();
      if (!endpointEditing && !dashboardPollPaused) {
        schedulePoll();
        wakeLlmRelay();
      }
    });
    document.getElementById('lb-v42-endpoint')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        document.getElementById('lb-v42-save-check')?.click();
      }
    });
    document.getElementById('lb-v42-close')?.addEventListener('click', async () => {
      await closeModuleDownloadModal();
      dashboardOpen = false;
      dashboardPollPaused = false;
      endpointEditing = false;
      endpointDraft = '';
      botSelectInteracting = false;
      dashboardRenderPending = false;
      lastDashboardHtml = '';
      await Risuai.hideContainer();
      wakeLlmRelay();
      if (settings.configured && baseEndpoint
          && (!illustrationSignalListenerId || !illustrationClickListenerId || !regenerationObserver)) {
        void initIllustrationActionSignalBridge();
      }
      void renderFloatingWindow();
      schedulePoll();
    });
    document.getElementById('lb-v42-check-image-endpoint')?.addEventListener('click', () => {
      void checkImageEndpoint();
    });
    document.getElementById('lb-v42-copy-endpoint')?.addEventListener('click', () => {
      void copyPluginEndpoint();
    });
    const botSelectEl = document.getElementById('lb-v42-bot-select');
    if (botSelectEl) {
      // A disabled select can receive pointerdown but never blur, which would hold back every later render.
      const markBotInteracting = () => { if (!botSelectEl.disabled) botSelectInteracting = true; };
      botSelectEl.addEventListener('pointerdown', markBotInteracting);
      botSelectEl.addEventListener('mousedown', markBotInteracting);
      botSelectEl.addEventListener('focus', markBotInteracting);
      botSelectEl.addEventListener('blur', () => {
        botSelectInteracting = false;
        schedulePendingRender();
      });
      botSelectEl.addEventListener('change', (event) => {
        botSelectInteracting = false;
        const selected = String(event.currentTarget?.value || '');
        void saveBotSelection(selected);
      });
    }
    document.getElementById('lb-v42-floating-enabled')?.addEventListener('change', async (event) => {
      const hadFocus = document.activeElement === event.currentTarget;
      settings.floatingEnabled = Boolean(event.currentTarget?.checked);
      renderDashboard(true);
      if (hadFocus) document.getElementById('lb-v42-floating-enabled')?.focus();
      await saveSettings();
      await renderFloatingWindow({ allowPromptBehindDashboard: true });
      schedulePoll();
    });
    document.getElementById('lb-v42-float-always')?.addEventListener('change', async (event) => {
      settings.floatingAlwaysVisible = Boolean(event.currentTarget?.checked);
      await saveSettings();
      await renderFloatingWindow({ allowPromptBehindDashboard: true });
      schedulePoll();
    });
    document.getElementById('lb-v42-yumi-compat-enabled')?.addEventListener('change', async (event) => {
      const hadFocus = document.activeElement === event.currentTarget;
      settings.yumiTranslatorCompat = Boolean(event.currentTarget?.checked);
      await saveSettings();
      if (settings.configured && baseEndpoint) {
        void syncSimpleRoster('yumi-compat-toggle', { force: true, ensureHealth: true });
      }
      renderDashboard(true);
      if (hadFocus) document.getElementById('lb-v42-yumi-compat-enabled')?.focus();
    });
    document.getElementById('lb-v42-llm-relay-enabled')?.addEventListener('change', async (event) => {
      const hadFocus = document.activeElement === event.currentTarget;
      settings.llmRelayEnabled = Boolean(event.currentTarget?.checked);
      await saveSettings();
      syncLlmRelayState();
      renderDashboard(true);
      if (hadFocus) document.getElementById('lb-v42-llm-relay-enabled')?.focus();
    });
    document.getElementById('lb-v42-inspect-models')?.addEventListener('click', () => {
      void inspectCurrentRisuModels();
    });
    document.getElementById('lb-v42-inspect-log-models')?.addEventListener('click', () => {
      void inspectModelsFromFetchLogs();
    });
    document.getElementById('lb-v42-clear-models')?.addEventListener('click', () => {
      void clearKnownModels();
    });
    document.querySelectorAll('.lb-v42-copy-model').forEach((button) => {
      button.addEventListener('click', (event) => {
        const modelId = String(event.currentTarget?.getAttribute?.('data-model-id') || '').trim();
        if (modelId) void copyModelId(modelId);
      });
    });
    document.querySelectorAll('.lb-v42-remove-model').forEach((button) => {
      button.addEventListener('click', (event) => {
        const modelId = String(event.currentTarget?.getAttribute?.('data-model-id') || '').trim();
        if (modelId) void removeKnownModel(modelId);
      });
    });
    const bindFloatPositionInput = (id, key, min, max) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', (event) => {
        const v = safeNumber(event.currentTarget?.value);
        if (Number.isFinite(v)) settings[key] = Math.max(min, Math.min(max, Math.trunc(v)));
      });
      el.addEventListener('change', async () => {
        const current = document.getElementById(id);
        if (current) current.value = String(settings[key]);
        await saveSettings();
        await renderFloatingWindow({ allowPromptBehindDashboard: true });
      });
      el.addEventListener('blur', () => {
        if (dashboardRenderPending) renderDashboard();
      });
    };
    bindFloatPositionInput('lb-v42-float-z', 'floatingZIndex', 0, 99999);
    bindFloatPositionInput('lb-v42-float-x', 'floatingOffsetX', 0, 4000);
    bindFloatPositionInput('lb-v42-float-y', 'floatingOffsetY', 0, 4000);
    document.getElementById('lb-v42-copy-connection')?.addEventListener('click', () => {
      void copyConnectionReport();
    });
    document.getElementById('lb-v42-connection-detail')?.addEventListener('toggle', (event) => {
      connectionDetailOpen = Boolean(event.currentTarget?.open);
    });
    document.getElementById('lb-v42-save-check')?.addEventListener('click', async () => {
      let savedGen = null;
      try {
        const endpointInput = document.getElementById('lb-v42-endpoint');
        const rawInput = endpointInput ? String(endpointInput.value || '') : endpointDraft;
        endpointDraft = rawInput;
        const endpoint = normalizeEndpoint(rawInput);
        endpointGeneration += 1;
        savedGen = endpointGeneration;
        dashboardPollPaused = false;
        stopTimer();
        endpointDraft = endpoint;
        endpointEditing = false;
        baseEndpoint = endpoint;
        settings.endpoint = endpoint;
        settings.configured = true;
        watchEnabled = true;
        discoveryEpoch += 1;
        preSignalActiveIds.clear();
        consecutivePollFailures = 0;
        healthCheckedAt = 0;
        manifestCache.clear();
        manifestFailureCache.clear();
        sessionTimings.clear();
        sessionCancelInFlight.clear();
        sessionCancelErrors.clear();
        state = { online: false, error: '', checkedAt: 0, health: null, sessions: [] };
        botState = {
          loading: false, saving: false, bots: [], selected: '', draft: '', error: '',
        };
        const check = beginConnectionCheck('save');
        renderDashboard(true);
        await saveSettings();
        try {
          const result = await persistEndpointForCurrentCharacter(endpoint);
          await recordSynchronizedCharacter(result.characterId);
          if (result.changed || debugEnabled) {
            console.log(LOG, 'character_endpoint.synced', JSON.stringify({
              source: 'dashboard-save',
              changed: result.changed,
              characterId: result.characterId,
              key: ENDPOINT_VARIABLE_V2,
            }));
          }
          lastCharacterSyncError = '';
          endpointPersistWarning = '';
        } catch (error) {
          endpointPersistWarning = `서버 주소는 저장되었습니다. 현재 캐릭터에는 반영하지 못했습니다: ${errorText(error)} 캐릭터 채팅에서 대시보드를 다시 열면 자동으로 재시도합니다.`;
          console.warn(LOG, 'character_endpoint.save_deferred', errorText(error));
        }
        renderDashboard(true);
        wakeLlmRelay();
        syncLlmRelayState();
        await initIllustrationActionSignalBridge({ allowPromptBehindDashboard: true });
        if (fetchLogPermissionGranted) await checkImageEndpoint({ forceRender: false });
        if (connectionCheck !== check) return;
        await poll({ manual: true });
        if (savedGen === endpointGeneration && state.online && !connectionCheck.diagnosis
            && !botState.bots.length) await loadBotSelection();
      } catch (error) {
        if (savedGen !== null && savedGen !== endpointGeneration) return;
        // Drop any check still running for the saved address so it cannot replace this result.
        activePollId += 1;
        polling = false;
        endpointEditing = savedGen === null;
        state = { ...state, online: false, error: errorText(error), checkedAt: Date.now() };
        connectionCheck = {
          running: false,
          phase: '',
          source: 'save',
          endpoint: savedGen === null ? endpointDraft.trim() : baseEndpoint,
          checkedAt: Date.now(),
          responseMs: null,
          diagnosis: savedGen === null ? diagnoseAddressFormat(error) : diagnoseConnection(error, baseEndpoint),
        };
        renderDashboard(true);
      }
    });
    document.getElementById('lb-v42-check-module-version')?.addEventListener('click', () => {
      void inspectActiveModuleVersion();
    });
    document.getElementById('lb-v42-open-module-url')?.addEventListener('click', () => {
      void openModuleDownloadLink();
    });
    document.getElementById('lb-v42-module-url-link')?.addEventListener('click', (event) => {
      event.preventDefault();
      void openModuleDownloadLink();
    });
    document.getElementById('lb-v42-copy-module-url')?.addEventListener('click', () => {
      void copyModuleDownloadUrl();
    });
    document.getElementById('lb-v42-refresh')?.addEventListener('click', async () => {
      if (connectionCheck.running) return;
      watchEnabled = true;
      dashboardPollPaused = false;
      consecutivePollFailures = 0;
      wakeLlmRelay();
      const refreshGen = endpointGeneration;
      const check = beginConnectionCheck('refresh');
      renderConnectionCheck();
      void inspectActiveModuleVersion({ forceRender: false });
      if (fetchLogPermissionGranted) await checkImageEndpoint({ forceRender: false });
      if (connectionCheck !== check) return;
      await poll({ manual: true });
      if (refreshGen === endpointGeneration && state.online) {
        if (state.health?.simple_live === true) void syncSimpleRoster('refresh');
        if (!connectionCheck.diagnosis && !botState.bots.length) await loadBotSelection();
      }
    });
    document.getElementById('lb-v42-arm')?.addEventListener('click', async () => {
      watchEnabled = true;
      dashboardPollPaused = false;
      consecutivePollFailures = 0;
      wakeLlmRelay();
      discoveryEpoch += 1;
      preSignalActiveIds.clear();
      watchSawActive = false;
      inactiveConfirmationPolls = 0;
      armedUntil = Date.now() + (10 * 60 * 1000);
      renderDashboard();
      await poll();
    });
    document.getElementById('lb-v42-disarm')?.addEventListener('click', async () => {
      armedUntil = 0;
      watchSawActive = false;
      inactiveConfirmationPolls = 0;
      preSignalActiveIds.clear();
      pendingEasyEditUntil = 0;
      easyEditInputVisible = false;
      lastOutputSignalAt = 0;
      watchEnabled = false;
      stopTimer();
      state = { ...state, sessions: [] };
      await renderFloatingWindow();
      renderDashboard();
    });
    document.querySelectorAll('.lb-v42-cancel-session').forEach((button) => {
      button.addEventListener('click', (event) => {
        const targetId = String(event.currentTarget?.getAttribute?.('data-session-id') || '').trim();
        if (targetId) void cancelSession(targetId);
      });
    });
  };

  const getCachedHealth = (targetEndpoint, expectedGen) => (
    targetEndpoint === baseEndpoint && expectedGen === endpointGeneration
      && state.health && Date.now() - healthCheckedAt < HEALTH_CACHE_MS
      ? state.health
      : null
  );

  const requestCompatibleHealth = async (targetEndpoint, expectedGen) => {
    const now = Date.now();
    try {
      const health = await fetchJson(HEALTH_PATH, { endpoint: targetEndpoint });
      const serverVersion = safeNumber(health?.version);
      const missingFeatures = REQUIRED_SERVER_FEATURES
        .filter((feature) => !feature.supported(health))
        .map((feature) => feature.label);
      if (health?.ok !== true || serverVersion < REQUIRED_BRIDGE_VERSION || missingFeatures.length) {
        throw createConnectionError('연결된 서버가 필요한 삽화 기능을 지원하지 않습니다. 서버를 업데이트하세요.', {
          kind: 'incompatible',
          pathname: HEALTH_PATH,
          elapsedMs: Date.now() - now,
          recognized: serverVersion > 0 || health?.service === 'illustration_context_bridge',
          serverVersion,
          missingFeatures,
        });
      }
      if (expectedGen === endpointGeneration) {
        healthCheckedAt = now;
      }
      return health;
    } catch (error) {
      if (expectedGen === endpointGeneration) {
        healthCheckedAt = 0;
        console.error(LOG, 'connection.health_failed', targetEndpoint, error);
      }
      throw createConnectionError(
        `[플러그인 서버 주소 연결 실패] 대시보드의 서버 HTTPS 주소와 서버 실행 상태를 확인하세요. Risu WebUI URL은 별도 설정입니다. 원인: ${errorText(error)}`,
        error?.connection,
      );
    }
  };

  const getCompatibleHealth = async (targetEndpoint = baseEndpoint, expectedGen = endpointGeneration) => (
    getCachedHealth(targetEndpoint, expectedGen) || requestCompatibleHealth(targetEndpoint, expectedGen)
  );

  async function poll({ manual = false } = {}) {
    if (!settings.configured || !baseEndpoint) return;
    if (!manual && polling && activePollEndpointGen === endpointGeneration) return;
    const myPollId = ++activePollId;
    const myEndpointGen = endpointGeneration;
    const myEndpoint = baseEndpoint;
    polling = true;
    activePollEndpointGen = myEndpointGen;
    lastPollStartedAt = Date.now();
    const pollEpoch = discoveryEpoch;
    stopTimer();
    let health = null;
    let healthRequested = false;
    let responseMs = null;
    let botError = null;
    const requestHealth = async () => {
      const requestedAt = Date.now();
      try {
        health = await requestCompatibleHealth(myEndpoint, myEndpointGen);
        healthRequested = true;
      } finally {
        responseMs = Date.now() - requestedAt;
      }
    };
    try {
      if (!manual) health = getCachedHealth(myEndpoint, myEndpointGen);
      if (!health) await requestHealth();
      if (myPollId !== activePollId || myEndpointGen !== endpointGeneration) return;
      if (manual) {
        connectionCheck = { ...connectionCheck, phase: 'data' };
        renderConnectionCheck();
      }
      const [sessionResult, botResult] = await Promise.allSettled([
        fetchJson('/api/illustration_context/bridge/sessions?limit=20', { endpoint: myEndpoint }),
        dashboardOpen
          ? fetchJson('/api/illustration_context/bridge/bots', { endpoint: myEndpoint })
          : Promise.resolve(null),
      ]);
      if (myPollId !== activePollId || myEndpointGen !== endpointGeneration) return;
      const botPayload = botResult.status === 'fulfilled' ? botResult.value : null;
      if (botResult.status === 'rejected') {
        botError = botResult.reason;
        console.warn(LOG, 'poll.bot_selection.fetch_failed', errorText(botError));
        if (!botState.saving) {
          botState = { ...botState, loading: false, error: `봇 목록을 불러오지 못했습니다: ${errorText(botError)}` };
        }
      }
      // 봇 선택 동기화 — 사용자가 드롭다운을 편집 중이거나 저장 중일 때는 덮어쓰지 않는다.
      // (프론트 삽화 백업 탭이나 다른 곳에서 활성봇을 바꾼 경우 폴링 주기 내 반영)
      if (botPayload && !botState.saving && !botSelectInteracting && botState.draft === botState.selected) {
        const normalized = normalizeBotPayload(botPayload);
        const botsChanged = normalized.bots.length !== botState.bots.length
          || normalized.bots.some((name, index) => name !== botState.bots[index]);
        if (botsChanged || normalized.selected !== botState.selected || botState.error) {
          botState = {
            ...botState,
            loading: false,
            bots: normalized.bots,
            selected: normalized.selected,
            draft: normalized.selected,
            error: '',
          };
        }
      }
      if (sessionResult.status === 'rejected') throw sessionResult.reason;
      const sessionData = sessionResult.value;
      if (!Array.isArray(sessionData?.sessions)) throw new Error('sessions response has no array');
      const sessions = await Promise.all(sessionData.sessions.map(enrichSessionSafely));
      if (myPollId !== activePollId || myEndpointGen !== endpointGeneration) return;
      consecutivePollFailures = 0;
      dashboardPollPaused = false;
      wakeLlmRelay();
      state = { online: true, error: '', checkedAt: Date.now(), health, sessions };
      recordConnectionCheck({
        manual,
        healthRequested,
        responseMs,
        diagnosis: botError ? diagnoseConnectionData([{ id: 'bots', label: '봇 목록', error: botError }]) : null,
      });
      if (health?.simple_live === true
          && (!lastSyncedSimpleRosterKey || (state.checkedAt - lastSimpleRosterPollAt) >= SIMPLE_ROSTER_POLL_INTERVAL_MS)) {
        void syncSimpleRoster('poll');
      }
      const now = state.checkedAt;
      const activeIds = new Set(activeSessions().map((session) => session.session_id));
      for (const session of sessions) {
        const sessionId = session.session_id;
        const createdAt = safeNumber(session.created_at) * 1000;
        const updatedAt = safeNumber(session.updated_at) * 1000;
        const active = activeIds.has(sessionId);
        const regenerating = String(session.progress?.phase || '').toLowerCase() === 'regenerating';
        let timing = sessionTimings.get(sessionId);
        if (!timing || timing.createdAt !== createdAt
            || (active && timing.finishedAt && !(watchSawActive && inactiveConfirmationPolls > 0))) {
          // Existing ready sessions retain their original created_at during RAW
          // regeneration. Measure a newly observed run separately from that age.
          timing = {
            createdAt,
            startedAt: regenerating || createdAt <= 0 ? now : createdAt,
            finishedAt: 0,
            observed: regenerating || createdAt <= 0,
            showUntil: 0,
            text: '',
          };
          if (!active) timing.finishedAt = updatedAt > 0 ? updatedAt : now;
        } else if (active) {
          // Sequential RAW slots can briefly report ready between requests.
          timing.finishedAt = 0;
          timing.showUntil = 0;
        } else if (!timing.finishedAt) {
          timing.finishedAt = timing.observed ? now : (updatedAt > 0 ? updatedAt : now);
          timing.showUntil = now + COMPLETION_DISPLAY_MS;
        }
        const seconds = Math.floor(Math.max(0, (timing.finishedAt || now) - timing.startedAt) / 1000);
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        timing.text = `${hours > 0 ? `${hours}시간 ` : ''}${hours > 0 || minutes > 0 ? `${minutes}분 ` : ''}${seconds % 60}초`;
        sessionTimings.set(sessionId, timing);
      }
      for (const sessionId of sessionTimings.keys()) {
        if (!sessions.some((session) => session.session_id === sessionId)) sessionTimings.delete(sessionId);
      }
      for (const sessionId of sessionCancelErrors.keys()) {
        const matched = sessions.find((session) => session.session_id === sessionId);
        if (!matched || !isSessionActive(matched)) sessionCancelErrors.delete(sessionId);
      }
      if (pollEpoch === discoveryEpoch) {
        const currentActiveList = activeSessions();
        if (currentActiveList.length > 0) {
          if (preSignalActiveIds.size > 0
              && currentActiveList.some((session) => !preSignalActiveIds.has(session.session_id))) {
            preSignalActiveIds.clear();
          }
          watchSawActive = true;
          inactiveConfirmationPolls = 0;
        } else if (watchSawActive) {
          inactiveConfirmationPolls += 1;
          if (inactiveConfirmationPolls >= COMPLETION_CONFIRM_POLLS) {
            watchSawActive = false;
            inactiveConfirmationPolls = 0;
            if (preSignalActiveIds.size === 0) {
              armedUntil = 0;
            } else {
              preSignalActiveIds.clear();
            }
            void syncSimpleRoster('session-finished');
          }
        }
      }
    } catch (error) {
      if (myPollId !== activePollId || myEndpointGen !== endpointGeneration) return;
      let failure = error;
      if (health && !healthRequested && dashboardOpen) {
        // The cached success may be stale; check again before blaming the list request.
        try { await requestHealth(); } catch (healthError) { failure = healthError; }
        if (myPollId !== activePollId || myEndpointGen !== endpointGeneration) return;
      }
      consecutivePollFailures += 1;
      // The connection diagnosis replaces an older bot list notice.
      if (!healthRequested && botState.error) botState = { ...botState, error: '' };
      const errMsg = errorText(failure);
      recordConnectionCheck({
        manual,
        healthRequested,
        responseMs,
        diagnosis: healthRequested
          ? diagnoseConnectionData([
            { id: 'sessions', label: '세션 목록', error: failure },
            ...(botError ? [{ id: 'bots', label: '봇 목록', error: botError }] : []),
          ])
          : diagnoseConnection(failure, myEndpoint),
      });
      const keepActiveFloating = !dashboardOpen
        && state.online
        && activeSessions().length > 0
        && consecutivePollFailures < TRANSIENT_FAILURE_KEEP_FLOATING_LIMIT;
      if (keepActiveFloating) {
        state = { ...state, error: errMsg, checkedAt: Date.now() };
      } else {
        state = {
          ...state,
          online: healthRequested,
          error: errMsg,
          checkedAt: Date.now(),
          health: healthRequested ? health : state.health,
          sessions: [],
        };
      }
      if (dashboardOpen) {
        if (!watchSawActive || consecutivePollFailures >= TRANSIENT_FAILURE_KEEP_FLOATING_LIMIT) {
          dashboardPollPaused = true;
          watchSawActive = false;
          inactiveConfirmationPolls = 0;
          armedUntil = 0;
          preSignalActiveIds.clear();
        }
      } else if (watchSawActive && consecutivePollFailures >= MAX_CONSECUTIVE_BACKGROUND_FAILURES) {
        watchSawActive = false;
        inactiveConfirmationPolls = 0;
        armedUntil = 0;
        preSignalActiveIds.clear();
      }
    } finally {
      if (myPollId !== activePollId) return;
      polling = false;
      publishStateChange();
      if (manual) renderConnectionCheck();
      else renderDashboard();
      await renderFloatingWindow();
      if (pollAgainAfterCurrent) {
        pollAgainAfterCurrent = false;
        pollNow();
      } else {
        schedulePoll();
      }
    }
  }

  const openDashboard = async () => {
    dashboardOpen = true;
    dashboardPollPaused = false;
    watchEnabled = true;
    endpointEditing = false;
    botSelectInteracting = false;
    dashboardRenderPending = false;
    dashboardPointerDown = false;
    lastDashboardHtml = '';
    endpointDraft = settings.endpoint || baseEndpoint || endpointPrefill;
    const openEndpointGen = endpointGeneration;
    await Risuai.showContainer('fullscreen');
    renderDashboard(true);
    void inspectActiveModuleVersion({ forceRender: false });
    if (fetchLogPermissionGranted) {
      await checkImageEndpoint({ forceRender: false });
    }
    if (settings.configured && baseEndpoint) {
      if (mainDomPermissionGranted
          && (!illustrationSignalListenerId || !illustrationClickListenerId || !regenerationObserver)) {
        void initIllustrationActionSignalBridge();
      }
      await poll();
      if (dashboardOpen && openEndpointGen === endpointGeneration && state.online) {
        try {
          const result = await persistEndpointForCurrentCharacter(baseEndpoint);
          await recordSynchronizedCharacter(result.characterId);
          if (result.changed || debugEnabled) {
            console.log(LOG, 'character_endpoint.synced', JSON.stringify({
              source: 'dashboard-open',
              changed: result.changed,
              characterId: result.characterId,
              key: ENDPOINT_VARIABLE_V2,
            }));
          }
          lastCharacterSyncError = '';
          endpointPersistWarning = '';
        } catch (error) {
          endpointPersistWarning = `현재 캐릭터에는 서버 주소를 반영하지 못했습니다: ${errorText(error)} 캐릭터 채팅에서 대시보드를 다시 열면 자동으로 재시도합니다.`;
          console.warn(LOG, 'character_endpoint.save_deferred', errorText(error));
        }
        renderDashboard();
        if (state.health?.simple_live === true) void syncSimpleRoster('dashboard-open');
        if (!connectionCheck.diagnosis && !botState.bots.length) await loadBotSelection();
      }
    }
  };

  try {
    endpointPrefill = String(await getArgument('END_POINT', '')).trim().replace(/\/+$/, '');
    pollMs = Math.max(500, Math.min(10000, Math.trunc(Number(await getArgument('POLL_MS', 1000)) || 1000)));
    discoveryPollMs = Math.max(500, Math.min(10000, Math.trunc(Number(await getArgument('DISCOVERY_POLL_MS', 2000)) || 2000)));
    signalWaitMs = Math.max(5000, Math.min(120000, Math.trunc(Number(await getArgument('SIGNAL_WAIT_MS', 30000)) || 30000)));
    debugEnabled = String(await getArgument('DEBUG', '0')) === '1';
    await loadSettings();
    if (settings.configured) {
      try { baseEndpoint = normalizeEndpoint(settings.endpoint); }
      catch (_) { settings.configured = false; baseEndpoint = ''; }
    }
    if (typeof Risuai.registerSetting !== 'function') throw new Error('Risuai.registerSetting is unavailable');
    await Risuai.registerSetting('soya comfy 플러그인', openDashboard, SETTINGS_ICON, 'html');
    if (typeof Risuai.addRisuScriptHandler === 'function') {
      await Risuai.addRisuScriptHandler('input', generationInputHandler);
      generationInputHookRegistered = true;
      try {
        await Risuai.addRisuScriptHandler('process', generationProcessHandler);
        generationProcessHookRegistered = true;
      } catch (error) {
        console.warn(LOG, 'generation.process_hook_unavailable', errorText(error));
      }
      await Risuai.addRisuScriptHandler('output', generationOutputHandler);
      generationHookRegistered = true;
    } else {
      console.warn(LOG, 'generation.output_hook_unavailable; use manual watcher for every run');
    }
    console.log(LOG, 'plugin.boot', JSON.stringify({
      expected_module_connection_gate_ms: 10000,
      role: 'endpoint-config-and-status-observer',
      initial_health_request: false,
      polling: 'idle=off; generation-signal=discovery; active=fast',
      generation_input_endpoint_sync: generationInputHookRegistered,
      generation_process_hook: generationProcessHookRegistered,
      generation_output_hook: generationHookRegistered,
      character_endpoint_sync: 'event-driven; polling=off',
      endpoint_variable_priority: [ENDPOINT_VARIABLE_V2, ENDPOINT_VARIABLE_LEGACY],
      illustration_action_button_signals: ['regenerate-all', 'draw-generate', 'generate-all', 'reroll-assets', 'gen', 'edit'],
      raw_regeneration_floating: true,
      manual_after_reply_mode: true,
      module_image_transport: 'all-slots-media-metadata+asset-display-controls+server-url+persistent-risu-png-fallback',
      completion_confirm_polls: COMPLETION_CONFIRM_POLLS,
      completion_display_ms: COMPLETION_DISPLAY_MS,
      elapsed_time_scope: 'server-session; regeneration=first-observation; excludes-risu-save',
      discovery_poll_ms: discoveryPollMs,
      signal_wait_ms: signalWaitMs,
      active_poll_ms: pollMs,
      health_cache_ms: HEALTH_CACHE_MS,
      lookup_key_length: LOOKUP_KEY_LENGTH,
      max_exact_slot_count: MAX_EXACT_SLOT_COUNT,
      character_config_access: true,
      image_endpoint_log_check: typeof Risuai.getFetchLogs === 'function',
      message_array_access: false,
      target_message_index_access: false,
      image_transport: false,
      fullscreen_z_index: ROOT_Z_INDEX,
      floating_z_index: settings.floatingZIndex,
      floating_always_visible: settings.floatingAlwaysVisible,
      floating_position: { right: settings.floatingOffsetX, top: settings.floatingOffsetY },
      llm_relay_enabled: settings.llmRelayEnabled,
      llm_relay_supported: hasRunLlmApi(),
    }));
    if (settings.configured && baseEndpoint && settings.llmRelayEnabled) syncLlmRelayState();
    void (async () => {
      if (settings.configured && baseEndpoint) {
        await initIllustrationActionSignalBridge();
      }
      if (settings.floatingEnabled && settings.floatingAlwaysVisible) {
        await renderFloatingWindow();
      } else if (mainDomPermissionGranted) {
        await removeFloatingWindow();
      }
    })();
    await Risuai.onUnload(async () => {
      watchEnabled = false;
      simpleTurnBurstAt = 0;
      simpleTurnPreparePromise = null;
      stopSimpleStrongStreamWatcher();
      stopTimer();
      stopLlmRelay();
      if (characterSyncTimer !== null) clearTimeout(characterSyncTimer);
      characterSyncTimer = null;
      if (copyFeedbackTimer !== null) clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = null;
      if (connectionCopyFeedbackTimer !== null) clearTimeout(connectionCopyFeedbackTimer);
      connectionCopyFeedbackTimer = null;
      if (moduleLinkCopyFeedbackTimer !== null) clearTimeout(moduleLinkCopyFeedbackTimer);
      moduleLinkCopyFeedbackTimer = null;
      await closeModuleDownloadModal();
      if (modelCopyFeedbackTimer !== null) clearTimeout(modelCopyFeedbackTimer);
      modelCopyFeedbackTimer = null;
      if (delayedMenuCheckTimer !== null) clearTimeout(delayedMenuCheckTimer);
      delayedMenuCheckTimer = null;
      if (easyEditModalCheckTimer !== null) clearTimeout(easyEditModalCheckTimer);
      easyEditModalCheckTimer = null;
      if (actionRectSnapshotTimer !== null) clearTimeout(actionRectSnapshotTimer);
      actionRectSnapshotTimer = null;
      cachedActionRects = [];
      pendingEasyEditUntil = 0;
      easyEditInputVisible = false;
      lastOutputSignalAt = 0;
      preSignalActiveIds.clear();
      dashboardOpen = false;
      dashboardPollPaused = false;
      endpointEditing = false;
      endpointDraft = '';
      endpointGeneration += 1;
      botSelectInteracting = false;
      dashboardRenderPending = false;
      lastDashboardHtml = '';
      if (regenerationObserver) {
        try { await regenerationObserver.disconnect(); } catch (_) {}
        releaseSafe(regenerationObserver);
        regenerationObserver = null;
      }
      if (illustrationSignalRoot && illustrationSignalListenerId) {
        try {
          await illustrationSignalRoot.removeEventListener(
            'pointerdown', illustrationSignalListenerId, SIGNAL_LISTENER_OPTIONS,
          );
        } catch (_) {}
      }
      if (illustrationSignalRoot && illustrationClickListenerId) {
        try {
          await illustrationSignalRoot.removeEventListener(
            'click', illustrationClickListenerId, SIGNAL_LISTENER_OPTIONS,
          );
        } catch (_) {}
      }
      if (illustrationSignalRoot && illustrationScrollEndListenerId) {
        try {
          await illustrationSignalRoot.removeEventListener(
            'scrollend', illustrationScrollEndListenerId, SIGNAL_LISTENER_OPTIONS,
          );
        } catch (_) {}
      }
      releaseSafe(illustrationSignalRoot);
      illustrationSignalRoot = null;
      illustrationSignalListenerId = '';
      illustrationClickListenerId = '';
      illustrationScrollEndListenerId = '';
      if (generationHookRegistered && typeof Risuai.removeRisuScriptHandler === 'function') {
        try { await Risuai.removeRisuScriptHandler('output', generationOutputHandler); } catch (_) {}
      }
      if (generationProcessHookRegistered && typeof Risuai.removeRisuScriptHandler === 'function') {
        try { await Risuai.removeRisuScriptHandler('process', generationProcessHandler); } catch (_) {}
      }
      if (generationInputHookRegistered && typeof Risuai.removeRisuScriptHandler === 'function') {
        try { await Risuai.removeRisuScriptHandler('input', generationInputHandler); } catch (_) {}
      }
      await removeFloatingWindow();
      invalidateMainDocument();
      console.log(LOG, 'plugin.unload');
    });
  } catch (error) {
    stopTimer();
    stopLlmRelay();
    await removeFloatingWindow();
    console.error(LOG, 'plugin.boot_failed', errorText(error));
    try { await Risuai.alertError(`삽화 상태 플러그인 시작 실패:\n${errorText(error)}`); } catch (_) {}
  }
})();
