import type { HostContext } from '../../../packages/contracts/src/core.ts'
import { keycaps } from './physical-keys.ts'

export function inactiveContext(): HostContext {
  return { focus: 'unknown', fullscreen: false, buttons: 0, access: 'off' }
}

// Each native helper emits the same five fields. An empty final field is valid.
export function parseContext(line: string, platform: string) {
  const fields = line.split(' ')
  if (fields.length !== 5) return
  const [focus, fullscreen, buttons, access, keys] = fields
  if (focus !== 'clear' && focus !== 'secure' && focus !== 'unknown' && focus !== 'permission') return
  if (access !== 'ready' && access !== 'off' && access !== 'permission') return
  if (!/^[01]$/.test(fullscreen) || !/^[0-7]$/.test(buttons) || !/^[0-9,]{0,800}$/.test(keys)) return
  const context: HostContext = { focus, fullscreen: fullscreen === '1', buttons: Number(buttons), access }
  return { context, codes: focus === 'clear' ? keycaps(keys, platform) : [] }
}
