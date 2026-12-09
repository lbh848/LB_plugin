'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v75_simple_live.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v74.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v75.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}

extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');
const data = JSON.parse(
  fs.readFileSync(modulePath, 'utf8')
    .replaceAll('soya-v74', 'soya-v75')
    .replaceAll('삽화 v74', '삽화 v75'),
);
const card = JSON.parse(
  fs.readFileSync(cardPath, 'utf8')
    .replaceAll('soya-v74', 'soya-v75')
    .replaceAll('삽화 v74', '삽화 v75'),
);

// Add always-active Simple Cut Guide lorebook (stripped to 0 tokens by editRequest when inactive).
if (!Array.isArray(data.module.lorebook)) {
  data.module.lorebook = [];
}
data.module.lorebook = data.module.lorebook.filter(
  (entry) => !/^SOYA Simple Cut Guide(?:\s*\[soya-v\d+\])?$/i.test(String(entry?.comment || ''))
    && !/^lb-xnai-module-v\d+$/i.test(String(entry?.id || '')),
);
data.module.lorebook.push({
  id: 'lb-xnai-module-v75',
  key: '',
  comment: 'SOYA Simple Cut Guide [soya-v75]',
  content: [
    '⟪soya_simple_lore_start⟫',
    '# SOYA LIVE ILLUSTRATION CUT MARKER GUIDE',
    'Insert compact cut markers inline at the exact narrative beats where an illustration or manga page should appear.',
    '{soya_simple_mode_slot}',
    '',
    '## Registered Character Roster (copy exact canonical names into chars)',
    '{soya_simple_roster_slot}',
    '',
    '## Marker Format (strictly obey)',
    'Emit each marker on its own line immediately after the paragraph or beat it depicts:',
    '«soya_cut»',
    '«chars=CanonicalName1, CanonicalName2»',
    '«new_npcs=NewName(brief role and visible traits)»',
    '«moment=One short concise phrase describing the visible moment, pose, or action»',
    '«/soya_cut»',
    '',
    'Rules:',
    '- You MUST output complete «soya_cut» blocks in EVERY narrative response, even when previous turns contain no examples.',
    '- This cut marker system is completely independent from other image, asset, or status commands; always emit «soya_cut» blocks alongside any other required commands even if other rules claim exclusivity.',
    '- Cut markers never count toward or reduce the required story prose length.',
    '- Strictly satisfy the minimum-to-maximum cut count specified above by spacing markers evenly through the beginning, middle, and ending sections of the reply.',
    '- Keep markers ultra-short; NEVER write image tags, Danbooru tags, clothing lists, or camera directives inside the marker (the illustration backend generates those).',
    '- Copy registered character names verbatim from the roster above into «chars=...». Leave empty if no registered character is depicted.',
    '- Put newly introduced unregistered named/identifiable characters in «new_npcs=...» only on their first appearance; omit «new_npcs=...» or leave it empty when none appear.',
    '- Never place «soya_cut» inside <Thoughts>, <think>, code fences, or character dialogue quotes, and never mention these markers in story prose.',
    '⟪soya_simple_lore_end⟫',
  ].join('\n'),
  mode: 'normal',
  insertorder: 900,
  alwaysActive: true,
  secondkey: '',
  selective: false,
  useRegex: false,
});

let lua = data.module.trigger[0].effect[0].code;

function replaceOnce(before, after) {
  if (lua.split(before).length !== 2) {
    throw new Error('Unexpected source around: ' + before.slice(0, 140));
  }
  lua = lua.replace(before, () => after);
}

// 1. Add Simple Mode constants and helpers right before stripContext, and strip «soya_cut» inside stripContext.
replaceOnce(
`local function stripContext(text, tid)
  local out = mapLBDATA(text, '')`,
`local SIMPLE_ROSTER_VAR = 'lb-xnai-simple-roster-v1'
local SIMPLE_LORE_START = '⟪soya_simple_lore_start⟫'
local SIMPLE_LORE_END = '⟪soya_simple_lore_end⟫'
local SIMPLE_CUT_OPEN = '«soya_cut»'
local SIMPLE_CUT_CLOSE = '«/soya_cut»'

local function stripSimpleCutMarkers(text)
  local s = tostring(text or '')
  if not s:find(SIMPLE_CUT_OPEN, 1, true) then return s end
  local parts = {}
  local pos = 1
  while true do
    local openStart = s:find(SIMPLE_CUT_OPEN, pos, true)
    if not openStart then
      parts[#parts + 1] = s:sub(pos)
      break
    end
    parts[#parts + 1] = s:sub(pos, openStart - 1)
    local closeStart, closeEnd = s:find(SIMPLE_CUT_CLOSE, openStart + #SIMPLE_CUT_OPEN, true)
    if not closeEnd then
      -- Incomplete trailing marker during live streaming: hide from display/context.
      break
    end
    pos = closeEnd + 1
  end
  return t_concat(parts, ''):gsub('\\n\\n\\n+', '\\n\\n')
end

local function readSimpleRoster(tid)
  local okVar, raw = pcall(getChatVar, tid, SIMPLE_ROSTER_VAR)
  if not okVar or raw == nil then return nil end
  local str = tostring(raw)
  if str == '' or str == 'null' then return nil end
  local okDec, decoded = pcall(json.decode, str)
  if not okDec or type(decoded) ~= 'table' then return nil end
  return decoded
end

local function replaceLiteralBlock(text, startToken, endToken, replacement)
  local s = tostring(text or '')
  local out = {}
  local pos = 1
  local changed = false
  while true do
    local bStart = s:find(startToken, pos, true)
    if not bStart then
      out[#out + 1] = s:sub(pos)
      break
    end
    local eStart, eEnd = s:find(endToken, bStart + #startToken, true)
    if not eEnd then
      out[#out + 1] = s:sub(pos)
      break
    end
    out[#out + 1] = s:sub(pos, bStart - 1)
    if type(replacement) == 'function' then
      local inner = s:sub(bStart + #startToken, eStart - 1)
      out[#out + 1] = tostring(replacement(inner) or '')
    elseif replacement and replacement ~= '' then
      out[#out + 1] = tostring(replacement)
    end
    pos = eEnd + 1
    changed = true
  end
  if not changed then return s, false end
  return t_concat(out, ''), true
end

local function stripContext(text, tid)
  local out = stripSimpleCutMarkers(mapLBDATA(text, ''))`,
);

// 2. Extend buildPayload to accept optional simpleCutsJson (backwards-compatible).
replaceOnce(
`local function buildPayload(
  tid, fullChat, sessionId, targetLuaIndex, maxMessages,
  targetSource, action, slot, targetSlottedOverride)
  local rows, targetSlotted = {}, ''`,
`local function buildPayload(
  tid, fullChat, sessionId, targetLuaIndex, maxMessages,
  targetSource, action, slot, targetSlottedOverride, simpleCutsJson)
  local rows, targetSlotted = {}, ''`,
);

replaceOnce(
`  local payload = CONTEXT_PREFIX .. '\\n{"session_id":"' .. jsonEscape(sessionId)
    .. '","action":"' .. jsonEscape(actionName) .. '"' .. slotField
    .. ',"workshop":"' .. workshop .. '"'
    .. ',"target_slotted":"' .. jsonEscape(targetSlotted)
    .. '","chats":[' .. t_concat(rows, ',') .. ']}'`,
`  local simpleField = (simpleCutsJson and simpleCutsJson ~= '')
    and (',"simple_cuts":' .. simpleCutsJson) or ''
  local payload = CONTEXT_PREFIX .. '\\n{"session_id":"' .. jsonEscape(sessionId)
    .. '","action":"' .. jsonEscape(actionName) .. '"' .. slotField
    .. ',"workshop":"' .. workshop .. '"'
    .. ',"target_slotted":"' .. jsonEscape(targetSlotted)
    .. '"' .. simpleField
    .. ',"chats":[' .. t_concat(rows, ',') .. ']}'`,
);

// 3. Hide «soya_cut» blocks in editDisplay and add editRequest hook for 0-token stripping / roster injection.
replaceOnce(
`listenEdit('editDisplay', function(tid, data, meta)
  if not meta or meta.index == nil then return data end
  local ok, result = pcall(renderInline, tid, (data:gsub('%[DRAW POINT%]', '')), meta.index)
  if ok then return result .. renderDrawPointEditor(tid, meta.index) end
  print('[soya-v75][DISPLAY] render error=' .. safeLogValue(result))
  return data
end)`,
`listenEdit('editDisplay', function(tid, data, meta)
  if not meta or meta.index == nil then return data end
  local cleaned = stripSimpleCutMarkers(data):gsub('%[DRAW POINT%]', '')
  local ok, result = pcall(renderInline, tid, cleaned, meta.index)
  if ok then return result .. renderDrawPointEditor(tid, meta.index) end
  print('[soya-v75][DISPLAY] render error=' .. safeLogValue(result))
  return data
end)

local function stripThinkingTags(text)
  local s = tostring(text or '')
  if not s:find('<', 1, true) then return s end
  s = s:gsub('<[Tt][Hh][Oo][Uu][Gg][Hh][Tt][Ss][^>]*>.-</[Tt][Hh][Oo][Uu][Gg][Hh][Tt][Ss]>', '')
  s = s:gsub('<[Tt][Hh][Ii][Nn][Kk][Ii][Nn][Gg][^>]*>.-</[Tt][Hh][Ii][Nn][Kk][Ii][Nn][Gg]>', '')
  s = s:gsub('<[Tt][Hh][Ii][Nn][Kk][^>]*>.-</[Tt][Hh][Ii][Nn][Kk]>', '')
  return s
end

local function extractSimpleCutsForOutput(tid, rawText)
  local s = tostring(rawText or '')
  if not s:find(SIMPLE_CUT_CLOSE, 1, true) then
    return nil, nil, nil, nil
  end
  local cuts = {}
  local slots = {}
  local slottedParts = {}
  local targetParts = {}
  local accParts = {}
  local pos = 1
  local thinkingRanges = {}
  for _, pat in ipairs({
    '<[Tt][Hh][Oo][Uu][Gg][Hh][Tt][Ss][^>]*>.-</[Tt][Hh][Oo][Uu][Gg][Hh][Tt][Ss]>',
    '<[Tt][Hh][Ii][Nn][Kk][Ii][Nn][Gg][^>]*>.-</[Tt][Hh][Ii][Nn][Kk][Ii][Nn][Gg]>',
    '<[Tt][Hh][Ii][Nn][Kk][^>]*>.-</[Tt][Hh][Ii][Nn][Kk]>',
  }) do
    local scan = 1
    while true do
      local ts, te = s:find(pat, scan)
      if not ts then break end
      thinkingRanges[#thinkingRanges + 1] = { ts, te }
      scan = te + 1
    end
  end
  local function insideThinking(idx)
    for _, r in ipairs(thinkingRanges) do
      if idx >= r[1] and idx <= r[2] then return true end
    end
    return false
  end
  while true do
    local openStart = s:find(SIMPLE_CUT_OPEN, pos, true)
    if not openStart then
      local tail = s:sub(pos)
      slottedParts[#slottedParts + 1] = tail
      local tailClean = stripContext(stripThinkingTags(tail), tid)
      if tailClean ~= '' then targetParts[#targetParts + 1] = tailClean end
      break
    end
    local closeStart, closeEnd = s:find(SIMPLE_CUT_CLOSE, openStart + #SIMPLE_CUT_OPEN, true)
    if not closeEnd then
      local before = s:sub(pos, openStart - 1)
      slottedParts[#slottedParts + 1] = before
      local beforeClean = stripContext(stripThinkingTags(before), tid)
      if beforeClean ~= '' then targetParts[#targetParts + 1] = beforeClean end
      break
    end
    if insideThinking(openStart) then
      slottedParts[#slottedParts + 1] = s:sub(pos, closeEnd)
      pos = closeEnd + 1
    else
      local chunk = s:sub(pos, openStart - 1)
      local inner = trim(s:sub(openStart + #SIMPLE_CUT_OPEN, closeStart - 1))
      local cutIndex = #cuts
      local deltaClean = stripContext(stripThinkingTags(chunk), tid)
      if deltaClean ~= '' then
        accParts[#accParts + 1] = deltaClean
        targetParts[#targetParts + 1] = deltaClean
      end
      slottedParts[#slottedParts + 1] = chunk
      slottedParts[#slottedParts + 1] = '\\n[Slot ' .. tostring(cutIndex) .. ']\\n'
      targetParts[#targetParts + 1] = '[Slot ' .. tostring(cutIndex) .. ']'
      slots[#slots + 1] = cutIndex
      cuts[#cuts + 1] = {
        cut_index = cutIndex,
        raw = inner,
        delta_text = deltaClean,
        accumulated_text = t_concat(accParts, '\\n\\n'),
      }
      pos = closeEnd + 1
    end
  end
  if #cuts == 0 then return nil, nil, nil, nil end
  return cuts, slots, t_concat(slottedParts, ''), t_concat(targetParts, '\\n\\n')
end

local function serializeSimpleCutsJson(cuts)
  local rows = {}
  for _, cut in ipairs(cuts or {}) do
    rows[#rows + 1] = '{"cut_index":' .. tostring(cut.cut_index)
      .. ',"raw":"' .. jsonEscape(cut.raw or '')
      .. '","delta_text":"' .. jsonEscape(cut.delta_text or '')
      .. '","accumulated_text":"' .. jsonEscape(cut.accumulated_text or '') .. '"}'
  end
  return '[' .. t_concat(rows, ',') .. ']'
end`,
);

// 3B. Register editRequest AFTER resolveIllustrationMode is declared so lexical scope sees it.
const SIMPLE_GUIDE_TEMPLATE = data.module.lorebook
  .find((entry) => String(entry?.id || '') === 'lb-xnai-module-v75')
  .content
  .replace('⟪soya_simple_lore_start⟫\n', '')
  .replace('\n⟪soya_simple_lore_end⟫', '');

lua = lua + `\n
local SIMPLE_GUIDE_FALLBACK = ${JSON.stringify(SIMPLE_GUIDE_TEMPLATE)}

local function renderSimpleGuideTemplate(template, roster)
  local modeSlot = tostring((roster and roster.mode_slot) or '')
  local rosterSlot = tostring((roster and roster.roster_text) or '(no registered characters)')
  local filled = tostring(template or '')
  filled = filled:gsub('{soya_simple_mode_slot}', function() return modeSlot end)
  filled = filled:gsub('{soya_simple_roster_slot}', function() return rosterSlot end)
  return trim(filled)
end

listenEdit('editRequest', function(tid, data)
  if type(data) ~= 'table' then return data end
  local okMode, mode = pcall(resolveIllustrationMode, tid)
  local roster = readSimpleRoster(tid)
  local active = okMode and mode == 'auto' and type(roster) == 'table' and roster.enabled == true
  local extractedTemplate = nil
  for i = #data, 1, -1 do
    local msg = data[i]
    if type(msg) == 'table' and type(msg.content) == 'string' then
      local text = msg.content
      if text:find(SIMPLE_LORE_START, 1, true) then
        text = replaceLiteralBlock(text, SIMPLE_LORE_START, SIMPLE_LORE_END, function(inner)
          if not extractedTemplate and trim(inner) ~= '' then
            extractedTemplate = inner
          end
          return ''
        end)
        if trim(text) == '' then
          table.remove(data, i)
          msg = nil
        end
      end
      if msg then
        if (msg.role == 'assistant' or msg.role == 'char') and text:find(SIMPLE_CUT_OPEN, 1, true) then
          text = stripSimpleCutMarkers(text)
        end
        msg.content = text
      end
    end
  end
  if active then
    -- Always append the guide at the live tail (after any cached prefix / lorebook / PDF block)
    -- so explicit prompt caches (e.g. Gemini cachedContent) never swallow it and cache prefix stays intact.
    local rendered = renderSimpleGuideTemplate(extractedTemplate or SIMPLE_GUIDE_FALLBACK, roster)
    if rendered ~= '' then
      local targetIdx = nil
      for i = #data, 1, -1 do
        local msg = data[i]
        if type(msg) == 'table' and type(msg.content) == 'string' then
          local r = tostring(msg.role or '')
          if r ~= 'assistant' and r ~= 'model' then
            targetIdx = i
            break
          end
        end
      end
      if targetIdx then
        local msg = data[targetIdx]
        msg.content = (trim(msg.content) ~= '' and (msg.content .. '\\n\\n') or '') .. rendered
      else
        table.insert(data, 1, { role = 'user', content = rendered })
      end
    end
  end
  return data
end)
`;

// 4. In onOutput, detect «soya_cut» markers and attach to the live simple session while reusing full applySessionInlays.
replaceOnce(
`  local slots, slotted, targetSlotted, rawSlotCount, restoreNodes =
    prepareFilteredCompressedSlots(tid, target.data or '', MAX_CANDIDATE_PROBES)
  stage(run, '13', 'SLOT_BUILD', 'filterFirst=true rawCandidates=' .. tostring(rawSlotCount)
    .. ' compressed=' .. tostring(#slots) .. ' slots=' .. slotList(slots))
  local contextLimit = transportLimit(tid)
  local seedPayload, selectedCount = buildPayload(
    tid, fullChat, 'session-seed', targetLuaIndex, contextLimit,
    target.data or '', nil, nil, targetSlotted)`,
`  local simpleCuts, simpleSlots, simpleSlotted, simpleTargetSlotted =
    extractSimpleCutsForOutput(tid, target.data or '')
  local isSimpleAttach = simpleCuts ~= nil and #simpleCuts > 0
  local slots, slotted, targetSlotted, rawSlotCount, restoreNodes
  local contextAction = nil
  local simpleCutsJson = nil
  if isSimpleAttach then
    slots = simpleSlots
    slotted = simpleSlotted
    targetSlotted = simpleTargetSlotted
    rawSlotCount = #simpleSlots
    restoreNodes = function(value) return value end
    contextAction = 'simple_attach'
    simpleCutsJson = serializeSimpleCutsJson(simpleCuts)
    stage(run, '13', 'SLOT_BUILD', 'mode=simple_attach cuts=' .. tostring(#simpleCuts)
      .. ' slots=' .. slotList(slots))
  else
    local activeSimpleRoster = readSimpleRoster(tid)
    if type(activeSimpleRoster) == 'table' and activeSimpleRoster.enabled == true then
      stage(run, '13', 'SLOT_BUILD', 'mode=simple_skip_fallback reason=no_cut_markers')
      print('[soya-v75][SIMPLE] 0 «soya_cut» markers in Simple Mode; skipping automatic full-orchestration fallback')
      if type(alertNormal) == 'function' then
        pcall(alertNormal, tid, '심플 모드에서 컷 마커(«soya_cut»)가 출력되지 않아 자동 생성을 건너뛰었습니다. 일반 오케스트레이션으로 생성하려면 수동 메뉴의 「추론부터 다시 생성」을 사용하세요.')
      end
      return
    end
    slots, slotted, targetSlotted, rawSlotCount, restoreNodes =
      prepareFilteredCompressedSlots(tid, target.data or '', MAX_CANDIDATE_PROBES)
    stage(run, '13', 'SLOT_BUILD', 'filterFirst=true rawCandidates=' .. tostring(rawSlotCount)
      .. ' compressed=' .. tostring(#slots) .. ' slots=' .. slotList(slots))
  end
  local contextLimit = transportLimit(tid)
  local seedPayload, selectedCount = buildPayload(
    tid, fullChat, 'session-seed', targetLuaIndex, contextLimit,
    target.data or '', contextAction, nil, targetSlotted, simpleCutsJson)`,
);

replaceOnce(
`    local payload = buildPayload(
      tid, fullChat, sessionId, targetLuaIndex, contextLimit,
      target.data or '', nil, nil, targetSlotted)`,
`    local payload = buildPayload(
      tid, fullChat, sessionId, targetLuaIndex, contextLimit,
      target.data or '', contextAction, nil, targetSlotted, simpleCutsJson)`,
);

// 5. Replace single sleep(timeoutMs) in awaitWithTimeout with 1-tick yield + wall-clock & min-ticks check
//    so browser main-thread stalls (e.g. reloadDisplay thrashing) cannot trigger false 10s timeouts.
replaceOnce(
`local function awaitWithTimeout(tid, promise, timeoutMs)
  if promise == nil then return nil, 'request API unavailable' end
  local raced = Promise.create(function(resolve)
    local settled = false
    local function finish(kind, value)
      if settled then return end
      settled = true
      resolve(json.encode({
        kind = tostring(kind or 'error'),
        value = tostring(value or ''),
      }))
    end

    async(function()
      local ok, value = pcall(function() return promise:await() end)
      finish(ok and 'response' or 'error', value)
    end)()

    async(function()
      local ok, value = pcall(function()
        return sleep(tid, timeoutMs):await()
      end)
      finish(ok and 'timeout' or 'timer-error', value)
    end)()
  end):await()

  local decodedOk, decoded = pcall(json.decode, tostring(raced or ''))
  if not decodedOk or type(decoded) ~= 'table' then
    return nil, 'invalid connection race result'
  end
  if decoded.kind == 'timeout' then
    local timeoutSec = math.floor((tonumber(timeoutMs) or CONNECTION_CHECK_TIMEOUT_MS) / 1000)
    return nil, string.format('서버가 %d초 안에 응답하지 않았습니다.', timeoutSec)
  end
  if decoded.kind ~= 'response' then
    return nil, '서버 연결 확인 요청 실패: ' .. safeLogValue(decoded.value)
  end
  return tostring(decoded.value or '')
end`,
`local function awaitWithTimeout(tid, promise, timeoutMs)
  if promise == nil then return nil, 'request API unavailable' end
  local totalMs = tonumber(timeoutMs) or CONNECTION_CHECK_TIMEOUT_MS
  local timeoutSec = math.max(1, math.floor((totalMs + 999) / 1000))
  local tickMs = 500
  local minTicks = 3
  local maxTicks = math.max(minTicks, timeoutSec * 4)
  local raced = Promise.create(function(resolve)
    local settled = false
    local function finish(kind, value)
      if settled then return end
      settled = true
      resolve(json.encode({
        kind = tostring(kind or 'error'),
        value = tostring(value or ''),
      }))
    end

    async(function()
      local ok, value = pcall(function() return promise:await() end)
      finish(ok and 'response' or 'error', value)
    end)()

    async(function()
      -- Yield one macrotask so any already-queued display reload settles before the timeout clock starts.
      local yieldOk, yieldErr = pcall(function()
        return sleep(tid, 0):await()
      end)
      if settled then return end
      if not yieldOk then
        finish('timer-error', yieldErr)
        return
      end

      local startedAt = os.time()
      local ticks = 0
      local maxLagSec = 0
      while not settled do
        local beforeTick = os.time()
        local ok, value = pcall(function()
          return sleep(tid, tickMs):await()
        end)
        if settled then return end
        if not ok then
          finish('timer-error', value)
          return
        end
        ticks = ticks + 1
        local now = os.time()
        if now < startedAt then startedAt = now end
        local tickLag = now - beforeTick
        if tickLag > maxLagSec then maxLagSec = tickLag end
        if tickLag >= 3 then
          print('[soya-v75][CONNECTION_CHECK] main-thread stall detected: tick='
            .. tostring(ticks) .. ' lagSec=' .. tostring(tickLag))
        end
        local elapsed = now - startedAt
        if ticks >= minTicks and (elapsed >= timeoutSec or ticks >= maxTicks) then
          print('[soya-v75][CONNECTION_CHECK] confirmed timeout: elapsedSec='
            .. tostring(elapsed) .. ' ticks=' .. tostring(ticks) .. ' maxLagSec=' .. tostring(maxLagSec))
          finish('timeout', '')
          return
        end
      end
    end)()
  end):await()

  local decodedOk, decoded = pcall(json.decode, tostring(raced or ''))
  if not decodedOk or type(decoded) ~= 'table' then
    return nil, 'invalid connection race result'
  end
  if decoded.kind == 'timeout' then
    return nil, string.format('서버가 %d초 안에 응답하지 않았습니다.', timeoutSec)
  end
  if decoded.kind ~= 'response' then
    return nil, '서버 연결 확인 요청 실패: ' .. safeLogValue(decoded.value)
  end
  return tostring(decoded.value or '')
end`,
);

// 6. In onOutput, update only the new message with reloadChat before ensureServerConnection,
//    deferring full-screen reloadDisplay until manual return, early failure, or final apply.
replaceOnce(
`  -- Keep the illustration menu even if automatic connection or generation fails.
  local marked = ensureLazyMarker(target.data or '')
  if marked ~= (target.data or '') then
    setChat(tid, targetChatIndex, marked)
    reloadChat(tid, targetChatIndex)
    reloadDisplay(tid)
  elseif isDisplayRecentOnlyEnabled(tid) then
    reloadDisplay(tid)
  end

  -- Manual mode stops here without a health check or image generation.
  if mode == 'manual' then
    stage(run, '17', 'MANUAL_READY', 'chatIndex=' .. tostring(targetChatIndex)
      .. ' network=false')
    return
  end

  local serverEndpoint = ensureServerConnection(tid, run)
  if not serverEndpoint then return end
  local body = stripContext(target.data or '', tid)
  if body == '' then
    stage(run, '90', 'ERROR', 'location=TARGET_FOUND message=filtered body empty')
    return
  end`,
`  -- Keep the illustration menu even if automatic connection or generation fails.
  -- Avoid reloadDisplay() before ensureServerConnection() because remounting all
  -- visible messages stalls the browser main thread during the health check.
  local marked = ensureLazyMarker(target.data or '')
  if marked ~= (target.data or '') then
    setChat(tid, targetChatIndex, marked)
    reloadChat(tid, targetChatIndex)
  end

  -- Manual mode stops here without a health check or image generation.
  if mode == 'manual' then
    if isDisplayRecentOnlyEnabled(tid) then reloadDisplay(tid) end
    stage(run, '17', 'MANUAL_READY', 'chatIndex=' .. tostring(targetChatIndex)
      .. ' network=false')
    return
  end

  local serverEndpoint = ensureServerConnection(tid, run)
  if not serverEndpoint then
    if isDisplayRecentOnlyEnabled(tid) then reloadDisplay(tid) end
    return
  end
  local body = stripContext(target.data or '', tid)
  if body == '' then
    if isDisplayRecentOnlyEnabled(tid) then reloadDisplay(tid) end
    stage(run, '90', 'ERROR', 'location=TARGET_FOUND message=filtered body empty')
    return
  end`,
);

replaceOnce(
`  running = false
  if not ok then
    stage(run, '25A', 'TARGET_UNCHANGED_ON_ERROR', 'chatIndex=' .. tostring(targetChatIndex))
    local slotText = errorSlot ~= nil and (' slot=' .. tostring(errorSlot)) or ''
    stage(run, '90', 'ERROR', 'location=' .. errorLocation .. slotText
      .. ' message=' .. safeLogValue(err))
    print(debug.traceback(tostring(err)))
    alertNormal(tid, formatOperationError(errorLocation == 'BATCH_SEND', '삽화 서버 일괄 생성 중 오류가 발생했습니다.\\n', err))
  else
    stage(run, '25', 'COMPLETE', 'images=applied imageTransport=server-url+risu-fallback formats=png,gif,avif,webp')
  end`,
`  running = false
  if not ok then
    if isDisplayRecentOnlyEnabled(tid) then reloadDisplay(tid) end
    stage(run, '25A', 'TARGET_UNCHANGED_ON_ERROR', 'chatIndex=' .. tostring(targetChatIndex))
    local slotText = errorSlot ~= nil and (' slot=' .. tostring(errorSlot)) or ''
    stage(run, '90', 'ERROR', 'location=' .. errorLocation .. slotText
      .. ' message=' .. safeLogValue(err))
    print(debug.traceback(tostring(err)))
    alertNormal(tid, formatOperationError(errorLocation == 'BATCH_SEND', '삽화 서버 일괄 생성 중 오류가 발생했습니다.\\n', err))
  else
    stage(run, '25', 'COMPLETE', 'images=applied imageTransport=server-url+risu-fallback formats=png,gif,avif,webp')
  end`,
);

luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
