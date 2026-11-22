'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v73_sentence_points.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v72.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v73.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}
extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');
const data = JSON.parse(fs.readFileSync(modulePath, 'utf8').replaceAll('soya-v72', 'soya-v73').replaceAll('삽화 v72', '삽화 v73'));
const card = JSON.parse(fs.readFileSync(cardPath, 'utf8').replaceAll('soya-v72', 'soya-v73').replaceAll('삽화 v72', '삽화 v73'));
let lua = data.module.trigger[0].effect[0].code;
const start = lua.indexOf('-- Editing stays in the module.');
const end = lua.indexOf('local function renderInline(', start);
if (start < 0 || end < start) throw new Error('DRAW POINT editor source not found');
lua = lua.slice(0, start) + fs.readFileSync(path.join(__dirname, 'draw_point_editor.lua'), 'utf8') + '\n' + lua.slice(end);
// Reuse the existing sentence scanner; only manual placement also recognizes
// Markdown emphasis after sentence punctuation. Automatic candidates stay as-is.
lua = lua.replace('local function sentenceBoundaries(text)', 'local function sentenceBoundaries(text, markdownClosers)');
const closersEnd = lua.indexOf('\n', lua.indexOf('  local closers =', lua.indexOf('local function sentenceBoundaries(')));
if (closersEnd < 0) throw new Error('Sentence closers not found');
lua = lua.slice(0, closersEnd) + '\n  if markdownClosers then\n    for _, closer in ipairs({ "*", "_", "~" }) do closers[#closers + 1] = closer end\n  end' + lua.slice(closersEnd);
// Make the retry menu available before any automatic connection/generation work.
const manualMenu = `  -- Manual mode only exposes the per-response illustration menu. It performs no
  -- health check, polling or image generation until the user presses the button.
  if mode == '2' then
    local marked = ensureLazyMarker(target.data or '')
    if marked ~= (target.data or '') then
      setChat(tid, targetChatIndex, marked)
      reloadChat(tid, targetChatIndex)
      reloadDisplay(tid)
    end
`;
if (lua.split(manualMenu).length !== 2) throw new Error('Output menu insertion source not found');
lua = lua.replace(manualMenu, `  -- Keep the illustration menu even if automatic connection or generation fails.
  local marked = ensureLazyMarker(target.data or '')
  if marked ~= (target.data or '') then
    setChat(tid, targetChatIndex, marked)
    reloadChat(tid, targetChatIndex)
    reloadDisplay(tid)
  end

  -- Manual mode stops here without a health check or image generation.
  if mode == '2' then
`);
const outputStart = lua.indexOf('onOutput = async(function(tid)');
lua = lua.slice(0, outputStart) + lua.slice(outputStart).replace(
  '    -- The target response stays untouched while the server performs CALL1/2/3',
  '    -- After adding the menu, the response stays untouched during CALL1/2/3');

function replaceOnce(before, after) {
  if (lua.split(before).length !== 2) throw new Error('Unexpected source around: ' + before.slice(0, 100));
  lua = lua.replace(before, () => after);
}

// New installs start in manual mode. The legacy toggle is only read when the
// new key is still unset, so an existing user's explicit choice is preserved.
replaceOnce(`-- Re-select uploaded original assets through the same selector used by the
-- first session build. generateImage is only the Risu inlay transport: the
-- server intercepts action=asset_reroll before every RAW/Comfy generation path.`,
`-- Illustration mode. The new toggle defaults to manual; the legacy toggle is
-- read only while the new one is unset. Returns 'auto', 'manual' or 'off'.
local function resolveIllustrationMode(tid)
  local mode = getGlobalVar(tid, 'toggle_lb-xnai.illustration.mode')
  if mode == '0' then return 'manual' end
  if mode == '1' then return 'auto' end
  if mode == '2' then return 'off' end
  local legacy = getGlobalVar(tid, 'toggle_lb-xnai.enabled')
  if legacy == '1' then return 'auto' end
  if legacy == '2' then return 'manual' end
  if legacy == '0' then return 'off' end
  return 'manual'
end

-- Re-select uploaded original assets through the same selector used by the
-- first session build. generateImage is only the Risu inlay transport: the
-- server intercepts action=asset_reroll before every RAW/Comfy generation path.`);

replaceOnce(`  local enabled = getGlobalVar(tid, 'toggle_lb-xnai.enabled')
  if enabled ~= '1' and enabled ~= '2' then
    alertNormal(tid, '삽화 작동 모드를 자동 또는 수동으로 설정해주세요.')
    return
  end`,
`  local mode = resolveIllustrationMode(tid)
  if mode == 'off' then
    alertNormal(tid, '삽화 작동 모드를 자동 또는 수동으로 설정해주세요.')
    return
  end`);

replaceOnce(`  local enabled = getGlobalVar(tid, 'toggle_lb-xnai.enabled')
  if enabled ~= '1' and enabled ~= '2' then
    print('[soya-v73][RAW_ALL] skip: mode=' .. tostring(enabled))`,
`  local mode = resolveIllustrationMode(tid)
  if mode == 'off' then
    print('[soya-v73][RAW_ALL] skip: mode=' .. mode)`);

replaceOnce(`  local enabled = getGlobalVar(tid, 'toggle_lb-xnai.enabled')
  stage(run, '10', 'OUTPUT_ENTER', 'enabled=' .. tostring(enabled == '1' and 1 or 0))
  if enabled ~= '1' and enabled ~= '2' then`,
`  local mode = resolveIllustrationMode(tid)
  stage(run, '10', 'OUTPUT_ENTER', 'mode=' .. mode)
  if mode == 'off' then`);

replaceOnce(`  local mode = getGlobalVar(tid, 'toggle_lb-xnai.enabled')
  local modeName = mode == '1' and 'auto' or (mode == '2' and 'manual' or 'off')
  stage(run, '10', 'OUTPUT_ENTER', 'mode=' .. modeName)
  if mode ~= '1' and mode ~= '2' then return end`,
`  local mode = resolveIllustrationMode(tid)
  stage(run, '10', 'OUTPUT_ENTER', 'mode=' .. mode)
  if mode == 'off' then return end`);

replaceOnce(`  if mode == '2' then
    stage(run, '17', 'MANUAL_READY', 'chatIndex=' .. tostring(targetChatIndex)`,
`  if mode == 'manual' then
    stage(run, '17', 'MANUAL_READY', 'chatIndex=' .. tostring(targetChatIndex)`);

const togglesBefore = `lb-xnai.enabled=작동　모드=select=끄기,자동,수동
=자동: 답장 후 즉시 생성 / 수동: 답장에 삽화 버튼만 표시하고 누를 때 생성=caption`;
const togglesAfter = `lb-xnai.illustration.mode=작동　모드=select=수동,자동,끄기
=자동: 답장 후 즉시 생성 / 수동: 답장에 삽화 버튼만 표시하고 누를 때 생성. 기본은 수동=caption`;
const toggles = card.data.extensions.risuai.toggles;
if (toggles.split(togglesBefore).length !== 2) throw new Error('Illustration mode toggle not found');
card.data.extensions.risuai.toggles = toggles.replace(togglesBefore, () => togglesAfter);

luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
data.module.description = data.module.description.replace('a filtered-current-response marker editor', 'a sentence-boundary marker editor for the filtered current response');
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
