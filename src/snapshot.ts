import { calculateStage, type DailyBar } from './stage-engine.ts'
import { rankEtfs, type PerformanceMetrics, type RankingInputRow } from './ranking-engine.ts'

export type Theme = { symbol: string; name: string; category: string; bars: DailyBar[] }

function verify(bars: DailyBar[], dates: string[]) {
  if (bars.length !== dates.length || bars.length < 253) throw Error('Missing sessions')
  bars.forEach((bar, i) => {
    const {date, open, high, low, close, volume} = bar
    const instant = Date.parse(date)
    if (date !== dates[i] || !Number.isFinite(instant) || new Date(instant).toISOString().slice(0,10) !== date ||
        (i > 0 && date <= dates[i-1])) throw Error('Unmatched or unordered session')
    if (![open, high, low, close].every(value => Number.isFinite(value) && value > 0) ||
        high < Math.max(open,close) || low > Math.min(open,close) ||
        !Number.isSafeInteger(volume) || volume < 0) throw Error('Invalid bar')
  })
}

// A month here is a fixed count of sessions, independent of calendar boundaries.
export function returns(bars: DailyBar[]): PerformanceMetrics {
  const last = bars.at(-1)?.close
  const change = (n: number) => {
    const start = bars.at(-n-1)?.close
    return last && start && last > 0 && start > 0 ? (last/start - 1) * 100 : null
  }
  return { oneW: change(5), oneM: change(21), threeM: change(63), sixM: change(126), oneY: change(252) }
}

export function snapshot(themes: Theme[], broad: DailyBar[], growth: DailyBar[], asOf: string) {
  if (!themes.length || new Set(themes.map(t => t.symbol)).size !== themes.length) {
    throw Error('Expected distinct themes')
  }
  const dates = broad.map(b => b.date)
  verify(broad, dates)
  verify(growth, dates)
  if (dates.at(-1) !== asOf) throw Error('Snapshot cutoff mismatch')
  const inputs: RankingInputRow[] = themes.map(({symbol,name,category,bars}) => {
    verify(bars, dates)
    const last = bars.at(-1)!
    return {
      symbol, name, category, exchange: 'SIM',
      quote: { close: last.close, changePct: (last.close / bars.at(-2)!.close - 1) * 100,
        volume: last.volume, averageVolume30d: null, marketCap: null },
      performance: returns(bars), result: calculateStage(bars, broad, growth),
      source: 'Simulated', freshness: 'Fixed snapshot'
    }
  })
  return rankEtfs(inputs, asOf + 'T21:00:00Z')
}
