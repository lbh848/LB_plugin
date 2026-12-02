//@name lightboard-illust-status-v42
//@display-name soya comfy manager plugin v75
//@api 3.0
//@version 75
//@author soya
//@update-url https://raw.githubusercontent.com/lbh848/LB_plugin/main/lightboard_illust_status.js
//@arg END_POINT string Dashboard endpoint prefill (default: empty)
//@arg POLL_MS int Active status polling interval in milliseconds (default: 1000)
//@arg DISCOVERY_POLL_MS int Generation-triggered discovery interval in milliseconds (default: 2000)
//@arg SIGNAL_WAIT_MS int Time to wait for an illustration session after generation output (default: 30000)
//@arg DEBUG int Diagnostic logging (1: enabled, 0: state changes only)

// Configuration/status-only companion; module and plugin versions are independent.
// - Importing the plugin never performs a health or status request.
// - The plugin-owned HTTPS endpoint is mirrored to each current character on navigation.
// - Unchanged Risu input/output channels sync configuration and arm session discovery.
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
  const FLOAT_WINDOW_CLASS = 'lb-illust-v42-floating-window';
  const FLOAT_Z_INDEX = 1261;
  const SETTINGS_KEY = 'lightboard-illust-v42-settings';
  const ENDPOINT_VARIABLE_V2 = 'lb-xnai-server-endpoint-v2';
  const ENDPOINT_VARIABLE_LEGACY = 'lb-xnai-server-endpoint';
  const LOOKUP_KEY_LENGTH = 24;
  const SLOT_MEDIA_QUERY_LENGTH = '?m=1'.length;
  const MAX_EXACT_SLOT_COUNT = 65;
  const ACTION_BUTTON_SELECTOR = [
    'button[risu-btn^="lb-xnai-regenerate-all/"]',
    'button[risu-btn^="lb-xnai-draw-generate/"]',
    'button[risu-btn^="lb-xnai-generate-all/"]',
    'button[risu-btn^="lb-xnai-reroll-assets/"]',
    'button[risu-btn^="lb-xnai-gen/"]',
    'button[risu-btn^="lb-xnai-edit/"]',
  ].join(',');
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
  let watchEnabled = true;
  let armedUntil = 0;
  let watchSawActive = false;
  let inactiveConfirmationPolls = 0;
  let lastSignature = '';
  let floatingWindow = null;
  let floatingUnavailableLogged = false;
  let floatingSignature = '';
  let completionTimer = null;
  let healthCheckedAt = 0;
  let generationInputHookRegistered = false;
  let generationHookRegistered = false;
  let regenerationObserver = null;
  let regenerationBinding = false;
  let illustrationSignalRoot = null;
  let illustrationSignalListenerId = '';
  let regenerationBridgeUnavailableLogged = false;
  let endpointPersistWarning = '';
  let characterSyncTimer = null;
  let characterSyncPromise = null;
  let lastSynchronizedCharacterId = '';
  let lastCharacterSyncError = '';
  const HEALTH_CACHE_MS = 5 * 60 * 1000;
  const COMPLETION_CONFIRM_POLLS = 3;
  const COMPLETION_DISPLAY_MS = 8000;
  const CHARACTER_SYNC_DEBOUNCE_MS = 150;
  const PLUGIN_VERSION = '75';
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
  let botSelectInteracting = false;
  let fetchLogPermissionGranted = false;
  let copyFeedback = '';
  let copyFeedbackTimer = null;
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
    knownModels: [],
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

  const synchronizeEndpointForCurrentCharacter = async (source) => {
    if (!settings.configured || !baseEndpoint) return false;
    while (characterSyncPromise) await characterSyncPromise;
    const task = (async () => {
      try {
        const result = await persistEndpointForCurrentCharacter(baseEndpoint);
        lastSynchronizedCharacterId = result.characterId;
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
    if (characterSyncTimer !== null) clearTimeout(characterSyncTimer);
    characterSyncTimer = setTimeout(async () => {
      characterSyncTimer = null;
      if (lastSynchronizedCharacterId && typeof Risuai.getCurrentCharacterIndex === 'function') {
        try {
          const selected = String(await Risuai.getCurrentCharacterIndex() ?? '');
          if (selected === lastSynchronizedCharacterId) return;
        } catch (_) {}
      }
      void synchronizeEndpointForCurrentCharacter(source);
    }, delay);
  };

  const fetchJson = async (pathname, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase();
    const requestOptions = {
      method,
      networkRoute: 'local_network',
      requestTimeoutMs: 8000,
      logFetch: false,
    };
    if (options.body !== undefined) {
      requestOptions.headers = { 'Content-Type': 'application/json' };
      requestOptions.body = JSON.stringify(options.body);
    }
    const response = await Risuai.nativeFetch(`${baseEndpoint}${pathname}`, {
      ...requestOptions,
    });
    if (!response?.ok) {
      let detail = '';
      try {
        const payload = await response.json();
        detail = String(payload?.error || '');
      } catch (_) {}
      throw new Error(detail || `${pathname} HTTP ${response?.status ?? 'unknown'}`);
    }
    const value = await response.json();
    if (!value || typeof value !== 'object') throw new Error(`${pathname} returned invalid JSON`);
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

  const summarizeImageEndpointResponse = (rawResponse, httpStatus, rawError = '') => {
    if (httpStatus !== null && httpStatus >= 200 && httpStatus < 300) return '';
    if (rawResponse !== null && rawResponse !== undefined) {
      let text = '';
      if (typeof rawResponse === 'string') {
        text = rawResponse.trim();
      } else {
        try { text = JSON.stringify(rawResponse).trim(); }
        catch (_) { text = String(rawResponse).trim(); }
      }
      if (text) {
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch (_) {
          parsed = null;
        }
        if (typeof parsed === 'string') {
          text = parsed.trim();
        } else if (parsed && typeof parsed === 'object') {
          const detail = parsed.error || parsed.detail || parsed.message;
          if (typeof detail === 'string' && detail.trim()) {
            return detail.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180);
          }
          if (detail && typeof detail === 'object' && typeof detail.message === 'string') {
            return detail.message.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 180);
          }
        }
        if (text) {
          if (/^<!doctype\s+html|^<html[\s>]/i.test(text)) {
            const titleMatch = text.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
            const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
            return title
              ? `HTML 응답 (${title})`
              : 'HTML 응답 (만료된 터널 또는 잘못된 주소 가능)';
          }
          return text.replace(/[\r\n\t]+/g, ' ').slice(0, 180);
        }
      }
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

  const checkImageEndpoint = async () => {
    if (imageEndpointCheck.checking) return;
    imageEndpointCheck = { ...imageEndpointCheck, checking: true, error: '' };
    renderDashboard(true);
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
    renderDashboard(true);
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
    botState = { ...botState, loading: true, error: '' };
    renderDashboard();
    try {
      const payload = await fetchJson('/api/illustration_context/bridge/bots');
      const normalized = normalizeBotPayload(payload);
      botState = {
        loading: false,
        saving: false,
        bots: normalized.bots,
        selected: normalized.selected,
        draft: normalized.selected,
        error: '',
      };
    } catch (error) {
      botState = { ...botState, loading: false, saving: false, error: errorText(error) };
    }
    renderDashboard(true);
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

  const shouldContinuePolling = () => settings.configured && Boolean(baseEndpoint) && watchEnabled && (
    dashboardOpen
    || (state.online && activeSessions().length > 0)
    || watchSawActive
    || (!watchSawActive && Date.now() < armedUntil)
  );

  const schedulePoll = () => {
    stopTimer();
    if (!shouldContinuePolling()) return;
    const delay = state.online && (activeSessions().length > 0 || watchSawActive)
      ? pollMs
      : discoveryPollMs;
    timer = setTimeout(() => {
      timer = null;
      void poll();
    }, delay);
  };

  const pollNow = () => {
    stopTimer();
    if (!shouldContinuePolling() || polling) return;
    timer = setTimeout(() => {
      timer = null;
      void poll();
    }, 0);
  };

  const armSessionDiscovery = (source, waitMs = signalWaitMs) => {
    if (settings.configured && baseEndpoint && settings.floatingEnabled) {
      watchEnabled = true;
      // A fresh signal owns a new discovery window. Previous completion
      // confirmations must not disarm it before the next job reaches the server.
      watchSawActive = false;
      inactiveConfirmationPolls = 0;
      armedUntil = Math.max(armedUntil, Date.now() + waitMs);
      pollNow();
      if (debugEnabled) console.debug(LOG, 'session.discovery_signal', source);
    }
  };

  const generationInputHandler = async (content) => {
    if (characterSyncTimer !== null) {
      clearTimeout(characterSyncTimer);
      characterSyncTimer = null;
    }
    let alreadySynchronized = false;
    if (lastSynchronizedCharacterId && typeof Risuai.getCurrentCharacterIndex === 'function') {
      try {
        // Current Risu returns its selected character key here. The actual write
        // still verifies the stable character.chaId before setCharacter().
        const selected = String(await Risuai.getCurrentCharacterIndex() ?? '');
        alreadySynchronized = selected === lastSynchronizedCharacterId;
      } catch (_) {}
    }
    if (!alreadySynchronized) {
      await synchronizeEndpointForCurrentCharacter('generation-input');
    }
    return content;
  };

  const generationOutputHandler = (content) => {
    armSessionDiscovery('generation-output');
    return content;
  };

  const illustrationActionPointerHandler = async (event) => {
    const clientX = Number(event?.clientX);
    const clientY = Number(event?.clientY);
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    try {
      const root = await Risuai.getRootDocument?.();
      if (!root) return;
      const buttons = await root.querySelectorAll(ACTION_BUTTON_SELECTOR);
      const length = await buttons.length();
      for (let index = 0; index < length; index += 1) {
        const button = await buttons.at(index);
        if (!button) continue;
        const rect = await button.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) continue;
        if (clientX < rect.left || clientX > rect.right
          || clientY < rect.top || clientY > rect.bottom) continue;
        armSessionDiscovery('illustration-action-button');
        return;
      }
    } catch (error) {
      if (debugEnabled) console.debug(LOG, 'illustration.pointer_signal_skipped', errorText(error));
    }
  };

  const bindIllustrationActionSignal = async (body) => {
    if (illustrationSignalListenerId || regenerationBinding || !settings.configured || !baseEndpoint) return;
    regenerationBinding = true;
    try {
      if (!body) throw new Error('main DOM body unavailable');
      illustrationSignalListenerId = await body.addEventListener(
        'pointerdown', illustrationActionPointerHandler,
      );
      illustrationSignalRoot = body;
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

  const initIllustrationActionSignalBridge = async () => {
    if (regenerationObserver || !settings.configured || !baseEndpoint) return;
    try {
      const root = await Risuai.getRootDocument?.();
      if (!root) throw new Error('main DOM access denied');
      const body = await root.querySelector('body');
      if (!body) throw new Error('main DOM body unavailable');
      await synchronizeEndpointForCurrentCharacter('signal-bridge-init');
      await bindIllustrationActionSignal(body);
      if (typeof Risuai.createMutationObserver !== 'function') {
        throw new Error('Risuai.createMutationObserver is unavailable');
      }
      regenerationObserver = await Risuai.createMutationObserver(() => {
        scheduleEndpointSyncForCurrentCharacter('character-navigation');
      });
      // Risu's SafeMutationObserver wraps mutation.target as SafeElement. A
      // characterData mutation targets a Text node and crashes that wrapper.
      await regenerationObserver.observe(body, { childList: true, subtree: true });
    } catch (error) {
      regenerationObserver = null;
      if (!regenerationBridgeUnavailableLogged) {
        regenerationBridgeUnavailableLogged = true;
        console.warn(LOG, 'regeneration.signal_bridge_unavailable', errorText(error));
      }
    }
  };

  const removeFloatingWindow = async () => {
    if (completionTimer !== null) clearTimeout(completionTimer);
    completionTimer = null;
    if (floatingWindow) {
      try { await floatingWindow.remove(); } catch (_) {}
    }
    floatingWindow = null;
    floatingSignature = '';
    try {
      const root = await Risuai.getRootDocument?.();
      const stack = await root?.querySelector?.(`.${FLOAT_STACK_CLASS}`);
      if (stack) await stack.remove();
    } catch (_) {}
  };

  const ensureFloatingWindow = async () => {
    const root = await Risuai.getRootDocument?.();
    if (!root) throw new Error('main DOM access denied');
    const body = await root.querySelector('body');
    if (!body) throw new Error('main DOM body unavailable');
    let stack = await root.querySelector(`.${FLOAT_STACK_CLASS}`);
    if (!stack) {
      stack = await root.createElement('div');
      await stack.addClass(FLOAT_STACK_CLASS);
      await stack.setInnerHTML(`<div style="position:fixed;top:14px;right:14px;z-index:${FLOAT_Z_INDEX};display:flex;flex-direction:column;gap:10px;pointer-events:none"></div>`);
      await body.appendChild(stack);
    }
    await stack.setStyle('display', '');
    const container = await root.querySelector(`.${FLOAT_STACK_CLASS} > div`);
    if (!container) throw new Error('floating stack container unavailable');
    await container.setStyle('position', 'fixed');
    await container.setStyle('top', `${settings.floatingOffsetY}px`);
    await container.setStyle('right', `${settings.floatingOffsetX}px`);
    await container.setStyle('zIndex', String(settings.floatingZIndex));
    await container.setStyle('display', 'flex');
    await container.setStyle('flexDirection', 'column');
    await container.setStyle('gap', '10px');
    await container.setStyle('pointerEvents', 'none');
    floatingWindow = await root.querySelector(`.${FLOAT_STACK_CLASS} > div > .${FLOAT_WINDOW_CLASS}`);
    if (!floatingWindow) {
      floatingWindow = await root.createElement('div');
      await floatingWindow.addClass(FLOAT_WINDOW_CLASS);
      await container.appendChild(floatingWindow);
    }
    return floatingWindow;
  };

  const renderFloatingWindow = async () => {
    const active = activeSessions();
    const activeIds = new Set(active.map((session) => session.session_id));
    const now = Date.now();
    const completed = state.sessions.filter((session) => !activeIds.has(session.session_id)
      && (sessionTimings.get(session.session_id)?.showUntil || 0) > now);
    const visible = [...active, ...completed];
    const showAlways = settings.floatingEnabled && settings.floatingAlwaysVisible;
    if (!settings.floatingEnabled || (!showAlways && (!state.online || visible.length === 0))) {
      await removeFloatingWindow();
      return;
    }
    if (completionTimer !== null) clearTimeout(completionTimer);
    completionTimer = null;
    try {
      const floating = await ensureFloatingWindow();
      if (visible.length > 0) {
        const rows = visible.slice(0, 4).map((session) => {
          const progress = session?.progress || {};
          const timing = sessionTimings.get(session.session_id);
          const finished = !activeIds.has(session.session_id);
          const failed = ['error', 'failed', 'cancelled', 'canceled'].includes(String(progress.phase || '').toLowerCase())
            || ['error', 'failed', 'cancelled', 'canceled'].includes(String(session.status || '').toLowerCase());
          const accent = finished ? (failed ? '#ff647c' : '#42d392') : '#68a7ff';
          const phaseLower = String(progress.phase || '').toLowerCase();
          const phase = phaseLower === 'call1' ? 'OUTFIT'
            : phaseLower === 'call1_backtranslate' ? 'OUTFIT-BACKTRANSLATE'
            : phaseLower === 'cancelling' ? '취소 중'
            : (phaseLower === 'cancelled' || phaseLower === 'canceled') ? '취소됨'
            : String(progress.phase || session?.status || 'processing');
          const percent = Math.max(0, Math.min(100, safeNumber(progress.value)));
          const done = Math.max(0, Math.trunc(safeNumber(progress.done)));
          const total = Math.max(0, Math.trunc(safeNumber(progress.total)));
          return `<div style="min-width:230px;max-width:310px;background:rgb(23 28 39 / 94%);color:#eaf0ff;border:1px solid #39445b;border-left:4px solid ${accent};border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgb(0 0 0 / 35%);font:12px/1.45 Inter,system-ui,sans-serif">
            <div style="display:flex;justify-content:space-between;gap:10px"><strong>LightBoard 삽화</strong><span style="color:#9eabc5">${escapeHtml(phase)}</span></div>
            <div style="margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(progress.label || '서버 처리 중')}</div>
            ${!finished && Array.isArray(session.active_llm_nodes) ? session.active_llm_nodes.map((node) => `<div style="margin-top:4px;color:#c8d3ef;overflow-wrap:anywhere">${escapeHtml(node.label || 'LLM')} · ${Number.isFinite(node.tps) ? `${node.tps.toFixed(1)} t/s` : '속도 측정 대기'}</div>`).join('') : ''}
            <div style="height:5px;background:#293043;border-radius:99px;overflow:hidden;margin-top:8px"><i style="display:block;width:${percent}%;height:100%;background:linear-gradient(90deg,#5e8cff,#55d6be)"></i></div>
            <div style="display:flex;justify-content:space-between;color:#9eabc5;margin-top:5px"><span>${percent.toFixed(1)}%</span><span>${total > 0 ? `${done}/${total}` : ''}</span></div>
            <div style="margin-top:6px;color:#c8d3ef">${finished ? '전체 소요' : '전체 경과'} ${escapeHtml(timing?.text || '확인 중')}${timing?.observed ? ' · 감지 기준' : ''}</div>
          </div>`;
        }).join('');
        await floating.setInnerHTML(rows);
        const nextFloatingSignature = visible.map((session) => `${session?.session_id}:${session?.progress?.phase}:${session?.progress?.value}`).join('|');
        if (nextFloatingSignature !== floatingSignature) {
          floatingSignature = nextFloatingSignature;
          console.log(LOG, 'floating.shown', JSON.stringify({ count: active.length, zIndex: settings.floatingZIndex }));
        }
      } else {
        const placeholder = `<div style="min-width:230px;max-width:310px;background:rgb(23 28 39 / 94%);color:#eaf0ff;border:1px solid #39445b;border-left:4px solid #9eabc5;border-radius:9px;padding:10px 12px;box-shadow:0 10px 28px rgb(0 0 0 / 35%);font:12px/1.45 Inter,system-ui,sans-serif">
          <div style="display:flex;justify-content:space-between;gap:10px"><strong>LightBoard 삽화</strong><span style="color:#9eabc5">대기</span></div>
          <div style="margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">위치 확인용 미리보기 (활성 작업 없음)</div>
          <div style="height:5px;background:#293043;border-radius:99px;overflow:hidden;margin-top:8px"></div>
          <div style="display:flex;justify-content:space-between;color:#9eabc5;margin-top:5px"><span>항상 보이기</span><span>z ${settings.floatingZIndex}</span></div>
        </div>`;
        await floating.setInnerHTML(placeholder);
        floatingSignature = '';
      }
      await floating.setStyle('display', 'flex');
      await floating.setStyle('flexDirection', 'column');
      await floating.setStyle('gap', '8px');
      await floating.setStyle('visibility', 'visible');
      await floating.setStyle('opacity', '1');
      await floating.setStyle('pointerEvents', 'auto');
      if (completed.length > 0) {
        const nextExpiry = Math.min(...completed.map((session) => sessionTimings.get(session.session_id).showUntil));
        // This timer only updates the DOM; completion never adds a server poll.
        completionTimer = setTimeout(() => {
          completionTimer = null;
          void renderFloatingWindow();
        }, Math.max(0, nextExpiry - Date.now()));
      }
      floatingUnavailableLogged = false;
    } catch (error) {
      floatingWindow = null;
      if (!floatingUnavailableLogged) {
        floatingUnavailableLogged = true;
        console.warn(LOG, 'floating.unavailable', errorText(error));
      }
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
    const endpointValue = endpointDraft || (configured ? baseEndpoint : (settings.endpoint || endpointPrefill));
    const connectionLabel = !configured ? '설정 전' : state.online ? '온라인' : state.checkedAt ? '연결 실패' : '확인 전';
    const connectionTone = !configured ? '' : state.online ? 'ok' : state.checkedAt ? 'error' : 'working';
    const armed = !watchSawActive && Date.now() < armedUntil;
    const activeCount = activeSessions().length;
    const mainAlert = Boolean(state.error)
      || imageEndpointCheck.status === 'mismatch'
      || imageEndpointCheck.status === 'wrong_provider';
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
        #${ROOT_ID} button:focus-visible,#${ROOT_ID} input:focus-visible,#${ROOT_ID} select:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}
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
        #${ROOT_ID} .compare{border-left:4px solid #3a4866}
        #${ROOT_ID} .compare.ok{border-left-color:#34d399}
        #${ROOT_ID} .compare.warn{border-left-color:#fbbf24}
        #${ROOT_ID} .compare.error{border-left-color:#fb7185}
        #${ROOT_ID} .compare.working{border-left-color:#60a5fa}
        #${ROOT_ID} .compare-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        #${ROOT_ID} .compare-item{border:1px solid #232f45;border-radius:10px;background:#0c111b;padding:10px 12px;min-width:0}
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
          #${ROOT_ID} .model-id-row{flex-direction:column;align-items:stretch}
          #${ROOT_ID} .model-id-actions{justify-content:flex-end}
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
                <h1>soya comfy manager v75</h1>
                <span class="status-badge ${connectionTone}"><span class="dot"></span>${escapeHtml(connectionLabel)}</span>
              </div>
              <div class="sub">삽화 서버 연결 · 주소 비교 · 진행 상태 · LLM 중계</div>
            </div>
            <div class="topbar-actions">
              <button id="lb-v42-refresh" class="btn-secondary" ${configured ? '' : 'disabled'}>새로고침</button>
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
              ${state.error ? `<div class="alert error"><strong>연결 오류</strong><span>${escapeHtml(state.error)}</span></div>` : ''}
              ${endpointPersistWarning ? `<div class="alert warn"><strong>캐릭터 주소 반영 안내</strong><span>${escapeHtml(endpointPersistWarning)}</span></div>` : ''}
              <div class="divider"></div>
              <div class="field">
                <label class="field-label" for="lb-v42-bot-select">백엔드 활성 봇</label>
                <select id="lb-v42-bot-select" ${!configured || botState.loading || botState.saving ? 'disabled' : ''}>${botOptions}</select>
                <small class="field-help">${!configured ? '서버 주소를 먼저 저장하세요.' : botState.loading ? '백엔드 봇 목록을 불러오는 중입니다.' : botState.saving ? '활성 봇을 저장하는 중입니다.' : `${botState.bots.length}개 봇 · 선택 즉시 백엔드에 저장됩니다.`}</small>
              </div>
              ${botState.error ? `<div class="alert warn"><span>${escapeHtml(botState.error)}</span></div>` : ''}
            </section>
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

    const selectDashboardTab = (nextTab, { focusTab = false } = {}) => {
      if (!DASHBOARD_TABS.includes(nextTab) || nextTab === activeDashboardTab) return;
      botSelectInteracting = false;
      const focusedId = document.activeElement?.id || '';
      if (focusedId === 'lb-v42-float-z' || focusedId === 'lb-v42-float-x' || focusedId === 'lb-v42-float-y') {
        void saveSettings();
        void renderFloatingWindow();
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

    document.getElementById('lb-v42-endpoint')?.addEventListener('input', (event) => {
      endpointDraft = String(event.currentTarget?.value || '');
      endpointEditing = true;
    });
    document.getElementById('lb-v42-endpoint')?.addEventListener('blur', () => {
      if (!endpointEditing && dashboardRenderPending) renderDashboard();
    });
    document.getElementById('lb-v42-endpoint')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        document.getElementById('lb-v42-save-check')?.click();
      }
    });
    document.getElementById('lb-v42-close')?.addEventListener('click', async () => {
      dashboardOpen = false;
      botSelectInteracting = false;
      dashboardRenderPending = false;
      lastDashboardHtml = '';
      await Risuai.hideContainer();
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
      const markBotInteracting = () => { botSelectInteracting = true; };
      botSelectEl.addEventListener('pointerdown', markBotInteracting);
      botSelectEl.addEventListener('mousedown', markBotInteracting);
      botSelectEl.addEventListener('focus', markBotInteracting);
      botSelectEl.addEventListener('blur', () => {
        botSelectInteracting = false;
        if (dashboardRenderPending) renderDashboard();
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
      await renderFloatingWindow();
      schedulePoll();
    });
    document.getElementById('lb-v42-float-always')?.addEventListener('change', async (event) => {
      settings.floatingAlwaysVisible = Boolean(event.currentTarget?.checked);
      await saveSettings();
      await renderFloatingWindow();
      schedulePoll();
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
        await renderFloatingWindow();
      });
      el.addEventListener('blur', () => {
        if (dashboardRenderPending) renderDashboard();
      });
    };
    bindFloatPositionInput('lb-v42-float-z', 'floatingZIndex', 0, 99999);
    bindFloatPositionInput('lb-v42-float-x', 'floatingOffsetX', 0, 4000);
    bindFloatPositionInput('lb-v42-float-y', 'floatingOffsetY', 0, 4000);
    document.getElementById('lb-v42-save-check')?.addEventListener('click', async () => {
      try {
        const endpointInput = document.getElementById('lb-v42-endpoint');
        const endpoint = normalizeEndpoint(endpointInput ? endpointInput.value : endpointDraft);
        endpointDraft = endpoint;
        endpointEditing = false;
        baseEndpoint = endpoint;
        settings.endpoint = endpoint;
        settings.configured = true;
        watchEnabled = true;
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
        await saveSettings();
        try {
          const result = await persistEndpointForCurrentCharacter(endpoint);
          lastSynchronizedCharacterId = result.characterId;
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
        syncLlmRelayState();
        void initIllustrationActionSignalBridge();
        if (fetchLogPermissionGranted) await checkImageEndpoint();
        await poll();
        if (!botState.bots.length) await loadBotSelection();
      } catch (error) {
        state = { ...state, online: false, error: errorText(error), checkedAt: Date.now() };
        renderDashboard(true);
      }
    });
    document.getElementById('lb-v42-refresh')?.addEventListener('click', async () => {
      watchEnabled = true;
      if (fetchLogPermissionGranted) await checkImageEndpoint();
      await poll();
      if (!botState.bots.length) await loadBotSelection();
    });
    document.getElementById('lb-v42-arm')?.addEventListener('click', async () => {
      watchEnabled = true;
      watchSawActive = false;
      inactiveConfirmationPolls = 0;
      armedUntil = Date.now() + (10 * 60 * 1000);
      renderDashboard();
      await poll();
    });
    document.getElementById('lb-v42-disarm')?.addEventListener('click', async () => {
      armedUntil = 0;
      watchSawActive = false;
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

  const getCompatibleHealth = async () => {
    const now = Date.now();
    if (state.health && now - healthCheckedAt < HEALTH_CACHE_MS) return state.health;
    try {
      const health = await fetchJson('/api/illustration_context/bridge/health');
      if (health?.ok !== true || safeNumber(health?.version) < 10
          || health?.short_slot_manifest !== true || safeNumber(health?.lookup_key_length) !== 24
          || safeNumber(health?.max_slot_manifest_count) !== MAX_EXACT_SLOT_COUNT
          || health?.bot_selection !== true || health?.easy_edit !== true
          || health?.slot_animation_metadata !== true
          || health?.asset_display_metadata !== true
          || health?.asset_reroll !== true) {
        throw new Error('연결된 서버가 필요한 삽화 기능을 지원하지 않습니다. 서버를 업데이트하세요.');
      }
      healthCheckedAt = now;
      return health;
    } catch (error) {
      console.error(LOG, 'connection.health_failed', baseEndpoint, error);
      throw new Error(`[플러그인 서버 주소 연결 실패] 대시보드의 서버 HTTPS 주소와 서버 실행 상태를 확인하세요. Risu WebUI URL은 별도 설정입니다. 원인: ${errorText(error)}`);
    }
  };

  async function poll() {
    if (polling || !settings.configured || !baseEndpoint) return;
    polling = true;
    stopTimer();
    try {
      const health = await getCompatibleHealth();
      const [sessionData, botPayload] = await Promise.all([
        fetchJson('/api/illustration_context/bridge/sessions?limit=20'),
        fetchJson('/api/illustration_context/bridge/bots').catch((e) => {
          console.warn(LOG, 'poll.bot_selection.fetch_failed', errorText(e));
          return null;
        }),
      ]);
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
      if (!Array.isArray(sessionData?.sessions)) throw new Error('sessions response has no array');
      const sessions = await Promise.all(sessionData.sessions.map(enrichSessionSafely));
      state = { online: true, error: '', checkedAt: Date.now(), health, sessions };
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
      if (activeSessions().length > 0) {
        watchSawActive = true;
        inactiveConfirmationPolls = 0;
      } else if (watchSawActive) {
        inactiveConfirmationPolls += 1;
        if (inactiveConfirmationPolls >= COMPLETION_CONFIRM_POLLS) {
          watchSawActive = false;
          inactiveConfirmationPolls = 0;
          armedUntil = 0;
        }
      }
    } catch (error) {
      state = { ...state, online: false, error: errorText(error), checkedAt: Date.now(), sessions: [] };
    } finally {
      polling = false;
      publishStateChange();
      renderDashboard();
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
    watchEnabled = true;
    botSelectInteracting = false;
    dashboardRenderPending = false;
    lastDashboardHtml = '';
    if (!endpointDraft) endpointDraft = settings.endpoint || baseEndpoint || endpointPrefill;
    await Risuai.showContainer('fullscreen');
    if (settings.configured && baseEndpoint) {
      try {
        const result = await persistEndpointForCurrentCharacter(baseEndpoint);
        lastSynchronizedCharacterId = result.characterId;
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
    }
    renderDashboard(true);
    if (fetchLogPermissionGranted) {
      await checkImageEndpoint();
    }
    if (settings.configured && baseEndpoint) {
      await poll();
      if (!botState.bots.length) await loadBotSelection();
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
      await Risuai.addRisuScriptHandler('output', generationOutputHandler);
      generationHookRegistered = true;
    } else {
      console.warn(LOG, 'generation.output_hook_unavailable; use manual watcher for every run');
    }
    console.log(LOG, 'plugin.boot', JSON.stringify({
      expected_module_connection_gate_ms: 5000,
      role: 'endpoint-config-and-status-observer',
      initial_health_request: false,
      polling: 'idle=off; generation-signal=discovery; active=fast',
      generation_input_endpoint_sync: generationInputHookRegistered,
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
    if (settings.configured && baseEndpoint) void initIllustrationActionSignalBridge();
    if (settings.configured && baseEndpoint && settings.llmRelayEnabled) syncLlmRelayState();
    void renderFloatingWindow();
    await Risuai.onUnload(async () => {
      watchEnabled = false;
      stopTimer();
      stopLlmRelay();
      if (characterSyncTimer !== null) clearTimeout(characterSyncTimer);
      characterSyncTimer = null;
      if (copyFeedbackTimer !== null) clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = null;
      if (modelCopyFeedbackTimer !== null) clearTimeout(modelCopyFeedbackTimer);
      modelCopyFeedbackTimer = null;
      dashboardOpen = false;
      botSelectInteracting = false;
      dashboardRenderPending = false;
      lastDashboardHtml = '';
      if (regenerationObserver) {
        try { await regenerationObserver.disconnect(); } catch (_) {}
        regenerationObserver = null;
      }
      if (illustrationSignalRoot && illustrationSignalListenerId) {
        try {
          await illustrationSignalRoot.removeEventListener(
            'pointerdown', illustrationSignalListenerId,
          );
        } catch (_) {}
      }
      illustrationSignalRoot = null;
      illustrationSignalListenerId = '';
      if (generationHookRegistered && typeof Risuai.removeRisuScriptHandler === 'function') {
        try { await Risuai.removeRisuScriptHandler('output', generationOutputHandler); } catch (_) {}
      }
      if (generationInputHookRegistered && typeof Risuai.removeRisuScriptHandler === 'function') {
        try { await Risuai.removeRisuScriptHandler('input', generationInputHandler); } catch (_) {}
      }
      await removeFloatingWindow();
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
