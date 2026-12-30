import assert from 'node:assert/strict'
import test from 'node:test'
import { sample } from '../samples/generate.mjs'
import { snapshot, returns } from '../src/snapshot.ts'
const run = d => snapshot(d.themes,d.broad,d.growth,d.asOf)

test('same seeded inputs and same calendar produce the same rankings', () => {
  const first = run(sample())
  const d = sample()
  d.themes.reverse()
  assert.deepEqual(run(d), first)
  assert.deepEqual(first.counts, { established: 3, emerging: 4, watch: 5 })
  assert.equal(first.rows[0].name, 'Optical networks')
  assert.equal(first.rows[0].score, 95)
  assert.equal(first.rows.find(r => r.name === 'Cloud security').lane, 'watch')
})
test('true trailing returns count intervals and preserve missing history', () => {
  const bars = [100,110,120,130,140,150].map(close => ({ close }))
  assert.deepEqual(returns(bars), { oneW: 50, oneM: null, threeM: null, sixM: null, oneY: null })
})
test('a stale cutoff or unmatched benchmark date blocks the snapshot', () => {
  const d = sample()
  assert.throws(() => run({...d,asOf:'2025-03-27'}), /cutoff/)
  d.growth[7].date = d.growth[6].date
  assert.throws(() => run(d), /session/)
})
test('partial series, duplicate symbols and impossible OHLC values fail closed', () => {
  const d = sample()
  const [a,b] = d.themes
  assert.throws(() => run({...d,themes:[a,a]}), /distinct/)
  a.bars[2].low = a.bars[2].high + 1
  assert.throws(() => run(d),/Invalid bar/)
  b.bars.splice(12,1)
  assert.throws(() => run({...d,themes:[b]}),/Missing/)
})
test('tied themes have stable ranks independent of input order', () => {
  const d = sample()
  const twin = {...d.themes[0], symbol:'SIM00'}
  d.themes = [d.themes[0], twin]
  const out = run(d)
  assert.equal(out.rows[0].symbol, 'SIM00')
  assert.equal(out.rows[0].score, out.rows[1].score)
  assert.equal(out.rows[1].laneRank, 2)
})
