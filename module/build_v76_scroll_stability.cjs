'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v76_scroll_stability.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v75.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v76.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}

extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');
const bgPath = path.join(source, 'backgroundHTML.md');

const data = JSON.parse(
  fs.readFileSync(modulePath, 'utf8')
    .replaceAll('lb-xnai-module-v75', 'lb-xnai-module-v76')
    .replaceAll('soya-v75', 'soya-v76')
    .replaceAll('삽화 v75', '삽화 v76'),
);
const card = JSON.parse(
  fs.readFileSync(cardPath, 'utf8')
    .replaceAll('soya-v75', 'soya-v76')
    .replaceAll('삽화 v75', '삽화 v76'),
);

let bg = fs.readFileSync(bgPath, 'utf8').replace(/\r\n/g, '\n');
function replaceBgOnce(before, after) {
  if (bg.split(before).length !== 2) {
    throw new Error('Unexpected backgroundHTML around: ' + before.slice(0, 140));
  }
  bg = bg.replace(before, () => after);
}

// 1. backgroundHTML.md: localize overflow-anchor: none on illustration wrappers,
//    honor --lb-xnai-kv-ratio / --lb-xnai-inline-ratio / --lb-xnai-media-min-height,
//    and match Risu's uncached div[data-inlay-id] placeholder height without collapse.
replaceBgOnce(
`  [data-id='lb-xnai'],
  .lb-xnai-placeholder-wrapper,
  .lb-xnai-kv-wrapper,
  .lb-xnai-inlay-wrapper,
  .lb-xnai-asset-wrapper {
    --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);
    --darkness: {{getglobalvar::toggle_lb-xnai.darkness}};
    --kv-font: {{dictelement::{"0": "'Gloock', 'HsBombaram21', serif", "1": "'Kalnia', 'HsBombaram21', serif", "2": "'HsBombaram21', serif", "3": "'Inter', 'Asta Sans', sans-serif", "4": "'Asta Sans', sans-serif", "5": "'PyeongchangPeace', 'Asta Sans', sans-serif"}::{{getglobalvar::toggle_lb-xnai.kv.font}}}};

    clear: left;
  }`,
`  [data-id='lb-xnai'],
  .lb-xnai-placeholder-wrapper,
  .lb-xnai-kv-wrapper,
  .lb-xnai-inlay-wrapper,
  .lb-xnai-asset-wrapper {
    --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);
    --darkness: {{getglobalvar::toggle_lb-xnai.darkness}};
    --kv-font: {{dictelement::{"0": "'Gloock', 'HsBombaram21', serif", "1": "'Kalnia', 'HsBombaram21', serif", "2": "'HsBombaram21', serif", "3": "'Inter', 'Asta Sans', sans-serif", "4": "'Asta Sans', sans-serif", "5": "'PyeongchangPeace', 'Asta Sans', sans-serif"}::{{getglobalvar::toggle_lb-xnai.kv.font}}}};

    clear: left;
  }

  .lb-xnai-inlay-wrapper,
  .lb-xnai-kv-wrapper,
  .lb-xnai-asset-wrapper {
    overflow-anchor: none;
  }`,
);

replaceBgOnce(
`  .lb-xnai-kv {
    aspect-ratio: {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.kv.ar}}}};`,
`  .lb-xnai-kv {
    aspect-ratio: var(--lb-xnai-kv-ratio, {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.kv.ar}}}});
    border: 0;
    width: 100%;`,
);

replaceBgOnce(
`  .lb-xnai-kv .lb-xnai-server-media img {
    border-radius: 0 !important;
    object-fit: cover !important;
    object-position: center 10% !important;
  }`,
`  .lb-xnai-kv > button {
    appearance: none;
    background: transparent;
    border: none;
    cursor: pointer;
    display: block;
    padding: 0;
    width: 100%;
  }

  .lb-xnai-kv > button > .lb-xnai-server-media {
    aspect-ratio: var(--lb-xnai-kv-ratio, {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.kv.ar}}}});
    min-height: var(--lb-xnai-media-min-height, 100px);
  }

  .lb-xnai-kv > button > .lb-xnai-server-media > .lb-xnai-server-fallback {
    height: 100%;
  }

  .lb-xnai-kv .lb-xnai-server-media img {
    aspect-ratio: var(--lb-xnai-kv-ratio, {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.kv.ar}}}}) !important;
    border-radius: 0 !important;
    height: auto !important;
    object-fit: cover !important;
    object-position: center 10% !important;
  }`,
);

replaceBgOnce(
`  .lb-xnai-inlay {
    aspect-ratio: {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.scene.ar}}}};`,
`  .lb-xnai-inlay {
    aspect-ratio: var(--lb-xnai-inline-ratio, {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.scene.ar}}}});`,
);

replaceBgOnce(
`  .lb-xnai-inlay img:not(.x-risu-lb-xnai-fullsize-pop img) {
    aspect-ratio: {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.scene.ar}}}} !important;`,
`  .lb-xnai-inlay img:not(.x-risu-lb-xnai-fullsize-pop img) {
    aspect-ratio: var(--lb-xnai-inline-ratio, {{dictelement::{"0": "3/1", "1": "2.35/1", "2": "16/9", "3": "1/1", "4": "2/3", "5": "auto"}::{{getglobalvar::toggle_lb-xnai.scene.ar}}}}) !important;`,
);

replaceBgOnce(
`  .lb-xnai-asset {
    aspect-ratio: {{dictelement::{"0": "auto", "1": "3/1", "2": "2.35/1", "3": "16/9", "4": "1/1", "5": "2/3"}::{{getglobalvar::toggle_lb-xnai.asset.ar}}}};`,
`  .lb-xnai-asset {
    aspect-ratio: var(--lb-xnai-inline-ratio, {{dictelement::{"0": "auto", "1": "3/1", "2": "2.35/1", "3": "16/9", "4": "1/1", "5": "2/3"}::{{getglobalvar::toggle_lb-xnai.asset.ar}}}});`,
);

replaceBgOnce(
`  .lb-xnai-asset img:not(.x-risu-lb-xnai-fullsize-pop img) {
    aspect-ratio: {{dictelement::{"0": "auto", "1": "3/1", "2": "2.35/1", "3": "16/9", "4": "1/1", "5": "2/3"}::{{getglobalvar::toggle_lb-xnai.asset.ar}}}} !important;
  }`,
`  .lb-xnai-asset img:not(.x-risu-lb-xnai-fullsize-pop img) {
    aspect-ratio: var(--lb-xnai-inline-ratio, {{dictelement::{"0": "auto", "1": "3/1", "2": "2.35/1", "3": "16/9", "4": "1/1", "5": "2/3"}::{{getglobalvar::toggle_lb-xnai.asset.ar}}}}) !important;
  }`,
);

replaceBgOnce(
`  .lb-xnai-inlay > button > .lb-xnai-server-media {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    isolation: isolate;
  }`,
`  .lb-xnai-inlay > button > .lb-xnai-server-media {
    aspect-ratio: var(--lb-xnai-inline-ratio, auto);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    isolation: isolate;
    min-height: var(--lb-xnai-media-min-height, 100px);
  }

  .lb-xnai-inlay > button > .lb-xnai-server-media > .lb-xnai-server-fallback {
    height: 100%;
  }

  .lb-xnai-server-fallback > div[data-inlay-id] {
    height: 100% !important;
    min-height: 0 !important;
  }`,
);

let lua = data.module.trigger[0].effect[0].code;
function replaceLuaOnce(before, after) {
  if (lua.split(before).length !== 2) {
    throw new Error('Unexpected Lua source around: ' + before.slice(0, 140));
  }
  lua = lua.replace(before, () => after);
}

// 2. Parse optional per-slot natural dimensions from /s/{key}?m=1 manifest and
//    expose shared dimension helpers for <lb-xnai w="..." h="..."> storage and rendering.
replaceLuaOnce(
`  stage(run, '19A', 'SLOT_MEDIA_END', 'slots=' .. t_concat(actualSlots, ',')
    .. ' animatedCount=' .. tostring(#manifest.animated)
    .. ' assetCount=' .. tostring(#manifestAssets))
  return actualSlots, animatedSlots, assetSlots
end

local function animationAttribute(animatedSlots, slot)
  return type(animatedSlots) == 'table' and animatedSlots[tostring(slot)]
    and ' animated="1"' or ''
end

local function assetAttribute(assetSlots, slot)
  return type(assetSlots) == 'table' and assetSlots[tostring(slot)]
    and ' asset="1"' or ''
end`,
`  local slotDimensions = {}
  local dimensionCount = 0
  if type(manifest.dimensions) == 'table' then
    for rawKey, rawSize in pairs(manifest.dimensions) do
      local slot = tonumber(rawKey)
      if slot and slot == math.floor(slot) and slot >= -1 and type(rawSize) == 'table' then
        local w = tonumber(rawSize[1])
        local h = tonumber(rawSize[2])
        if w and h and w == w and h == h and w ~= math.huge and h ~= math.huge then
          w = math.floor(w)
          h = math.floor(h)
          if w > 0 and h > 0 and w <= 32768 and h <= 32768 then
            local key = tostring(slot)
            if seen[key] then
              slotDimensions[key] = { w, h }
              dimensionCount = dimensionCount + 1
            end
          end
        end
      end
    end
  end
  stage(run, '19A', 'SLOT_MEDIA_END', 'slots=' .. t_concat(actualSlots, ',')
    .. ' animatedCount=' .. tostring(#manifest.animated)
    .. ' assetCount=' .. tostring(#manifestAssets)
    .. ' dimCount=' .. tostring(dimensionCount))
  return actualSlots, animatedSlots, assetSlots, slotDimensions
end

local function animationAttribute(animatedSlots, slot)
  return type(animatedSlots) == 'table' and animatedSlots[tostring(slot)]
    and ' animated="1"' or ''
end

local function assetAttribute(assetSlots, slot)
  return type(assetSlots) == 'table' and assetSlots[tostring(slot)]
    and ' asset="1"' or ''
end

local function parseDimensionPair(rawW, rawH)
  local w = tonumber(rawW)
  local h = tonumber(rawH)
  if not w or not h or w ~= w or h ~= h or w == math.huge or h == math.huge then
    return nil, nil
  end
  w = math.floor(w)
  h = math.floor(h)
  if w <= 0 or h <= 0 or w > 32768 or h > 32768 then return nil, nil end
  return w, h
end

local function dimensionAttributes(slotDimensions, slot)
  if type(slotDimensions) ~= 'table' then return '' end
  local pair = slotDimensions[tostring(slot)]
  if type(pair) ~= 'table' then return '' end
  local w, h = parseDimensionPair(pair[1], pair[2])
  if not w then return '' end
  return ' w="' .. tostring(w) .. '" h="' .. tostring(h) .. '"'
end`,
);

// 3. Thread slotDimensions through discoverSessionInlays and applySessionInlays.
replaceLuaOnce(
`  local actualSlots, animatedSlots, assetSlots = fetchSessionMedia(
    tid, run, serverEndpoint, lookupKey, candidateSlots)
  local inlays = {}
  local firstSlot = actualSlots[1]
  inlays[tostring(firstSlot)] = serverImageMarkup(
    serverEndpoint, sessionId, firstSlot, firstInlay,
    animatedSlots[tostring(firstSlot)] == true)
  stage(run, '22', 'RESULT_MEDIA_READY', 'slot=' .. tostring(firstSlot)
    .. ' transport=server-url+risu-fallback source=initial')

  receiveCachedInlays(tid, run, sessionId, actualSlots, function(slot, value)
    inlays[tostring(slot)] = serverImageMarkup(
      serverEndpoint, sessionId, slot, value, animatedSlots[tostring(slot)] == true)
    stage(run, '22', 'RESULT_MEDIA_READY', 'slot=' .. tostring(slot)
      .. ' transport=server-url+risu-fallback source=cached')
  end)
  return inlays, actualSlots, animatedSlots, assetSlots
end

local function applySessionInlays(
  slotted, restoreNodes, actualSlots, inlays, sessionId, animatedSlots, assetSlots)
  if not validSessionId(sessionId) then error('invalid session id for inlay metadata', 0) end
  local out = tostring(slotted or '')
  local keyVisual = nil
  for _, slot in ipairs(actualSlots or {}) do
    local key = tostring(slot)
    local value = inlays[key]
    if not validServerImageMarkup(value) then
      error('invalid persistent server/fallback markup for slot ' .. key, 0)
    end
    if slot == -1 then
      keyVisual = value
    else
      local replacement = '<lb-xnai scene="' .. key .. '" session="'
        .. tostring(sessionId) .. '"' .. animationAttribute(animatedSlots, key)
        .. assetAttribute(assetSlots, key) .. '>' .. value .. '</lb-xnai>'
      local count
      out, count = out:gsub('%[Slot%s+' .. key .. '%]', function() return replacement end, 1)
      if count ~= 1 then error('selected slot marker missing: ' .. key, 0) end
    end
  end
  out = out:gsub('%[Slot%s+%d+%]', '')
  out = trim(out:gsub('\\n\\n\\n+', '\\n\\n'))
  out = restoreNodes(out)
  if keyVisual then
    out = out .. '\\n\\n<lb-xnai kv session="' .. tostring(sessionId) .. '"'
      .. animationAttribute(animatedSlots, -1) .. '>' .. keyVisual .. '</lb-xnai>'
  end
  return ensureLazyMarker(out)
end`,
`  local actualSlots, animatedSlots, assetSlots, slotDimensions = fetchSessionMedia(
    tid, run, serverEndpoint, lookupKey, candidateSlots)
  local inlays = {}
  local firstSlot = actualSlots[1]
  inlays[tostring(firstSlot)] = serverImageMarkup(
    serverEndpoint, sessionId, firstSlot, firstInlay,
    animatedSlots[tostring(firstSlot)] == true)
  stage(run, '22', 'RESULT_MEDIA_READY', 'slot=' .. tostring(firstSlot)
    .. ' transport=server-url+risu-fallback source=initial')

  receiveCachedInlays(tid, run, sessionId, actualSlots, function(slot, value)
    inlays[tostring(slot)] = serverImageMarkup(
      serverEndpoint, sessionId, slot, value, animatedSlots[tostring(slot)] == true)
    stage(run, '22', 'RESULT_MEDIA_READY', 'slot=' .. tostring(slot)
      .. ' transport=server-url+risu-fallback source=cached')
  end)
  return inlays, actualSlots, animatedSlots, assetSlots, slotDimensions
end

local function applySessionInlays(
  slotted, restoreNodes, actualSlots, inlays, sessionId, animatedSlots, assetSlots, slotDimensions)
  if not validSessionId(sessionId) then error('invalid session id for inlay metadata', 0) end
  local out = tostring(slotted or '')
  local keyVisual = nil
  for _, slot in ipairs(actualSlots or {}) do
    local key = tostring(slot)
    local value = inlays[key]
    if not validServerImageMarkup(value) then
      error('invalid persistent server/fallback markup for slot ' .. key, 0)
    end
    if slot == -1 then
      keyVisual = value
    else
      local replacement = '<lb-xnai scene="' .. key .. '" session="'
        .. tostring(sessionId) .. '"' .. animationAttribute(animatedSlots, key)
        .. assetAttribute(assetSlots, key) .. dimensionAttributes(slotDimensions, key)
        .. '>' .. value .. '</lb-xnai>'
      local count
      out, count = out:gsub('%[Slot%s+' .. key .. '%]', function() return replacement end, 1)
      if count ~= 1 then error('selected slot marker missing: ' .. key, 0) end
    end
  end
  out = out:gsub('%[Slot%s+%d+%]', '')
  out = trim(out:gsub('\\n\\n\\n+', '\\n\\n'))
  out = restoreNodes(out)
  if keyVisual then
    out = out .. '\\n\\n<lb-xnai kv session="' .. tostring(sessionId) .. '"'
      .. animationAttribute(animatedSlots, -1)
      .. dimensionAttributes(slotDimensions, -1) .. '>' .. keyVisual .. '</lb-xnai>'
  end
  return ensureLazyMarker(out)
end`,
);

// 4. Update INLINE_DISPLAY_STYLE and display-property builders for zero-shift layout,
//    localized overflow-anchor: none, min-height collapse protection, and KV ratio support.
replaceLuaOnce(
`local INLINE_DISPLAY_STYLE = [[<style>
.lb-xnai-inlay.lb-xnai-inline-layout{aspect-ratio:var(--lb-xnai-inline-ratio);border:1px solid var(--border,transparent);border-radius:.5em;box-sizing:border-box;margin:var(--lb-xnai-inline-margin);max-width:var(--lb-xnai-inline-width);min-width:0;position:relative;width:100%}
.lb-xnai-inline-layout > button{appearance:none;background:transparent;border:0;cursor:pointer;display:block;padding:0;width:100%}
.lb-xnai-inlay.lb-xnai-inline-layout > button[popovertarget] img{aspect-ratio:var(--lb-xnai-inline-ratio)!important;border-radius:.4em!important;display:block!important;height:auto!important;margin:0 auto!important;object-fit:cover!important;object-position:center!important;width:100%!important}
.lb-xnai-inline-layout > button > .lb-xnai-server-media{display:grid;grid-template-columns:minmax(0,1fr);isolation:isolate;line-height:0;position:relative;width:100%}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-fallback,.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live{grid-area:1/1;min-width:0}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-fallback{display:block;position:relative;width:100%;z-index:0}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live{align-self:start;color:transparent;font-size:0;height:auto!important;inset:auto;margin:0!important;max-height:none!important;overflow:hidden!important;position:relative!important;text-indent:-100000px;white-space:nowrap;z-index:1}
.lb-xnai-inline-layout > .lb-xnai-inlay-actions{opacity:0;position:absolute;right:-1px;top:.5em;z-index:2}
@media (hover:hover){.lb-xnai-inline-layout:hover > .lb-xnai-inlay-actions{opacity:1}}
.lb-xnai-shared-popover[popover]{background:transparent;color:inherit;display:block;inset:auto;padding:0;position:relative}
.lb-xnai-shared-popover > .lb-xnai-fullsize-actions{display:none!important}
.lb-xnai-shared-popover[popover]:popover-open{align-items:center;aspect-ratio:auto!important;background:rgb(10 10 10/.92);border:0!important;border-radius:0!important;box-sizing:border-box;display:flex!important;flex-direction:column;gap:1rem;height:100svh!important;inset:0!important;justify-content:center;margin:0!important;max-height:none!important;max-width:none!important;overflow:auto!important;padding:1rem!important;position:fixed!important;width:100vw!important}
.lb-xnai-shared-popover:popover-open::before,.lb-xnai-shared-popover:popover-open::after{content:none!important}
.lb-xnai-shared-popover:popover-open > .lb-xnai-inlay-actions{display:none!important}
.lb-xnai-shared-popover:popover-open > button{appearance:none;background:transparent;border:0;cursor:zoom-out;display:block;flex:0 1 auto;max-width:100%;padding:0;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media{display:grid!important;grid-template-columns:minmax(0,1fr);isolation:isolate;max-width:100%;position:relative;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-fallback,.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live{align-self:center!important;grid-area:1/1;min-width:0;position:relative!important;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-fallback{max-width:100%;z-index:0}
.lb-xnai-shared-popover.lb-xnai-inline-layout:popover-open > button[popovertarget] img,.lb-xnai-shared-popover:popover-open > button img{aspect-ratio:auto!important;border-radius:.5em!important;display:block!important;height:auto!important;margin:0 auto!important;max-height:calc(100svh - 7rem)!important;max-width:calc(100vw - 2rem)!important;object-fit:contain!important;object-position:center!important;pointer-events:auto!important;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live{color:transparent;font-size:0;inset:auto!important;overflow:hidden!important;text-indent:-100000px;white-space:nowrap;z-index:1}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live-kv-bg{background-position:center!important;background-size:contain!important;height:100%!important;inset:0!important;position:absolute!important;width:100%!important}
.lb-xnai-shared-popover:popover-open > .lb-xnai-fullsize-actions{align-items:center;background:rgb(0 0 0/.7);border-radius:.5em;display:flex!important;flex:0 0 auto;gap:.5em;justify-content:center;margin:0;padding:.3rem;position:static;top:auto}
.lb-xnai-shared-popover:popover-open > .lb-xnai-fullsize-actions > button{appearance:none;background:transparent;border:0;color:#fff;cursor:pointer;font:inherit;padding:.5em .8em}
</style>]]

local function inlineDisplayProperties(tid, asset)
  local prefix = 'toggle_lb-xnai.' .. (asset and 'asset' or 'scene')
  local width = tonumber(getGlobalVar(tid, prefix .. '.width'))
  if not width or width ~= width or width <= 0 or width == math.huge then width = 600 end
  local ratios = asset and { 'auto', '3/1', '2.35/1', '16/9', '1/1', '2/3' }
    or { '3/1', '2.35/1', '16/9', '1/1', '2/3', 'auto' }
  local choice = tonumber(getGlobalVar(tid, prefix .. '.ar')) or 0
  local ratio = ratios[choice + 1] or 'auto'
  local margin = tostring(getGlobalVar(tid, prefix .. '.align')) == '1'
    and '1rem auto 1rem 0' or '1rem auto'
  return '--lb-xnai-inline-width:' .. tostring(width) .. 'px;--lb-xnai-inline-ratio:'
    .. ratio .. ';--lb-xnai-inline-margin:' .. margin
end`,
`local INLINE_DISPLAY_STYLE = [[<style>
.lb-xnai-inlay-wrapper,.lb-xnai-kv-wrapper,.lb-xnai-asset-wrapper{overflow-anchor:none}
.lb-xnai-inlay.lb-xnai-inline-layout{aspect-ratio:var(--lb-xnai-inline-ratio);border:1px solid var(--border,transparent);border-radius:.5em;box-sizing:border-box;margin:var(--lb-xnai-inline-margin);max-width:var(--lb-xnai-inline-width);min-width:0;position:relative;width:100%}
.lb-xnai-inline-layout > button,.lb-xnai-kv > button{appearance:none;background:transparent;border:0;cursor:pointer;display:block;padding:0;width:100%}
.lb-xnai-inlay.lb-xnai-inline-layout > button[popovertarget] img{aspect-ratio:var(--lb-xnai-inline-ratio)!important;border-radius:.4em!important;display:block!important;height:auto!important;margin:0 auto!important;object-fit:cover!important;object-position:center!important;width:100%!important}
.lb-xnai-inline-layout > button > .lb-xnai-server-media{aspect-ratio:var(--lb-xnai-inline-ratio);display:grid;grid-template-columns:minmax(0,1fr);isolation:isolate;line-height:0;min-height:var(--lb-xnai-media-min-height,100px);position:relative;width:100%}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-fallback,.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live{grid-area:1/1;min-width:0}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-fallback{display:block;height:100%;position:relative;width:100%;z-index:0}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live{align-self:start;color:transparent;font-size:0;height:auto!important;inset:auto;margin:0!important;max-height:none!important;overflow:hidden!important;position:relative!important;text-indent:-100000px;white-space:nowrap;z-index:1}
.lb-xnai-kv{aspect-ratio:var(--lb-xnai-kv-ratio,auto);border:0;overflow:hidden;width:100%}
.lb-xnai-kv > button > .lb-xnai-server-media{aspect-ratio:var(--lb-xnai-kv-ratio,auto);display:block;line-height:0;min-height:var(--lb-xnai-media-min-height,100px);position:relative;width:100%}
.lb-xnai-kv > button > .lb-xnai-server-media > .lb-xnai-server-fallback{display:block;height:100%;position:relative;width:100%;z-index:0}
.lb-xnai-kv > button > .lb-xnai-server-media img{aspect-ratio:var(--lb-xnai-kv-ratio,auto)!important;display:block!important;height:auto!important;margin:0 auto!important;object-fit:cover!important;object-position:center 10%!important;width:100%!important}
.lb-xnai-server-fallback > div[data-inlay-id]{height:100%!important;min-height:0!important}
.lb-xnai-inline-layout > .lb-xnai-inlay-actions{opacity:0;position:absolute;right:-1px;top:.5em;z-index:2}
@media (hover:hover){.lb-xnai-inline-layout:hover > .lb-xnai-inlay-actions{opacity:1}}
.lb-xnai-shared-popover[popover]{background:transparent;color:inherit;display:block;height:auto;inset:auto;overflow:visible;padding:0;position:relative;width:100%}
.lb-xnai-kv.lb-xnai-shared-popover[popover]{border:0;overflow:hidden}
.lb-xnai-shared-popover > .lb-xnai-fullsize-actions{display:none!important}
.lb-xnai-shared-popover[popover]:popover-open{align-items:center;aspect-ratio:auto!important;background:rgb(10 10 10/.92);border:0!important;border-radius:0!important;box-sizing:border-box;display:flex!important;flex-direction:column;gap:1rem;height:100svh!important;inset:0!important;justify-content:center;margin:0!important;max-height:none!important;max-width:none!important;overflow:auto!important;padding:1rem!important;position:fixed!important;width:100vw!important}
.lb-xnai-shared-popover:popover-open::before,.lb-xnai-shared-popover:popover-open::after{content:none!important}
.lb-xnai-shared-popover:popover-open > .lb-xnai-inlay-actions{display:none!important}
.lb-xnai-shared-popover:popover-open > button{appearance:none;background:transparent;border:0;cursor:zoom-out;display:block;flex:0 1 auto;max-width:100%;padding:0;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media{aspect-ratio:auto!important;display:grid!important;grid-template-columns:minmax(0,1fr);isolation:isolate;max-width:100%;min-height:0!important;position:relative;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-fallback,.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live{align-self:center!important;grid-area:1/1;min-width:0;position:relative!important;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-fallback{height:auto!important;max-width:100%;z-index:0}
.lb-xnai-shared-popover.lb-xnai-inline-layout:popover-open > button[popovertarget] img,.lb-xnai-shared-popover.lb-xnai-kv:popover-open > button .lb-xnai-server-media img,.lb-xnai-shared-popover:popover-open > button img{aspect-ratio:auto!important;border-radius:.5em!important;display:block!important;height:auto!important;margin:0 auto!important;max-height:calc(100svh - 7rem)!important;max-width:calc(100vw - 2rem)!important;object-fit:contain!important;object-position:center!important;pointer-events:auto!important;width:auto!important}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live{color:transparent;font-size:0;inset:auto!important;overflow:hidden!important;text-indent:-100000px;white-space:nowrap;z-index:1}
.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live-kv-bg{background-position:center!important;background-size:contain!important;height:100%!important;inset:0!important;position:absolute!important;width:100%!important}
.lb-xnai-shared-popover:popover-open > .lb-xnai-fullsize-actions{align-items:center;background:rgb(0 0 0/.7);border-radius:.5em;display:flex!important;flex:0 0 auto;gap:.5em;justify-content:center;margin:0;padding:.3rem;position:static;top:auto}
.lb-xnai-shared-popover:popover-open > .lb-xnai-fullsize-actions > button{appearance:none;background:transparent;border:0;color:#fff;cursor:pointer;font:inherit;padding:.5em .8em}
</style>]]

local function resolveEffectiveRatio(configuredRatio, rawW, rawH)
  if configuredRatio == 'auto' then
    local w, h = parseDimensionPair(rawW, rawH)
    if w then return tostring(w) .. '/' .. tostring(h), true end
    return 'auto', false
  end
  return configuredRatio, true
end

local function inlineDisplayProperties(tid, asset, rawW, rawH)
  local prefix = 'toggle_lb-xnai.' .. (asset and 'asset' or 'scene')
  local width = tonumber(getGlobalVar(tid, prefix .. '.width'))
  if not width or width ~= width or width <= 0 or width == math.huge then width = 600 end
  local ratios = asset and { 'auto', '3/1', '2.35/1', '16/9', '1/1', '2/3' }
    or { '3/1', '2.35/1', '16/9', '1/1', '2/3', 'auto' }
  local choice = tonumber(getGlobalVar(tid, prefix .. '.ar')) or 0
  local configuredRatio = ratios[choice + 1] or 'auto'
  local ratio, hasKnownRatio = resolveEffectiveRatio(configuredRatio, rawW, rawH)
  local margin = tostring(getGlobalVar(tid, prefix .. '.align')) == '1'
    and '1rem auto 1rem 0' or '1rem auto'
  return '--lb-xnai-inline-width:' .. tostring(width) .. 'px;--lb-xnai-inline-ratio:'
    .. ratio .. ';--lb-xnai-inline-margin:' .. margin
    .. ';--lb-xnai-media-min-height:' .. (hasKnownRatio and '0' or '100px'), hasKnownRatio
end

local function kvDisplayProperties(tid, rawW, rawH)
  local ratios = { '3/1', '2.35/1', '16/9', '1/1', '2/3', 'auto' }
  local choice = tonumber(getGlobalVar(tid, 'toggle_lb-xnai.kv.ar')) or 0
  local configuredRatio = ratios[choice + 1] or '3/1'
  local ratio, hasKnownRatio = resolveEffectiveRatio(configuredRatio, rawW, rawH)
  return '--lb-xnai-kv-ratio:' .. ratio
    .. ';--lb-xnai-media-min-height:' .. (hasKnownRatio and '0' or '100px'), hasKnownRatio
end`,
);

// 5. Reuse char-turn distance calculation for recent-turn hiding and recent-turn eager fallback,
//    and inject w/h auto ratios and eager loading (for undimensioned recent 1-2 turns) in renderInline.
replaceLuaOnce(
`local DISPLAY_RECENT_TURNS = 5

local function removeNamedNodes(text, tagName)`,
`local DISPLAY_RECENT_TURNS = 5
local EAGER_FALLBACK_RECENT_TURNS = 2

local function charTurnsFromLatest(tid, chatIndex, maxScan)
  if type(getChatLength) ~= 'function' or type(getChatRole) ~= 'function' then return nil end
  local idx = tonumber(chatIndex)
  if not idx or idx < 0 then return nil end
  local len = tonumber(getChatLength(tid)) or 0
  if len <= 0 or idx >= len then return nil end
  local seenCharTurns = 0
  for i = len - 1, idx, -1 do
    if getChatRole(tid, i) == 'char' then
      seenCharTurns = seenCharTurns + 1
      if i == idx then return seenCharTurns end
      if maxScan and seenCharTurns >= maxScan then return maxScan + 1 end
    end
  end
  return nil
end

local function eagerLiveDisplayInlay(inlay)
  return (tostring(inlay or ''):gsub(
    '(<img class="lb%-xnai%-server%-live"[^>]-)loading="lazy"',
    '%1loading="eager"',
    1))
end

local function removeNamedNodes(text, tagName)`,
);

replaceLuaOnce(
`local function shouldHideOldIllustrations(tid, chatIndex)
  if not isDisplayRecentOnlyEnabled(tid) then return false end
  if type(getChatLength) ~= 'function' or type(getChatRole) ~= 'function' then return false end
  local idx = tonumber(chatIndex)
  if not idx or idx < 0 then return false end
  local len = tonumber(getChatLength(tid)) or 0
  if len <= 0 or idx >= len then return false end
  local seenCharTurns = 0
  for i = len - 1, idx, -1 do
    if getChatRole(tid, i) == 'char' then
      seenCharTurns = seenCharTurns + 1
      if i == idx then
        return seenCharTurns > DISPLAY_RECENT_TURNS
      end
      if seenCharTurns >= DISPLAY_RECENT_TURNS then
        return true
      end
    end
  end
  return false
end

local function renderInline(tid, data, chatIndex)
  local imageNodes = queryNodes('lb-xnai', data)
  if #imageNodes == 0 then return data end
  if shouldHideOldIllustrations(tid, chatIndex) then
    return removeIllustrationNodes(data)
  end
  local out, kv = data, nil
  local hasInlineStyle = false
  for nodeIndex = #imageNodes, 1, -1 do
    local node = imageNodes[nodeIndex]
    local slot = node.attributes.scene or '-1'
    local inlay = normalizeDisplayInlay(trim(node.content))
    local animated = node.attributes.animated == '1'
    local asset = node.attributes.asset == '1'
    if inlay ~= '' then
      local displayInlay = slot == '-1' and keyVisualDisplayInlay(inlay) or inlay
      local popID = 'lb-xnai-pop-' .. tostring(chatIndex) .. '-' .. tostring(nodeIndex)
      local fullscreenActions = createFullscreenActions(chatIndex, slot, popID, animated)
      local inline = h.button {
        popovertarget = popID, type = 'button', title = '크게 보기', rawHTML(displayInlay),
      }
      local rendered
      if slot == '-1' then
        rendered = tostring(h.div['lb-xnai-kv-wrapper'] {
          rawHTML(not hasInlineStyle and INLINE_DISPLAY_STYLE or ''),
          h.div['lb-xnai-kv-actions'] { table.unpack(createToolbar(chatIndex, slot, popID, false, animated)) },
          h.div['lb-xnai-kv'] {
            id = popID, popover = 'auto', class = 'lb-xnai-shared-popover',
            inline, fullscreenActions,
          },
        })
        kv = protectDisplayHTML(rendered)
        rendered = ''
      else
        local wrapperClass = asset and 'lb-xnai-asset-wrapper' or 'lb-xnai-inlay-wrapper'
        local imageClass = asset and 'lb-xnai-asset' or 'lb-xnai-inlay'
        rendered = protectDisplayHTML(tostring(h.div[wrapperClass] {
          rawHTML(not hasInlineStyle and INLINE_DISPLAY_STYLE or ''),
          h.div[imageClass] {
            id = popID, popover = 'auto',
            class = (asset and 'lb-xnai-inlay ' or '') .. 'lb-xnai-inline-layout lb-xnai-shared-popover',
            style = inlineDisplayProperties(tid, asset),
            h.div['lb-xnai-inlay-actions'] { table.unpack(createToolbar(chatIndex, slot, popID, false, animated)) },
            inline, fullscreenActions,
          },
        }))
      end
      hasInlineStyle = true
      out = out:sub(1, node.rangeStart - 1) .. rendered .. out:sub(node.rangeEnd + 1)
    end
  end`,
`local function shouldHideOldIllustrations(tid, chatIndex)
  if not isDisplayRecentOnlyEnabled(tid) then return false end
  local dist = charTurnsFromLatest(tid, chatIndex, DISPLAY_RECENT_TURNS)
  return dist ~= nil and dist > DISPLAY_RECENT_TURNS
end

local function renderInline(tid, data, chatIndex)
  local imageNodes = queryNodes('lb-xnai', data)
  if #imageNodes == 0 then return data end
  if shouldHideOldIllustrations(tid, chatIndex) then
    return removeIllustrationNodes(data)
  end
  local out, kv = data, nil
  local hasInlineStyle = false
  local recentForEager = nil
  local function isRecentForEager()
    if recentForEager == nil then
      local dist = charTurnsFromLatest(tid, chatIndex, EAGER_FALLBACK_RECENT_TURNS)
      recentForEager = dist ~= nil and dist <= EAGER_FALLBACK_RECENT_TURNS
    end
    return recentForEager
  end
  for nodeIndex = #imageNodes, 1, -1 do
    local node = imageNodes[nodeIndex]
    local slot = node.attributes.scene or '-1'
    local inlay = normalizeDisplayInlay(trim(node.content))
    local animated = node.attributes.animated == '1'
    local asset = node.attributes.asset == '1'
    if inlay ~= '' then
      local popID = 'lb-xnai-pop-' .. tostring(chatIndex) .. '-' .. tostring(nodeIndex)
      local fullscreenActions = createFullscreenActions(chatIndex, slot, popID, animated)
      local rendered
      if slot == '-1' then
        local kvStyle = kvDisplayProperties(tid, node.attributes.w, node.attributes.h)
        local displayInlay = keyVisualDisplayInlay(inlay)
        local inline = h.button {
          popovertarget = popID, type = 'button', title = '크게 보기', rawHTML(displayInlay),
        }
        rendered = tostring(h.div['lb-xnai-kv-wrapper'] {
          rawHTML(not hasInlineStyle and INLINE_DISPLAY_STYLE or ''),
          h.div['lb-xnai-kv-actions'] { table.unpack(createToolbar(chatIndex, slot, popID, false, animated)) },
          h.div['lb-xnai-kv'] {
            id = popID, popover = 'auto', class = 'lb-xnai-shared-popover',
            style = kvStyle,
            inline, fullscreenActions,
          },
        })
        kv = protectDisplayHTML(rendered)
        rendered = ''
      else
        local inlineStyle, hasKnownRatio = inlineDisplayProperties(
          tid, asset, node.attributes.w, node.attributes.h)
        local displayInlay = inlay
        if not hasKnownRatio and not animated and isRecentForEager() then
          displayInlay = eagerLiveDisplayInlay(displayInlay)
        end
        local inline = h.button {
          popovertarget = popID, type = 'button', title = '크게 보기', rawHTML(displayInlay),
        }
        local wrapperClass = asset and 'lb-xnai-asset-wrapper' or 'lb-xnai-inlay-wrapper'
        local imageClass = asset and 'lb-xnai-asset' or 'lb-xnai-inlay'
        rendered = protectDisplayHTML(tostring(h.div[wrapperClass] {
          rawHTML(not hasInlineStyle and INLINE_DISPLAY_STYLE or ''),
          h.div[imageClass] {
            id = popID, popover = 'auto',
            class = (asset and 'lb-xnai-inlay ' or '') .. 'lb-xnai-inline-layout lb-xnai-shared-popover',
            style = inlineStyle,
            h.div['lb-xnai-inlay-actions'] { table.unpack(createToolbar(chatIndex, slot, popID, false, animated)) },
            inline, fullscreenActions,
          },
        }))
      end
      hasInlineStyle = true
      out = out:sub(1, node.rangeStart - 1) .. rendered .. out:sub(node.rangeEnd + 1)
    end
  end`,
);

// 6. Store w/h attributes on every single-slot edit, single-slot regenerate,
//    asset reroll, RAW generate-all, full regenerate, and onOutput path.
replaceLuaOnce(
`    location = 'EASY_EDIT_MEDIA'
    local _, animatedSlots, assetSlots = fetchSessionMedia(
      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)
    local value = serverImageMarkup(
      serverEndpoint, sessionId, slot, generated, animatedSlots[tostring(slot)] == true)
    location = 'EASY_EDIT_REPLACE'
    local target = getChat(tid, chatIndex)
    if not target then error('target chat not found', 0) end
    local out = target.data or ''
    local nodes = queryNodes('lb-xnai', out)
    local replaced = false
    for i = #nodes, 1, -1 do
      local node = nodes[i]
      if normalizeNodeSlot(node) == tostring(slot) then
        local animatedAttribute = animationAttribute(animatedSlots, slot)
        local assetAttributeValue = assetAttribute(assetSlots, slot)
        local attribute = tostring(slot) == '-1'
          and ('kv session="' .. tostring(sessionId) .. '"' .. animatedAttribute)
          or ('scene="' .. tostring(slot) .. '" session="' .. tostring(sessionId)
            .. '"' .. animatedAttribute .. assetAttributeValue)`,
`    location = 'EASY_EDIT_MEDIA'
    local _, animatedSlots, assetSlots, slotDimensions = fetchSessionMedia(
      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)
    local value = serverImageMarkup(
      serverEndpoint, sessionId, slot, generated, animatedSlots[tostring(slot)] == true)
    location = 'EASY_EDIT_REPLACE'
    local target = getChat(tid, chatIndex)
    if not target then error('target chat not found', 0) end
    local out = target.data or ''
    local nodes = queryNodes('lb-xnai', out)
    local replaced = false
    for i = #nodes, 1, -1 do
      local node = nodes[i]
      if normalizeNodeSlot(node) == tostring(slot) then
        local animatedAttribute = animationAttribute(animatedSlots, slot)
        local assetAttributeValue = assetAttribute(assetSlots, slot)
        local dimAttribute = dimensionAttributes(slotDimensions, slot)
        local attribute = tostring(slot) == '-1'
          and ('kv session="' .. tostring(sessionId) .. '"' .. animatedAttribute .. dimAttribute)
          or ('scene="' .. tostring(slot) .. '" session="' .. tostring(sessionId)
            .. '"' .. animatedAttribute .. assetAttributeValue .. dimAttribute)`,
);

replaceLuaOnce(
`    location = 'GENERATE_SLOT_MEDIA'
    local _, animatedSlots, assetSlots = fetchSessionMedia(
      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)
    local value = serverImageMarkup(
      serverEndpoint, sessionId, slot, generated, animatedSlots[tostring(slot)] == true)
    location = 'GENERATE_SLOT_REPLACE'
    local target = getChat(tid, chatIndex)
    if not target then error('target chat not found', 0) end
    local out = target.data or ''
    local nodes = queryNodes('lb-xnai', out)
    local replaced = false
    for i = #nodes, 1, -1 do
      local node = nodes[i]
      if normalizeNodeSlot(node) == tostring(slot) then
        local animatedAttribute = animationAttribute(animatedSlots, slot)
        local assetAttributeValue = assetAttribute(assetSlots, slot)
        local attribute = tostring(slot) == '-1'
          and ('kv session="' .. tostring(sessionId) .. '"' .. animatedAttribute)
          or ('scene="' .. tostring(slot) .. '" session="' .. tostring(sessionId)
            .. '"' .. animatedAttribute .. assetAttributeValue)`,
`    location = 'GENERATE_SLOT_MEDIA'
    local _, animatedSlots, assetSlots, slotDimensions = fetchSessionMedia(
      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)
    local value = serverImageMarkup(
      serverEndpoint, sessionId, slot, generated, animatedSlots[tostring(slot)] == true)
    location = 'GENERATE_SLOT_REPLACE'
    local target = getChat(tid, chatIndex)
    if not target then error('target chat not found', 0) end
    local out = target.data or ''
    local nodes = queryNodes('lb-xnai', out)
    local replaced = false
    for i = #nodes, 1, -1 do
      local node = nodes[i]
      if normalizeNodeSlot(node) == tostring(slot) then
        local animatedAttribute = animationAttribute(animatedSlots, slot)
        local assetAttributeValue = assetAttribute(assetSlots, slot)
        local dimAttribute = dimensionAttributes(slotDimensions, slot)
        local attribute = tostring(slot) == '-1'
          and ('kv session="' .. tostring(sessionId) .. '"' .. animatedAttribute .. dimAttribute)
          or ('scene="' .. tostring(slot) .. '" session="' .. tostring(sessionId)
            .. '"' .. animatedAttribute .. assetAttributeValue .. dimAttribute)`,
);

replaceLuaOnce(
`local function applyRerolledAssets(
    tid, sourceText, sessionId, inlays, animatedSlots, newAssetSlots, oldAssetSlots)
  local withoutOldAssets = removeAssetNodes(sourceText, oldAssetSlots)
  local _, slotted, _, _, restoreNodes =
    prepareFilteredCompressedSlots(tid, withoutOldAssets, MAX_CANDIDATE_PROBES)
  local out = slotted
  for _, slot in ipairs(newAssetSlots) do
    local key = tostring(slot)
    local value = inlays[key]
    if not validServerImageMarkup(value) then
      error('invalid rerolled asset markup for slot ' .. key, 0)
    end
    local replacement = '<lb-xnai scene="' .. key .. '" session="'
      .. tostring(sessionId) .. '"' .. animationAttribute(animatedSlots, key)
      .. ' asset="1">' .. value .. '</lb-xnai>'`,
`local function applyRerolledAssets(
    tid, sourceText, sessionId, inlays, animatedSlots, newAssetSlots, oldAssetSlots, slotDimensions)
  local withoutOldAssets = removeAssetNodes(sourceText, oldAssetSlots)
  local _, slotted, _, _, restoreNodes =
    prepareFilteredCompressedSlots(tid, withoutOldAssets, MAX_CANDIDATE_PROBES)
  local out = slotted
  for _, slot in ipairs(newAssetSlots) do
    local key = tostring(slot)
    local value = inlays[key]
    if not validServerImageMarkup(value) then
      error('invalid rerolled asset markup for slot ' .. key, 0)
    end
    local replacement = '<lb-xnai scene="' .. key .. '" session="'
      .. tostring(sessionId) .. '"' .. animationAttribute(animatedSlots, key)
      .. ' asset="1"' .. dimensionAttributes(slotDimensions, key) .. '>' .. value .. '</lb-xnai>'`,
);

replaceLuaOnce(
`    location = 'ASSET_REROLL_MEDIA'
    local actualSlots, animatedSlots, newAssetSlotMap =
      fetchSessionMedia(tid, run, serverEndpoint, lookupKey, nil)`,
`    location = 'ASSET_REROLL_MEDIA'
    local actualSlots, animatedSlots, newAssetSlotMap, slotDimensions =
      fetchSessionMedia(tid, run, serverEndpoint, lookupKey, nil)`,
);

replaceLuaOnce(
`    location = 'ASSET_REROLL_APPLY'
    local finalText = applyRerolledAssets(
      tid, current.data or '', sessionId, inlays, animatedSlots,
      newAssetSlots, oldAssetSlots)`,
`    location = 'ASSET_REROLL_APPLY'
    local finalText = applyRerolledAssets(
      tid, current.data or '', sessionId, inlays, animatedSlots,
      newAssetSlots, oldAssetSlots, slotDimensions)`,
);

replaceLuaOnce(
`    local actualSlots, animatedSlots, assetSlots = fetchSessionMedia(
      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)`,
`    local actualSlots, animatedSlots, assetSlots, slotDimensions = fetchSessionMedia(
      tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)`,
);

replaceLuaOnce(
`    errorLocation, errorSlot = 'GENERATE_ALL_APPLY', nil
    local out = target.data or ''
    for i = #nodes, 1, -1 do
      local node = nodes[i]
      local slot = normalizeNodeSlot(node)
      local value = replacements[slot]
      -- A duplicate empty placeholder for this slot must also stay empty.
      if value and trim(node.content) ~= '' then
        local attribute = slot == '-1'
          and ('kv session="' .. tostring(sessionId) .. '"' .. animationAttribute(animatedSlots, slot))
          or ('scene="' .. slot .. '" session="' .. tostring(sessionId)
            .. '"' .. animationAttribute(animatedSlots, slot))
        out = out:sub(1, node.rangeStart - 1) .. '<lb-xnai ' .. attribute .. '>'
          .. value .. '</lb-xnai>' .. out:sub(node.rangeEnd + 1)
      end
    end`,
`    errorLocation, errorSlot = 'GENERATE_ALL_APPLY', nil
    local postDimOk, _, _, _, postDimensions = pcall(
      fetchSessionMedia, tid, run, serverEndpoint, lookupKeyFromSessionId(sessionId), nil)
    if postDimOk and type(postDimensions) == 'table' then
      slotDimensions = postDimensions
    end
    local out = target.data or ''
    for i = #nodes, 1, -1 do
      local node = nodes[i]
      local slot = normalizeNodeSlot(node)
      local value = replacements[slot]
      -- A duplicate empty placeholder for this slot must also stay empty.
      if value and trim(node.content) ~= '' then
        local dimAttribute = dimensionAttributes(slotDimensions, slot)
        if dimAttribute == '' then
          local prevW, prevH = parseDimensionPair(node.attributes.w, node.attributes.h)
          if prevW then
            dimAttribute = ' w="' .. tostring(prevW) .. '" h="' .. tostring(prevH) .. '"'
          end
        end
        local attribute = slot == '-1'
          and ('kv session="' .. tostring(sessionId) .. '"' .. animationAttribute(animatedSlots, slot) .. dimAttribute)
          or ('scene="' .. slot .. '" session="' .. tostring(sessionId)
            .. '"' .. animationAttribute(animatedSlots, slot) .. dimAttribute)
        out = out:sub(1, node.rangeStart - 1) .. '<lb-xnai ' .. attribute .. '>'
          .. value .. '</lb-xnai>' .. out:sub(node.rangeEnd + 1)
      end
    end`,
);

replaceLuaOnce(
`    errorLocation, errorSlot = 'RESULT_DISCOVERY', nil
    local inlays, actualSlots, animatedSlots, assetSlots = discoverSessionInlays(
      tid, run, sessionId, lookupKey, slots, first, serverEndpoint)
    stage(run, '20', 'RESULT_DISCOVERY_COMPLETE', 'actualSlots=' .. t_concat(actualSlots, ',')
      .. ' count=' .. tostring(#actualSlots))

    errorLocation = 'TARGET_GUARD'
    local current = getChat(tid, targetChatIndex)
    if not current or current.role ~= 'char' or type(current.data) ~= 'string' then
      error('target response disappeared while server was working', 0)
    end
    local currentBody = stripContext(removeIllustrationNodes(current.data), tid)
    local currentGuard = hash(tid, currentBody):await()
    if currentGuard ~= targetGuard then
      error('target response changed while server was working; refusing stale index write', 0)
    end

    errorLocation = 'APPLY'
    stage(run, '23', 'APPLY_BEGIN', 'imageCount=' .. tostring(#actualSlots)
      .. ' targetUnchangedUntilNow=true')
    local finalText = applySessionInlays(slotted, restoreNodes, actualSlots, inlays, sessionId, animatedSlots, assetSlots)
    setChat(tid, targetChatIndex, finalText)
    persistState(tid, targetChatIndex, sessionId, inlays)
    reloadChat(tid, targetChatIndex)
    reloadDisplay(tid)
    stage(run, '24', 'APPLY_END', 'chatIndex=' .. tostring(targetChatIndex)
      .. ' imageCount=' .. tostring(#actualSlots) .. ' imageTransport=server-url+risu-fallback formats=png,gif,avif,webp')
    print('[soya-v76][SERVER_REROLL_READY]`,
`    errorLocation, errorSlot = 'RESULT_DISCOVERY', nil
    local inlays, actualSlots, animatedSlots, assetSlots, slotDimensions = discoverSessionInlays(
      tid, run, sessionId, lookupKey, slots, first, serverEndpoint)
    stage(run, '20', 'RESULT_DISCOVERY_COMPLETE', 'actualSlots=' .. t_concat(actualSlots, ',')
      .. ' count=' .. tostring(#actualSlots))

    errorLocation = 'TARGET_GUARD'
    local current = getChat(tid, targetChatIndex)
    if not current or current.role ~= 'char' or type(current.data) ~= 'string' then
      error('target response disappeared while server was working', 0)
    end
    local currentBody = stripContext(removeIllustrationNodes(current.data), tid)
    local currentGuard = hash(tid, currentBody):await()
    if currentGuard ~= targetGuard then
      error('target response changed while server was working; refusing stale index write', 0)
    end

    errorLocation = 'APPLY'
    stage(run, '23', 'APPLY_BEGIN', 'imageCount=' .. tostring(#actualSlots)
      .. ' targetUnchangedUntilNow=true')
    local finalText = applySessionInlays(slotted, restoreNodes, actualSlots, inlays, sessionId, animatedSlots, assetSlots, slotDimensions)
    setChat(tid, targetChatIndex, finalText)
    persistState(tid, targetChatIndex, sessionId, inlays)
    reloadChat(tid, targetChatIndex)
    reloadDisplay(tid)
    stage(run, '24', 'APPLY_END', 'chatIndex=' .. tostring(targetChatIndex)
      .. ' imageCount=' .. tostring(#actualSlots) .. ' imageTransport=server-url+risu-fallback formats=png,gif,avif,webp')
    print('[soya-v76][SERVER_REROLL_READY]`,
);

replaceLuaOnce(
`    errorLocation, errorSlot = 'RESULT_DISCOVERY', nil
    local inlays, actualSlots, animatedSlots, assetSlots = discoverSessionInlays(
      tid, run, sessionId, lookupKey, slots, first, serverEndpoint)
    stage(run, '20', 'RESULT_DISCOVERY_COMPLETE', 'actualSlots=' .. t_concat(actualSlots, ',')
      .. ' count=' .. tostring(#actualSlots))

    errorLocation = 'TARGET_GUARD'
    local current = getChat(tid, targetChatIndex)
    if not current or current.role ~= 'char' or type(current.data) ~= 'string' then
      error('target response disappeared while server was working', 0)
    end
    local currentBody = stripContext(removeIllustrationNodes(current.data), tid)
    local currentGuard = hash(tid, currentBody):await()
    if currentGuard ~= targetGuard then
      error('target response changed while server was working; refusing stale index write', 0)
    end

    errorLocation = 'APPLY'
    stage(run, '23', 'APPLY_BEGIN', 'imageCount=' .. tostring(#actualSlots)
      .. ' targetUnchangedUntilNow=true')
    local finalText = applySessionInlays(slotted, restoreNodes, actualSlots, inlays, sessionId, animatedSlots, assetSlots)
    setChat(tid, targetChatIndex, finalText)
    persistState(tid, targetChatIndex, sessionId, inlays)
    reloadChat(tid, targetChatIndex)
    reloadDisplay(tid)
    stage(run, '24', 'APPLY_END', 'chatIndex=' .. tostring(targetChatIndex)
      .. ' imageCount=' .. tostring(#actualSlots) .. ' imageTransport=server-url+risu-fallback formats=png,gif,avif,webp')
    print('[soya-v76][SERVER_AUTO_READY]`,
`    errorLocation, errorSlot = 'RESULT_DISCOVERY', nil
    local inlays, actualSlots, animatedSlots, assetSlots, slotDimensions = discoverSessionInlays(
      tid, run, sessionId, lookupKey, slots, first, serverEndpoint)
    stage(run, '20', 'RESULT_DISCOVERY_COMPLETE', 'actualSlots=' .. t_concat(actualSlots, ',')
      .. ' count=' .. tostring(#actualSlots))

    errorLocation = 'TARGET_GUARD'
    local current = getChat(tid, targetChatIndex)
    if not current or current.role ~= 'char' or type(current.data) ~= 'string' then
      error('target response disappeared while server was working', 0)
    end
    local currentBody = stripContext(removeIllustrationNodes(current.data), tid)
    local currentGuard = hash(tid, currentBody):await()
    if currentGuard ~= targetGuard then
      error('target response changed while server was working; refusing stale index write', 0)
    end

    errorLocation = 'APPLY'
    stage(run, '23', 'APPLY_BEGIN', 'imageCount=' .. tostring(#actualSlots)
      .. ' targetUnchangedUntilNow=true')
    local finalText = applySessionInlays(slotted, restoreNodes, actualSlots, inlays, sessionId, animatedSlots, assetSlots, slotDimensions)
    setChat(tid, targetChatIndex, finalText)
    persistState(tid, targetChatIndex, sessionId, inlays)
    reloadChat(tid, targetChatIndex)
    reloadDisplay(tid)
    stage(run, '24', 'APPLY_END', 'chatIndex=' .. tostring(targetChatIndex)
      .. ' imageCount=' .. tostring(#actualSlots) .. ' imageTransport=server-url+risu-fallback formats=png,gif,avif,webp')
    print('[soya-v76][SERVER_AUTO_READY]`,
);

luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
fs.writeFileSync(bgPath, bg, 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
