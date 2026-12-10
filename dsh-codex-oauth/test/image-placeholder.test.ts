import assert from 'node:assert/strict'
import test from 'node:test'
import { imageCallPhase } from '../src/client/image-presentation.ts'

test('only unfinished calls in an open turn keep a generation placeholder', () => {
  assert.equal(imageCallPhase({ active: true, result: undefined }, true), 'pending')
  assert.equal(imageCallPhase({ active: false, result: undefined }, true), 'hidden')
  assert.equal(imageCallPhase({ active: true, result: undefined }, false), 'hidden')
  assert.equal(imageCallPhase({ active: false, result: { isError: true } }, false), 'hidden')
  assert.equal(imageCallPhase({ active: false, result: { isError: false } }, false), 'result')
})
