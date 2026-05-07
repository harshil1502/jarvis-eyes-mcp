import { execSync } from "child_process";
import type { ClickTarget, MouseButton, ScrollDirection, UIElement } from "./types.js";

// ---------------------------------------------------------------------------
// Click target resolution
// ---------------------------------------------------------------------------

export function resolveClickTarget(
  target: ClickTarget,
  elements: readonly UIElement[],
): { x: number; y: number } | undefined {
  switch (target.type) {
    case "coordinates":
      return { x: target.x, y: target.y };

    case "label": {
      const el = findElementByLabel(target.text, elements);
      if (!el) return undefined;
      return centerOf(el);
    }

    case "path": {
      const el = findElementByPath(target.path, elements);
      if (!el) return undefined;
      return centerOf(el);
    }
  }
}

function centerOf(el: UIElement): { x: number; y: number } {
  return {
    x: el.bounds.x + Math.floor(el.bounds.width / 2),
    y: el.bounds.y + Math.floor(el.bounds.height / 2),
  };
}

function findElementByLabel(
  text: string,
  elements: readonly UIElement[],
): UIElement | undefined {
  const lower = text.toLowerCase();
  const flat = flattenAll(elements);
  return flat.find(
    (el) =>
      el.title.toLowerCase().includes(lower) ||
      el.description.toLowerCase().includes(lower) ||
      el.value.toLowerCase().includes(lower),
  );
}

function findElementByPath(
  path: string,
  elements: readonly UIElement[],
): UIElement | undefined {
  const flat = flattenAll(elements);
  return flat.find((el) => el.path === path || el.path.endsWith(path));
}

function flattenAll(elements: readonly UIElement[]): UIElement[] {
  const result: UIElement[] = [];
  function walk(el: UIElement): void {
    result.push(el);
    for (const child of el.children) {
      walk(child);
    }
  }
  for (const el of elements) {
    walk(el);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export async function click(
  x: number,
  y: number,
  button: MouseButton = "left",
  doubleClick = false,
): Promise<void> {
  const clickCount = doubleClick ? 2 : 1;

  // Use AppleScript + System Events for clicking
  const clickCmd = button === "right"
    ? `click at {${x}, ${y}} using control down`
    : `click at {${x}, ${y}}`;

  const repeatScript = clickCount > 1
    ? `repeat ${clickCount} times\n${clickCmd}\ndelay 0.05\nend repeat`
    : clickCmd;

  const script = `tell application "System Events"\n${repeatScript}\nend tell`;

  execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
    timeout: 5000,
  });
}

export async function typeText(
  text: string,
  clearFirst: boolean,
): Promise<void> {
  const escaped = text.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

  let script = "";
  if (clearFirst) {
    script += `tell application "System Events"\nkeystroke "a" using command down\ndelay 0.05\nend tell\n`;
  }
  script += `tell application "System Events"\nkeystroke "${escaped}"\nend tell`;

  execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
    timeout: 10000,
  });
}

export async function sendKey(keys: string): Promise<void> {
  const parts = keys.toLowerCase().split("+");
  const key = parts.pop()!;
  const modifiers = parts;

  const modifierMap: Record<string, string> = {
    cmd: "command down",
    command: "command down",
    ctrl: "control down",
    control: "control down",
    alt: "option down",
    option: "option down",
    shift: "shift down",
  };

  const specialKeyMap: Record<string, number> = {
    enter: 36, return: 36, escape: 53, esc: 53, tab: 48,
    space: 49, delete: 51, backspace: 51,
    up: 126, down: 125, left: 123, right: 124,
    home: 115, end: 119, pageup: 116, pagedown: 121,
  };

  const modParts = modifiers.map((m) => modifierMap[m]).filter(Boolean);
  const modString = modParts.length > 0 ? ` using {${modParts.join(", ")}}` : "";
  const keyCode = specialKeyMap[key];

  const script = keyCode !== undefined
    ? `tell application "System Events"\nkey code ${keyCode}${modString}\nend tell`
    : `tell application "System Events"\nkeystroke "${key}"${modString}\nend tell`;

  execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
    timeout: 5000,
  });
}

export async function scroll(
  direction: ScrollDirection,
  amount: number = 3,
): Promise<void> {
  // Use AppleScript with System Events for scrolling
  const script = `tell application "System Events"\nscroll ${direction} ${amount}\nend tell`;

  execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
    timeout: 5000,
  });
}
