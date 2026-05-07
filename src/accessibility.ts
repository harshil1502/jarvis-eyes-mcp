import { execFileSync, execSync } from "child_process";
import { existsSync } from "fs";
import { resolve } from "path";
import { fileURLToPath } from "url";
import type {
  ActiveWindowInfo,
  AXNode,
  AXTreeOutput,
  MenuItem,
  TabInfo,
  UIElement,
  WindowInfo,
} from "./types.js";

const SWIFT_DIR = resolve(
  fileURLToPath(import.meta.url),
  "../../swift",
);
const AX_TREE_BIN = resolve(SWIFT_DIR, "ax-tree");
const AX_TREE_JXA = resolve(SWIFT_DIR, "ax-tree.js");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function useSwiftBinary(): boolean {
  return existsSync(AX_TREE_BIN);
}

function runAXTree(pid?: number, maxDepth = 4): AXTreeOutput {
  const args: string[] = [];
  if (pid !== undefined) args.push(String(pid));
  args.push("--depth", String(maxDepth));

  if (useSwiftBinary()) {
    const raw = execFileSync(AX_TREE_BIN, args, {
      encoding: "utf-8",
      timeout: 5000,
    });
    return JSON.parse(raw as string) as AXTreeOutput;
  }

  // Fallback: use JXA script via osascript
  const jxaArgs = ["osascript", "-l", "JavaScript", AX_TREE_JXA, ...args].join(" ");
  const raw = execSync(jxaArgs, { encoding: "utf-8", timeout: 10000 });
  return JSON.parse(raw) as AXTreeOutput;
}

function axNodeToElement(node: AXNode, parentPath: string): UIElement {
  const label = node.title || "";
  const segment = label ? `${node.role}[${label}]` : node.role;
  const path = parentPath ? `${parentPath}/${segment}` : node.role;

  return {
    role: node.role,
    title: node.title,
    value: node.value,
    description: node.description,
    bounds: {
      x: node.position.x,
      y: node.position.y,
      width: node.size.width,
      height: node.size.height,
    },
    enabled: node.enabled,
    focused: node.focused,
    path,
    children: node.children.map((c) => axNodeToElement(c, path)),
  };
}

function flattenElements(el: UIElement): UIElement[] {
  return [el, ...el.children.flatMap(flattenElements)];
}

function formatTree(node: AXNode, depth: number, maxDepth: number): string {
  if (depth > maxDepth) return "";

  const indent = "  ".repeat(depth);
  let line = `${indent}${node.role}`;
  if (node.title) line += ` "${node.title}"`;
  if (node.value) line += ` value="${node.value}"`;
  if (depth === 0 && node.size.width > 0) {
    line += ` (${node.size.width}x${node.size.height})`;
  }
  line += "\n";

  for (const child of node.children) {
    line += formatTree(child, depth + 1, maxDepth);
  }
  return line;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function getActiveWindow(): Promise<ActiveWindowInfo> {
  const data = runAXTree();
  const root = data.tree;

  function findFocused(node: AXNode): string {
    if (node.focused && node.role !== "AXWindow") {
      return `${node.role}${node.title ? ` "${node.title}"` : ""}`;
    }
    for (const child of node.children) {
      const found = findFocused(child);
      if (found) return found;
    }
    return "";
  }

  return {
    app: data.app,
    title: root.title,
    bounds: {
      x: root.position.x,
      y: root.position.y,
      width: root.size.width,
      height: root.size.height,
    },
    pid: data.pid,
    focusedElement: findFocused(root) || "none",
  };
}

export async function getUITree(
  opts: { maxDepth?: number; pid?: number } = {},
): Promise<string> {
  const { maxDepth = 4, pid } = opts;
  const data = runAXTree(pid, maxDepth);
  return formatTree(data.tree, 0, maxDepth);
}

export async function getElement(
  path: string,
): Promise<UIElement | undefined> {
  const data = runAXTree(undefined, 10);
  const root = axNodeToElement(data.tree, "");
  const allElements = flattenElements(root);

  return allElements.find(
    (el) => el.path === path || el.path.endsWith(path),
  );
}

export async function getText(pid?: number): Promise<string> {
  const data = runAXTree(pid, 10);
  const texts: string[] = [];

  function extractText(node: AXNode): void {
    if (node.value) texts.push(node.value);
    if (node.title && node.role !== "AXWindow") texts.push(node.title);
    for (const child of node.children) {
      extractText(child);
    }
  }

  extractText(data.tree);
  return texts.join("\n");
}

export async function getTabs(): Promise<readonly TabInfo[]> {
  const raw = runHelper("--tabs");
  return JSON.parse(raw) as TabInfo[];
}

export async function listWindows(): Promise<readonly WindowInfo[]> {
  const raw = runHelper("--windows");
  return JSON.parse(raw) as WindowInfo[];
}

export async function getMenuItems(): Promise<readonly MenuItem[]> {
  const raw = runHelper("--menus");
  return JSON.parse(raw) as MenuItem[];
}

function runHelper(...args: string[]): string {
  if (useSwiftBinary()) {
    return execFileSync(AX_TREE_BIN, args, {
      encoding: "utf-8",
      timeout: 5000,
    }) as string;
  }
  const cmd = ["osascript", "-l", "JavaScript", AX_TREE_JXA, ...args].join(" ");
  return execSync(cmd, { encoding: "utf-8", timeout: 10000 });
}

export { axNodeToElement, flattenElements, runAXTree };
