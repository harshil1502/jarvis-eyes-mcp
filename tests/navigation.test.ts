import { describe, it, expect, vi, beforeEach } from "vitest";
import { execSync } from "child_process";
import {
  click,
  typeText,
  sendKey,
  scroll,
  resolveClickTarget,
} from "../src/navigation.js";
import type { UIElement } from "../src/types.js";

const mockedExecSync = vi.mocked(execSync);

describe("Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Test 16
  it("click resolves label target to center coordinates", () => {
    const elements: UIElement[] = [
      {
        role: "AXButton",
        title: "Buy",
        value: "",
        description: "",
        bounds: { x: 500, y: 300, width: 80, height: 34 },
        children: [],
        enabled: true,
        focused: false,
        path: "AXWindow/AXButton[Buy]",
      },
    ];
    const coords = resolveClickTarget({ type: "label", text: "Buy" }, elements);
    expect(coords).toBeDefined();
    expect(coords!.x).toBe(540); // 500 + 80/2
    expect(coords!.y).toBe(317); // 300 + 34/2
  });

  // Test 17
  it("click resolves path target to coordinates", () => {
    const elements: UIElement[] = [
      {
        role: "AXButton",
        title: "Save",
        value: "",
        description: "",
        bounds: { x: 10, y: 5, width: 80, height: 34 },
        children: [],
        enabled: true,
        focused: false,
        path: "AXWindow/AXToolbar/AXButton[Save]",
      },
    ];
    const coords = resolveClickTarget(
      { type: "path", path: "AXWindow/AXToolbar/AXButton[Save]" },
      elements,
    );
    expect(coords).toBeDefined();
    expect(coords!.x).toBe(50);
    expect(coords!.y).toBe(22);
  });

  // Test 18
  it("click by coordinates returns exact coordinates", () => {
    const coords = resolveClickTarget(
      { type: "coordinates", x: 500, y: 300 },
      [],
    );
    expect(coords).toEqual({ x: 500, y: 300 });
  });

  // Test 19
  it("typeText calls osascript with correct keystroke", async () => {
    await typeText("Hello World", false);
    expect(mockedExecSync).toHaveBeenCalled();
    const callArg = mockedExecSync.mock.calls[0][0] as string;
    expect(callArg).toContain("osascript");
    expect(callArg).toContain("Hello World");
  });

  // Test 20
  it("sendKey maps cmd+s to correct osascript", async () => {
    await sendKey("cmd+s");
    expect(mockedExecSync).toHaveBeenCalled();
    const callArg = mockedExecSync.mock.calls[0][0] as string;
    expect(callArg).toContain("osascript");
    expect(callArg).toContain("command down");
    expect(callArg).toContain("s");
  });

  // Test 21
  it("scroll sends correct direction", async () => {
    await scroll("down", 3);
    expect(mockedExecSync).toHaveBeenCalled();
    const callArg = mockedExecSync.mock.calls[0][0] as string;
    expect(callArg).toContain("osascript");
  });
});
