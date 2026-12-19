import test from 'node:test'
import assert from 'node:assert/strict'
import {scheduleTabSpray} from '../apps/desktop/renderer/components/tab-spray.ts'

test('tab spray fires once at 110 ms without waiting for an animation frame', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  let count = 0
  scheduleTabSpray(() => count++)
  t.mock.timers.tick(109)
  assert.equal(count, 0)
  t.mock.timers.tick(1)
  assert.equal(count, 1)
  t.mock.timers.tick(195)
  assert.equal(count, 1)
})

test('changing tabs restarts the full delay for the latest selection', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const impacts = []
  const cancel = scheduleTabSpray(() => impacts.push('interact'))
  t.mock.timers.tick(64)
  cancel()
  scheduleTabSpray(() => impacts.push('system'))
  t.mock.timers.tick(109)
  assert.deepEqual(impacts, [])
  t.mock.timers.tick(1)
  assert.deepEqual(impacts, ['system'])
})

test('closing the panel cancels a pending spray', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  let count = 0
  const cancel = scheduleTabSpray(() => count++)
  t.mock.timers.tick(109)
  cancel()
  t.mock.timers.tick(195)
  assert.equal(count, 0)
})
