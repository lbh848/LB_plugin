-- Editing stays in the module. Only a completed draft is written to the chat.
local DRAW_EDITOR_KEY = 'lb-xnai-draw-editor'
local DRAW_EDITOR_INDEX_KEY = 'lb-xnai-draw-editor-index'
local regenerateBatch

local function drawPointContext(tid, source)
  local saved, prepared = {}, tostring(source or '')
  for _, tagName in ipairs({ 'lb-xnai', 'lb-xnai-progress' }) do
    local nodes = queryNodes(tagName, prepared)
    for index = #nodes, 1, -1 do
      local node = nodes[index]
      saved[#saved + 1] = prepared:sub(node.rangeStart, node.rangeEnd)
      prepared = prepared:sub(1, node.rangeStart - 1)
        .. '\0DRAWI_' .. tostring(#saved) .. '\0' .. prepared:sub(node.rangeEnd + 1)
    end
  end
  local masked, restoreMetadata = stripDisplayMetadata(prepared, tid)
  local filtered, positions = filterDisplayContextMapped(masked, tid)
  -- OUTPUT-only mode preserves its wrapper for generation. The editor shows
  -- its body, while the source map keeps those wrapper bytes in the stored chat.
  for _, pattern in ipairs({ '<[Oo][Uu][Tt][Pp][Uu][Tt]%f[%s>/][^>]*>', '</[Oo][Uu][Tt][Pp][Uu][Tt]%s*>' }) do
    while true do
      local first, last = filtered:find(pattern)
      if not first then break end
      filtered, positions = removeMappedRange(filtered, positions, first, last)
    end
  end
  filtered, positions = trimMapped(filtered, positions)
  local function restore(value)
    return (restoreMetadata(value):gsub('\0DRAWI_(%d+)\0', function(index)
      return saved[tonumber(index)] or ''
    end))
  end
  return filtered, positions, masked, restore
end

local function drawPointInsertionOffsets(filtered)
  -- Use the existing sentence/paragraph boundaries on marker-free text, then
  -- map each insertion back to the filtered draft. One gap holds one marker.
  local plain, positions = filtered, {}
  for index = 1, #plain do positions[index] = index end
  while true do
    local first, last = plain:find(DRAW_POINT, 1, true)
    if not first then break end
    plain, positions = removeMappedRange(plain, positions, first, last)
  end
  local boundaries = mergeBoundaries(sentenceBoundaries(plain, true), paragraphBoundaries(plain))
  local offsets = {}
  for _, boundary in ipairs(boundaries) do
    if boundary.first > 1 and boundary.last < #plain then
      local offset, following = positions[boundary.first - 1], positions[boundary.last + 1]
      if not filtered:sub(offset + 1, following - 1):find(DRAW_POINT, 1, true) then
        offsets[#offsets + 1] = offset
      end
    end
  end
  return offsets
end

local function drawPointText(text)
  -- Lua display hooks run before character regex/CBS processing. Encoding the
  -- complete text keeps response headers and UI tokens literal until HTML parsing.
  local encoded = {}
  for _, codepoint in utf8.codes(tostring(text or '')) do
    encoded[#encoded + 1] = '&#' .. tostring(codepoint) .. ';'
  end
  return t_concat(encoded)
end

local DRAW_EDITOR_STYLE = [[<style>
/* Share the companion's existing floating-window layer; backdrop clicks do nothing. */
.lb-xnai-draw-overlay{position:fixed;inset:0;z-index:1261;background:rgb(0 0 0/.65);display:grid;place-items:center;padding:1rem;box-sizing:border-box;color:#e8ebf2;font:14px/1.8 system-ui,sans-serif}
.lb-xnai-draw-dialog{width:min(800px,100%);max-height:calc(100svh - 2rem);display:flex;flex-direction:column;overflow:hidden;background:#171923;border:1px solid #4c5368;border-radius:14px;box-shadow:0 16px 60px #0008}
.lb-xnai-draw-head,.lb-xnai-draw-footer{padding:1rem;display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;flex-shrink:0}
.lb-xnai-draw-head{border-bottom:1px solid #4c5368}.lb-xnai-draw-head strong{flex:1;font-size:1.1em}.lb-xnai-draw-help{margin:0;padding:.5rem 1rem;color:#bac4d8}
.lb-xnai-draw-body{overflow:auto;min-height:0;padding:1rem;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left}
.lb-xnai-draw-footer{border-top:1px solid #4c5368;justify-content:flex-end}
.lb-xnai-draw-dialog button{font:inherit;cursor:pointer;color:inherit;border:1px solid #65718d;background:#262d3c;border-radius:6px;padding:.35rem .7rem}
.lb-xnai-draw-body .lb-xnai-draw-gap{display:inline-block;border-style:dashed;color:#b8d1ff;background:#202c40;margin:0 .3rem;font-size:.85em}
.lb-xnai-draw-body .lb-xnai-draw-gap:hover{background:#374b6b}
.lb-xnai-draw-body .lb-xnai-draw-marker{color:#b8f3d6;background:#183c31;border-color:#6ac49c;margin:0 .3rem;font-size:.85em}
.lb-xnai-draw-dialog .lb-xnai-draw-submit{background:#365c99;border-color:#8ab4ff}.lb-xnai-draw-dialog button:focus-visible{outline:2px solid #b8d1ff;outline-offset:2px}
</style>]]

local function renderDrawPointEditor(tid, chatIndex)
  -- Other visible messages must not decode the full draft on every display pass.
  if tonumber(getChatVar(tid, DRAW_EDITOR_INDEX_KEY)) ~= chatIndex then return '' end
  local editor = getState(tid, DRAW_EDITOR_KEY) or {}
  if editor.chatIndex ~= chatIndex then return '' end
  local filtered = drawPointContext(tid, editor.draft)
  local parts, cursor, count = {}, 1, 0
  local offsets, nextOffset = drawPointInsertionOffsets(filtered), 1
  local actionBase = '/' .. tostring(chatIndex) .. '/' .. tostring(editor.revision) .. '/'
  while cursor <= #filtered do
    if filtered:sub(cursor, cursor + #DRAW_POINT - 1) == DRAW_POINT then
      parts[#parts + 1] = tostring(h.button['lb-xnai-draw-marker'] {
        type = 'button', ['risu-btn'] = 'lb-xnai-draw-remove' .. actionBase .. tostring(cursor),
        title = '이 DRAW POINT 제거', rawHTML(drawPointText(DRAW_POINT .. ' ×')),
      })
      count = count + 1
      cursor = cursor + #DRAW_POINT
    else
      local last = #filtered
      local nextMarker = filtered:find(DRAW_POINT, cursor, true)
      if nextMarker and nextMarker <= last then last = nextMarker - 1 end
      local offset = offsets[nextOffset]
      if offset and offset <= last then last = offset end
      parts[#parts + 1] = drawPointText(filtered:sub(cursor, last))
      if offset == last then
        parts[#parts + 1] = tostring(h.button['lb-xnai-draw-gap'] {
          type = 'button', ['risu-btn'] = 'lb-xnai-draw-place' .. actionBase .. tostring(offset),
          title = '이 문장 사이에 DRAW POINT 추가', '＋ DRAW POINT',
        })
        nextOffset = nextOffset + 1
      end
      cursor = last + 1
    end
  end
  if #parts == 0 then parts[1] = '제거 패턴 적용 후 표시할 본문이 없습니다.' end
  local controls = '/' .. tostring(chatIndex) .. '/' .. tostring(editor.revision)
  return protectDisplayHTML(DRAW_EDITOR_STYLE .. tostring(h.div['lb-xnai-draw-overlay'] {
    h.div['lb-xnai-draw-dialog'] {
      role = 'dialog', ['aria-modal'] = 'true', ['aria-label'] = '지정 삽화 포함해서 그리기',
      h.div['lb-xnai-draw-head'] {
        h.strong { '지정 삽화 포함해서 그리기' },
        h.button { type = 'button', ['risu-btn'] = 'lb-xnai-draw-close' .. controls, '닫기' },
      },
      h.p['lb-xnai-draw-help'] { '현재 답장 · 제거 패턴 적용됨. 문장 사이의 ＋ DRAW POINT를 누르면 마커를 추가하고, 마커를 다시 누르면 제거합니다. 여러 위치를 지정할 수 있습니다.' },
      h.div['lb-xnai-draw-body'] { rawHTML(t_concat(parts)) },
      h.div['lb-xnai-draw-footer'] {
        h.span { 'DRAW POINT ' .. tostring(count) .. '개 · 자동 후보와 함께 선택' },
        h.button { type = 'button', ['risu-btn'] = 'lb-xnai-draw-clear' .. controls, '마커 비우기' },
        h.button['lb-xnai-draw-submit'] { type = 'button', ['risu-btn'] = 'lb-xnai-draw-generate' .. controls, '삽화 그리기' },
      },
    },
  }))
end

local function handleDrawPointEditor(tid, code)
  local openIndex = code:match('^lb%-xnai%-draw%-open/(%d+)$')
  if openIndex then
    if running then alertNormal(tid, '삽화 생성이 끝난 뒤 열어주세요.'); return true end
    local chatIndex = tonumber(openIndex)
    local target = getChat(tid, chatIndex)
    if not target or target.role ~= 'char' then return true end
    setState(tid, DRAW_EDITOR_KEY, {
      chatIndex = chatIndex, original = target.data or '', draft = target.data or '', revision = 1,
    })
    setChatVar(tid, DRAW_EDITOR_INDEX_KEY, tostring(chatIndex))
    return true
  end
  local action, rawIndex, rawRevision, rawOffset = code:match('^lb%-xnai%-draw%-(%a+)/(%d+)/(%d+)/?(%d*)$')
  if not action then return false end
  local chatIndex, revision = tonumber(rawIndex), tonumber(rawRevision)
  local editor = getState(tid, DRAW_EDITOR_KEY) or {}
  if editor.chatIndex ~= chatIndex or editor.revision ~= revision then return true end
  if action == 'close' then
    setState(tid, DRAW_EDITOR_KEY, {})
    setChatVar(tid, DRAW_EDITOR_INDEX_KEY, '-1')
  elseif action == 'generate' then
    if running then alertNormal(tid, '진행 중인 삽화 생성이 끝난 뒤 실행해주세요.'); return true end
    local target = getChat(tid, chatIndex)
    if not target or target.role ~= 'char' or target.data ~= editor.original then
      alertError(tid, '답장이 변경되었습니다. 창을 닫고 다시 열어주세요.')
      return true
    end
    if trim(stripContext(editor.draft, tid):gsub('%[DRAW POINT%]', '')) == '' then
      alertError(tid, '제거 패턴 적용 후 그릴 본문이 없습니다.')
      return true
    end
    setChat(tid, chatIndex, editor.draft)
    setState(tid, DRAW_EDITOR_KEY, {})
    setChatVar(tid, DRAW_EDITOR_INDEX_KEY, '-1')
    -- Generation awaits the server before onButtonClick returns, so its normal
    -- refresh is too late to close the editor. Refresh this reply once now.
    reloadChat(tid, chatIndex)
    regenerateBatch(tid, chatIndex)
    return true
  else
    local filtered, positions, masked, restore = drawPointContext(tid, editor.draft)
    local offset = tonumber(rawOffset)
    if action == 'clear' then
      -- Only markers visible after filtering are editable here.
      local cursor, ranges = 1, {}
      while true do
        local first, last = filtered:find(DRAW_POINT, cursor, true)
        if not first then break end
        ranges[#ranges + 1] = { positions[first], positions[last] }
        cursor = last + 1
      end
      for index = #ranges, 1, -1 do
        masked = masked:sub(1, ranges[index][1] - 1) .. masked:sub(ranges[index][2] + 1)
      end
    elseif action == 'remove' and offset
      and filtered:sub(offset, offset + #DRAW_POINT - 1) == DRAW_POINT then
      local first, last = positions[offset], positions[offset + #DRAW_POINT - 1]
      masked = masked:sub(1, first - 1) .. masked:sub(last + 1)
    elseif action == 'place' and offset and positions[offset] then
      local allowed = false
      for _, candidate in ipairs(drawPointInsertionOffsets(filtered)) do
        if candidate == offset then allowed = true; break end
      end
      if not allowed then return true end
      local at = positions[offset]
      masked = masked:sub(1, at) .. DRAW_POINT .. masked:sub(at + 1)
    else return true end
    editor.draft = restore(masked)
    editor.revision = editor.revision + 1
    setState(tid, DRAW_EDITOR_KEY, editor)
  end
  -- Risu refreshes the clicked message after onButtonClick returns. An explicit
  -- reload here duplicates every active module's display hook for this reply.
  return true
end
