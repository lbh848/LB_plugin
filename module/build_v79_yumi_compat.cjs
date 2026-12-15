'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v79_yumi_compat.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v78.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v79.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}

extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');

const data = JSON.parse(
  fs.readFileSync(modulePath, 'utf8')
    .replaceAll('lb-xnai-module-v78', 'lb-xnai-module-v79')
    .replaceAll('soya-v78', 'soya-v79')
    .replaceAll('삽화 v78', '삽화 v79'),
);
const card = JSON.parse(
  fs.readFileSync(cardPath, 'utf8')
    .replaceAll('lb-xnai-module-v78', 'lb-xnai-module-v79')
    .replaceAll('soya-v78', 'soya-v79')
    .replaceAll('삽화 v78', '삽화 v79'),
);

function replaceOnce(text, before, after, label) {
  if (text.split(before).length !== 2) {
    throw new Error(`Unexpected ${label} source around: ` + before.slice(0, 140));
  }
  return text.replace(before, () => after);
}

// 1. Add Yumi Translator real-time compatibility toggle in card.json (🌱 SOYA 삽화 group).
if (!card?.data?.extensions?.risuai || typeof card.data.extensions.risuai.toggles !== 'string') {
  throw new Error('Missing card.data.extensions.risuai.toggles');
}
card.data.extensions.risuai.toggles = replaceOnce(
  card.data.extensions.risuai.toggles,
  'lb-xnai.illustration.mode=작동　모드=select=수동,자동,끄기\n'
    + '=자동: 답장 후 즉시 생성 / 수동: 답장에 삽화 버튼만 표시하고 누를 때 생성. 기본은 수동=caption\n',
  'lb-xnai.illustration.mode=작동　모드=select=수동,자동,끄기\n'
    + '=자동: 답장 후 즉시 생성 / 수동: 답장에 삽화 버튼만 표시하고 누를 때 생성. 기본은 수동=caption\n'
    + 'lb-xnai.compat.yumiTranslator=Yumi Translator 실시간 호환\n'
    + '=Yumi Translator 사용 시 컷 가이드를 별도 시스템 메시지로 넣고 컷 마커를 HTML 주석(<!-- «soya_cut» ... «/soya_cut» -->)으로 감싸 번역 손상을 방지합니다. 실시간 생성을 위해 Yumi Translator의 「분할 출력 번역」과 기본 「HTML 주석」 보호를 켜 두세요.=caption\n',
  'card toggles',
);

let lua = data.module.trigger[0].effect[0].code;

// 2. Enhance simple cut helpers to support HTML-comment-wrapped «soya_cut» blocks,
//    Yumi Translator compat toggle detection, and yumi-tr metadata stripping in context/guards.
lua = replaceOnce(
  lua,
`local function stripSimpleCutMarkers(text)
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
end`,
`local function isYumiTranslatorCompatEnabled(tid, roster)
  local okVar, raw = pcall(getGlobalVar, tid, 'toggle_lb-xnai.compat.yumiTranslator')
  if okVar and raw ~= nil then
    local str = tostring(raw)
    if str == '1' or str == 'true' then return true end
  end
  if type(roster) == 'table' and roster.yumi_compat == true then return true end
  return false
end

local function stripYumiTrMarkers(text)
  local s = tostring(text or '')
  if not s:find('yumi-tr:', 1, true) then return s end
  s = s:gsub('<!%-%-%s*yumi%-tr:v1:[A-Za-z0-9_%-]+:start%s*%-%->', '')
  s = s:gsub('<!%-%-%s*yumi%-tr:v1:[A-Za-z0-9_%-]+:end%s*%-%->', '')
  return s
end

-- Locate the next «soya_cut» block starting at pos, optionally wrapped in
-- an immediately adjacent HTML comment (<!-- «soya_cut» ... «/soya_cut» -->)
-- used for Yumi Translator protection without touching unrelated comments.
local function findSimpleCutSpan(s, pos)
  local openStart = s:find(SIMPLE_CUT_OPEN, pos, true)
  if not openStart then return nil end
  local blockStart = openStart
  local hasCommentWrap = false
  local prefix = s:sub(pos, openStart - 1)
  local commentOpenRel = prefix:match('()<!%-%-[%s]*$')
  if commentOpenRel then
    blockStart = pos + commentOpenRel - 1
    hasCommentWrap = true
  end
  local closeStart, closeEnd = s:find(SIMPLE_CUT_CLOSE, openStart + #SIMPLE_CUT_OPEN, true)
  if not closeEnd then
    return blockStart, nil, openStart, nil, nil, hasCommentWrap
  end
  local blockEnd = closeEnd
  if hasCommentWrap then
    local _, trailEnd = s:find('^[%s]*%-%->', closeEnd + 1)
    if trailEnd then
      blockEnd = trailEnd
    end
  end
  return blockStart, blockEnd, openStart, closeStart, closeEnd, hasCommentWrap
end

local function stripSimpleCutMarkers(text)
  local s = tostring(text or '')
  if not s:find(SIMPLE_CUT_OPEN, 1, true) then return s end
  local parts = {}
  local pos = 1
  while true do
    local blockStart, blockEnd = findSimpleCutSpan(s, pos)
    if not blockStart then
      parts[#parts + 1] = s:sub(pos)
      break
    end
    parts[#parts + 1] = s:sub(pos, blockStart - 1)
    if not blockEnd then
      -- Incomplete trailing marker during live streaming: hide from display/context.
      break
    end
    pos = blockEnd + 1
  end
  return t_concat(parts, ''):gsub('\\n\\n\\n+', '\\n\\n')
end`,
  'stripSimpleCutMarkers',
);

// 3. Strip yumi-tr metadata comments inside stripContext so delta_text, chats,
//    and targetGuard stay clean regardless of ctx.strip user settings.
lua = replaceOnce(
  lua,
`local function stripContext(text, tid)
  local out = stripSimpleCutMarkers(mapLBDATA(text, ''))`,
`local function stripContext(text, tid)
  local out = stripYumiTrMarkers(stripSimpleCutMarkers(mapLBDATA(text, '')))`,
  'stripContext',
);

// 4. Hide yumi-tr comments and preserved cut blocks from mapped slot/editor context
//    while preserving them in the stored chat message.
lua = replaceOnce(
  lua,
`  removePattern('\\0XMLR_%d+\\0', false)
  removePattern('\\0LBDR_%d+\\0', false)
  removePattern('\\0DRAWI_%d+\\0', false)`,
`  removePattern('\\0XMLR_%d+\\0', false)
  removePattern('\\0LBDR_%d+\\0', false)
  removePattern('\\0DRAWI_%d+\\0', false)
  if out:find('yumi-tr:', 1, true) then
    removePattern('<!%-%-%s*yumi%-tr:v1:[A-Za-z0-9_%-]+:start%s*%-%->', false)
    removePattern('<!%-%-%s*yumi%-tr:v1:[A-Za-z0-9_%-]+:end%s*%-%->', false)
  end
  if out:find(SIMPLE_CUT_OPEN, 1, true) then
    local guard = 0
    while guard < 256 do
      local blockStart, blockEnd = findSimpleCutSpan(out, 1)
      if not blockStart then break end
      out, positions = removeMappedRange(out, positions, blockStart, blockEnd or #out)
      guard = guard + 1
    end
  end`,
  'filterDisplayContextMapped',
);

// 5. Update extractSimpleCutsForOutput to handle HTML-comment-wrapped markers and
//    keep the protected cut comment beside [Slot k] in yumi-tr messages so Yumi
//    Translator's syncBaseline stays equal after <lb-xnai> insertion (Ot strips <lb-xnai>).
lua = replaceOnce(
  lua,
`  while true do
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
  end`,
`  local hasYumiTr = s:find('yumi-tr:v1:', 1, true) ~= nil
  while true do
    local blockStart, blockEnd, openStart, closeStart, closeEnd = findSimpleCutSpan(s, pos)
    if not blockStart then
      local tail = s:sub(pos)
      slottedParts[#slottedParts + 1] = tail
      local tailClean = stripContext(stripThinkingTags(tail), tid)
      if tailClean ~= '' then targetParts[#targetParts + 1] = tailClean end
      break
    end
    if not blockEnd then
      local before = s:sub(pos, blockStart - 1)
      slottedParts[#slottedParts + 1] = before
      local beforeClean = stripContext(stripThinkingTags(before), tid)
      if beforeClean ~= '' then targetParts[#targetParts + 1] = beforeClean end
      break
    end
    if insideThinking(blockStart) then
      slottedParts[#slottedParts + 1] = s:sub(pos, blockEnd)
      pos = blockEnd + 1
    else
      local chunk = s:sub(pos, blockStart - 1)
      local inner = trim(s:sub(openStart + #SIMPLE_CUT_OPEN, closeStart - 1))
      local cutIndex = #cuts
      local deltaClean = stripContext(stripThinkingTags(chunk), tid)
      if deltaClean ~= '' then
        accParts[#accParts + 1] = deltaClean
        targetParts[#targetParts + 1] = deltaClean
      end
      slottedParts[#slottedParts + 1] = chunk
      if hasYumiTr then
        -- Preserve the original cut marker comment next to [Slot k] so Yumi Translator's
        -- syncBaseline (which strips <lb-xnai>) remains byte-identical and never triggers
        -- bogus autoModelSync calls. editDisplay & editRequest strip this comment.
        slottedParts[#slottedParts + 1] = s:sub(blockStart, blockEnd) .. '\\n[Slot ' .. tostring(cutIndex) .. ']'
      else
        slottedParts[#slottedParts + 1] = '\\n[Slot ' .. tostring(cutIndex) .. ']\\n'
      end
      targetParts[#targetParts + 1] = '[Slot ' .. tostring(cutIndex) .. ']'
      slots[#slots + 1] = cutIndex
      cuts[#cuts + 1] = {
        cut_index = cutIndex,
        raw = inner,
        delta_text = deltaClean,
        accumulated_text = t_concat(accParts, '\\n\\n'),
      }
      pos = blockEnd + 1
    end
  end`,
  'extractSimpleCutsForOutput',
);

// 6. Update renderSimpleGuideTemplate and editRequest for Yumi Translator compatibility:
//    - Wrap cut markers in HTML comments (<!-- «soya_cut» ... «/soya_cut» -->) when compat is active
//      so Yumi Translator's default htmlComment protection keeps them verbatim across translation.
//    - Inject the guide as a separate trailing system message (without yumi-tr markers) whenever
//      Yumi compat is active or the target message contains a yumi-tr marker, preventing Yumi's
//      beforeRequest (preserveUserExternalData=false) from stripping the guide.
lua = replaceOnce(
  lua,
`local function renderSimpleGuideTemplate(template, roster)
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
end)`,
`local function applyYumiCompatToGuide(guideText)
  local out = tostring(guideText or ''):gsub('\\r\\n', '\\n')
  out = out:gsub('«soya_cut»\\n', '<!-- «soya_cut»\\n', 1)
  out = out:gsub('\\n«/soya_cut»', '\\n«/soya_cut» -->', 1)
  out = out
    .. '\\n- YUMI TRANSLATOR PROTECTION (MANDATORY): ALWAYS wrap EVERY cut marker block in an HTML comment (<!-- «soya_cut» on the opening line and «/soya_cut» --> on the closing line) so downstream translators preserve it verbatim without translating «chars=...», «new_npcs=...», or «moment=...». NEVER write --> inside the fields.'
  return out
end

local function renderSimpleGuideTemplate(template, roster, yumiCompat)
  local modeSlot = tostring((roster and roster.mode_slot) or '')
  local rosterSlot = tostring((roster and roster.roster_text) or '(no registered characters)')
  local filled = tostring(template or '')
  filled = filled:gsub('{soya_simple_mode_slot}', function() return modeSlot end)
  filled = filled:gsub('{soya_simple_roster_slot}', function() return rosterSlot end)
  filled = trim(filled)
  if yumiCompat and filled ~= '' then
    filled = applyYumiCompatToGuide(filled)
  end
  return filled
end

listenEdit('editRequest', function(tid, data)
  if type(data) ~= 'table' then return data end
  local okMode, mode = pcall(resolveIllustrationMode, tid)
  local roster = readSimpleRoster(tid)
  local active = okMode and mode == 'auto' and type(roster) == 'table' and roster.enabled == true
  local yumiCompat = isYumiTranslatorCompatEnabled(tid, roster)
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
    local rendered = renderSimpleGuideTemplate(extractedTemplate or SIMPLE_GUIDE_FALLBACK, roster, yumiCompat)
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
        local hasYumiMarker = msg.content:find('yumi-tr:', 1, true) ~= nil
        if yumiCompat or hasYumiMarker then
          -- Insert as a separate trailing system message (no yumi-tr marker) so Yumi Translator's
          -- beforeRequest replacer (preserveUserExternalData=false) never strips the guide.
          table.insert(data, targetIdx + 1, { role = 'system', content = rendered })
        else
          msg.content = (trim(msg.content) ~= '' and (msg.content .. '\\n\\n') or '') .. rendered
        end
      else
        table.insert(data, 1, { role = yumiCompat and 'system' or 'user', content = rendered })
      end
    end
  end
  return data
end)`,
  'editRequest',
);

// Verify Lua syntax strictly before writing.
luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
