import { describe, it, expect, vi, beforeEach } from "vitest";
import { execSync } from "child_process";
import {
  screenshotRegion,
  screenshotElement,
  buildScreencaptureArgs,
} from "../src/screen.js";

const mockedExecSync = vi.mocked(execSync);

// fs is mocked globally in setup.ts (readFileSync, unlinkSync, existsSync)

describe("Screen / Screenshots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Test 26
  it("buildScreencaptureArgs generates correct flags for region", () => {
    const args = buildScreencaptureArgs({ x: 100, y: 200, width: 400, height: 300 });
    expect(args).toContain("-R100,200,400,300");
    expect(args).toContain("-t");
    expect(args).toContain("png");
  });

  // Test 27
  it("screenshotRegion calls screencapture with correct region", async () => {
    mockedExecSync.mockReturnValueOnce(Buffer.from("") as any);

    const result = await screenshotRegion({ x: 0, y: 0, width: 500, height: 400 });

    expect(result).toHaveProperty("base64");
    expect(result).toHaveProperty("width", 500);
    expect(result).toHaveProperty("height", 400);
    expect(result).toHaveProperty("format", "png");
    expect(mockedExecSync).toHaveBeenCalled();
  });

  // Test 28
  it("screenshotElement uses element bounds for capture", async () => {
    mockedExecSync.mockReturnValueOnce(Buffer.from("") as any);

    const element = {
      role: "AXImage",
      title: "Chart",
      value: "",
      description: "",
      bounds: { x: 50, y: 100, width: 800, height: 600 },
      children: [] as any[],
      enabled: true,
      focused: false,
      path: "AXWindow/AXImage[Chart]",
    };

    const result = await screenshotElement(element);
    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
    expect(mockedExecSync).toHaveBeenCalled();
  });
});
