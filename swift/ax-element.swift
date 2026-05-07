import Cocoa
import ApplicationServices

// ---------------------------------------------------------------------------
// AX Element inspection helper
// ---------------------------------------------------------------------------

struct AXElementInfo: Codable {
    let role: String
    let title: String
    let value: String
    let description: String
    let position: Position
    let size: Size
    let enabled: Bool
    let focused: Bool
    let children: [AXElementInfo]

    struct Position: Codable {
        let x: Double
        let y: Double
    }
    struct Size: Codable {
        let width: Double
        let height: Double
    }
}

func getAttributeString(_ element: AXUIElement, _ attribute: String) -> String {
    var value: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(element, attribute as CFString, &value)
    guard result == .success else { return "" }
    return (value as? String) ?? ""
}

func getAttributeBool(_ element: AXUIElement, _ attribute: String) -> Bool {
    var value: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(element, attribute as CFString, &value)
    guard result == .success else { return false }
    return (value as? Bool) ?? false
}

func getPosition(_ element: AXUIElement) -> (Double, Double) {
    var posValue: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(element, kAXPositionAttribute as String as CFString, &posValue)
    guard result == .success else { return (0, 0) }
    var point = CGPoint.zero
    if let val = posValue {
        AXValueGetValue(val as! AXValue, .cgPoint, &point)
    }
    return (Double(point.x), Double(point.y))
}

func getSize(_ element: AXUIElement) -> (Double, Double) {
    var sizeValue: CFTypeRef?
    let result = AXUIElementCopyAttributeValue(element, kAXSizeAttribute as String as CFString, &sizeValue)
    guard result == .success else { return (0, 0) }
    var size = CGSize.zero
    if let val = sizeValue {
        AXValueGetValue(val as! AXValue, .cgSize, &size)
    }
    return (Double(size.width), Double(size.height))
}

func inspectElement(_ element: AXUIElement, depth: Int, maxDepth: Int) -> AXElementInfo {
    let role = getAttributeString(element, kAXRoleAttribute as String)
    let title = getAttributeString(element, kAXTitleAttribute as String)
    let value = getAttributeString(element, kAXValueAttribute as String)
    let desc = getAttributeString(element, kAXDescriptionAttribute as String)
    let enabled = getAttributeBool(element, kAXEnabledAttribute as String)
    let focused = getAttributeBool(element, kAXFocusedAttribute as String)
    let (px, py) = getPosition(element)
    let (sw, sh) = getSize(element)

    var childInfos: [AXElementInfo] = []
    if depth < maxDepth {
        var childrenRef: CFTypeRef?
        let childResult = AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as String as CFString, &childrenRef)
        if childResult == .success, let children = childrenRef as? [AXUIElement] {
            childInfos = children.map { inspectElement($0, depth: depth + 1, maxDepth: maxDepth) }
        }
    }

    return AXElementInfo(
        role: role,
        title: title,
        value: value,
        description: desc,
        position: .init(x: px, y: py),
        size: .init(width: sw, height: sh),
        enabled: enabled,
        focused: focused,
        children: childInfos
    )
}
