'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v80_soya_cut_resilience.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v79.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v80.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}

extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');

const data = JSON.parse(
  fs.readFileSync(modulePath, 'utf8')
    .replaceAll('lb-xnai-module-v79', 'lb-xnai-module-v80')
    .replaceAll('soya-v79', 'soya-v80')
    .replaceAll('삽화 v79', '삽화 v80'),
);
const card = JSON.parse(
  fs.readFileSync(cardPath, 'utf8')
    .replaceAll('lb-xnai-module-v79', 'lb-xnai-module-v80')
    .replaceAll('soya-v79', 'soya-v80')
    .replaceAll('삽화 v79', '삽화 v80'),
);

function replaceOnce(text, before, after, label) {
  if (text.split(before).length !== 2) {
    throw new Error(`Unexpected ${label} source around: ` + before.slice(0, 140));
  }
  return text.replace(before, () => after);
}

// 1. Strengthen SOYA Simple Cut Guide rule in lorebook so LLMs avoid writing literal
//    «soya_cut» tokens inside <Thoughts>/<think> outlines as well.
const OLD_GUIDE_RULE = '- Never place «soya_cut» inside <Thoughts>, <think>, code fences, or character dialogue quotes, and never mention these markers in story prose.';
const NEW_GUIDE_RULE = '- Never write or mention «soya_cut» or «/soya_cut» anywhere inside <Thoughts>, <think>, code fences, or dialogue quotes (refer to them only as "cut markers" during planning), and never mention these markers in story prose.';

const guideEntry = (data.module.lorebook || []).find((entry) => String(entry?.id || '') === 'lb-xnai-module-v80');
if (!guideEntry || typeof guideEntry.content !== 'string') {
  throw new Error('Missing SOYA Simple Cut Guide lorebook entry');
}
guideEntry.content = replaceOnce(guideEntry.content, OLD_GUIDE_RULE, NEW_GUIDE_RULE, 'lorebook guide rule');

// 2. Harden SOYA 컷 보정 1~5 output regexes:
//    - Support << >>, 《 》, 〈 〉, ⟨ ⟩, ⟪ ⟫, &laquo;/&raquo;, &lt;&lt;/&gt;&gt; without leaving stray brackets.
//    - Stop field lookbehind at «soya_cut», -->, and closing thinking tags so a stray opener inside
//      <Thoughts> can never rewrite prose lines starting with chars:/moment:/new_npcs:.
//    - Preserve square brackets like [C] inside field values when not bracketed by [...].
const OPEN_BRACKET = '(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪\\[«]|&lt;)';
const OPEN_NO_SQ = '(?:<<|&lt;&lt;|&laquo;|[<＜‹《〈⟨⟪«]|&lt;)';
const CLOSE_NO_SQ = '(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫»]|&gt;)';
const CLOSE_ANY = '(?:>>|&gt;&gt;|&raquo;|[>＞›》〉⟩⟫\\]»]|&gt;)';
const NEXT_TOKEN = '(?:\\r?\\n|-->|$|' + OPEN_BRACKET + '[ \\t]*(?:chars|new_npcs|moment|\\/[ \\t]*soya))';
const FIELD_LOOKBEHIND = '(?<=«soya_cut»(?:(?!«\\/soya_cut»|«soya_cut»|-->|<\\/(?:Thoughts|thought|think|thinking|reasoning|scratchpad)\\b)[\\s\\S]){0,1500})';

function buildFieldRegexIn(field) {
  const sqBranch = '\\[[ \\t]*' + field + '[ \\t]*[=:：]' + FIELD_LOOKBEHIND
    + '[ \\t]*((?:(?!' + CLOSE_ANY + '[ \\t]*' + NEXT_TOKEN + '|-->)[^\\r\\n])*?)[ \\t]*' + CLOSE_ANY + '?(?=[ \\t]*' + NEXT_TOKEN + ')';
  const otherBranch = '(?:' + OPEN_NO_SQ + '|(?<=(?:^|\\n)[ \\t]*))[ \\t]*' + field + '[ \\t]*[=:：]' + FIELD_LOOKBEHIND
    + '[ \\t]*((?:(?!' + CLOSE_NO_SQ + '[ \\t]*' + NEXT_TOKEN + '|-->)[^\\r\\n])*?)[ \\t]*' + CLOSE_NO_SQ + '?(?=[ \\t]*' + NEXT_TOKEN + ')';
  return sqBranch + '|' + otherBranch;
}

const regexUpdates = new Map([
  [
    'SOYA 컷 보정 1.',
    {
      in: OPEN_BRACKET + '[ \\t]*soya[ \\t_-]?cut[ \\t]*' + CLOSE_ANY,
      out: '«soya_cut»',
    },
  ],
  [
    'SOYA 컷 보정 2.',
    {
      in: OPEN_BRACKET + '[ \\t]*(?:\\/[ \\t]*soya[ \\t_-]?cut|soya[ \\t_-]?cut[ \\t]*\\/)[ \\t]*' + CLOSE_ANY,
      out: '«/soya_cut»',
    },
  ],
  [
    'SOYA 컷 보정 3.',
    {
      in: buildFieldRegexIn('chars'),
      out: '«chars=$1$2»',
    },
  ],
  [
    'SOYA 컷 보정 4.',
    {
      in: buildFieldRegexIn('new_npcs'),
      out: '«new_npcs=$1$2»',
    },
  ],
  [
    'SOYA 컷 보정 5.',
    {
      in: buildFieldRegexIn('moment'),
      out: '«moment=$1$2»',
    },
  ],
]);

let updatedRegexCount = 0;
for (const entry of data.module.regex || []) {
  const comment = String(entry?.comment || '');
  for (const [prefix, patch] of regexUpdates.entries()) {
    if (comment.startsWith(prefix)) {
      // Validate JS RegExp syntax strictly before saving.
      new RegExp(patch.in, 'gi');
      entry.in = patch.in;
      entry.out = patch.out;
      updatedRegexCount += 1;
      break;
    }
  }
}
if (updatedRegexCount !== regexUpdates.size) {
  throw new Error(`Expected ${regexUpdates.size} SOYA 컷 보정 regex updates, got ${updatedRegexCount}`);
}

// 3. Harden Lua cut-marker scanning across editDisplay, stripContext, editRequest,
//    filterDisplayContextMapped, and onOutput (extractSimpleCutsForOutput).
let lua = data.module.trigger[0].effect[0].code;

lua = replaceOnce(
  lua,
`-- Locate the next «soya_cut» block starting at pos, optionally wrapped in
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
`local SIMPLE_CUT_MAX_INNER_BYTES = 4000
local SIMPLE_CUT_MAX_TRAILING_BYTES = 1500
local THINKING_TAG_SET = {
  thoughts = true,
  thought = true,
  think = true,
  thinking = true,
  reasoning = true,
  scratchpad = true,
}

local function findThinkingRanges(s)
  local ranges = {}
  if type(s) ~= 'string' or not s:find('<', 1, true) then return ranges end
  local pos = 1
  local len = #s
  while pos <= len do
    local lt = s:find('<', pos, true)
    if not lt then break end
    local tag, nextCh = s:match('^<([%a][%w_%-]*)([%s/>])', lt)
    if tag and THINKING_TAG_SET[tag:lower()] then
      local gt = (nextCh == '>') and (lt + 1 + #tag) or s:find('>', lt + 1 + #tag, true)
      if not gt then
        pos = lt + 1
      elseif s:sub(gt - 1, gt - 1) == '/' then
        pos = gt + 1
      else
        local lowerTag = tag:lower()
        local searchPos = gt + 1
        local closeEnd = nil
        while searchPos <= len do
          local clt = s:find('</', searchPos, true)
          if not clt then break end
          local ctag, afterGt = s:match('^</([%a][%w_%-]*)%s*>()', clt)
          if ctag and ctag:lower() == lowerTag then
            closeEnd = afterGt - 1
            break
          end
          searchPos = clt + 2
        end
        if closeEnd then
          ranges[#ranges + 1] = { lt, closeEnd }
          pos = closeEnd + 1
        else
          -- Unclosed thinking tag: advance past opener without swallowing later real cuts.
          pos = gt + 1
        end
      end
    else
      pos = lt + 1
    end
  end
  return ranges
end

local function findEnclosingThinkingRange(ranges, idx)
  if not ranges then return nil end
  for i = 1, #ranges do
    local r = ranges[i]
    if idx >= r[1] and idx <= r[2] then return r end
    if r[1] > idx then break end
  end
  return nil
end

local function crossesThinkingRange(ranges, startIdx, endIdx)
  if not ranges then return false end
  for i = 1, #ranges do
    local r = ranges[i]
    if r[1] > endIdx then break end
    if r[2] >= startIdx and r[1] <= endIdx then return true end
  end
  return false
end

local function stripThinkingTags(text)
  local s = tostring(text or '')
  if not s:find('<', 1, true) then return s end
  local ranges = findThinkingRanges(s)
  if #ranges == 0 then return s end
  local parts = {}
  local pos = 1
  for i = 1, #ranges do
    local r = ranges[i]
    if r[1] > pos then
      parts[#parts + 1] = s:sub(pos, r[1] - 1)
    end
    pos = r[2] + 1
  end
  if pos <= #s then
    parts[#parts + 1] = s:sub(pos)
  end
  return t_concat(parts, '')
end

local function isInlineBacktickMention(s, openStart, openEnd)
  if openStart > 1 and s:sub(openStart - 1, openStart - 1) == '\`'
    and openEnd < #s and s:sub(openEnd + 1, openEnd + 1) == '\`' then
    return true
  end
  return false
end

local function hasSimpleCutField(inner)
  local lower = tostring(inner or ''):lower()
  if lower:find('chars%s*[=:]') or lower:find('chars%s*：') then return true end
  if lower:find('moment%s*[=:]') or lower:find('moment%s*：') then return true end
  if lower:find('new_npcs%s*[=:]') or lower:find('new_npcs%s*：') then return true end
  return false
end

local function isValidClosedCutInner(inner)
  if type(inner) ~= 'string' then return false end
  if #inner > SIMPLE_CUT_MAX_INNER_BYTES then return false end
  if hasSimpleCutField(inner) then return true end
  local t = trim(inner)
  if t == '' then return false end
  if #t <= 600 and not t:find('\\n\\n', 1, true) then
    return true
  end
  return false
end

local CUT_OPEN_PREFIXES = { '«', '<<', '<', '[', '＜', '‹', '《', '〈', '⟨', '⟪' }
local CUT_CLOSE_SUFFIXES = { '»', '>>', '>', ']', '＞', '›', '》', '〉', '⟩', '⟫' }

local function startsWithAnyPrefix(str, prefixes)
  for i = 1, #prefixes do
    local p = prefixes[i]
    if str:sub(1, #p) == p then return true end
  end
  return false
end

local function stripTrailingBrokenCutClose(inner)
  local s = trim(inner)
  if s == '' then return '' end
  local work = s
  for i = 1, #CUT_CLOSE_SUFFIXES do
    local suf = CUT_CLOSE_SUFFIXES[i]
    if work:sub(-#suf) == suf then
      work = trim(work:sub(1, #work - #suf))
      break
    end
  end
  local beforeTag = work:match('^(.-)[Ss][Oo][Yy][Aa][%s_%-]?[Cc][Uu][Tt]$')
  if not beforeTag then return s end
  work = trim(beforeTag)
  if work:sub(-1) == '/' then
    work = trim(work:sub(1, #work - 1))
  end
  for i = 1, #CUT_OPEN_PREFIXES do
    local pre = CUT_OPEN_PREFIXES[i]
    if work:sub(-#pre) == pre then
      work = trim(work:sub(1, #work - #pre))
      break
    end
  end
  return work
end

local function isLikelyIncompleteTrailingCut(s, openStart, openEnd, hasCommentWrap)
  local tail = s:sub(openEnd + 1)
  if #tail > SIMPLE_CUT_MAX_TRAILING_BYTES then return false end
  local firstByte = tail:sub(1, 1)
  if firstByte == '\`' or firstByte == '"' or firstByte == "'" then return false end
  local trimmedTail = tail:match('^%s*(.*)$') or ''
  if trimmedTail == '' then
    if hasCommentWrap then return true end
    local lineBefore = s:sub(math.max(1, openStart - 80), openStart - 1):match('([^\\n]*)$') or ''
    if trim(lineBefore) == '' then return true end
    return false
  end
  if trimmedTail:find('\\n\\n', 1, true) then return false end
  local lowerHead = trimmedTail:sub(1, 24):lower()
  if startsWithAnyPrefix(trimmedTail, CUT_OPEN_PREFIXES) then return true end
  if lowerHead:match('^chars%s*[=:]') or lowerHead:match('^chars%s*：')
    or lowerHead:match('^moment%s*[=:]') or lowerHead:match('^moment%s*：')
    or lowerHead:match('^new_npcs%s*[=:]') or lowerHead:match('^new_npcs%s*：') then
    return true
  end
  if tail:sub(1, 1) == '\\n' or tail:sub(1, 2) == '\\r\\n' then
    local token = lowerHead:match('^([a-z_]+)$')
    if token and (('chars'):sub(1, #token) == token
      or ('moment'):sub(1, #token) == token
      or ('new_npcs'):sub(1, #token) == token) then
      return true
    end
  end
  return false
end

local function isCanonicalCutFieldLine(line)
  local tLine = trim(line)
  if tLine:sub(1, #'«') ~= '«' or tLine:sub(-#'»') ~= '»' then return false end
  local body = tLine:sub(#'«' + 1, #tLine - #'»')
  if body:find('»', 1, true) then return false end
  local lowerBody = body:lower()
  if lowerBody:match('^%s*chars%s*[=:]') or lowerBody:match('^%s*chars%s*：') then return true end
  if lowerBody:match('^%s*new_npcs%s*[=:]') or lowerBody:match('^%s*new_npcs%s*：') then return true end
  if lowerBody:match('^%s*moment%s*[=:]') or lowerBody:match('^%s*moment%s*：') then return true end
  return false
end

local function tryRecoverUnclosedBareCut(s, openEnd, limitEnd)
  local scan = openEnd + 1
  local lastFieldEnd = nil
  local sawField = false
  local stopAt = limitEnd or #s
  while scan <= stopAt do
    local lineStart = scan
    local _, nlEnd = s:find('^[ \\t]*\\r?\\n[ \\t]*', scan)
    if nlEnd then
      lineStart = nlEnd + 1
    elseif scan == openEnd + 1 then
      local _, spEnd = s:find('^[ \\t]+', scan)
      if spEnd then lineStart = spEnd + 1 end
    else
      break
    end
    if lineStart > stopAt then break end
    local lineEnd = s:find('\\r?\\n', lineStart)
    local lineStop = lineEnd and math.min(lineEnd - 1, stopAt) or stopAt
    local line = s:sub(lineStart, lineStop)
    if isCanonicalCutFieldLine(line) then
      sawField = true
      lastFieldEnd = lineStop
      scan = lineStop + 1
    else
      break
    end
  end
  if not sawField or not lastFieldEnd then return nil end
  local after = s:sub(lastFieldEnd + 1, stopAt)
  local hasBlankLineFollow = after:match('^[ \\t]*\\r?\\n[ \\t]*\\r?\\n%s*%S') ~= nil
  local hasNextCutFollow = limitEnd ~= nil
    and (after:match('^[ \\t\\r\\n]*<!%-%-[ \\t\\r\\n]*$') ~= nil or trim(after) == '')
  if hasBlankLineFollow or hasNextCutFollow then
    return lastFieldEnd
  end
  return nil
end

-- Locate the next valid «soya_cut» block at or after pos, skipping thinking blocks,
-- inline backtick mentions, and unclosed stray openers so they never swallow prose
-- or cross into a subsequent cut block.
-- Returns: blockStart, blockEnd, openStart, innerText, hasCommentWrap
local function findSimpleCutSpan(s, pos, thinkingRanges)
  local ranges = thinkingRanges or findThinkingRanges(s)
  local searchPos = pos or 1
  local prefixFloor = searchPos
  local len = #s
  while searchPos <= len do
    local openStart, openEnd = s:find(SIMPLE_CUT_OPEN, searchPos, true)
    if not openStart then return nil end

    local enclosing = findEnclosingThinkingRange(ranges, openStart)
    if enclosing then
      searchPos = enclosing[2] + 1
      prefixFloor = searchPos
    elseif isInlineBacktickMention(s, openStart, openEnd) then
      searchPos = openEnd + 1
      prefixFloor = searchPos
    else
      local blockStart = openStart
      local hasCommentWrap = false
      local prefixStart = math.max(prefixFloor, openStart - 128)
      local prefix = s:sub(prefixStart, openStart - 1)
      local commentOpenRel = prefix:match('()<!%-%-[%s]*$')
      if commentOpenRel then
        blockStart = prefixStart + commentOpenRel - 1
        hasCommentWrap = true
      end

      local afterOpen = openEnd + 1
      local closeStart, closeEnd = s:find(SIMPLE_CUT_CLOSE, afterOpen, true)
      local nextOpen = s:find(SIMPLE_CUT_OPEN, afterOpen, true)
      local commentCloseStart, commentCloseEnd = nil, nil
      if hasCommentWrap then
        commentCloseStart, commentCloseEnd = s:find('-->', afterOpen, true)
      end

      if hasCommentWrap and commentCloseStart
        and (not closeStart or commentCloseStart < closeStart)
        and (not nextOpen or commentCloseStart < nextOpen) then
        if not crossesThinkingRange(ranges, openStart, commentCloseEnd) then
          local rawInner = s:sub(afterOpen, commentCloseStart - 1)
          local cleanedInner = stripTrailingBrokenCutClose(rawInner)
          if hasSimpleCutField(cleanedInner) and #cleanedInner <= SIMPLE_CUT_MAX_INNER_BYTES then
            return blockStart, commentCloseEnd, openStart, cleanedInner, true
          end
        end
        searchPos = commentCloseEnd + 1
        prefixFloor = searchPos
      elseif nextOpen and (not closeStart or nextOpen < closeStart) then
        local recoveredEnd = (not hasCommentWrap) and tryRecoverUnclosedBareCut(s, openEnd, nextOpen - 1) or nil
        if recoveredEnd and not crossesThinkingRange(ranges, openStart, recoveredEnd) then
          return blockStart, recoveredEnd, openStart, trim(s:sub(afterOpen, recoveredEnd)), false
        end
        searchPos = openEnd + 1
        prefixFloor = searchPos
      elseif closeStart then
        local inner = s:sub(afterOpen, closeStart - 1)
        if not crossesThinkingRange(ranges, openStart, closeEnd) and isValidClosedCutInner(inner) then
          local blockEnd = closeEnd
          if hasCommentWrap then
            local _, trailEnd = s:find('^[%s]*%-%->', closeEnd + 1)
            if not trailEnd then
              local _, wsEnd = s:find('^[%s]*', closeEnd + 1)
              local dupPos = (wsEnd or closeEnd) + 1
              if s:sub(dupPos, dupPos + #SIMPLE_CUT_CLOSE - 1) == SIMPLE_CUT_CLOSE then
                local _, dupTrailEnd = s:find('^[%s]*%-%->', dupPos + #SIMPLE_CUT_CLOSE)
                if dupTrailEnd then trailEnd = dupTrailEnd end
              end
            end
            if trailEnd then
              blockEnd = trailEnd
            end
          end
          return blockStart, blockEnd, openStart, trim(inner), hasCommentWrap
        else
          searchPos = openEnd + 1
          prefixFloor = searchPos
        end
      else
        local recoveredEnd = (not hasCommentWrap) and tryRecoverUnclosedBareCut(s, openEnd, nil) or nil
        if recoveredEnd and not crossesThinkingRange(ranges, openStart, recoveredEnd) then
          return blockStart, recoveredEnd, openStart, trim(s:sub(afterOpen, recoveredEnd)), false
        end
        if isLikelyIncompleteTrailingCut(s, openStart, openEnd, hasCommentWrap) then
          return blockStart, nil, openStart, nil, hasCommentWrap
        end
        searchPos = openEnd + 1
        prefixFloor = searchPos
      end
    end
  end
  return nil
end

local function stripSimpleCutMarkers(text)
  local s = tostring(text or '')
  if not s:find(SIMPLE_CUT_OPEN, 1, true) then return s end
  local ranges = findThinkingRanges(s)
  local parts = {}
  local pos = 1
  while true do
    local blockStart, blockEnd = findSimpleCutSpan(s, pos, ranges)
    if not blockStart then
      parts[#parts + 1] = s:sub(pos)
      break
    end
    parts[#parts + 1] = s:sub(pos, blockStart - 1)
    if not blockEnd then
      -- Genuine incomplete trailing marker during live streaming: hide from display/context.
      break
    end
    pos = blockEnd + 1
  end
  return t_concat(parts, ''):gsub('\\n\\n\\n+', '\\n\\n')
end`,
  'findSimpleCutSpan and stripSimpleCutMarkers',
);

// 4. Remove duplicate stripThinkingTags and update extractSimpleCutsForOutput to use
//    thinking-aware, stray-open-safe findSimpleCutSpan directly.
lua = replaceOnce(
  lua,
`local function stripThinkingTags(text)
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
  local hasYumiTr = s:find('yumi-tr:v1:', 1, true) ~= nil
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
  end
  if #cuts == 0 then return nil, nil, nil, nil end
  return cuts, slots, t_concat(slottedParts, ''), t_concat(targetParts, '\\n\\n')
end`,
`local function extractSimpleCutsForOutput(tid, rawText)
  local s = tostring(rawText or '')
  if not s:find(SIMPLE_CUT_OPEN, 1, true) then
    return nil, nil, nil, nil
  end
  local cuts = {}
  local slots = {}
  local slottedParts = {}
  local targetParts = {}
  local accParts = {}
  local pos = 1
  local thinkingRanges = findThinkingRanges(s)
  local hasYumiTr = s:find('yumi-tr:v1:', 1, true) ~= nil
  while true do
    local blockStart, blockEnd, _, inner = findSimpleCutSpan(s, pos, thinkingRanges)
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
    local chunk = s:sub(pos, blockStart - 1)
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
      raw = inner or '',
      delta_text = deltaClean,
      accumulated_text = t_concat(accParts, '\\n\\n'),
    }
    pos = blockEnd + 1
  end
  if #cuts == 0 then return nil, nil, nil, nil end
  return cuts, slots, t_concat(slottedParts, ''), t_concat(targetParts, '\\n\\n')
end`,
  'extractSimpleCutsForOutput',
);

// 5. Keep SIMPLE_GUIDE_FALLBACK aligned with the updated lorebook guide rule.
lua = replaceOnce(
  lua,
  JSON.stringify(OLD_GUIDE_RULE).slice(1, -1),
  JSON.stringify(NEW_GUIDE_RULE).slice(1, -1),
  'SIMPLE_GUIDE_FALLBACK guide rule',
);

// Verify Lua syntax strictly before writing.
luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
