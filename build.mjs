import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { sample } from './samples/generate.mjs'
import { snapshot } from './src/snapshot.ts'

const { themes, broad, growth, asOf } = sample()
const report = snapshot(themes, broad, growth, asOf)
const series = bars => bars.slice(-253).map(bar => Number(bar.close.toFixed(6)))
const rows = report.rows.map(row => {
  const { symbol, name, category, lane, score, performance, stageLabel, reason,
    performanceScore, structureScore, improvementScore, accelerationScore, locationScore } = row
  return { symbol, name, category, lane, score, performance, stageLabel, reason,
    performanceScore, structureScore, improvementScore, accelerationScore, locationScore,
    series: series(themes.find(t => t.symbol === symbol).bars) }
})
const data = { asOf, rows, broad: series(broad), growth: series(growth),
  dates: broad.slice(-253).map(bar => bar.date) }
const read = path => readFile(new URL(path, import.meta.url), 'utf8')
const css = await read('web/style.css')
const app = await read('web/app.js')
const html = (await read('web/index.html'))
  .replace('/* style */', () => css)
  .replace('/* snapshot */', () => 'const data = ' + JSON.stringify(data).replaceAll('<', '\\u003c'))
  .replace('/* application */', () => app)
await mkdir('dist', { recursive: true })
await writeFile('dist/index.html', html)
console.log('Open dist/index.html in a browser.')
