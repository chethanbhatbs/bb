import {
  compareStandardThreads,
  type ThreadComparator,
} from "./project-thread-groups.js";
import type { SidebarThread } from "./sidebar-thread.js";

export function createManualThreadComparator(
  order: readonly string[],
): ThreadComparator {
  const indexById = new Map<string, number>();
  order.forEach((id, index) => {
    if (!indexById.has(id)) indexById.set(id, index);
  });
  return (left: SidebarThread, right: SidebarThread) => {
    const leftIndex = indexById.get(left.id);
    const rightIndex = indexById.get(right.id);
    if (leftIndex === undefined && rightIndex === undefined) {
      return compareStandardThreads(left, right);
    }
    if (leftIndex === undefined) return -1;
    if (rightIndex === undefined) return 1;
    return leftIndex - rightIndex;
  };
}

export function moveIdNextTo(
  ids: readonly string[],
  activeId: string,
  targetId: string,
  placement: "before" | "after",
): string[] | null {
  if (activeId === targetId) return null;
  if (!ids.includes(activeId) || !ids.includes(targetId)) return null;
  const remaining = ids.filter((id) => id !== activeId);
  const targetIndex = remaining.indexOf(targetId);
  const insertIndex = placement === "before" ? targetIndex : targetIndex + 1;
  const next = [
    ...remaining.slice(0, insertIndex),
    activeId,
    ...remaining.slice(insertIndex),
  ];
  return next.every((id, index) => id === ids[index]) ? null : next;
}

export function mergeManualThreadOrder(
  previous: readonly string[],
  reorderedIds: readonly string[],
  existingIds: ReadonlySet<string>,
): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of [...reorderedIds, ...previous]) {
    if (seen.has(id) || !existingIds.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}
