/** Keep a fixed popup adjacent to its trigger and inside the visible viewport. */
export function getAdminSelectPosition(rect, contentHeight, viewport) {
  const { width: viewportWidth, height: viewportHeight, offsetLeft = 0, offsetTop = 0 } = viewport;
  const margin = 8;
  const gap = 7;
  const desiredHeight = Math.min(290, contentHeight + 2);
  const below = Math.max(0, offsetTop + viewportHeight - rect.bottom - gap - margin);
  const above = Math.max(0, rect.top - offsetTop - gap - margin);
  const flip = desiredHeight > below && above > below;
  const maxHeight = Math.max(1, Math.min(290, flip ? above : below));
  const height = Math.min(desiredHeight, maxHeight);
  const width = Math.min(Math.max(180, rect.width), Math.max(1, viewportWidth - 2 * margin));
  const left = Math.max(offsetLeft + margin, Math.min(rect.left, offsetLeft + viewportWidth - margin - width));
  const idealTop = flip ? rect.top - gap - height : rect.bottom + gap;
  const top = Math.max(offsetTop + margin, Math.min(idealTop, offsetTop + viewportHeight - margin - height));
  return { left, top, width, maxHeight };
}
