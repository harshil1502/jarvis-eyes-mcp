import Cocoa
import ApplicationServices
import Foundation

// ---------------------------------------------------------------------------
// Output structures
// ---------------------------------------------------------------------------

struct AXTreeOutput: Codable {
    let pid: Int32
    let app: String
    let tree: AXElementInfo
}

struct WindowListItem: Codable {
    let app: String
    let title: String
    let bounds: Bounds
    let pid: Int32
    let minimized: Bool
    let focused: Bool

    struct Bounds: Codable {
        let x: Double
        let y: Double
        let width: Double
        let height: Double
    }
}

struct TabListItem: Codable {
    let title: String
    let url: String
    let active: Bool
    let index: Int
}

struct MenuItemInfo: Codable {
    let title: String
    let shortcut: String
    let enabled: Bool
    let children: [MenuItemInfo]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func printUsage() {
    fputs("""
    Usage: ax-tree [options] [pid]

    Options:
      --depth N     Max tree depth (default: 4)
      --windows     List all visible windows as JSON
      --tabs        List tabs in focused browser-like app
      --menus       List menu bar items for active app
      --help        Show this help

    Output is JSON to stdout.
    """, stderr)
}

func getFrontmostPID() -> pid_t {
    guard let app = NSWorkspace.shared.frontmostApplication else {
        fputs("Error: No frontmost application found\n", stderr)
        exit(1)
    }
    return app.processIdentifier
}

// ---------------------------------------------------------------------------
// Tree mode
// ---------------------------------------------------------------------------

func runTreeMode(pid: pid_t, maxDepth: Int) {
    let appElement = AXUIElementCreateApplication(pid)
    let appName = NSRunningApplication(processIdentifier: pid)?.localizedName ?? "Unknown"

    var windowRef: CFTypeRef?
    let windowResult = AXUIElementCopyAttributeValue(appElement, kAXFocusedWindowAttribute as CFString, &windowRef)

    let tree: AXElementInfo
    if windowResult == .success, let window = windowRef {
        tree = inspectElement(window as! AXUIElement, depth: 0, maxDepth: maxDepth)
    } else {
        tree = inspectElement(appElement, depth: 0, maxDepth: maxDepth)
    }

    let output = AXTreeOutput(pid: pid, app: appName, tree: tree)
    let encoder = JSONEncoder()
    encoder.outputFormatting = .prettyPrinted

    do {
        let data = try encoder.encode(output)
        print(String(data: data, encoding: .utf8)!)
    } catch {
        fputs("Error encoding JSON: \(error)\n", stderr)
        exit(1)
    }
}

// ---------------------------------------------------------------------------
// Windows mode
// ---------------------------------------------------------------------------

func runWindowsMode() {
    var windows: [WindowListItem] = []
    let frontPID = getFrontmostPID()

    for app in NSWorkspace.shared.runningApplications {
        guard app.activationPolicy == .regular else { continue }

        let appElement = AXUIElementCreateApplication(app.processIdentifier)
        var windowsRef: CFTypeRef?
        let result = AXUIElementCopyAttributeValue(appElement, kAXWindowsAttribute as CFString, &windowsRef)
        guard result == .success, let winArray = windowsRef as? [AXUIElement] else { continue }

        for win in winArray {
            let title = getAttributeString(win, kAXTitleAttribute as String)
            let minimized = getAttributeBool(win, kAXMinimizedAttribute as String)
            let (px, py) = getPosition(win)
            let (sw, sh) = getSize(win)

            windows.append(WindowListItem(
                app: app.localizedName ?? "Unknown",
                title: title,
                bounds: .init(x: px, y: py, width: sw, height: sh),
                pid: app.processIdentifier,
                minimized: minimized,
                focused: app.processIdentifier == frontPID
            ))
        }
    }

    let encoder = JSONEncoder()
    encoder.outputFormatting = .prettyPrinted
    do {
        let data = try encoder.encode(windows)
        print(String(data: data, encoding: .utf8)!)
    } catch {
        fputs("Error encoding JSON: \(error)\n", stderr)
        exit(1)
    }
}

// ---------------------------------------------------------------------------
// Tabs mode
// ---------------------------------------------------------------------------

func runTabsMode() {
    let script = """
    tell application "System Events"
        set frontApp to name of first process whose frontmost is true
    end tell

    if frontApp is "Safari" then
        tell application "Safari"
            set tabList to {}
            repeat with i from 1 to count of tabs of window 1
                set t to tab i of window 1
                set end of tabList to {name of t, URL of t, (i = (index of current tab of window 1))}
            end repeat
            return tabList
        end tell
    else if frontApp is "Google Chrome" then
        tell application "Google Chrome"
            set tabList to {}
            repeat with i from 1 to count of tabs of window 1
                set t to tab i of window 1
                set end of tabList to {title of t, URL of t, (i = (active tab index of window 1))}
            end repeat
            return tabList
        end tell
    else
        return {}
    end if
    """

    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
    process.arguments = ["-e", script]

    let pipe = Pipe()
    process.standardOutput = pipe

    do {
        try process.run()
        process.waitUntilExit()

        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        let rawOutput = String(data: data, encoding: .utf8) ?? ""

        var tabs: [TabListItem] = []
        let items = rawOutput.components(separatedBy: ", ")
        var index = 0
        var i = 0
        while i + 2 < items.count {
            let title = items[i].trimmingCharacters(in: .whitespacesAndNewlines)
            let url = items[i + 1].trimmingCharacters(in: .whitespacesAndNewlines)
            let active = items[i + 2].trimmingCharacters(in: .whitespacesAndNewlines) == "true"
            tabs.append(TabListItem(title: title, url: url, active: active, index: index))
            index += 1
            i += 3
        }

        let encoder = JSONEncoder()
        encoder.outputFormatting = .prettyPrinted
        let jsonData = try encoder.encode(tabs)
        print(String(data: jsonData, encoding: .utf8)!)
    } catch {
        fputs("Error getting tabs: \(error)\n", stderr)
        print("[]")
    }
}

// ---------------------------------------------------------------------------
// Menus mode
// ---------------------------------------------------------------------------

func getMenuItemsList(_ element: AXUIElement, depth: Int) -> [MenuItemInfo] {
    var childrenRef: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenRef)
    guard result == .success, let children = childrenRef as? [AXUIElement] else { return [] }

    var items: [MenuItemInfo] = []
    for child in children {
        let title = getAttributeString(child, kAXTitleAttribute as String)
        let enabled = getAttributeBool(child, kAXEnabledAttribute as String)
        let shortcut = getAttributeString(child, "AXMenuItemCmdChar" as String)
        let fullShortcut = shortcut.isEmpty ? "" : "Cmd+\(shortcut)"
        let subItems = depth < 2 ? getMenuItemsList(child, depth: depth + 1) : []

        if !title.isEmpty {
            items.append(MenuItemInfo(
                title: title,
                shortcut: fullShortcut,
                enabled: enabled,
                children: subItems
            ))
        }
    }
    return items
}

func runMenusMode() {
    let pid = getFrontmostPID()
    let appElement = AXUIElementCreateApplication(pid)

    var menuBarRef: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(appElement, kAXMenuBarAttribute as CFString, &menuBarRef)

    guard result == .success, let menuBar = menuBarRef else {
        fputs("Error: Could not access menu bar\n", stderr)
        print("[]")
        return
    }

    let items = getMenuItemsList(menuBar as! AXUIElement, depth: 0)

    let encoder = JSONEncoder()
    encoder.outputFormatting = .prettyPrinted
    do {
        let data = try encoder.encode(items)
        print(String(data: data, encoding: .utf8)!)
    } catch {
        fputs("Error encoding JSON: \(error)\n", stderr)
        exit(1)
    }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

@main
struct AXTreeApp {
    static func main() {
        var args = CommandLine.arguments.dropFirst()
        var maxDepth = 4
        var targetPID: pid_t?
        var mode = "tree"

        var argIterator = args.makeIterator()
        while let arg = argIterator.next() {
            switch arg {
            case "--depth":
                if let next = argIterator.next(), let d = Int(next) {
                    maxDepth = d
                }
            case "--windows":
                mode = "windows"
            case "--tabs":
                mode = "tabs"
            case "--menus":
                mode = "menus"
            case "--help", "-h":
                printUsage()
                exit(0)
            default:
                if let pid = Int32(arg) {
                    targetPID = pid
                }
            }
        }

        // Check accessibility permissions
        let checkOptPrompt = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
        let options = [checkOptPrompt: true] as CFDictionary
        if !AXIsProcessTrustedWithOptions(options) {
            fputs("Warning: Accessibility permissions not granted.\n", stderr)
            fputs("Go to System Settings > Privacy & Security > Accessibility.\n", stderr)
        }

        switch mode {
        case "windows":
            runWindowsMode()
        case "tabs":
            runTabsMode()
        case "menus":
            runMenusMode()
        default:
            let pid = targetPID ?? getFrontmostPID()
            runTreeMode(pid: pid, maxDepth: maxDepth)
        }
    }
}
