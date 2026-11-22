'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const toolkit = path.join(__dirname, '.local-tools/risuai-charx-toolkit/scripts');
const { openCharx } = require(path.join(toolkit, 'charx-io'));
const { extractCharx, reassembleCharx } = require(path.join(toolkit, 'folder-io'));
const luaparse = require(path.join(toolkit, 'node_modules/luaparse'));
const source = path.join(__dirname, '.work/v71_workshop_source');
const previous = path.join(__dirname, '라이트보드  삽화 4.1.0-soya-v70.module.charx');
const artifact = previous.replace('soya-v70', 'soya-v71');

function patchLua(lua) {
  const before = "  local actionName = tostring(action or 'regenerate')";
  assert.equal(lua.split(before).length - 1, 1, 'shared request builder');
  lua = lua.replace(before,
    "  local workshop = getGlobalVar(tid, 'toggle_lb-xnai.workshop') == '1' and 'emotion' or 'illustration'\n" + before);
  const field = "    .. ',\"target_slotted\":\"' .. jsonEscape(targetSlotted)";
  assert.equal(lua.split(field).length - 1, 1, 'shared request JSON');
  lua = lua.replace(field, "    .. ',\"workshop\":\"' .. workshop .. '\"'\n" + field);
  lua = lua.replaceAll('soya-v70', 'soya-v71');
  luaparse.parse(lua, { luaVersion: '5.3' });
  return lua;
}

function patchCard(card) {
  const result = JSON.parse(JSON.stringify(card).replaceAll('soya-v70', 'soya-v71'));
  const risu = result.data.extensions.risuai;
  const mode = 'lb-xnai.enabled=작동　모드=select=끄기,자동,수동';
  assert.equal(risu.toggles.split(mode).length - 1, 1, 'operation mode dropdown');
  risu.toggles = risu.toggles.replace(mode,
    'lb-xnai.workshop=종류=select=삽화,감정 삽화\n' + mode);
  risu.toggles = risu.toggles.replace(
    '후킹 서버의 「삽화 토글」에서 제어합니다.',
    '후킹 서버에서 선택한 종류의 공방 설정으로 제어합니다.');
  return result;
}

if (require.main === module) {
  const mode = process.argv[2];
  const old = openCharx(previous);
  if (mode === '--build') {
    assert.equal(fs.existsSync(artifact), false, 'never overwrite an existing release');
    assert.equal(fs.existsSync(source), false, 'fresh source extraction required');
    extractCharx(previous, source);
    const modulePath = path.join(source, 'module.json');
    const cardPath = path.join(source, 'card.json');
    const data = JSON.parse(fs.readFileSync(modulePath, 'utf8').replaceAll('soya-v70', 'soya-v71'));
    data.module.trigger[0].effect[0].code = patchLua(old.lua);
    fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
    fs.writeFileSync(cardPath, JSON.stringify(patchCard(JSON.parse(fs.readFileSync(cardPath, 'utf8'))), null, 2), 'utf8');
    reassembleCharx(source, artifact);
    console.log('Created ' + artifact);
  } else if (mode === '--check') {
    const release = openCharx(artifact);
    assert.equal(release.lua, patchLua(old.lua));
    assert.deepEqual(release._card, patchCard(old._card));
    const expected = JSON.parse(JSON.stringify(old._moduleData).replaceAll('soya-v70', 'soya-v71'));
    expected.module.trigger[0].effect[0].code = release.lua;
    assert.deepEqual(release._moduleData, expected);
    for (const key of ['assets', 'risumAssets', 'xMeta', 'css', 'defaultVariables'])
      assert.deepEqual(release[key], old[key], 'preserved ' + key);
    console.log('v71 Lua, dropdown order, request field, metadata and preserved assets valid');
  } else throw new Error('Usage: node module/build_v71_workshop.cjs --build|--check');
}
module.exports = { patchLua, patchCard, artifact };
