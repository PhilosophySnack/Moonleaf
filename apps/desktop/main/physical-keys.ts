// Native scan positions map to KeyboardEvent.code, independently of layout and IME.
function positions(groups: [number, string][]) {
  const keys = new Map<number, string>()
  for (const [start, names] of groups) {
    names.split(' ').forEach((code, i) => { if (code !== '-') keys.set(start + i, code) })
  }
  return keys
}
const windows = positions([
  [1, 'Escape Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace Tab'],
  [16, 'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Enter ControlLeft'],
  [30, 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backquote ShiftLeft Backslash'],
  [44, 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight NumpadMultiply AltLeft Space CapsLock'],
  [59, 'F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 NumLock ScrollLock Numpad7 Numpad8 Numpad9 NumpadSubtract Numpad4 Numpad5 Numpad6 NumpadAdd Numpad1 Numpad2 Numpad3 Numpad0 NumpadDecimal'],
  [86, 'IntlBackslash F11 F12'], [284, 'NumpadEnter ControlRight'], [309, 'NumpadDivide'], [311, 'PrintScreen AltRight'],
  [327, 'Home ArrowUp PageUp - ArrowLeft - ArrowRight - End ArrowDown PageDown Insert Delete'],
  [347, 'MetaLeft MetaRight ContextMenu Power'], [581, 'Pause']
])
const mac = positions([
  [0, 'KeyA KeyS KeyD KeyF KeyH KeyG KeyZ KeyX KeyC KeyV IntlBackslash KeyB KeyQ KeyW KeyE KeyR KeyY KeyT'],
  [18, 'Digit1 Digit2 Digit3 Digit4 Digit6 Digit5 Equal Digit9 Digit7 Minus Digit8 Digit0 BracketRight KeyO KeyU BracketLeft KeyI KeyP Enter KeyL KeyJ Quote KeyK Semicolon Backslash Comma Slash KeyN KeyM Period Tab Space Backquote Backspace'],
  [53, 'Escape MetaRight MetaLeft ShiftLeft CapsLock AltLeft ControlLeft ShiftRight AltRight ControlRight Fn'],
  [65, 'NumpadDecimal - NumpadMultiply - NumpadAdd - NumLock'], [75, 'NumpadDivide NumpadEnter'], [78, 'NumpadSubtract'],
  [81, 'NumpadEqual Numpad0 Numpad1 Numpad2 Numpad3 Numpad4 Numpad5 Numpad6 Numpad7 - Numpad8 Numpad9'],
  [96, 'F5 F6 F7 F3 F8 F9 - F11'], [109, 'F10'], [111, 'F12'], [114, 'Insert Home PageUp Delete F4 End F2 PageDown F1 ArrowLeft ArrowRight ArrowDown ArrowUp']
])
export function keycaps(ids: string, platform: string): string[] {
  const map = platform === 'win32' ? windows : mac
  return ids ? ids.split(',').map(id => map.get(Number(id))).filter(code => code !== undefined) : []
}
