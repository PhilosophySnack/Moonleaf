import test from 'node:test'
import assert from 'node:assert/strict'
import { parseContext, inactiveContext } from '../apps/desktop/main/native-context.ts'

test('native packets expose held keys only for clear focus', () => {
  const packet = parseContext('clear 1 5 ready 30,48', 'win32')
  assert.deepEqual(packet, {
    context: { focus: 'clear', fullscreen: true, buttons: 5, access: 'ready' },
    codes: ['KeyA', 'KeyB']
  })
  for (const focus of ['secure', 'unknown', 'permission']) {
    const result = parseContext(focus + ' 0 0 permission 0,11', 'darwin')
    assert.equal(result.context.focus, focus)
    assert.deepEqual(result.codes, [])
  }
  assert.deepEqual(parseContext('unknown 0 0 off ', 'darwin'), { context: inactiveContext(), codes: [] })
})

test('malformed helper messages do not refresh the input watchdog', () => {
  for (const line of [
    'unrecognized 0 0 ready 1', 'clear 2 0 ready 1', 'clear 0 8 ready 1', 'clear 0 0 other 1',
    'clear 0 0 ready', 'clear 0 0 ready KeyA', 'clear 0 0 ready 1 2', 'clear 0 0 ready ' + '1'.repeat(801)
  ]) {
    assert.equal(parseContext(line, 'win32'), undefined)
  }
})
