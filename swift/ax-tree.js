#!/usr/bin/env osascript -l JavaScript
// ax-tree.js — JXA (JavaScript for Automation) accessibility tree reader
// Usage: osascript -l JavaScript ax-tree.js [--windows|--tabs|--menus|--depth N] [pid]

ObjC.import("Cocoa");
ObjC.import("ApplicationServices");

// ---------------------------------------------------------------------------
// Accessibility helpers
// ---------------------------------------------------------------------------

function getAXAttribute(element, attribute) {
  var ref = Ref();
  var result = $.AXUIElementCopyAttributeValue(element, attribute, ref);
  if (result !== 0) return null;
  return ObjC.unwrap(ref[0]);
}

function getAXPosition(element) {
  var ref = Ref();
  var result = $.AXUIElementCopyAttributeValue(element, "AXPosition", ref);
  if (result !== 0) return { x: 0, y: 0 };
  var val = ref[0];
  var point = $.NSPointFromString($.NSStringFromPoint($.NSPointFromCGPoint(val)));
  // Fallback: use AXValue
  try {
    var pt = { x: 0, y: 0 };
    return pt;
  } catch (e) {
    return { x: 0, y: 0 };
  }
}

function getStringAttr(element, attr) {
  var val = getAXAttribute(element, attr);
  if (val === null || val === undefined) return "";
  return String(val);
}

function getBoolAttr(element, attr) {
  var val = getAXAttribute(element, attr);
  return val === true || val === 1;
}

// ---------------------------------------------------------------------------
// Tree traversal
// ---------------------------------------------------------------------------

function inspectElement(element, depth, maxDepth) {
  var role = getStringAttr(element, "AXRole");
  var title = getStringAttr(element, "AXTitle");
  var value = getStringAttr(element, "AXValue");
  var desc = getStringAttr(element, "AXDescription");
  var enabled = getBoolAttr(element, "AXEnabled");
  var focused = getBoolAttr(element, "AXFocused");

  // Position and size via AXPosition/AXSize
  var posRef = Ref();
  var sizeRef = Ref();
  var px = 0, py = 0, sw = 0, sh = 0;

  if ($.AXUIElementCopyAttributeValue(element, "AXPosition", posRef) === 0) {
    var point = { x: 0, y: 0 };
    var ptRef = Ref();
    if ($.AXValueGetValue(posRef[0], 1, ptRef)) { // kAXValueCGPointType = 1
      // JXA doesn't easily unwrap CGPoint from AXValue, use alternative
    }
  }
  if ($.AXUIElementCopyAttributeValue(element, "AXSize", sizeRef) === 0) {
    // Similar limitation
  }

  var children = [];
  if (depth < maxDepth) {
    var childrenVal = getAXAttribute(element, "AXChildren");
    if (childrenVal && childrenVal.length) {
      for (var i = 0; i < childrenVal.length; i++) {
        children.push(inspectElement(childrenVal[i], depth + 1, maxDepth));
      }
    }
  }

  return {
    role: role,
    title: title,
    value: value,
    description: desc,
    position: { x: px, y: py },
    size: { width: sw, height: sh },
    enabled: enabled,
    focused: focused,
    children: children,
  };
}

// ---------------------------------------------------------------------------
// Modes
// ---------------------------------------------------------------------------

function getTreeMode(pid, maxDepth) {
  var app = $.AXUIElementCreateApplication(pid);
  var appName = "";

  // Get app name
  var workspace = $.NSWorkspace.sharedWorkspace;
  var apps = workspace.runningApplications;
  for (var i = 0; i < apps.count; i++) {
    var a = apps.objectAtIndex(i);
    if (a.processIdentifier === pid) {
      appName = ObjC.unwrap(a.localizedName) || "Unknown";
      break;
    }
  }

  // Get focused window
  var windowRef = Ref();
  var windowResult = $.AXUIElementCopyAttributeValue(app, "AXFocusedWindow", windowRef);

  var tree;
  if (windowResult === 0) {
    tree = inspectElement(windowRef[0], 0, maxDepth);
  } else {
    tree = inspectElement(app, 0, maxDepth);
  }

  return JSON.stringify({ pid: pid, app: appName, tree: tree });
}

function getWindowsMode() {
  var workspace = $.NSWorkspace.sharedWorkspace;
  var apps = workspace.runningApplications;
  var frontPID = workspace.frontmostApplication.processIdentifier;
  var windows = [];

  for (var i = 0; i < apps.count; i++) {
    var app = apps.objectAtIndex(i);
    if (app.activationPolicy !== 0) continue; // NSApplicationActivationPolicyRegular = 0

    var appElement = $.AXUIElementCreateApplication(app.processIdentifier);
    var winsRef = Ref();
    var result = $.AXUIElementCopyAttributeValue(appElement, "AXWindows", winsRef);
    if (result !== 0) continue;

    var winArray = ObjC.unwrap(winsRef[0]);
    if (!winArray || !winArray.length) continue;

    for (var j = 0; j < winArray.length; j++) {
      var win = winArray[j];
      var title = getStringAttr(win, "AXTitle");
      var minimized = getBoolAttr(win, "AXMinimized");

      windows.push({
        app: ObjC.unwrap(app.localizedName) || "Unknown",
        title: title,
        bounds: { x: 0, y: 0, width: 0, height: 0 },
        pid: app.processIdentifier,
        minimized: minimized,
        focused: app.processIdentifier === frontPID,
      });
    }
  }

  return JSON.stringify(windows);
}

function getTabsMode() {
  // Use AppleScript bridge for browser tabs
  var se = Application("System Events");
  var frontApp = se.processes.whose({ frontmost: true })[0].name();

  try {
    if (frontApp === "Safari") {
      var safari = Application("Safari");
      var tabs = safari.windows[0].tabs();
      var currentIdx = safari.windows[0].currentTab().index();
      return JSON.stringify(
        tabs.map(function (t, i) {
          return {
            title: t.name(),
            url: t.url(),
            active: i + 1 === currentIdx,
            index: i,
          };
        })
      );
    } else if (frontApp === "Google Chrome") {
      var chrome = Application("Google Chrome");
      var tabs = chrome.windows[0].tabs();
      var activeIdx = chrome.windows[0].activeTabIndex();
      return JSON.stringify(
        tabs.map(function (t, i) {
          return {
            title: t.title(),
            url: t.url(),
            active: i + 1 === activeIdx,
            index: i,
          };
        })
      );
    }
  } catch (e) {
    // App not available
  }

  return JSON.stringify([]);
}

function getMenusMode() {
  var workspace = $.NSWorkspace.sharedWorkspace;
  var frontPID = workspace.frontmostApplication.processIdentifier;
  var appElement = $.AXUIElementCreateApplication(frontPID);

  var menuBarRef = Ref();
  var result = $.AXUIElementCopyAttributeValue(appElement, "AXMenuBar", menuBarRef);
  if (result !== 0) return JSON.stringify([]);

  function getMenuChildren(element, depth) {
    var childrenVal = getAXAttribute(element, "AXChildren");
    if (!childrenVal || !childrenVal.length || depth > 2) return [];

    var items = [];
    for (var i = 0; i < childrenVal.length; i++) {
      var child = childrenVal[i];
      var title = getStringAttr(child, "AXTitle");
      var enabled = getBoolAttr(child, "AXEnabled");
      var shortcut = getStringAttr(child, "AXMenuItemCmdChar");
      var fullShortcut = shortcut ? "Cmd+" + shortcut : "";
      var subItems = depth < 2 ? getMenuChildren(child, depth + 1) : [];

      if (title) {
        items.push({
          title: title,
          shortcut: fullShortcut,
          enabled: enabled,
          children: subItems,
        });
      }
    }
    return items;
  }

  var menus = getMenuChildren(menuBarRef[0], 0);
  return JSON.stringify(menus);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function run(argv) {
  var maxDepth = 4;
  var targetPID = null;
  var mode = "tree";

  for (var i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case "--depth":
        maxDepth = parseInt(argv[++i], 10) || 4;
        break;
      case "--windows":
        mode = "windows";
        break;
      case "--tabs":
        mode = "tabs";
        break;
      case "--menus":
        mode = "menus";
        break;
      default:
        var pid = parseInt(argv[i], 10);
        if (!isNaN(pid)) targetPID = pid;
    }
  }

  switch (mode) {
    case "windows":
      return getWindowsMode();
    case "tabs":
      return getTabsMode();
    case "menus":
      return getMenusMode();
    default:
      if (!targetPID) {
        targetPID =
          $.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier;
      }
      return getTreeMode(targetPID, maxDepth);
  }
}
