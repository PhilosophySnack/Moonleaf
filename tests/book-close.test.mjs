import assert from 'node:assert/strict'
import test from 'node:test'
import {bookCloseStyles} from '../packages/contracts/src/core.ts'
import {normalize, profileVersion, restorePreferences} from '../packages/engine/src/settings.ts'
import {closing, closingPosition, opening} from '../packages/ui/src/spellbook-sequence.js'
import {translate} from '../packages/ui/src/strings.js'

const catalog = [{id:'ginkgo'}, {id:'huangyue'}]

test('older and invalid settings use the star seal without resetting other choices', () => {
  for (const bookCloseStyle of [undefined, null, 'silk', 'toString', 1, ['chain']]) {
    const prefs = normalize({bookCloseStyle, scale:85, language:'en'}, catalog)
    assert.equal(prefs.bookCloseStyle, 'star')
    assert.equal(prefs.scale, 85)
    assert.equal(prefs.language, 'en')
  }
})

test('one spellbook style follows a cat change and a restart in both languages', () => {
  assert.deepEqual(bookCloseStyles, ['star','chain','brooch'])
  for (const bookCloseStyle of bookCloseStyles) {
    const {prefs, profiles} = restorePreferences(catalog, profileVersion, {bookCloseStyle})
    const next = profiles.select(prefs,'huangyue')
    assert.equal(next.bookCloseStyle, bookCloseStyle)
    const saved = JSON.parse(JSON.stringify({settings:next, catProfiles:profiles.snapshot(next)}))
    for (const cat of Object.values(saved.catProfiles)) assert.ok(!('bookCloseStyle' in cat))
    const restored = restorePreferences(catalog, profileVersion, saved.settings, saved.catProfiles)
    assert.equal(restored.profiles.select(restored.prefs,'ginkgo').bookCloseStyle, bookCloseStyle)
    for (const key of ['bookCloseStyle','closeBook','seal-'+bookCloseStyle]) {
      assert.notEqual(translate(key,'zh'), translate(key,'en'))
    }
  }
})

test('the seal leads the closing cover, which rests before fading out', () => {
  assert.ok(closingPosition(0) >= opening.coverStart + opening.coverTravel)
  assert.equal(closingPosition(0), closingPosition(255))
  for (let ms=1; ms<=closing.duration; ms++) {
    assert.ok(closingPosition(ms) <= closingPosition(ms-1))
  }
  assert.equal(closingPosition(1430), closingPosition(1530))
  assert.equal(closingPosition(closing.duration), 0)
  assert.equal(closingPosition(closing.duration + 100), 0)
})
