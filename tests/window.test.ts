import { describe, it, expect, vi, beforeEach } from "vitest";
import { execSync } from "child_process";
import { focusWindow, buildArrangeScript } from "../src/window.js";

const mockedExecSync = vi.mocked(execSync);

describe("Window Management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Test 22
  it("focusWindow by app name generates correct osascript", async () => {
    await focusWindow({ app: "Safari" });
    expect(mockedExecSync).toHaveBeenCalled();
    const callArg = mockedExecSync.mock.calls[0][0] as string;
    expect(callArg).toContain("osascript");
    expect(callArg).toContain("Safari");
    expect(callArg).toContain("activate");
  });

  // Test 23
  it("focusWindow by title generates correct osascript", async () => {
    await focusWindow({ title: "Google" });
    expect(mockedExecSync).toHaveBeenCalled();
    const callArg = mockedExecSync.mock.calls[0][0] as string;
    expect(callArg).toContain("osascript");
    expect(callArg).toContain("Google");
  });

  // Test 24
  it("arrangeWindows side-by-side generates correct bounds", () => {
    const script = buildArrangeScript("side-by-side", ["TestApp", "Safari"], 1920, 1080);
    expect(script).toContain("0, 0, 960, 1080");
    expect(script).toContain("960, 0, 1920, 1080");
  });

  // Test 25
  it("arrangeWindows quad layout generates 4 regions", () => {
    const script = buildArrangeScript("quad", ["A1", "A2", "A3", "A4"], 1920, 1080);
    expect(script).toContain("0, 0, 960, 540");
    expect(script).toContain("960, 0, 1920, 540");
    expect(script).toContain("0, 540, 960, 1080");
    expect(script).toContain("960, 540, 1920, 1080");
  });
});
