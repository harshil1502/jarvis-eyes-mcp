import { vi } from "vitest";

// Mock execSync and execFileSync for all tests
vi.mock("child_process", async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import("child_process");
  return {
    ...actual,
    execSync: vi.fn((cmd: string) => {
      if (typeof cmd === "string" && cmd.includes("screencapture")) {
        return Buffer.from("");
      }
      // JXA accessibility tree calls route through execSync with osascript -l JavaScript
      if (typeof cmd === "string" && cmd.includes("ax-tree.js")) {
        return JSON.stringify(mockAXTreeOutput());
      }
      if (typeof cmd === "string" && cmd.includes("osascript")) {
        return "mock-osascript-result";
      }
      return "";
    }),
    execFileSync: vi.fn((file: string, _args?: readonly string[]) => {
      if (file.includes("ax-tree")) {
        return JSON.stringify(mockAXTreeOutput());
      }
      if (file.includes("ax-element")) {
        return JSON.stringify(mockAXElementOutput());
      }
      return "";
    }),
    existsSync: vi.fn(() => false), // Swift binary doesn't exist in tests
  };
});

// Also mock fs.existsSync so useSwiftBinary() returns false in tests
vi.mock("fs", async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import("fs");
  return {
    ...actual,
    existsSync: vi.fn((path: string) => {
      // Swift binary doesn't exist in test environment
      if (typeof path === "string" && path.includes("ax-tree") && !path.includes(".js")) {
        return false;
      }
      return actual.existsSync(path);
    }),
    readFileSync: vi.fn((path: unknown) => {
      // For screenshot tests
      return Buffer.from("fake-png-data");
    }),
    unlinkSync: vi.fn(),
  };
});

export function mockAXTreeOutput() {
  return {
    pid: 1234,
    app: "TestApp",
    tree: {
      role: "AXWindow",
      title: "Test Window",
      value: "",
      description: "",
      position: { x: 0, y: 0 },
      size: { width: 1920, height: 1080 },
      enabled: true,
      focused: true,
      children: [
        {
          role: "AXToolbar",
          title: "Toolbar",
          value: "",
          description: "",
          position: { x: 0, y: 0 },
          size: { width: 1920, height: 44 },
          enabled: true,
          focused: false,
          children: [
            {
              role: "AXButton",
              title: "Save",
              value: "",
              description: "Save document",
              position: { x: 10, y: 5 },
              size: { width: 80, height: 34 },
              enabled: true,
              focused: false,
              children: [],
            },
            {
              role: "AXButton",
              title: "Open",
              value: "",
              description: "Open file",
              position: { x: 100, y: 5 },
              size: { width: 80, height: 34 },
              enabled: true,
              focused: false,
              children: [],
            },
          ],
        },
        {
          role: "AXTextArea",
          title: "Editor",
          value: "Hello World",
          description: "Main editor",
          position: { x: 0, y: 44 },
          size: { width: 1920, height: 1000 },
          enabled: true,
          focused: true,
          children: [],
        },
        {
          role: "AXGroup",
          title: "StatusBar",
          value: "",
          description: "",
          position: { x: 0, y: 1044 },
          size: { width: 1920, height: 36 },
          enabled: true,
          focused: false,
          children: [
            {
              role: "AXStaticText",
              title: "",
              value: "Line 1, Col 1",
              description: "",
              position: { x: 10, y: 1050 },
              size: { width: 100, height: 20 },
              enabled: true,
              focused: false,
              children: [],
            },
          ],
        },
      ],
    },
  };
}

export function mockAXElementOutput() {
  return {
    role: "AXButton",
    title: "Save",
    value: "",
    description: "Save document",
    position: { x: 10, y: 5 },
    size: { width: 80, height: 34 },
    enabled: true,
    focused: false,
    children: [],
  };
}

export function mockWindowList() {
  return [
    {
      app: "TestApp",
      title: "Test Window",
      bounds: { x: 0, y: 0, width: 1920, height: 1080 },
      pid: 1234,
      minimized: false,
      focused: true,
    },
    {
      app: "Safari",
      title: "Google",
      bounds: { x: 100, y: 100, width: 1200, height: 800 },
      pid: 5678,
      minimized: false,
      focused: false,
    },
    {
      app: "Terminal",
      title: "zsh",
      bounds: { x: 200, y: 200, width: 800, height: 600 },
      pid: 9012,
      minimized: true,
      focused: false,
    },
  ];
}

export function mockTabList() {
  return [
    { title: "Google", url: "https://google.com", active: true, index: 0 },
    { title: "GitHub", url: "https://github.com", active: false, index: 1 },
    { title: "Stack Overflow", url: "https://stackoverflow.com", active: false, index: 2 },
  ];
}

export function mockMenuItems() {
  return [
    {
      title: "File",
      shortcut: "",
      enabled: true,
      children: [
        { title: "New", shortcut: "Cmd+N", enabled: true, children: [] },
        { title: "Open", shortcut: "Cmd+O", enabled: true, children: [] },
        { title: "Save", shortcut: "Cmd+S", enabled: true, children: [] },
      ],
    },
    {
      title: "Edit",
      shortcut: "",
      enabled: true,
      children: [
        { title: "Undo", shortcut: "Cmd+Z", enabled: false, children: [] },
        { title: "Copy", shortcut: "Cmd+C", enabled: true, children: [] },
      ],
    },
  ];
}
