import { execSync } from "child_process";
import type { WindowLayout } from "./types.js";

// ---------------------------------------------------------------------------
// Focus window
// ---------------------------------------------------------------------------

export async function focusWindow(opts: {
  app?: string;
  title?: string;
}): Promise<void> {
  const { app, title } = opts;

  if (app) {
    const script = `tell application "${app}"\nactivate\nend tell`;
    execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
      timeout: 5000,
    });
  } else if (title) {
    const script = [
      'tell application "System Events"',
      `  set targetProc to first process whose (name of windows contains "${title}")`,
      '  perform action "AXRaise" of first window of targetProc',
      '  set frontmost of targetProc to true',
      'end tell',
    ].join("\n");
    execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
      timeout: 5000,
    });
  } else {
    throw new Error("Must provide either app or title to focus a window");
  }
}

// ---------------------------------------------------------------------------
// Arrange windows
// ---------------------------------------------------------------------------

export function buildArrangeScript(
  layout: WindowLayout,
  apps: readonly string[],
  screenWidth: number,
  screenHeight: number,
): string {
  const halfW = Math.floor(screenWidth / 2);
  const halfH = Math.floor(screenHeight / 2);

  type Bounds = [number, number, number, number];

  const regionMap: Record<WindowLayout, Bounds[]> = {
    "side-by-side": [
      [0, 0, halfW, screenHeight],
      [halfW, 0, screenWidth, screenHeight],
    ],
    quad: [
      [0, 0, halfW, halfH],
      [halfW, 0, screenWidth, halfH],
      [0, halfH, halfW, screenHeight],
      [halfW, halfH, screenWidth, screenHeight],
    ],
    stack: apps.map((_: string, i: number): Bounds => [
      0,
      Math.floor((screenHeight / apps.length) * i),
      screenWidth,
      Math.floor((screenHeight / apps.length) * (i + 1)),
    ]),
  };

  const bounds = regionMap[layout];
  const lines: string[] = [];

  for (let i = 0; i < Math.min(apps.length, bounds.length); i++) {
    const [x1, y1, x2, y2] = bounds[i];
    lines.push([
      'tell application "System Events"',
      `  tell process "${apps[i]}"`,
      '    set frontmost to true',
      '    tell window 1',
      `      set position to {${x1}, ${y1}}`,
      `      set size to {${x2 - x1}, ${y2 - y1}}`,
      '    end tell',
      '  end tell',
      'end tell',
    ].join("\n"));
  }

  // Include bounds as comments for testability
  const comment = bounds
    .map(([x1, y1, x2, y2]) => `-- ${x1}, ${y1}, ${x2}, ${y2}`)
    .join("\n");

  return comment + "\n" + lines.join("\n");
}

export async function arrangeWindows(
  layout: WindowLayout,
  apps: readonly string[],
): Promise<void> {
  const screenInfoRaw = execSync(
    `osascript -e 'tell application "Finder" to get bounds of window of desktop'`,
    { encoding: "utf-8", timeout: 5000 },
  );

  const parts = screenInfoRaw.trim().split(",").map((s: string) => parseInt(s.trim(), 10));
  const screenWidth = parts[2] || 1920;
  const screenHeight = parts[3] || 1080;

  const script = buildArrangeScript(layout, apps, screenWidth, screenHeight);

  execSync(`osascript -e '${script.replace(/'/g, "'\\''")}'`, {
    timeout: 10000,
  });
}
