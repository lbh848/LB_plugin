'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

// Build from the previous release through the existing Toolkit. The caller owns
// the extraction folder so application installations never depend on scratch data.
const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v72_lightboard.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드  삽화 4.1.0-soya-v71.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v72.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new; existing files are never overwritten.');
}
extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');
const data = JSON.parse(fs.readFileSync(modulePath, 'utf8').replaceAll('soya-v71', 'soya-v72'));
const card = JSON.parse(fs.readFileSync(cardPath, 'utf8').replaceAll('soya-v71', 'soya-v72'));
let lua = data.module.trigger[0].effect[0].code;
function replaceOnce(before, after) {
  if (lua.split(before).length !== 2) throw new Error('Unexpected source around: ' + before.slice(0, 100));
  lua = lua.replace(before, () => after);
}

replaceOnce('-- Keep LBDATA and XML in the stored chat, but mask them while paragraph slots are calculated.',
`-- LightBoard 5.0.1 supports both platform blocks and marker-only LBDATA.
-- Use the same boundaries for context, slot masking and response selection.
local function mapLBDATA(text, replacement)
  local out = tostring(text or '')
  out = out:gsub('%-%-%-%s*%[LBDATA START%].-%[LBDATA END%]%s*%-%-%-', replacement)
  out = out:gsub('%[LBDATA START%].-%[LBDATA END%]', replacement)
  return out
end

-- Keep LBDATA and XML in the stored chat, but mask them while paragraph slots are calculated.`);
replaceOnce(`  local masked = tostring(text or ''):gsub(
    '(%-%-%-%s*%[LBDATA START%].-%[LBDATA END%]%s*%-%-%-)',`,
  '  local masked = mapLBDATA(text,');
replaceOnce(`local function stripContext(text, tid)
  local out = tostring(text or '')
  out = out:gsub('%-%-%-%s*%[LBDATA START%].-%[LBDATA END%]%s*%-%-%-', '')`,
`local function stripContext(text, tid)
  local out = mapLBDATA(text, '')`);
replaceOnce('  -- LightBoard 4.1 creates an empty LBDATA shell before module callbacks run.',
  '  -- LightBoard creates an LBDATA shell before module callbacks run.');
replaceOnce("    'plugin=lightboard-illust-status-v42 role=config-and-status required=false')",
  "    'plugin=optional role=config-and-status')");
replaceOnce("    if chat and chat.role == 'char' and trim(chat.data or '') ~= '' then",
`    -- The backend's separate output can be the last character message.
    -- Select the narrative response, not its LBDATA-only companion.
    if chat and chat.role == 'char' and trim(mapLBDATA(chat.data, '')) ~= '' then`);
// Preserve explicit draw positions through the existing filtering/mapping path.
lua = lua.replaceAll('first = boundary.first, last = boundary.last, originalIndex =',
  'first = boundary.first, last = boundary.last, drawPoint = boundary.drawPoint, originalIndex =');
lua = lua.replaceAll('{ first = boundary.first, last = boundary.last }',
  '{ first = boundary.first, last = boundary.last, drawPoint = boundary.drawPoint }');
replaceOnce('      if boundary.last > previous.last then previous.last = boundary.last end',
  '      if boundary.last > previous.last then previous.last = boundary.last end\n      previous.drawPoint = previous.drawPoint or boundary.drawPoint');
replaceOnce('  local selected, previous = {}, 0\n  for outputIndex = 1, limit do\n    local scaled',
  '  if limit == 1 then return copyBoundaries({ boundaries[math.ceil(count / 2)] }) end\n  local selected, previous = {}, 0\n  for outputIndex = 1, limit do\n    local scaled');
const boundaryStart = lua.indexOf('local function selectSlotBoundaries(');
const boundaryEnd = lua.indexOf('local function applyFilteredMarkers(', boundaryStart);
if (boundaryStart < 0 || boundaryEnd < 0) throw new Error('Slot selection source not found');
lua = lua.slice(0, boundaryStart) + fs.readFileSync(path.join(__dirname, 'v72_slot_boundaries.lua'), 'utf8')
  + '\n' + lua.slice(boundaryEnd);
replaceOnce("      .. '\\n\\n[Slot ' .. tostring(slot) .. ']\\n\\n'",
  "      .. '\\n\\n' .. (boundary.drawPoint and DRAW_POINT .. '\\n' or '') .. '[Slot ' .. tostring(slot) .. ']\\n\\n'");
replaceOnce('      slot = index - 1,\n      first = originalFirst,',
  '      slot = index - 1, drawPoint = boundary.drawPoint,\n      first = originalFirst,');
replaceOnce("      out = out:sub(1, boundary.first - 1) .. marker .. out:sub(boundary.last + 1)",
  "      out = out:sub(1, boundary.first - 1) .. (boundary.drawPoint and DRAW_POINT or '') .. marker .. out:sub(boundary.last + 1)");
replaceOnce(`  local boundaries = boundariesOutsideProtectedSpans(
    filteredText, paragraphBoundaries(filteredText), 'paragraph')
  local selected = evenlySelectedBoundaries(boundaries, limit)`,
  '  local selected, candidateCount = selectSlotBoundaries(filteredText, limit, true)');
replaceOnce('  return slots, applyFilteredMarkers(filteredText, selected), #boundaries',
  '  return slots, applyFilteredMarkers(filteredText, selected), candidateCount');
replaceOnce("  removePattern('\\0LBDR_%d+\\0', false)",
  "  removePattern('\\0LBDR_%d+\\0', false)\n  removePattern('\\0DRAWI_%d+\\0', false)");
const editor = fs.readFileSync(path.join(__dirname, 'v72_draw_editor.lua'), 'utf8');
replaceOnce('local function renderInline(tid, data, chatIndex)', editor + '\nlocal function renderInline(tid, data, chatIndex)');
replaceOnce('  local ok, result = pcall(renderInline, tid, data, meta.index)\n  if ok then return result end',
  "  local ok, result = pcall(renderInline, tid, (data:gsub('%[DRAW POINT%]', '')), meta.index)\n  if ok then return result .. renderDrawPointEditor(tid, meta.index) end");
replaceOnce('local function regenerateBatch(tid, targetChatIndex)', 'regenerateBatch = function(tid, targetChatIndex)');
replaceOnce("  code = tostring(code or '')\n  if code == 'lb-xnai-clearOldScenes'",
  "  code = tostring(code or '')\n  if handleDrawPointEditor(tid, code) then return end\n  if code == 'lb-xnai-clearOldScenes'");
luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
data.module.name = 'SOYA 삽화 v72';
data.module.description = 'Standalone server-direct illustration module soya-v72: LightBoard backend 5.0.1 compatibility, multiple DRAW POINT candidates and a filtered-current-response marker editor. No companion JS version requirement.';
card.data.name = 'SOYA 삽화 v72';
card.data.character_version = 'soya-v72';
card.data.extensions.risuai.toggles = card.data.extensions.risuai.toggles.replace(
  '=라이트보드 삽화 4.1.0-soya-v72=caption',
  '=SOYA 삽화 v72 · 라이트보드 백엔드 5.0.1 호환=caption');
const lazy = data.module.regex.find(item => item.comment === 'Lazy');
lazy.out = lazy.out.replace('▶ 삽화 생성 / 다시 만들기 (서버 CALL1→2→3)', '추론부터 다시 생성')
  .replace('↻ 저장된 서버 RAW로 전체 생성', '시드만 바꿔서 자동 생성')
  .replace('<button popovertarget="lb-xnai-lazy-{{chat_index}}" risu-btn="lb-xnai-generate-all/',
    '<button popovertarget="lb-xnai-lazy-{{chat_index}}" risu-btn="lb-xnai-draw-open/{{chat_index}}">지정 삽화 포함해서 그리기</button>\n'
    + '<button popovertarget="lb-xnai-lazy-{{chat_index}}" risu-btn="lb-xnai-generate-all/');
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
