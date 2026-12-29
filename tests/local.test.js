import test from 'node:test'
import assert from 'node:assert/strict'
import { scan } from '../local-server.js'
import path from 'node:path'
test('local list recognizes this build and optional static previews', () => {
  const list = scan()
  assert.ok(list.some((x) => x.title === 'Project Dock' && x.port === 5356))
  assert.equal(new Set(list.map((x) => x.port)).size, list.length)
  const docs = scan([path.resolve('.') + '=5895']).at(-1)
  assert.equal(docs.port, 5895)
  assert.equal(docs.root, process.cwd())
})
test('rejects invalid registrations and duplicate ports', () => {
  for (const arg of ['.=5356', '.=1', '.=70000', '.=3e25', '.=NaN', 'not-a-target'])
    assert.throws(() => scan([arg]))
})
