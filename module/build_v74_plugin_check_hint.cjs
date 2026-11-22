'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { extractCharx, reassembleCharx } = require('./.local-tools/risuai-charx-toolkit/scripts/folder-io');
const luaparse = require('./.local-tools/risuai-charx-toolkit/scripts/node_modules/luaparse');

const source = process.argv[2] && path.resolve(process.argv[2]);
if (!source) throw new Error('Usage: node build_v74_plugin_check_hint.cjs <new-source-folder>');
const previous = path.join(__dirname, '라이트보드 삽화 soya-v73.module.charx');
const artifact = path.join(__dirname, '라이트보드 삽화 soya-v74.module.charx');
if (fs.existsSync(source) || fs.existsSync(artifact)) {
  throw new Error('Source folder and release artifact must be new.');
}

extractCharx(previous, source);
const modulePath = path.join(source, 'module.json');
const cardPath = path.join(source, 'card.json');
const data = JSON.parse(
  fs.readFileSync(modulePath, 'utf8')
    .replaceAll('soya-v73', 'soya-v74')
    .replaceAll('삽화 v73', '삽화 v74'),
);
const card = JSON.parse(
  fs.readFileSync(cardPath, 'utf8')
    .replaceAll('soya-v73', 'soya-v74')
    .replaceAll('삽화 v73', '삽화 v74'),
);

let lua = data.module.trigger[0].effect[0].code;

function replaceOnce(before, after) {
  if (lua.split(before).length !== 2) {
    throw new Error('Unexpected source around: ' + before.slice(0, 120));
  }
  lua = lua.replace(before, () => after);
}

replaceOnce(
`local IMAGE_REQUEST_ERROR = '[Risu 이미지 생성 경로 실패]\\n'
  .. '모듈 서버 연결 확인: 통과\\n'
  .. '확인: Risu 설정 → 이미지 생성 → Stable Diffusion WebUI의 WebUI URL\\n'
  .. '주소가 맞으면 아래 원인과 서버 생성·Risu 이미지 저장 오류를 확인하세요.\\n원인: '`,
`local IMAGE_REQUEST_ERROR = '[삽화 요청 실패 - Risu 이미지 생성 설정 확인 필요]\\n\\n'
  .. '플러그인 서버 연결은 정상이지만, Risu의 이미지 생성 요청이 실패했습니다.\\n'
  .. '두 곳의 주소가 다르거나 공급자·Workflow 설정이 빠져 있을 가능성이 높습니다.\\n\\n'
  .. '■ 플러그인에서 주소 확인 방법\\n'
  .. '1. Risu 설정 → 플러그인 → 「soya comfy 플러그인」 열기\\n'
  .. '2. 「메인」 탭의 「RISU 이미지 생성 주소 비교」로 이동\\n'
  .. '3. 「최근 전송 주소 확인」 버튼을 눌러 두 주소가 같은지 확인\\n'
  .. '   · 주소 다름 → 「플러그인 주소 복사」 후 아래 위치에 붙여넣기\\n'
  .. '   · 공급자 다름 → 아래 위치에서 공급자를 ComfyUI로 변경\\n\\n'
  .. '■ Risu 설정 위치\\n'
  .. '설정 → 기타 봇 → 이미지 생성 → 이미지 생성 공급자(ComfyUI) → ComfyUI 요청 URL\\n\\n'
  .. '주소가 일치하는데도 실패하면 서버(ComfyUI) 생성 오류나 Timeout 설정을 확인하세요.'

local function formatImageRequestError(err)
  local raw = tostring(err or '')
  local firstLine = (raw:match('^([^\\r\\n]+)') or raw):gsub('^%s+', ''):gsub('%s+$', '')
  local detail = ''
  if firstLine == ''
      or firstLine:find('Error: Image generation failed', 1, true)
      or firstLine:find('invalid initial image result', 1, true)
      or firstLine:find('invalid image result', 1, true)
      or firstLine:find('invalid slot result', 1, true)
      or firstLine:find('invalid edited image result', 1, true)
      or firstLine:find('invalid asset reroll result', 1, true)
      or firstLine:find('cached result missing for manifest slot', 1, true) then
    detail = 'Risu에서 이미지 결과를 받지 못했습니다.'
  else
    detail = safeLogValue(firstLine)
  end
  return IMAGE_REQUEST_ERROR .. '\\n\\n상세: ' .. detail
end

local function formatOperationError(isImageRequest, fallbackPrefix, err)
  local raw = tostring(err or '')
  if raw:find(IMAGE_REQUEST_ERROR, 1, true) == 1 then
    return raw
  end
  if isImageRequest then
    return formatImageRequestError(raw)
  end
  return fallbackPrefix .. safeLogValue(err)
end`,
);

replaceOnce(
`  alertError(tid, '[모듈 서버 주소 연결 실패]\\n'
    .. '확인: SOYA 삽화 → 서버 연결 → 서버 HTTPS 주소\\n'
    .. '플러그인을 사용하면 대시보드에서 주소를 저장하고 연결을 확인하세요.\\n'
    .. 'Risu WebUI URL: 미확인 (모듈 연결 단계에서 중단)\\n원인: ' .. message)`,
`  alertError(tid, '[서버 주소 연결 실패]\\n\\n'
    .. '플러그인에 저장된 서버 HTTPS 주소로 연결하지 못했습니다.\\n\\n'
    .. '■ 확인 방법\\n'
    .. '1. Risu 설정 → 플러그인 → 「soya comfy 플러그인」 → 「메인」 탭\\n'
    .. '2. 「서버 HTTPS 주소」 입력 후 「저장 및 연결 확인」 클릭\\n'
    .. '   (플러그인 미사용 시: 모듈 설정 → SOYA 삽화 → 서버 연결 → 서버 HTTPS 주소)\\n\\n'
    .. '원인: ' .. message)`,
);

replaceOnce(
`    end, function(err)
      return (receiving and IMAGE_REQUEST_ERROR or "") .. debug.traceback(tostring(err), 2)
    end)`,
`    end, function(err)
      print(debug.traceback(tostring(err), 2))
      if receiving then
        return formatImageRequestError(err)
      end
      return debug.traceback(tostring(err), 2)
    end)`,
);

replaceOnce(
  `alertNormal(tid, (location == 'EASY_EDIT_SEND' and IMAGE_REQUEST_ERROR or '편하게 수정 중 오류가 발생했습니다.\\n') .. safeLogValue(err))`,
  `alertNormal(tid, formatOperationError(location == 'EASY_EDIT_SEND', '편하게 수정 중 오류가 발생했습니다.\\n', err))`,
);
replaceOnce(
  `alertNormal(tid, (location == 'GENERATE_SLOT_SEND' and IMAGE_REQUEST_ERROR or '현재 이미지 전체 생성 중 오류가 발생했습니다.\\n') .. safeLogValue(err))`,
  `alertNormal(tid, formatOperationError(location == 'GENERATE_SLOT_SEND', '현재 이미지 전체 생성 중 오류가 발생했습니다.\\n', err))`,
);
replaceOnce(
`    alertNormal(tid, (location == 'ASSET_REROLL_SEND' and IMAGE_REQUEST_ERROR or '에셋 리롤 중 오류가 발생했습니다. 기존 표시를 유지합니다.\\n')
      .. safeLogValue(err))`,
`    alertNormal(tid, formatOperationError(location == 'ASSET_REROLL_SEND', '에셋 리롤 중 오류가 발생했습니다. 기존 표시를 유지합니다.\\n', err))`,
);
replaceOnce(
  `alertNormal(tid, (errorLocation == 'GENERATE_ALL_SEND' and IMAGE_REQUEST_ERROR or '현재 응답 전체 생성 중 오류가 발생했습니다. 재생성으로 자동 전환하지 않습니다.\\n') .. safeLogValue(err))`,
  `alertNormal(tid, formatOperationError(errorLocation == 'GENERATE_ALL_SEND', '현재 응답 전체 생성 중 오류가 발생했습니다. 재생성으로 자동 전환하지 않습니다.\\n', err))`,
);
replaceOnce(
  `alertNormal(tid, (errorLocation == 'BATCH_SEND' and IMAGE_REQUEST_ERROR or '삽화 전체 생성/재생성 중 오류가 발생했습니다.\\n') .. safeLogValue(err))`,
  `alertNormal(tid, formatOperationError(errorLocation == 'BATCH_SEND', '삽화 전체 생성/재생성 중 오류가 발생했습니다.\\n', err))`,
);
replaceOnce(
  `alertNormal(tid, (errorLocation == 'BATCH_SEND' and IMAGE_REQUEST_ERROR or '삽화 서버 일괄 생성 중 오류가 발생했습니다.\\n') .. safeLogValue(err))`,
  `alertNormal(tid, formatOperationError(errorLocation == 'BATCH_SEND', '삽화 서버 일괄 생성 중 오류가 발생했습니다.\\n', err))`,
);

replaceOnce(
`  if mode == 'off' then
    alertNormal(tid, '삽화 작동 모드를 자동 또는 수동으로 설정해주세요.')
    return
  end
  if running then
    stage(run, '90', 'ERROR', 'location=OUTPUT_ENTER message=already running')
    return
  end
  local serverEndpoint = ensureServerConnection(tid, run)
  if not serverEndpoint then return end

  local fullChat = getFullChat(tid) or {}
  stage(run, '11', 'CHAT_SCAN', 'total=' .. tostring(#fullChat))
  local targetLuaIndex = tonumber(targetChatIndex) and (tonumber(targetChatIndex) + 1) or nil
  local target = targetLuaIndex and fullChat[targetLuaIndex] or nil
  if not target or target.role ~= 'char' then
    stage(run, '90', 'ERROR', 'location=TARGET_FOUND message=target chat not found')
    return
  end

  local targetSource = removeIllustrationNodes(target.data or '')
  local body = stripContext(targetSource, tid)
  if body == '' then
    stage(run, '90', 'ERROR', 'location=TARGET_FOUND message=filtered body empty')
    return
  end`,
`  if mode == 'off' then
    alertNormal(tid, '삽화 작동 모드를 자동 또는 수동으로 설정해주세요.')
    return
  end
  if running then
    stage(run, '90', 'ERROR', 'location=OUTPUT_ENTER message=already running')
    alertNormal(tid, '이전 삽화 요청이 아직 끝나지 않아 새 요청을 시작할 수 없습니다.\\n\\n'
      .. '■ 해결 방법\\n'
      .. '1. 「soya comfy 플러그인」 → 「히스토리」 탭에서 대기·진행 중인 작업을 「취소」하세요.\\n'
      .. '2. 서버를 재시작했거나 진행 중인 작업이 없는데도 계속 이 안내가 뜨면 Risu 화면을 새로고침(F5)하세요.')
    return
  end
  local serverEndpoint = ensureServerConnection(tid, run)
  if not serverEndpoint then return end

  local fullChat = getFullChat(tid) or {}
  stage(run, '11', 'CHAT_SCAN', 'total=' .. tostring(#fullChat))
  local targetLuaIndex = tonumber(targetChatIndex) and (tonumber(targetChatIndex) + 1) or nil
  local target = targetLuaIndex and fullChat[targetLuaIndex] or nil
  if not target or target.role ~= 'char' then
    stage(run, '90', 'ERROR', 'location=TARGET_FOUND message=target chat not found')
    alertNormal(tid, '삽화를 생성할 대상 캐릭터 답장을 찾지 못했습니다.')
    return
  end

  local targetSource = removeIllustrationNodes(target.data or '')
  local body = stripContext(targetSource, tid)
  if body == '' then
    stage(run, '90', 'ERROR', 'location=TARGET_FOUND message=filtered body empty')
    alertNormal(tid, '제거 패턴 적용 후 삽화를 생성할 본문이 비어 있습니다. 모듈의 제거 패턴 설정을 확인하세요.')
    return
  end`,
);

luaparse.parse(lua, { luaVersion: '5.3' });
data.module.trigger[0].effect[0].code = lua;
fs.writeFileSync(modulePath, JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(cardPath, JSON.stringify(card, null, 2), 'utf8');
reassembleCharx(source, artifact);
console.log('Created ' + artifact);
