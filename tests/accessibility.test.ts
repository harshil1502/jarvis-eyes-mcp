import { describe, it, expect, vi, beforeEach } from "vitest";
import { execSync } from "child_process";
import {
  getActiveWindow,
  getUITree,
  getElement,
  getText,
  getTabs,
  listWindows,
  getMenuItems,
} from "../src/accessibility.js";
import {
  mockAXTreeOutput,
  mockWindowList,
  mockTabList,
  mockMenuItems,
} from "./setup.js";

const mockedExecSync = vi.mocked(execSync);

// Helper: set up execSync to return specific data for the next call
function mockNextAXCall(data: unknown): void {
  mockedExecSync.mockReturnValueOnce(JSON.stringify(data) as any);
}

describe("Accessibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // Test 1
  it("getActiveWindow returns text-only window info", async () => {
    mockNextAXCall(mockAXTreeOutput());

    const result = await getActiveWindow();

    expect(result).toHaveProperty("app");
    expect(result).toHaveProperty("title");
    expect(result).toHaveProperty("bounds");
    expect(result).toHaveProperty("pid");
    expect(result).toHaveProperty("focusedElement");
    expect(typeof result.app).toBe("string");
    expect(typeof result.title).toBe("string");
    expect(result.bounds).toHaveProperty("width");
    expect(result.bounds).toHaveProperty("height");
  });

  // Test 2
  it("getUITree respects maxDepth parameter", async () => {
    mockNextAXCall(mockAXTreeOutput());

    const result = await getUITree({ maxDepth: 1 });

    expect(result).toContain("AXWindow");
    expect(result).toContain("AXToolbar");
    expect(result).not.toContain("Save");
  });

  // Test 3
  it("getUITree output is under 500 tokens for typical window", async () => {
    mockNextAXCall(mockAXTreeOutput());

    const result = await getUITree({ maxDepth: 4 });
    const estimatedTokens = result.length / 4;
    expect(estimatedTokens).toBeLessThan(500);
  });

  // Test 4
  it("getElement returns element by path suffix", async () => {
    mockNextAXCall(mockAXTreeOutput());

    const result = await getElement("AXButton[Save]");

    expect(result).toBeDefined();
    expect(result!.role).toBe("AXButton");
    expect(result!.title).toBe("Save");
  });

  // Test 5
  it("getText extracts all visible text from window", async () => {
    mockNextAXCall(mockAXTreeOutput());

    const result = await getText();

    expect(result).toContain("Hello World");
    expect(result).toContain("Line 1, Col 1");
  });

  // Test 6
  it("getTabs returns tab list for browser-like apps", async () => {
    mockNextAXCall(mockTabList());

    const result = await getTabs();

    expect(result).toBeInstanceOf(Array);
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toHaveProperty("title");
    expect(result[0]).toHaveProperty("active");
    expect(result[0]).toHaveProperty("index");
  });

  // Test 7
  it("listWindows returns all visible windows", async () => {
    mockNextAXCall(mockWindowList());

    const result = await listWindows();

    expect(result).toBeInstanceOf(Array);
    expect(result.length).toBe(3);
    expect(result[0]).toHaveProperty("app");
    expect(result[0]).toHaveProperty("title");
    expect(result[0]).toHaveProperty("bounds");
    expect(result[0]).toHaveProperty("minimized");
  });

  // Test 8
  it("getMenuItems returns menu structure with shortcuts", async () => {
    mockNextAXCall(mockMenuItems());

    const result = await getMenuItems();

    expect(result).toBeInstanceOf(Array);
    expect(result.length).toBeGreaterThan(0);
    const fileMenu = result.find((m) => m.title === "File");
    expect(fileMenu).toBeDefined();
    expect(fileMenu!.children.length).toBeGreaterThan(0);
    expect(fileMenu!.children[0]).toHaveProperty("shortcut");
  });
});
