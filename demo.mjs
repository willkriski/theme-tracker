import { snapshot } from './src/snapshot.ts'
import { sample } from './samples/generate.mjs'

const { themes, broad, growth, asOf } = sample()
const report = snapshot(themes, broad, growth, asOf)
console.log('Synthetic sample ·', asOf, report.counts)
console.table(report.rows.map(r => ({
  theme: r.name, lane: r.lane, score: r.score,
  week: r.performance.oneW.toFixed(1), month: r.performance.oneM.toFixed(1),
  quarter: r.performance.threeM.toFixed(1), trend: r.stageLabel
})))
