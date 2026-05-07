import type { UIState, UIDiff, UIElement, ElementChange } from "./types.js";

// ---------------------------------------------------------------------------
// Hash computation
// ---------------------------------------------------------------------------

export function computeHash(elements: readonly UIElement[]): string {
  const content = elements
    .map((el) => `${el.path}|${el.role}|${el.title}|${el.value}`)
    .join(";");

  let hash = 5381;
  for (let i = 0; i < content.length; i++) {
    hash = (hash * 33) ^ content.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

// ---------------------------------------------------------------------------
// Diff engine
// ---------------------------------------------------------------------------

export function diffStates(prev: UIState, current: UIState): UIDiff {
  const prevByPath = new Map<string, UIElement>();
  for (const el of prev.elements) {
    prevByPath.set(el.path, el);
  }

  const currentByPath = new Map<string, UIElement>();
  for (const el of current.elements) {
    currentByPath.set(el.path, el);
  }

  const added: UIElement[] = [];
  const removed: UIElement[] = [];
  const changed: ElementChange[] = [];
  let unchangedCount = 0;

  for (const [path, el] of currentByPath) {
    const prevEl = prevByPath.get(path);
    if (!prevEl) {
      added.push(el);
    } else {
      const fields: Array<keyof UIElement> = ["value", "title", "enabled", "focused"];
      let hasChange = false;
      for (const field of fields) {
        const oldVal = String(prevEl[field]);
        const newVal = String(el[field]);
        if (oldVal !== newVal) {
          changed.push({ path, field, oldValue: oldVal, newValue: newVal });
          hasChange = true;
        }
      }
      if (!hasChange) unchangedCount++;
    }
  }

  for (const [path, el] of prevByPath) {
    if (!currentByPath.has(path)) removed.push(el);
  }

  return { added, removed, changed, unchangedCount };
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

interface CacheEntry {
  readonly state: UIState;
  readonly timestamp: number;
}

interface CacheOptions {
  readonly ttlMs: number;
}

export class UIStateCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly ttlMs: number;

  constructor(opts: CacheOptions = { ttlMs: 2000 }) {
    this.ttlMs = opts.ttlMs;
  }

  get(key: string): UIState | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;

    if (Date.now() - entry.timestamp > this.ttlMs) {
      this.entries.delete(key);
      return undefined;
    }

    return entry.state;
  }

  set(key: string, state: UIState): void {
    this.entries.set(key, { state, timestamp: Date.now() });
  }

  invalidate(key: string): void {
    this.entries.delete(key);
  }

  invalidateAll(): void {
    this.entries.clear();
  }
}
