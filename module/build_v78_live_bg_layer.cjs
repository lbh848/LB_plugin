'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v78_live_bg_layer.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v77.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v78.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}

extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');
const bgPath = path.join(source, 'backgroundHTML.md');

// soya-v77 was exported from RisuAI with 6 new cut-marker normalization regexes
// while keeping internal v76 version strings. Sync all internal identifiers to v78.
const data = JSON.parse(
  fs.readFileSync(modulePath, 'utf8')
    .replaceAll('lb-xnai-module-v76', 'lb-xnai-module-v78')
    .replaceAll('soya-v76', 'soya-v78')
    .replaceAll('삽화 v76', '삽화 v78'),
);
const card = JSON.parse(
  fs.readFileSync(cardPath, 'utf8')
    .replaceAll('lb-xnai-module-v76', 'lb-xnai-module-v78')
    .replaceAll('soya-v76', 'soya-v78')
    .replaceAll('삽화 v76', '삽화 v78'),
);

let bg = fs.readFileSync(bgPath, 'utf8').replace(/\r\n/g, '\n');
function replaceBgOnce(before, after) {
  if (bg.split(before).length !== 2) {
    throw new Error('Unexpected backgroundHTML around: ' + before.slice(0, 140));
  }
  bg = bg.replace(before, () => after);
}

// 1. backgroundHTML.md: add CSS background live-layer rules for inline scenes
//    and assets (matching KEYVISUAL's background-image approach so failed or
//    LNA-blocked server URLs never render Blink's 16x16 broken-image icon).
replaceBgOnce(
`  /* KEYVISUAL uses a CSS background instead of an SVG raster container.
     Failed background URLs paint nothing, and valid animated raster formats
     stay on the browser's ordinary image decoding/compositing path. */
  .lb-xnai-server-media > .lb-xnai-server-live-kv-bg {
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    border-radius: 0.5em;
    display: block !important;
    pointer-events: none;
    width: 100% !important;
  }

  .lb-xnai-kv .lb-xnai-server-live-kv-bg {
    background-position: center 10%;
  }`,
`  /* Both KEYVISUAL and inline scene/asset live layers use a CSS background
     instead of an HTML img element. Failed or LNA-blocked URLs paint nothing
     (no Chromium 16x16 broken-image icon or border), while valid static and
     animated raster formats use the browser's ordinary image decoding path. */
  .lb-xnai-server-media > .lb-xnai-server-live-kv-bg {
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    border-radius: 0.5em;
    display: block !important;
    pointer-events: none;
    width: 100% !important;
  }

  .lb-xnai-kv .lb-xnai-server-live-kv-bg {
    background-position: center 10%;
  }

  .lb-xnai-server-media > .lb-xnai-server-live-bg {
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    border-radius: 0.4em;
    display: block !important;
    font-size: inherit !important;
    height: 100% !important;
    inset: 0 !important;
    pointer-events: none;
    position: absolute !important;
    width: 100% !important;
    z-index: 1;
  }`,
);

replaceBgOnce(
`  .lb-xnai-inlay > button > .lb-xnai-server-media > .lb-xnai-server-live {
    align-self: start;
    height: auto !important;
    inset: auto;
    position: relative !important;
  }`,
`  .lb-xnai-inlay > button > .lb-xnai-server-media > .lb-xnai-server-live {
    align-self: start;
    height: auto !important;
    inset: auto;
    position: relative !important;
  }

  .lb-xnai-inlay > button > .lb-xnai-server-media > .lb-xnai-server-live.lb-xnai-server-live-bg {
    align-self: stretch !important;
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    border-radius: 0.4em;
    display: block !important;
    font-size: inherit !important;
    height: 100% !important;
    inset: 0 !important;
    pointer-events: none;
    position: absolute !important;
    width: 100% !important;
    z-index: 1;
  }`,
);

let lua = data.module.trigger[0].effect[0].code;
function replaceLuaOnce(before, after) {
  if (lua.split(before).length !== 2) {
    throw new Error('Unexpected Lua source around: ' + before.slice(0, 140));
  }
  lua = lua.replace(before, () => after);
}

// 2. Generalize keyVisualDisplayInlay to convert the live <img> to a CSS
//    background-image <span> at editDisplay time for both KV and inline
//    scenes/assets without mutating stored chat markup.
replaceLuaOnce(
`-- HTML img elements expose WebView's broken-image replacement icon when an
-- expired server URL is layered over the persistent Risu fallback. Key visuals
-- use a separate display path, so replace only their live layer with an SVG
-- image. A failed SVG image paints nothing and leaves the fallback unobscured.
-- Stored chat markup is not mutated, and ordinary scene rendering is unchanged.
local function keyVisualDisplayInlay(inlay)
  local source = tostring(inlay or '')
  local out, count = source:gsub(
    '<img class="lb%-xnai%-server%-live" src="([^"]+)" alt="" loading="([^"]+)" decoding="([^"]+)">',
    function(url, loading, decoding)
      if (loading ~= 'lazy' and loading ~= 'eager')
        or (decoding ~= 'async' and decoding ~= 'sync') then
        return '<img class="lb-xnai-server-live" src="' .. url
          .. '" alt="" loading="' .. loading .. '" decoding="' .. decoding .. '">'
      end
      return '<span class="lb-xnai-server-live lb-xnai-server-live-kv-bg"'
        .. ' aria-hidden="true" data-loading="' .. loading
        .. '" data-decoding="' .. decoding
        .. '" style="background-image:url(&#34;' .. url .. '&#34;)"></span>'
    end,
    1)
  if count == 1 then return out end
  return source
end`,
`-- HTML img elements expose Chromium/Blink's 16x16 broken-image icon and box
-- border when a server URL fails (expired URL, offline server, or LNA block).
-- CSS text-indent/font-size only hides alt text once the img has layout size.
-- Convert the live layer to a CSS background-image span at display time for
-- both KEYVISUAL and inline scenes/assets: failed URLs paint nothing (leaving
-- the persistent Risu fallback unobscured), valid static and animated images
-- use the browser's ordinary image decoding path, Risu's hideAllImages hook
-- strips inline background-image URLs, and stored chat markup is never mutated.
local function serverLiveBgDisplayInlay(inlay, extraClass)
  local source = tostring(inlay or '')
  local replaced = false
  local out = source:gsub(
    '<img%s+([^>]-)>',
    function(attrs)
      if replaced then return nil end
      local cls = attrs:match('class="([^"]+)"')
      if cls ~= 'lb-xnai-server-live' then return nil end
      local url = attrs:match('src="([^"]+)"')
      if not url or url == '' or url:find('[%s"\\\'()\\\\<>]') then return nil end
      local loading = attrs:match('loading="([^"]+)"') or 'lazy'
      local decoding = attrs:match('decoding="([^"]+)"') or 'async'
      if (loading ~= 'lazy' and loading ~= 'eager')
        or (decoding ~= 'async' and decoding ~= 'sync') then
        return nil
      end
      replaced = true
      return '<span class="lb-xnai-server-live ' .. extraClass .. '"'
        .. ' aria-hidden="true" data-loading="' .. loading
        .. '" data-decoding="' .. decoding
        .. '" style="background-image:url(&#34;' .. url .. '&#34;)"></span>'
    end)
  if replaced then return out end
  return source
end

local function keyVisualDisplayInlay(inlay)
  return serverLiveBgDisplayInlay(inlay, 'lb-xnai-server-live-kv-bg')
end

local function inlineLiveDisplayInlay(inlay)
  return serverLiveBgDisplayInlay(inlay, 'lb-xnai-server-live-bg')
end`,
);

// 3. Ship inline and fullscreen :popover-open rules for .lb-xnai-server-live-bg
//    (and inline .lb-xnai-server-live-kv-bg) inside INLINE_DISPLAY_STYLE so
//    display remains correct even if BackgroundDom styles arrive late.
replaceLuaOnce(
`.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live{align-self:start;color:transparent;font-size:0;height:auto!important;inset:auto;margin:0!important;max-height:none!important;overflow:hidden!important;position:relative!important;text-indent:-100000px;white-space:nowrap;z-index:1}
.lb-xnai-kv{aspect-ratio:var(--lb-xnai-kv-ratio,auto);border:0;overflow:hidden;width:100%}
.lb-xnai-kv > button > .lb-xnai-server-media{aspect-ratio:var(--lb-xnai-kv-ratio,auto);display:block;line-height:0;min-height:var(--lb-xnai-media-min-height,100px);position:relative;width:100%}
.lb-xnai-kv > button > .lb-xnai-server-media > .lb-xnai-server-fallback{display:block;height:100%;position:relative;width:100%;z-index:0}
.lb-xnai-kv > button > .lb-xnai-server-media img{aspect-ratio:var(--lb-xnai-kv-ratio,auto)!important;display:block!important;height:auto!important;margin:0 auto!important;object-fit:cover!important;object-position:center 10%!important;width:100%!important}`,
`.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live{align-self:start;color:transparent;font-size:0;height:auto!important;inset:auto;margin:0!important;max-height:none!important;overflow:hidden!important;position:relative!important;text-indent:-100000px;white-space:nowrap;z-index:1}
.lb-xnai-inline-layout > button > .lb-xnai-server-media > .lb-xnai-server-live.lb-xnai-server-live-bg{align-self:stretch!important;background-position:center;background-repeat:no-repeat;background-size:cover;border-radius:.4em;display:block!important;font-size:inherit!important;height:100%!important;inset:0!important;pointer-events:none;position:absolute!important;width:100%!important;z-index:1}
.lb-xnai-kv{aspect-ratio:var(--lb-xnai-kv-ratio,auto);border:0;overflow:hidden;width:100%}
.lb-xnai-kv > button > .lb-xnai-server-media{aspect-ratio:var(--lb-xnai-kv-ratio,auto);display:block;line-height:0;min-height:var(--lb-xnai-media-min-height,100px);position:relative;width:100%}
.lb-xnai-kv > button > .lb-xnai-server-media > .lb-xnai-server-fallback{display:block;height:100%;position:relative;width:100%;z-index:0}
.lb-xnai-kv > button > .lb-xnai-server-media img{aspect-ratio:var(--lb-xnai-kv-ratio,auto)!important;display:block!important;height:auto!important;margin:0 auto!important;object-fit:cover!important;object-position:center 10%!important;width:100%!important}
.lb-xnai-kv > button > .lb-xnai-server-media > .lb-xnai-server-live.lb-xnai-server-live-kv-bg{background-position:center 10%;background-repeat:no-repeat;background-size:cover;border-radius:.5em;display:block!important;font-size:inherit!important;height:100%!important;inset:0!important;pointer-events:none;position:absolute!important;width:100%!important;z-index:1}`,
);

replaceLuaOnce(
`.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live-kv-bg{background-position:center!important;background-size:contain!important;height:100%!important;inset:0!important;position:absolute!important;width:100%!important}`,
`.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live.lb-xnai-server-live-kv-bg,.lb-xnai-shared-popover:popover-open > button .lb-xnai-server-media > .lb-xnai-server-live.lb-xnai-server-live-bg{align-self:stretch!important;background-position:center!important;background-repeat:no-repeat!important;background-size:contain!important;border-radius:.5em!important;font-size:inherit!important;height:100%!important;inset:0!important;pointer-events:none!important;position:absolute!important;width:100%!important;z-index:1}`,
);

// 4. Apply inlineLiveDisplayInlay() in renderInline() for non-KV slots.
replaceLuaOnce(
`        local displayInlay = inlay
        if not hasKnownRatio and not animated and isRecentForEager() then
          displayInlay = eagerLiveDisplayInlay(displayInlay)
        end
        local inline = h.button {`,
`        local displayInlay = inlay
        if not hasKnownRatio and not animated and isRecentForEager() then
          displayInlay = eagerLiveDisplayInlay(displayInlay)
        end
        displayInlay = inlineLiveDisplayInlay(displayInlay)
        local inline = h.button {`,
);

luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
fs.writeFileSync(bgPath, bg, 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
