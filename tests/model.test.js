import test from 'node:test'
import assert from 'node:assert/strict'
import {
  empty,
  demo,
  validate,
  suite,
  normalizeRepo,
  monthTotal,
  costsFromCSV,
  costExample,
  summarize,
  prompt,
} from '../src/model.js'
import { localDay } from '../src/data.js'
test('suite and demo', () => {
  assert.ok(validate(demo))
  assert.ok(validate(empty))
  assert.equal(suite.length, 6)
})
test('monthly totals', () => {
  const c = costsFromCSV(costExample, suite)
  assert.equal(monthTotal(c, localDay().slice(0, 7)), 1200)
  assert.throws(() => costsFromCSV('project,date,service,amount_jpy\nOther,2020-01-01,api,480', suite))
})
test('reject invalid repository names', () => {
  assert.equal(normalizeRepo('https://github.com/foo/bar.git'), 'foo/bar')
  assert.equal(normalizeRepo('foo/../bar'), '')
  assert.equal(normalizeRepo('javascript:bad'), '')
})
test('duplicate ports', () => {
  assert.equal(summarize(suite).size, 0)
  assert.ok(summarize([...suite, suite[0]]).has(5351))
})
test('prompts are local and include objective', () => {
  assert.ok(prompt(suite[2], demo.tasks, 'test our feature').includes('test our feature'))
})
