import definitions from './themes.json' with { type: 'json' }

// A synthetic calendar of weekdays. Exchange holidays are deliberately absent.
export function sampleBars({ pace, late, pulse, seed }) {
  let state = seed
  const random = () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296)
  const bars = []
  let prior = 95 + random() * 10
  const start = Date.UTC(2024, 0, 8)
  for (let day = 0; bars.length < 320; day++) {
    const date = new Date(start + day * 86400000)
    if ([0, 6].includes(date.getUTCDay())) continue
    const i = bars.length
    const drift = (i < 257 ? pace : i < 303 ? late : pulse) / 100
    const open = prior * (1 + (random() - 0.5) * 0.004)
    const close = open * (1 + drift + (random() - 0.5) * 0.015 + 0.0025 * Math.sin(i/4 + seed))
    const high = Math.max(open, close) * (1 + random() * 0.007)
    const low = Math.min(open, close) * (1 - random() * 0.007)
    const volume = Math.round(500000 + random() * 2500000)
    bars.push({date: date.toISOString().slice(0,10), open, high, low, close, volume})
    prior = close
  }
  return bars
}

export function sample() {
  const broad = sampleBars({ pace: 0.04, late: 0.04, pulse: 0.015, seed: 701 })
  const growth = sampleBars({ pace: 0.07, late: 0.06, pulse: 0.09, seed: 790 })
  const themes = definitions.map(row => ({...row, bars: sampleBars(row)}))
  return { themes, broad, growth, asOf: broad.at(-1).date }
}
