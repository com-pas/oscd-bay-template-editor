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
