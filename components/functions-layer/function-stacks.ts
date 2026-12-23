import type { FunctionBoxGeometry } from './function-links.js';

export type ExpandedStackLayout = {
  left: number;
  top: number;
  width: number;
  height: number;
  headerHeight: number;
  rowHeight: number;
};

export type PositionedFunction = {
  x: number;
  y: number;
};

export function groupFunctionsByPosition<T extends PositionedFunction>(
  functions: T[]
): T[][] {
  const groups = new Map<string, T[]>();

  functions.forEach(fn => {
    const key = `${fn.x}:${fn.y}`;
    const group = groups.get(key) ?? [];
    group.push(fn);
    groups.set(key, group);
  });

  return Array.from(groups.values());
}

export function getExpandedStackLayout(
  stack: FunctionBoxGeometry,
  functionCount: number,
  bounds: { height: number; visibleLeft: number; visibleRight: number }
): ExpandedStackLayout {
  const rowHeight = 1.15;
  const headerHeight = 1;
  const height = headerHeight + functionCount * rowHeight;
  const width = 5.4;
  const left =
    bounds.visibleRight - stack.right >= stack.left - bounds.visibleLeft
      ? stack.right + 0.35
      : stack.left - width - 0.35;
  const top = Math.max(
    0,
    Math.min(stack.y - height / 2, bounds.height - height)
  );

  return { left, top, width, height, headerHeight, rowHeight };
}

export function getExpandedRowGeometry(
  layout: ExpandedStackLayout,
  index: number
): FunctionBoxGeometry {
  const x = layout.left + layout.width / 2;
  const y = layout.top + layout.headerHeight + (index + 0.5) * layout.rowHeight;

  return {
    x,
    y,
    width: layout.width,
    height: layout.rowHeight,
    left: layout.left,
    right: layout.left + layout.width,
    top: y - layout.rowHeight / 2,
    bottom: y + layout.rowHeight / 2,
  };
}
