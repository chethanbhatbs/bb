import { describe, expect, it } from "vitest";
import { makeSidebarThread } from "./fixtures.js";
import {
  createManualThreadComparator,
  mergeManualThreadOrder,
  moveIdNextTo,
} from "./manual-thread-order.js";
import {
  parsePreferenceValue,
  getPreferenceDefault,
} from "../../shared/preferences.js";

function thread(id: string, latestAttentionAt = 1) {
  return makeSidebarThread({ id, latestAttentionAt, createdAt: 1 });
}

describe("createManualThreadComparator", () => {
  it("orders listed threads by the saved order", () => {
    const sorted = [thread("a"), thread("b"), thread("c")].sort(
      createManualThreadComparator(["c", "a", "b"]),
    );
    expect(sorted.map((t) => t.id)).toEqual(["c", "a", "b"]);
  });

  it("puts unlisted threads first, newest updated first", () => {
    const sorted = [
      thread("listed", 99),
      thread("old-new", 5),
      thread("new-new", 10),
    ].sort(createManualThreadComparator(["listed"]));
    expect(sorted.map((t) => t.id)).toEqual(["new-new", "old-new", "listed"]);
  });

  it("ignores the run status that the updated sort uses", () => {
    const active = makeSidebarThread({ id: "active", status: "active" });
    const sorted = [active, thread("idle")].sort(
      createManualThreadComparator(["idle", "active"]),
    );
    expect(sorted.map((t) => t.id)).toEqual(["idle", "active"]);
  });
});

describe("moveIdNextTo", () => {
  it("moves an id before a target", () => {
    expect(moveIdNextTo(["a", "b", "c"], "c", "a", "before")).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  it("moves an id after a target", () => {
    expect(moveIdNextTo(["a", "b", "c"], "a", "c", "after")).toEqual([
      "b",
      "c",
      "a",
    ]);
  });

  it("returns null when nothing changes or an id is missing", () => {
    expect(moveIdNextTo(["a", "b"], "a", "b", "before")).toBeNull();
    expect(moveIdNextTo(["a", "b"], "a", "a", "after")).toBeNull();
    expect(moveIdNextTo(["a", "b"], "x", "a", "after")).toBeNull();
  });
});

describe("mergeManualThreadOrder", () => {
  it("puts the reordered list first and keeps the rest of the order", () => {
    expect(
      mergeManualThreadOrder(
        ["s1", "a", "s2", "b"],
        ["b", "a"],
        new Set(["a", "b", "s1", "s2"]),
      ),
    ).toEqual(["b", "a", "s1", "s2"]);
  });

  it("drops ids that no longer exist and duplicates", () => {
    expect(
      mergeManualThreadOrder(["gone", "a", "a"], ["a"], new Set(["a"])),
    ).toEqual(["a"]);
  });
});

describe("manual sort preferences", () => {
  it("accepts manual as a chronological sort", () => {
    expect(parsePreferenceValue("chronologicalSort", "manual")).toEqual({
      success: true,
      value: "manual",
    });
  });

  it("stores the manual thread order as a list of ids, empty by default", () => {
    expect(getPreferenceDefault("manualThreadOrder")).toEqual([]);
    expect(parsePreferenceValue("manualThreadOrder", ["a", "b"])).toEqual({
      success: true,
      value: ["a", "b"],
    });
    expect(parsePreferenceValue("manualThreadOrder", [""]).success).toBe(false);
  });
});
