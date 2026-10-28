'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const toolkit = path.join(__dirname, '.local-tools/risuai-charx-toolkit/scripts');
const { openCharx } = require(path.join(toolkit, 'charx-io'));
const { extractCharx, reassembleCharx } = require(path.join(toolkit, 'folder-io'));
const luaparse = require(path.join(toolkit, 'node_modules/luaparse'));
const source = path.join(__dirname, '.work/v69_image_recovery_source');
const artifact = path.join(__dirname, '라이트보드  삽화 4.1.0-soya-v69.module.charx');

function patchLua(original, version = 69) {
  let lua = original;
  const display = fs.readFileSync(path.join(__dirname, 'v69_display.lua'), 'utf8').trimEnd();
  const split = display.indexOf('local function renderInline(');
  const helperStart = lua.indexOf('-- The inline fallback token is persistent media,');
  const helperEnd = lua.indexOf('-- HTML img elements expose WebView', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'v67 fullsize helper anchors');
  lua = lua.slice(0, helperStart) + display.slice(0, split) + lua.slice(helperEnd);
  const renderStart = lua.indexOf('local function renderInline(');
  const renderEnd = lua.indexOf("listenEdit('editDisplay'", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart, 'display renderer anchors');
  lua = lua.slice(0, renderStart) + display.slice(split) + '\n\n' + lua.slice(renderEnd);
  const cssEnd = '</style>]]\n\nlocal function inlineDisplayProperties';
  assert.equal(lua.split(cssEnd).length, 2, 'inline style anchor');
  const css = fs.readFileSync(path.join(__dirname, 'v69_shared_fullscreen.css'), 'utf8').trimEnd();
  lua = lua.replace(cssEnd, () => css + '\n' + cssEnd);
  const rawStart = lua.indexOf('local function generateBatch(');
  const rawEnd = lua.indexOf('-- Rebuild prompts from CHAT through remote CALL1/2/3,', rawStart);
  assert.ok(rawStart >= 0 && rawEnd > rawStart, 'saved RAW generation anchors');
  lua = lua.slice(0, rawStart) + fs.readFileSync(path.join(__dirname, 'v69_raw_generation.lua'), 'utf8').trimEnd()
    + '\n\n' + lua.slice(rawEnd);
  lua = lua.replaceAll('soya-v67', 'soya-v69');
  if (version === 70) {
    // Reuse the v69 pipeline; only connection/error reporting changes in v70.
    lua = lua.replace("local CONNECTION_CHECK_TIMEOUT_MS = 5000", `local CONNECTION_CHECK_TIMEOUT_MS = 5000
local IMAGE_REQUEST_ERROR = '[Risu 이미지 생성 경로 실패]\\n'
  .. '모듈 서버 연결 확인: 통과\\n'
  .. '확인: Risu 설정 → 이미지 생성 → Stable Diffusion WebUI의 WebUI URL\\n'
  .. '주소가 맞으면 아래 원인과 서버 생성·Risu 이미지 저장 오류를 확인하세요.\\n원인: '
`);
    lua = lua.replace("alertError(tid, '삽화 서버에 연결할 수 없습니다.\\n' .. message)",
      `print(debug.traceback(tostring(serverEndpoint)))
  alertError(tid, '[모듈 서버 주소 연결 실패]\\n'
    .. '확인: SOYA 삽화 → 서버 연결 → 서버 HTTPS 주소\\n'
    .. '플러그인을 사용하면 대시보드에서 주소를 저장하고 연결을 확인하세요.\\n'
    .. 'Risu WebUI URL: 미확인 (모듈 연결 단계에서 중단)\\n원인: ' .. message)`);
    const endpointMessages = new Map([
      ['server HTTPS endpoint is not configured; open the v42 dashboard', '서버 HTTPS 주소가 비어 있습니다.'],
      ['server endpoint must start with https://', '서버 HTTPS 주소는 https://로 시작해야 합니다.'],
      ['server endpoint must not contain query or fragment data', '서버 HTTPS 주소에서 ? 뒤의 쿼리와 # 뒤의 조각을 제거하세요.'],
      ['server endpoint is too long for Risu request(): ', '서버 HTTPS 주소가 너무 깁니다: '],
      ['서버가 에셋 리롤 metadata protocol 10을 지원하지 않습니다.', '연결된 서버가 필요한 삽화 기능을 지원하지 않습니다. 서버를 업데이트하세요.'],
    ]);
    for (const [before, after] of endpointMessages) lua = lua.replace(before, after);
    // Only the actual image call is classified as a WebUI transport failure.
    // Manifest, target-change and application errors keep their own messages.
    lua = lua.replace("local _, animatedSlots, assetSlots = fetchSessionMedia(\n      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)",
      "location = 'EASY_EDIT_MEDIA'\n    local _, animatedSlots, assetSlots = fetchSessionMedia(\n      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)");
    const slotStart = lua.indexOf('local function regenerate(tid,');
    assert.ok(slotStart >= 0, 'per-slot generation anchor');
    lua = lua.slice(0, slotStart) + lua.slice(slotStart).replace(
      "local _, animatedSlots, assetSlots = fetchSessionMedia(\n      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)",
      "location = 'GENERATE_SLOT_MEDIA'\n    local _, animatedSlots, assetSlots = fetchSessionMedia(\n      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)");
    lua = lua.replace("local actualSlots, animatedSlots, newAssetSlotMap =",
      "location = 'ASSET_REROLL_MEDIA'\n    local actualSlots, animatedSlots, newAssetSlotMap =");
    lua = lua.replace('      local payload, selectedCount = buildPayload(tid, fullChat, sessionId,',
      "      errorLocation = 'GENERATE_ALL_CONTEXT'\n      local payload, selectedCount = buildPayload(tid, fullChat, sessionId,");
    lua = lua.replace("      stage(run, '51', 'GENERATE_ALL_SLOT_BEGIN'",
      "      errorLocation = 'GENERATE_ALL_SEND'\n      stage(run, '51', 'GENERATE_ALL_SLOT_BEGIN'");
    lua = lua.replace('      local key = tostring(slot)\n      replacements[key]',
      "      errorLocation = 'GENERATE_ALL_MEDIA'\n      local key = tostring(slot)\n      replacements[key]");
    // The receiver already has an xpcall boundary: retain its traceback and joins.
    lua = lua.replace('    local slot = nil\n    local ok, err = xpcall(function()',
      '    local slot = nil\n    local receiving = false\n    local ok, err = xpcall(function()');
    lua = lua.replace("        local value = generateImage(tid, resultSlotPrompt(sessionId, slot), ''):await()",
      "        receiving = true\n        local value = generateImage(tid, resultSlotPrompt(sessionId, slot), ''):await()");
    lua = lua.replace('        onReady(slot, value)', '        receiving = false\n        onReady(slot, value)');
    lua = lua.replace('      return debug.traceback(tostring(err), 2)',
      '      return (receiving and IMAGE_REQUEST_ERROR or "") .. debug.traceback(tostring(err), 2)');
    const alerts = [
      ["'편하게 수정 중 오류가 발생했습니다.\\n'", "location == 'EASY_EDIT_SEND'"],
      ["'현재 이미지 전체 생성 중 오류가 발생했습니다.\\n'", "location == 'GENERATE_SLOT_SEND'"],
      ["'에셋 리롤 중 오류가 발생했습니다. 기존 표시를 유지합니다.\\n'", "location == 'ASSET_REROLL_SEND'"],
      ["'현재 응답 전체 생성 중 오류가 발생했습니다. 재생성으로 자동 전환하지 않습니다.\\n'", "errorLocation == 'GENERATE_ALL_SEND'"],
      ["'삽화 전체 생성/재생성 중 오류가 발생했습니다.\\n'", "errorLocation == 'BATCH_SEND'"],
      ["'삽화 서버 일괄 생성 중 오류가 발생했습니다.\\n'", "errorLocation == 'BATCH_SEND'"],
    ];
    for (const [message, condition] of alerts) {
      assert.ok(lua.includes('alertNormal(tid, ' + message), 'existing error alert ' + message);
      lua = lua.replace('alertNormal(tid, ' + message,
        `print(debug.traceback(tostring(err)))\n    alertNormal(tid, (${condition} and IMAGE_REQUEST_ERROR or ${message})`);
    }
    lua = lua.replaceAll('soya-v69', 'soya-v70');
  }
  luaparse.parse(lua, { luaVersion: '5.3' });
  return lua;
}

if (require.main === module) {
  try {
    const mode = process.argv[2];
    if (mode === '--check' || mode === '--check-v70') {
      const old = openCharx(path.join(__dirname, '라이트보드  삽화 4.1.0-soya-v67.module.charx'));
      const version = mode === '--check-v70' ? 70 : 69;
      console.log('v' + version + ' patch and Lua syntax valid; no files written; bytes=' + patchLua(old.lua, version).length);
    } else if (mode === '--build' || mode === '--build-v70') {
      const version = mode === '--build-v70' ? 70 : 69;
      const buildSource = version === 70 ? path.resolve(__dirname, '../.work/connection-errors/source') : source;
      const buildArtifact = artifact.replace('soya-v69', 'soya-v' + version);
      assert.equal(fs.existsSync(buildArtifact), false, 'never replace an existing release artifact');
      if (version === 70 && !fs.existsSync(buildSource)) {
        extractCharx(path.join(__dirname, '라이트보드  삽화 4.1.0-soya-v67.module.charx'), buildSource);
      }
      const modulePath = path.join(buildSource, 'module.json');
      const cardPath = path.join(buildSource, 'card.json');
      const data = JSON.parse(fs.readFileSync(modulePath, 'utf8'));
      const lua = data.module.trigger[0].effect[0].code;
      assert.ok(lua.includes('soya-v67') && !lua.includes('soya-v69'), 'fresh v67 extraction required');
      data.module.trigger[0].effect[0].code = patchLua(lua, version);
      fs.writeFileSync(modulePath, JSON.stringify(data, null, 2).replaceAll('soya-v67', 'soya-v' + version), 'utf8');
      const card = fs.readFileSync(cardPath, 'utf8').replaceAll('soya-v67', 'soya-v' + version);
      fs.writeFileSync(cardPath, card, 'utf8');
      reassembleCharx(buildSource, buildArtifact);
      console.log('Created new v' + version + ' module: ' + buildArtifact);
    } else throw new Error('Usage: node build_v69_image_recovery.cjs --check|--build|--check-v70|--build-v70');
  } catch (error) {
    console.error(error.stack);
    process.exitCode = 1;
  }
}
module.exports = { patchLua, source, artifact };
