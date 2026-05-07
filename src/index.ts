import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import {
  getActiveWindow,
  getUITree,
  getElement,
  getText,
  getTabs,
  listWindows,
  getMenuItems,
  runAXTree,
  axNodeToElement,
  flattenElements,
} from "./accessibility.js";
import { screenshotRegion, screenshotElement } from "./screen.js";
import {
  click,
  typeText,
  sendKey,
  scroll,
  resolveClickTarget,
} from "./navigation.js";
import { focusWindow, arrangeWindows } from "./window.js";
import { UIStateCache, computeHash } from "./cache.js";
import type { ClickTarget } from "./types.js";

// ---------------------------------------------------------------------------
// Server + Cache
// ---------------------------------------------------------------------------

const server = new McpServer({
  name: "jarvis-eyes",
  version: "1.0.0",
});

const cache = new UIStateCache({ ttlMs: 2000 });

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

function getActiveElements() {
  const data = runAXTree(undefined, 6);
  const root = axNodeToElement(data.tree, "");
  return flattenElements(root);
}

// ---------------------------------------------------------------------------
// Tool 1: eyes_get_active_window
// ---------------------------------------------------------------------------

server.tool(
  "eyes_get_active_window",
  "Get the active window info: app name, title, bounds, focused element. Text only, ~20 tokens.",
  {},
  async () => {
    const info = await getActiveWindow();
    return { content: [{ type: "text" as const, text: JSON.stringify(info, null, 2) }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 2: eyes_get_ui_tree
// ---------------------------------------------------------------------------

server.tool(
  "eyes_get_ui_tree",
  "Read the accessibility tree of the active window. Returns hierarchical text. ~100-200 tokens vs 3000+ for a screenshot.",
  {
    max_depth: z.number().optional().describe("Max tree depth (default 4)"),
    pid: z.number().optional().describe("Target process ID (default: active app)"),
    use_cache: z.boolean().optional().describe("Use cached state if available (default true)"),
  },
  async ({ max_depth, pid, use_cache }) => {
    const cacheKey = `ui-tree-${pid ?? "active"}`;

    if (use_cache !== false) {
      const cached = cache.get(cacheKey);
      if (cached) {
        const tree = await getUITree({ maxDepth: max_depth, pid });
        return { content: [{ type: "text" as const, text: `[cached]\n${tree}` }] };
      }
    }

    const tree = await getUITree({ maxDepth: max_depth, pid });

    const data = runAXTree(pid, max_depth);
    const root = axNodeToElement(data.tree, "");
    const elements = flattenElements(root);
    cache.set(cacheKey, {
      timestamp: Date.now(),
      activeApp: data.app,
      activeWindow: data.tree.title,
      elements,
      hash: computeHash(elements),
    });

    return { content: [{ type: "text" as const, text: tree }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 3: eyes_get_element
// ---------------------------------------------------------------------------

server.tool(
  "eyes_get_element",
  "Read a specific UI element by accessibility path or role. ~20 tokens.",
  { path: z.string().describe("Accessibility path like AXWindow/AXToolbar/AXButton[Save]") },
  async ({ path }) => {
    const el = await getElement(path);
    if (!el) {
      return { content: [{ type: "text" as const, text: `Element not found: ${path}` }], isError: true };
    }
    return { content: [{ type: "text" as const, text: JSON.stringify(el, null, 2) }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 4: eyes_get_text
// ---------------------------------------------------------------------------

server.tool(
  "eyes_get_text",
  "Extract all visible text from active window. Returns plain text. ~50-100 tokens.",
  { pid: z.number().optional().describe("Target process ID (default: active app)") },
  async ({ pid }) => {
    const text = await getText(pid);
    return { content: [{ type: "text" as const, text }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 5: eyes_get_tabs
// ---------------------------------------------------------------------------

server.tool(
  "eyes_get_tabs",
  "List all open tabs in the focused app (browser, terminal). ~30 tokens.",
  {},
  async () => {
    const tabs = await getTabs();
    return { content: [{ type: "text" as const, text: JSON.stringify(tabs, null, 2) }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 6: eyes_list_windows
// ---------------------------------------------------------------------------

server.tool(
  "eyes_list_windows",
  "List all visible windows with app name, title, bounds. ~50 tokens.",
  {},
  async () => {
    const windows = await listWindows();
    return { content: [{ type: "text" as const, text: JSON.stringify(windows, null, 2) }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 7: eyes_get_menu_items
// ---------------------------------------------------------------------------

server.tool(
  "eyes_get_menu_items",
  "Read the menu bar items and keyboard shortcuts for the active app. ~100 tokens.",
  {},
  async () => {
    const menus = await getMenuItems();
    return { content: [{ type: "text" as const, text: JSON.stringify(menus, null, 2) }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 8: eyes_screenshot_region
// ---------------------------------------------------------------------------

server.tool(
  "eyes_screenshot_region",
  "Capture a specific screen region as PNG. Use ONLY for charts/images that text cannot describe.",
  {
    x: z.number().describe("Left edge X"),
    y: z.number().describe("Top edge Y"),
    width: z.number().describe("Width in pixels"),
    height: z.number().describe("Height in pixels"),
  },
  async ({ x, y, width, height }) => {
    const result = await screenshotRegion({ x, y, width, height });
    return { content: [{ type: "image" as const, data: result.base64, mimeType: "image/png" as const }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 9: eyes_screenshot_element
// ---------------------------------------------------------------------------

server.tool(
  "eyes_screenshot_element",
  "Capture just a specific UI element by accessibility path. Smallest possible image.",
  { path: z.string().describe("Accessibility path of the element to capture") },
  async ({ path }) => {
    const el = await getElement(path);
    if (!el) {
      return { content: [{ type: "text" as const, text: `Element not found: ${path}` }], isError: true };
    }
    const result = await screenshotElement(el);
    return { content: [{ type: "image" as const, data: result.base64, mimeType: "image/png" as const }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 10: eyes_click
// ---------------------------------------------------------------------------

server.tool(
  "eyes_click",
  "Click a UI element by label text, AX path, or 'x,y' coordinates.",
  {
    target: z.string().describe("Label text, AX path, or 'x,y' coordinates"),
    button: z.enum(["left", "right"]).optional().describe("Mouse button (default: left)"),
    double_click: z.boolean().optional().describe("Double click (default: false)"),
  },
  async ({ target, button, double_click }) => {
    let clickTarget: ClickTarget;
    const coordMatch = target.match(/^(\d+)\s*,\s*(\d+)$/);

    if (coordMatch) {
      clickTarget = { type: "coordinates", x: parseInt(coordMatch[1], 10), y: parseInt(coordMatch[2], 10) };
    } else if (target.includes("/")) {
      clickTarget = { type: "path", path: target };
    } else {
      clickTarget = { type: "label", text: target };
    }

    const elements = getActiveElements();
    const coords = resolveClickTarget(clickTarget, elements);

    if (!coords) {
      return { content: [{ type: "text" as const, text: `Could not find: ${target}` }], isError: true };
    }

    await click(coords.x, coords.y, button ?? "left", double_click ?? false);
    cache.invalidateAll();
    return { content: [{ type: "text" as const, text: `Clicked at (${coords.x}, ${coords.y})` }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 11: eyes_type
// ---------------------------------------------------------------------------

server.tool(
  "eyes_type",
  "Type text into the focused element.",
  {
    text: z.string().describe("Text to type"),
    clear_first: z.boolean().optional().describe("Select all and replace (default: false)"),
  },
  async ({ text, clear_first }) => {
    await typeText(text, clear_first ?? false);
    cache.invalidateAll();
    return { content: [{ type: "text" as const, text: `Typed: ${text}` }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 12: eyes_key
// ---------------------------------------------------------------------------

server.tool(
  "eyes_key",
  "Send a keyboard shortcut (e.g., 'cmd+s', 'ctrl+shift+n', 'escape').",
  { keys: z.string().describe("Key combo like 'cmd+s', 'escape'") },
  async ({ keys }) => {
    await sendKey(keys);
    cache.invalidateAll();
    return { content: [{ type: "text" as const, text: `Sent: ${keys}` }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 13: eyes_scroll
// ---------------------------------------------------------------------------

server.tool(
  "eyes_scroll",
  "Scroll in the focused window.",
  {
    direction: z.enum(["up", "down", "left", "right"]).describe("Scroll direction"),
    amount: z.number().optional().describe("Scroll units (default: 3)"),
  },
  async ({ direction, amount }) => {
    await scroll(direction, amount ?? 3);
    cache.invalidateAll();
    return { content: [{ type: "text" as const, text: `Scrolled ${direction} ${amount ?? 3}` }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 14: eyes_focus_window
// ---------------------------------------------------------------------------

server.tool(
  "eyes_focus_window",
  "Bring a window to front by app name or window title.",
  {
    app: z.string().optional().describe("Application name"),
    title: z.string().optional().describe("Window title"),
  },
  async ({ app, title }) => {
    if (!app && !title) {
      return { content: [{ type: "text" as const, text: "Must provide app or title" }], isError: true };
    }
    await focusWindow({ app, title });
    cache.invalidateAll();
    return { content: [{ type: "text" as const, text: `Focused: ${app ?? title}` }] };
  },
);

// ---------------------------------------------------------------------------
// Tool 15: eyes_arrange_windows
// ---------------------------------------------------------------------------

server.tool(
  "eyes_arrange_windows",
  "Tile windows: side-by-side, quad, or stack layout.",
  {
    layout: z.enum(["side-by-side", "quad", "stack"]).describe("Window layout"),
    apps: z.array(z.string()).describe("App names to arrange"),
  },
  async ({ layout, apps }) => {
    await arrangeWindows(layout, apps);
    cache.invalidateAll();
    return { content: [{ type: "text" as const, text: `Arranged ${apps.join(", ")} in ${layout}` }] };
  },
);

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("jarvis-eyes MCP server running on stdio\n");
}

main().catch((err: unknown) => {
  process.stderr.write(`Fatal error: ${err}\n`);
  process.exit(1);
});
