import Carbon
import AppKit
import ApplicationServices

func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
    var result: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, key as CFString, &result) == .success else { return nil }
    return result
}

let host = pid_t(CommandLine.arguments[1]) ?? 0
let mirror = CommandLine.arguments.contains("mirror")
let privacy = mirror || CommandLine.arguments.contains("privacy")
let avoid = CommandLine.arguments.contains("fullscreen")
let system = AXUIElementCreateSystemWide()
AXUIElementSetMessagingTimeout(system, 0.3)
var previous = "", sensitive = "unknown", fullscreen = false, tick = 0
var caps = Set<Int64>()
var tap: CFMachPort?
var lastApp: pid_t = 0
func refreshFocus() {
    let front = NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0
    if front != lastApp { caps.removeAll(); lastApp = front }
    sensitive = "unknown"
    if privacy {
        if IsSecureEventInputEnabled() { sensitive = "secure" }
        else if !AXIsProcessTrusted() { sensitive = "permission" }
        else if front != 0, let raw = attribute(system, kAXFocusedUIElementAttribute as String),
                CFGetTypeID(raw) == AXUIElementGetTypeID() {
            let focused = raw as! AXUIElement
            if let role = attribute(focused, kAXRoleAttribute as String) as? String {
                let sub = attribute(focused, kAXSubroleAttribute as String) as? String
                if sub == (kAXSecureTextFieldSubrole as String) { sensitive = "secure" }
                else if role != (kAXTextFieldRole as String) || sub != nil { sensitive = "clear" }
                else {
                    // A standard text field can legitimately have no subrole.
                    var value: CFTypeRef?
                    let status = AXUIElementCopyAttributeValue(focused, kAXSubroleAttribute as CFString, &value)
                    if status == .attributeUnsupported || status == .noValue { sensitive = "clear" }
                }
            }
        }
    }
    if sensitive != "clear" || fullscreen { caps.removeAll() }
}
func publish(_ heartbeat: Bool = false, buttons: Int = NSEvent.pressedMouseButtons & 7) {
    let listening = tap.map { CGEvent.tapIsEnabled(tap: $0) } ?? false
    let access = !mirror ? "off" : (listening ? "ready" : "permission")
    let ids = caps.sorted().map { String($0) }.joined(separator: ",")
    let value = "\(sensitive) \(fullscreen ? 1 : 0) \(buttons) \(access) \(ids)"
    if value != previous || heartbeat { print(value); fflush(stdout); previous = value }
}
func installTap() {
    guard mirror, tap == nil, CGPreflightListenEventAccess() else { return }
    let mask = [CGEventType.keyDown, .keyUp, .flagsChanged, .leftMouseDown, .leftMouseUp, .rightMouseDown, .rightMouseUp, .otherMouseDown, .otherMouseUp].reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
    tap = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .tailAppendEventTap, options: .listenOnly,
        eventsOfInterest: mask, callback: { _, type, event, _ in
            if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
                caps.removeAll()
                if type == .tapDisabledByTimeout, CGPreflightListenEventAccess(), let port = tap { CGEvent.tapEnable(tap: port, enable: true) }
            } else if [.leftMouseDown,.leftMouseUp,.rightMouseDown,.rightMouseUp,.otherMouseDown,.otherMouseUp].contains(type) {
                refreshFocus()
                let button = event.getIntegerValueField(.mouseEventButtonNumber)
                if button >= 0 && button <= 2 {
                    let mask = 1 << Int(button), held = NSEvent.pressedMouseButtons & 7
                    let down = [.leftMouseDown,.rightMouseDown,.otherMouseDown].contains(type)
                    publish(buttons: down ? held | mask : held & ~mask)
                }
                return Unmanaged.passUnretained(event)
            } else {
                refreshFocus()
                if sensitive == "clear" && !fullscreen {
                    let code = event.getIntegerValueField(.keyboardEventKeycode)
                    let down = type == .keyDown || (type == .flagsChanged && CGEventSource.keyState(.combinedSessionState, key: CGKeyCode(code)))
                    if down { caps.insert(code) } else { caps.remove(code) }
                }
            }
            publish()
            return Unmanaged.passUnretained(event)
        }, userInfo: nil)
    if let port = tap {
        let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, port, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
    }
}
func poll() {
    autoreleasepool {
        if tick % 8 == 0 {
            refreshFocus()
            fullscreen = false
            if avoid, let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != host {
                let element = AXUIElementCreateApplication(app.processIdentifier)
                AXUIElementSetMessagingTimeout(element, 0.3)
                if let raw = attribute(element, kAXFocusedWindowAttribute as String), CFGetTypeID(raw) == AXUIElementGetTypeID() {
                    fullscreen = (attribute(raw as! AXUIElement, "AXFullScreen") as? Bool) == true
                }
                if !fullscreen, app.bundleIdentifier != "com.apple.finder",
                   let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]],
                   let window = windows.first(where: { ($0[kCGWindowOwnerPID as String] as? Int32) == app.processIdentifier && ($0[kCGWindowLayer as String] as? Int) == 0 }),
                   let info = window[kCGWindowBounds as String] as? [String:CGFloat],
                   let x=info["X"], let y=info["Y"], let w=info["Width"], let h=info["Height"] {
                    let rect=CGRect(x:x,y:y,width:w,height:h)
                    fullscreen=NSScreen.screens.contains { screen in
                        guard let id=screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { return false }
                        return rect.contains(CGDisplayBounds(id.uint32Value).insetBy(dx:1,dy:1))
                    }
                }
            }
        }
        if fullscreen { caps.removeAll() }
        if tick % 75 == 0 { installTap() }
        publish(tick % 75 == 0)
        tick += 1
    }
}
poll()
let timer = Timer.scheduledTimer(withTimeInterval: 0.016, repeats: true) { _ in poll() }
RunLoop.main.run()
