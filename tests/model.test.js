import test from 'node:test'
import assert from 'node:assert/strict'
import {
  empty,
  demo,
  validate,
  suite,
  normalizeRepo,
  monthTotal,
  costSeries,
  offsetMonth,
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

import { chooseProjects, chooseIssues, publicProjects } from '../src/model.js'
test('public import skips duplicates and private entries while preserving project defaults', async () => {
  const fixture = [
    { full_name: 'A/sample', homepage: 'javascript:bad' },
    { full_name: 'B/sample' },
    { full_name: 'a/Sample' },
    { full_name: 'C/hidden', private: true },
    { full_name: suite[0].repo },
  ]
  const rows = chooseProjects(fixture, suite)
  assert.deepEqual(
    rows.map((t) => t.title),
    ['sample', 'B/sample'],
  )
  assert.equal(rows[0].url, '')
  assert.ok(validate({ ...empty, projects: rows }))
  assert.equal(chooseProjects([fixture.at(-1)], [])[0].port, 5351)
  await assert.rejects(() => publicProjects('invalid/name'))
})
test('issues are local copies and pull requests are excluded', () => {
  const rows = [
    { number: 1, title: 'mobile', state: 'open' },
    { number: 2, title: 'PR', state: 'open', pull_request: {} },
    { number: 3, title: 'closed', state: 'closed' },
  ]
  const tasks = chooseIssues(rows, suite[0], [])
  assert.equal(tasks.length, 1)
  assert.equal(chooseIssues(rows, suite[0], tasks).length, 0)
  assert.ok(validate({ ...demo, tasks }))
  assert.match(prompt(suite[0], tasks, 'fix'), /issues\/1/)
})

import { costPreview } from '../src/model.js'
test('charges compare by project, date, trimmed service and amount before adding', () => {
  const item = { pid: 'one', day: '2026-02-01', service: 'Storage', amount: 450 }
  const other = { ...item, pid: 'two' }
  const credit = { ...item, amount: -450 }
  const added = { ...item, day: '2026-02-02' }
  const charges = costPreview(
    [{ ...item, service: ' Storage' }, other, credit, added, { ...added, id: 'again' }],
    [item],
  )
  assert.deepEqual(charges.fresh, [other, credit, added])
  assert.equal(charges.duplicates.length, 2)
})

test('monthly activity counts credits and distinguishes zero from missing records', () => {
  const rows = [
    { pid: 'a', day: '2025-11-20', amount: 22.09 },
    { pid: 'b', day: '2025-11-21', amount: 10 },
    { pid: 'a', day: '2025-12-21', amount: 17 },
    { pid: 'a', day: '2025-12-21', amount: -17 },
    { pid: 'a', day: '2026-01-31', amount: -13 },
  ]
  assert.equal(offsetMonth('2026-01', -1), '2025-12')
  assert.equal(offsetMonth('2026-12', 1), '2027-01')
  assert.equal(offsetMonth('0001-01', -1), null)
  assert.deepEqual(costSeries(rows, '2025-11', 'a', '2026-01').slice(-4), [
    { id: '2025-10', count: 0, total: 0 },
    { id: '2025-11', count: 1, total: 22.09 },
    { id: '2025-12', count: 2, total: 0 },
    { id: '2026-01', count: 1, total: -13 },
  ])
  assert.equal(costSeries(rows, '2025-11', '', '2026-11').at(-1).total, 32.09)
})
