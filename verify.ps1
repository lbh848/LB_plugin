param(
    [switch]$AllowPlaceholder
)

$ErrorActionPreference = 'Stop'
$pluginPath = Join-Path $PSScriptRoot 'lightboard_illust_status.js'

if (-not (Test-Path -LiteralPath $pluginPath)) {
    throw "배포 파일이 없습니다: $pluginPath"
}

$text = Get-Content -LiteralPath $pluginPath -Raw -Encoding UTF8

& node --check $pluginPath
if ($LASTEXITCODE -ne 0) {
    throw 'node --check 실패'
}

if ($text -notmatch '(?m)^//@name lightboard-illust-status-v42\s*$') {
    throw '업데이트 식별자인 //@name이 변경되었습니다.'
}

if ($text -notmatch '(?m)^//@version ([0-9]+\.[0-9]+\.[0-9]+)\s*$') {
    throw '유효한 //@version을 찾지 못했습니다.'
}
$version = $Matches[1]
$displayVersionMatch = [regex]::Match($text, '(?m)^//@display-name soya comfy manager plugin (v[0-9]+\.[0-9]+\.[0-9]+)\s*$')
if (-not $displayVersionMatch.Success) {
    throw '유효한 플러그인 표시 버전을 찾지 못했습니다.'
}
$displayVersion = $displayVersionMatch.Groups[1].Value
if (-not $text.Contains("<h1>soya comfy manager $displayVersion</h1>")) {
    throw "대시보드 제목 표시 버전이 플러그인 표시 버전과 다릅니다: $displayVersion"
}
if (-not $text.Contains("<div class=`"sub`">v$version ·")) {
    throw "대시보드 배포 버전이 //@version과 다릅니다: $version"
}
$versionLineEnd = $text.IndexOf("`n", $text.IndexOf('//@version'))
if ($versionLineEnd -lt 0) {
    $versionLineEnd = $text.Length
}
$versionPrefixBytes = [Text.Encoding]::UTF8.GetByteCount($text.Substring(0, $versionLineEnd))
if ($versionPrefixBytes -gt 512) {
    throw "//@version이 첫 512바이트 밖에 있습니다: $versionPrefixBytes bytes"
}

if ($text -notmatch '(?m)^//@update-url https://raw\.githubusercontent\.com/[^/]+/LB_plugin/main/lightboard_illust_status\.js\s*$') {
    throw '고정 형식의 HTTPS GitHub raw update-url이 없습니다.'
}
if (-not $AllowPlaceholder -and $text.Contains('YOUR_GITHUB_ID')) {
    throw '배포 전에 YOUR_GITHUB_ID를 실제 GitHub 아이디로 바꾸십시오.'
}

$forbiddenPatterns = @(
    'getChat',
    'setChat',
    'chatIndex',
    'cannot read file name'
)
foreach ($pattern in $forbiddenPatterns) {
    if ($text -match [regex]::Escape($pattern)) {
        throw "역할 경계를 침범할 수 있는 문자열이 발견되었습니다: $pattern"
    }
}

$requiredSignals = @(
    'lb-xnai-regenerate-all/',
    'lb-xnai-generate-all/',
    'lb-xnai-reroll-assets/',
    'lb-xnai-gen/',
    'lb-xnai-edit/'
)
foreach ($signal in $requiredSignals) {
    if (-not $text.Contains($signal)) {
        throw "필수 모듈 동작 식별자가 없습니다: $signal"
    }
}

$requiredCompatibilityTokens = @(
    "'?m=1'",
    'slot_animation_metadata',
    'asset_display_metadata',
    'asset_reroll',
    "module_expected: 'soya-v70'"
)
foreach ($token in $requiredCompatibilityTokens) {
    if (-not $text.Contains($token)) {
        throw "soya-v69 호환성 식별자가 없습니다: $token"
    }
}

$requiredBundleFiles = @(
    'module\라이트보드  삽화 4.1.0-soya-v70.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v69.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v68.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v67.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v66.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v65.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v64.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v63.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v62.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v61.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v60.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v59.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v58.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v57.module.charx',
    'module\라이트보드  삽화 4.1.0-soya-v56.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v55.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v54.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v53.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v52.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v51.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v50.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v49.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v48.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v47.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v46.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v45.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v44.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v43.module.charx',
    'module\라이트보드  삽화 3.4.1-soya-v42.module.charx',
    'module\🔦라이트보드 - 3.4.0-soya-0704.module.charx'
)
foreach ($relativePath in $requiredBundleFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $relativePath))) {
        throw "필수 배포 파일이 없습니다: $relativePath"
    }
}

$currentModulePath = Join-Path $PSScriptRoot 'module\라이트보드  삽화 4.1.0-soya-v67.module.charx'
$expectedCurrentModuleSha256 = 'F8F37D7ACC14AAC3BE4EAC1916ED242CB7623E29AB289B7C4A0B98CFB9F94385'
$actualCurrentModuleSha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $currentModulePath).Hash
if ($actualCurrentModuleSha256 -ne $expectedCurrentModuleSha256) {
    throw "soya-v67 배포 모듈 해시가 검증된 완성본과 다릅니다: $actualCurrentModuleSha256"
}

$v69ModulePath = Join-Path $PSScriptRoot 'module\라이트보드  삽화 4.1.0-soya-v69.module.charx'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($v69ModulePath)
try {
    $cardEntry = $archive.GetEntry('card.json')
    $moduleEntry = $archive.GetEntry('module.risum')
    if ($null -eq $cardEntry -or $null -eq $moduleEntry -or $moduleEntry.Length -lt 7) {
        throw 'soya-v69 배포 모듈에 카드 메타데이터 또는 실행 가능한 risum이 없습니다.'
    }
    $reader = [IO.StreamReader]::new($cardEntry.Open(), [Text.Encoding]::UTF8)
    try {
        $card = $reader.ReadToEnd() | ConvertFrom-Json
    } finally {
        $reader.Dispose()
    }
    if (-not $card.data.name.Contains('4.1.0-soya-v69')) {
        throw 'soya-v69 배포 모듈의 카드 버전이 파일명과 다릅니다.'
    }
    $moduleStream = $moduleEntry.Open()
    try {
        $magic = $moduleStream.ReadByte()
        $formatVersion = $moduleStream.ReadByte()
    } finally {
        $moduleStream.Dispose()
    }
    if ($magic -ne 0x6F -or $formatVersion -ne 0) {
        throw 'soya-v69 배포 모듈의 risum 형식이 올바르지 않습니다.'
    }
} finally {
    $archive.Dispose()
}

$backendPath = Join-Path $PSScriptRoot 'backend'
if (Test-Path -LiteralPath $backendPath) {
    throw '백엔드는 이 저장소에 포함하지 않습니다. E:\test3\comfyui_hooking_server에서 관리하십시오.'
}

# Run the complete plugin through its registered output hook and nativeFetch
# boundary, with a deterministic clock for the completion/discovery race.
$previousOutputEncoding = $OutputEncoding
try {
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    @'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(process.argv[2], 'utf8');

async function runCase(status, terminalPhase, retryPhase, gap, newSession, healthFailure = '') {
  let now = 1800000000000, serial = 0, sessionReads = 0;
  let phase = 'call2', currentStatus = 'building', sessionId = 'risu_first-run';
  let unload;
  const timers = new Map(), hooks = {}, failures = [], states = [];
  const endpoint = 'https://example.trycloudflare.com';
  const character = { chaId: 'fixture', defaultVariables:
    `lb-xnai-server-endpoint-v2=${endpoint}\nlb-xnai-server-endpoint=${endpoint}` };
  const health = { ok: true, version: 10, short_slot_manifest: true,
    lookup_key_length: 24, max_slot_manifest_count: 65, bot_selection: true,
    easy_edit: true, slot_animation_metadata: true, asset_display_metadata: true,
    asset_reroll: true };
  const context = {
    URL, Date: class extends Date { static now() { return now; } },
    console: { log(_prefix, event, data) { if (event === 'status.changed') states.push(JSON.parse(data)); },
      debug() {}, warn() {}, error(...args) { failures.push(args); } },
    setTimeout(fn, ms) { timers.set(++serial, { fn, at: now + ms }); return serial; },
    clearTimeout(id) { timers.delete(id); },
    document: { getElementById() { return null; }, activeElement: null },
    Risuai: {
      getArgument: async () => null,
      pluginStorage: { getItem: async () => ({ endpoint, configured: true }) },
      getCharacter: async () => character,
      getCurrentCharacterIndex: async () => character.chaId,
      getRootDocument: async () => null,
      registerSetting: async () => {},
      addRisuScriptHandler: async (name, handler) => { hooks[name] = handler; },
      removeRisuScriptHandler: async () => {},
      onUnload: async (handler) => { unload = handler; },
      nativeFetch: async (url) => {
        const pathname = new URL(url).pathname;
        let payload;
        if (pathname.endsWith('/health')) {
          if (healthFailure === 'network') throw new Error('connection refused');
          if (healthFailure === 'http') return { ok: false, status: 404, json: async () => ({ error: 'not found' }) };
          payload = healthFailure === 'protocol' ? { ...health, version: 9 } : health;
        }
        else if (pathname.endsWith('/bots')) payload = { bots: [] };
        else if (pathname.includes('/session/')) payload = {
          status: currentStatus, progress: { phase }, items: [{ slot: 2 }] };
        else {
          assert.ok(pathname.endsWith('/sessions'), pathname);
          sessionReads += 1;
          payload = { sessions: [{ session_id: sessionId, status: currentStatus,
            progress: { phase, label: 'fixture', value: 0 },
            created_at: 1799999900, updated_at: now / 1000 }] };
        }
        return { ok: true, json: async () => payload };
      },
    },
  };
  const advance = async (ms) => {
    const end = now + ms;
    for (let count = 0; count < 200; count += 1) {
      const pending = [...timers].filter(([, task]) => task.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!pending) { now = end; return; }
      now = pending[1].at;
      timers.delete(pending[0]);
      pending[1].fn();
      for (let turn = 0; turn < 20; turn += 1) await new Promise(setImmediate);
    }
    assert.fail('timer did not settle');
  };
  try {
    await vm.runInNewContext(source, context);
    assert.equal(sessionReads, 0, 'import must remain idle');
    assert.equal(hooks.output('original output'), 'original output');
    await advance(0);
    if (healthFailure) {
      assert.equal(sessionReads, 0, 'failed health must not fetch sessions');
      assert.equal(failures[0]?.[1], 'connection.health_failed', 'failure is logged with its endpoint');
      assert.equal(failures[0]?.[2], endpoint);
      assert.ok(states.at(-1).error.includes('[플러그인 서버 주소 연결 실패]'));
      assert.ok(states.at(-1).error.includes('Risu WebUI URL은 별도 설정'));
      healthFailure = '';
      hooks.output('retry after connection repair');
      await advance(0);
      assert.equal(sessionReads, 1, 'connection repair is usable without reloading the plugin');
      return;
    }
    assert.equal(sessionReads, 1, 'first signal polls immediately');
    currentStatus = status; phase = terminalPhase;
    await advance(gap);
    assert.equal(hooks.output('retry output'), 'retry output');
    const signaledReads = sessionReads;
    await advance(0);
    assert.ok(sessionReads > signaledReads, 'retry must immediately poll');
    await advance(4000); // The server still reports the previous terminal job.
    const beforeStart = sessionReads;
    if (retryPhase) {
      phase = retryPhase;
      currentStatus = retryPhase === 'regenerating' ? 'ready' : 'building';
      if (newSession) sessionId = 'risu_different-run';
      await advance(4000);
      assert.ok(sessionReads > beforeStart, 'new work must still be discovered');
      currentStatus = status; phase = terminalPhase;
      await advance(10000);
    } else {
      await advance(40000);
    }
    assert.equal(timers.size, 0, 'completion or discovery expiry must stop polling');
    assert.deepEqual(failures, [], 'plugin must boot successfully');
  } finally {
    if (unload) await unload();
    assert.equal(timers.size, 0, 'unload must clear timers');
  }
}

(async () => {
  for (const [status, phase] of [ ['error', 'error'], ['failed', 'failed'],
    ['cancelled', 'cancelled'], ['canceled', 'canceled'], ['ready', 'error'],
    ['ready', 'ready'] ]) {
    for (const gap of [1000, 2000, 4000])
      await runCase(status, phase, status === 'ready' ? 'regenerating' : 'call2', gap, gap === 2000);
  }
  await runCase('error', 'error', '', 1000, false);
  console.log('PASS: 19 output-hook retry, cancellation, completion and discovery-expiry cases');
  for (const failure of ['network', 'http', 'protocol'])
    await runCase('error', 'error', '', 1000, false, failure);
  console.log('PASS: 3 plugin server-address errors and connection recovery cases');
})().catch((error) => { console.error(error.stack); process.exitCode = 1; });
'@ | & node - $pluginPath
    if ($LASTEXITCODE -ne 0) {
        throw '진행창 재시작 감시 회귀 검증 실패'
    }
} finally {
    $OutputEncoding = $previousOutputEncoding
}

& node (Join-Path $PSScriptRoot 'module/test_v69_image_recovery.cjs') --v70 --raw-only
if ($LASTEXITCODE -ne 0) { throw 'v70 연결 오류 구분 회귀 검증 실패' }

Write-Host "검증 성공: lightboard-illust-status-v42 $version"
if ($AllowPlaceholder -and $text.Contains('YOUR_GITHUB_ID')) {
    Write-Warning '초기 골격 검증입니다. push 전에 YOUR_GITHUB_ID를 교체하십시오.'
}
