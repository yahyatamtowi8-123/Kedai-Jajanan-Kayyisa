export interface FloatingPosition {
  x: number;
  y: number;
}

export interface RectSize {
  width: number;
  height: number;
}

export function clampFloatingPosition(params: {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  margin?: number;
}): FloatingPosition {
  const {
    x,
    y,
    width,
    height,
    viewportWidth,
    viewportHeight,
    margin = 8,
  } = params;

  const maxX = Math.max(margin, viewportWidth - width - margin);
  const maxY = Math.max(margin, viewportHeight - height - margin);

  return {
    x: Math.round(Math.min(Math.max(x, margin), maxX)),
    y: Math.round(Math.min(Math.max(y, margin), maxY)),
  };
}

export function getDefaultFloatingPosition(params: {
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  bottomMargin?: number;
}): FloatingPosition {
  const {
    width,
    height,
    viewportWidth,
    viewportHeight,
    bottomMargin = 12,
  } = params;

  return clampFloatingPosition({
    x: (viewportWidth - width) / 2,
    y: viewportHeight - height - bottomMargin,
    width,
    height,
    viewportWidth,
    viewportHeight,
  });
}

export function computePopoverAnchor(params: {
  dockRect: { left: number; top: number; width: number; height: number } | null;
  popoverWidth: number;
  popoverHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  gap?: number;
  margin?: number;
}): FloatingPosition {
  const {
    dockRect,
    popoverWidth,
    popoverHeight,
    viewportWidth,
    viewportHeight,
    gap = 10,
    margin = 12,
  } = params;

  if (!dockRect) {
    return clampFloatingPosition({
      x: (viewportWidth - popoverWidth) / 2,
      y: viewportHeight - popoverHeight - 72,
      width: popoverWidth,
      height: popoverHeight,
      viewportWidth,
      viewportHeight,
      margin,
    });
  }

  const dockCenterX = dockRect.left + dockRect.width / 2;
  const dockCenterY = dockRect.top + dockRect.height / 2;
  const placeAbove = dockCenterY > viewportHeight / 2;

  const preferredX = dockCenterX - popoverWidth / 2;
  const preferredY = placeAbove
    ? dockRect.top - popoverHeight - gap
    : dockRect.top + dockRect.height + gap;

  return clampFloatingPosition({
    x: preferredX,
    y: preferredY,
    width: popoverWidth,
    height: popoverHeight,
    viewportWidth,
    viewportHeight,
    margin,
  });
}

export function loadSavedFloatingPosition(storageKey: string): FloatingPosition | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FloatingPosition>;
    if (
      typeof parsed?.x === 'number' &&
      Number.isFinite(parsed.x) &&
      typeof parsed?.y === 'number' &&
      Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveFloatingPosition(storageKey: string, pos: FloatingPosition): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(pos));
  } catch {
    // Abaikan jika storage terbatas
  }
}
