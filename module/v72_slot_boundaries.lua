local DRAW_POINT = '[DRAW POINT]'

local function drawPointBoundaries(text)
  local source, boundaries, cursor = tostring(text or ''), {}, 1
  while true do
    local first, last = source:find(DRAW_POINT, cursor, true)
    if not first then break end
    cursor = last + 1
    while first > 1 and source:sub(first - 1, first - 1):match('%s') do first = first - 1 end
    while last < #source and source:sub(last + 1, last + 1):match('%s') do last = last + 1 end
    boundaries[#boundaries + 1] = { first = first, last = last, drawPoint = true }
  end
  return boundaries
end

local function selectSlotBoundaries(text, limit, paragraphOnly)
  local paragraphs = boundariesOutsideProtectedSpans(
    text, paragraphBoundaries(text), 'paragraph')
  local needsCoverage = not paragraphOnly and boundaryCoverageNeeded(text, paragraphs, limit)
  local boundaries = paragraphs
  if needsCoverage then
    local sentences = boundariesOutsideProtectedSpans(
      text, sentenceBoundaries(text), 'sentence')
    boundaries = mergeBoundaries(paragraphs, sentences)
  end
  local drawPoints = drawPointBoundaries(text)
  if #drawPoints > 0 then
    boundaries = mergeBoundaries(boundaries, drawPoints)
    local marked, automatic = {}, {}
    for _, boundary in ipairs(boundaries) do
      local list = boundary.drawPoint and marked or automatic
      list[#list + 1] = boundary
    end
    -- Keep explicit positions when compressing; remaining capacity stays automatic.
    local selected = evenlySelectedBoundaries(marked, limit)
    local remaining = limit - #selected
    if remaining > 0 then
      local extra = needsCoverage
        and positionSelectedBoundaries(automatic, remaining, #tostring(text or ''))
        or evenlySelectedBoundaries(automatic, remaining)
      selected = mergeBoundaries(selected, extra)
    end
    return selected, #boundaries, needsCoverage
  end
  local selected = needsCoverage
    and positionSelectedBoundaries(boundaries, limit, #tostring(text or ''))
    or evenlySelectedBoundaries(boundaries, limit)
  return selected, #boundaries, needsCoverage
end
