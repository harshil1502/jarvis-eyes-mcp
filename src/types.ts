// UI Element from the accessibility tree
export interface UIElement {
  readonly role: string;
  readonly title: string;
  readonly value: string;
  readonly description: string;
  readonly bounds: Readonly<Rect>;
  readonly children: readonly UIElement[];
  readonly enabled: boolean;
  readonly focused: boolean;
  readonly path: string;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowInfo {
  readonly app: string;
  readonly title: string;
  readonly bounds: Readonly<Rect>;
  readonly pid: number;
  readonly minimized: boolean;
  readonly focused: boolean;
}

export interface ActiveWindowInfo {
  readonly app: string;
  readonly title: string;
  readonly bounds: Readonly<Rect>;
  readonly pid: number;
  readonly focusedElement: string;
}

export interface TabInfo {
  readonly title: string;
  readonly url: string;
  readonly active: boolean;
  readonly index: number;
}

export interface MenuItem {
  readonly title: string;
  readonly shortcut: string;
  readonly enabled: boolean;
  readonly children: readonly MenuItem[];
}

// Cache types
export interface UIState {
  readonly timestamp: number;
  readonly activeApp: string;
  readonly activeWindow: string;
  readonly elements: readonly UIElement[];
  readonly hash: string;
}

export interface UIDiff {
  readonly added: readonly UIElement[];
  readonly removed: readonly UIElement[];
  readonly changed: readonly ElementChange[];
  readonly unchangedCount: number;
}

export interface ElementChange {
  readonly path: string;
  readonly field: string;
  readonly oldValue: string;
  readonly newValue: string;
}

// Click targeting
export type ClickTarget =
  | { readonly type: "label"; readonly text: string }
  | { readonly type: "path"; readonly path: string }
  | { readonly type: "coordinates"; readonly x: number; readonly y: number };

export type MouseButton = "left" | "right";

export type ScrollDirection = "up" | "down" | "left" | "right";

export type WindowLayout = "side-by-side" | "quad" | "stack";

// Screenshot result
export interface ScreenshotResult {
  readonly base64: string;
  readonly width: number;
  readonly height: number;
  readonly format: "png";
}

// Swift binary output (JSON parsed from ax-tree binary)
export interface AXTreeOutput {
  readonly pid: number;
  readonly app: string;
  readonly tree: AXNode;
}

export interface AXNode {
  readonly role: string;
  readonly title: string;
  readonly value: string;
  readonly description: string;
  readonly position: { readonly x: number; readonly y: number };
  readonly size: { readonly width: number; readonly height: number };
  readonly enabled: boolean;
  readonly focused: boolean;
  readonly children: readonly AXNode[];
}
