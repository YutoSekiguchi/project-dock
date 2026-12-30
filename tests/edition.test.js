import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeEdition } from '../src/edition.js'
const x = (id) => ({ id, title: id, repo: 'user/' + id, doi: 'doi/' + id, summary: 'initial' })
const start = { sourceCaption: 'before', projects: [{ ...x('a'), title: 'edited' }] }
const seed = {
  sourceCaption: 'after',
  priorCaption: 'before',
  localEdition: 'two',
  previousIds: ['a', 'b'],
  projects: [x('a'), x('b'), x('c')],
}
test('merge a local edition once without reviving deletions or overwriting edits', () => {
  const v = mergeEdition(start, seed)
  assert.deepEqual(
    v.projects.map((r) => r.title),
    ['edited', 'c'],
  )
  assert.equal(v.sourceCaption, 'after')
  const updated = { ...v, projects: [] }
  assert.equal(mergeEdition(updated, seed), updated)
  assert.equal(start.projects.length, 1)
})
test('protect known private repositories while respecting renamed projects', () => {
  const v = mergeEdition(start, {
    ...seed,
    projects: [{ ...x('a'), privateRepo: true, summary: 'corrected' }],
    previousLabels: { a: x('a') },
  })
  assert.equal(v.projects[0].privateRepo, true)
  assert.equal(v.projects[0].title, 'edited')
  assert.equal(v.projects[0].summary, 'corrected')
  assert.equal(start.projects[0].privateRepo, undefined)
})
test('do not change a different collection or a blank profile', () => {
  const blank = { ...start, sourceCaption: '' }
  assert.equal(mergeEdition(blank, seed), blank)
  assert.equal(mergeEdition(start, null), start)
  assert.equal(mergeEdition(start, { ...seed, priorCaption: 'another' }), start)
})
