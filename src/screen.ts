import { execSync } from "child_process";
import { tmpdir } from "os";
import { join } from "path";
import { readFileSync, unlinkSync } from "fs";
import type { Rect, ScreenshotResult, UIElement } from "./types.js";

// ---------------------------------------------------------------------------
// Build screencapture arguments
// ---------------------------------------------------------------------------

export function buildScreencaptureArgs(region: Rect): string[] {
  return [
    `-R${region.x},${region.y},${region.width},${region.height}`,
    "-t",
    "png",
    "-x", // no sound
  ];
}

// ---------------------------------------------------------------------------
// Screenshot region
// ---------------------------------------------------------------------------

export async function screenshotRegion(region: Rect): Promise<ScreenshotResult> {
  const tmpFile = join(tmpdir(), `jarvis-eyes-${Date.now()}.png`);
  const args = buildScreencaptureArgs(region);

  try {
    execSync(`screencapture ${args.join(" ")} "${tmpFile}"`, {
      timeout: 5000,
    });

    const buffer = readFileSync(tmpFile);
    return {
      base64: buffer.toString("base64"),
      width: region.width,
      height: region.height,
      format: "png",
    };
  } finally {
    try {
      unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup errors
    }
  }
}

// ---------------------------------------------------------------------------
// Screenshot element
// ---------------------------------------------------------------------------

export async function screenshotElement(
  element: Pick<UIElement, "bounds">,
): Promise<ScreenshotResult> {
  return screenshotRegion(element.bounds);
}
