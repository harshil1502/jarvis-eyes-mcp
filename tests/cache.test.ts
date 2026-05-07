import { describe, it, expect, beforeEach } from "vitest";
import { UIStateCache, computeHash, diffStates } from "../src/cache.js";
import type { UIState, UIElement } from "../src/types.js";

function makeElement(overrides: Partial<UIElement> = {}): UIElement {
  return {
    role: "AXButton",
    title: "Test",
    value: "",
    description: "",
    bounds: { x: 0, y: 0, width: 100, height: 30 },
    children: [],
    enabled: true,
    focused: false,
    path: "AXWindow/AXButton[Test]",
    ...overrides,
  };
}

function makeState(overrides: Partial<UIState> = {}): UIState {
  const elements = overrides.elements ?? [makeElement()];
  return {
    timestamp: Date.now(),
    activeApp: "TestApp",
    activeWindow: "Test Window",
    elements,
    hash: computeHash(elements),
    ...overrides,
  };
}

describe("Cache", () => {
  let cache: UIStateCache;

  beforeEach(() => {
    cache = new UIStateCache({ ttlMs: 1000 });
  });

  // Test 9
  it("cache hit returns same state for identical reads", () => {
    const state = makeState();
    cache.set("test-key", state);
    const cached = cache.get("test-key");
    expect(cached).toBeDefined();
    expect(cached!.hash).toBe(state.hash);
    expect(cached!.activeApp).toBe("TestApp");
  });

  // Test 10
  it("cache invalidation on explicit clear", () => {
    const state = makeState();
    cache.set("test-key", state);
    cache.invalidate("test-key");
    expect(cache.get("test-key")).toBeUndefined();
  });

  // Test 11
  it("diff detects new elements", () => {
    const prev = makeState({
      elements: [makeElement({ title: "A", path: "AXWindow/AXButton[A]" })],
    });
    const current = makeState({
      elements: [
        makeElement({ title: "A", path: "AXWindow/AXButton[A]" }),
        makeElement({ title: "B", path: "AXWindow/AXButton[B]" }),
      ],
    });
    const diff = diffStates(prev, current);
    expect(diff.added.length).toBe(1);
    expect(diff.added[0].title).toBe("B");
    expect(diff.removed.length).toBe(0);
  });

  // Test 12
  it("diff detects removed elements", () => {
    const prev = makeState({
      elements: [
        makeElement({ title: "A", path: "AXWindow/AXButton[A]" }),
        makeElement({ title: "B", path: "AXWindow/AXButton[B]" }),
      ],
    });
    const current = makeState({
      elements: [makeElement({ title: "A", path: "AXWindow/AXButton[A]" })],
    });
    const diff = diffStates(prev, current);
    expect(diff.removed.length).toBe(1);
    expect(diff.removed[0].title).toBe("B");
  });

  // Test 13
  it("diff detects changed values", () => {
    const prev = makeState({
      elements: [makeElement({ title: "Price", value: "4746.50", path: "AXWindow/AXTextField[Price]" })],
    });
    const current = makeState({
      elements: [makeElement({ title: "Price", value: "4750.00", path: "AXWindow/AXTextField[Price]" })],
    });
    const diff = diffStates(prev, current);
    expect(diff.changed.length).toBe(1);
    expect(diff.changed[0].field).toBe("value");
    expect(diff.changed[0].oldValue).toBe("4746.50");
    expect(diff.changed[0].newValue).toBe("4750.00");
  });

  // Test 14
  it("diff returns empty for unchanged state", () => {
    const state = makeState();
    const diff = diffStates(state, state);
    expect(diff.added.length).toBe(0);
    expect(diff.removed.length).toBe(0);
    expect(diff.changed.length).toBe(0);
    expect(diff.unchangedCount).toBe(state.elements.length);
  });

  // Test 15
  it("cache entry expires after TTL", async () => {
    const shortCache = new UIStateCache({ ttlMs: 50 });
    shortCache.set("test-key", makeState());
    expect(shortCache.get("test-key")).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(shortCache.get("test-key")).toBeUndefined();
  });
});
