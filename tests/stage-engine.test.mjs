import assert from "node:assert/strict";
import test from "node:test";
import { calculateStage, aggregateWeekly } from "../src/stage-engine.ts";

function bars(values, volume = 1_000_000) {
  return values.map((close, index) => {
    const date = new Date(Date.UTC(2023, 0, 2 + index)).toISOString().slice(0, 10);
    return { date, open: close * 0.995, high: close * 1.01, low: close * 0.99, close, volume: typeof volume === "function" ? volume(index) : volume };
  });
}

test("weekly aggregation preserves chronological OHLCV", () => {
  const weekly = aggregateWeekly(bars(Array.from({ length: 15 }, (_, index) => 100 + index)));
  assert.ok(weekly.length >= 3);
  assert.equal(weekly[0].open, 99.5);
  assert.equal(weekly.at(-1).close, 114);
  assert.ok(weekly.every((bar) => bar.high >= bar.close && bar.low <= bar.close));
});

test("stage engine distinguishes advancing and declining weekly regimes", () => {
  const rising = bars(Array.from({ length: 320 }, (_, index) => 80 + index * 0.5));
  const falling = bars(Array.from({ length: 320 }, (_, index) => 240 - index * 0.45));
  const benchmark = bars(Array.from({ length: 320 }, () => 100));
  const risingResult = calculateStage(rising, benchmark, benchmark);
  const fallingResult = calculateStage(falling, benchmark, benchmark);
  assert.equal(risingResult.stage, "stage2");
  assert.equal(fallingResult.stage, "stage4");
  assert.equal(fallingResult.setupState, "declining");
  assert.equal(risingResult.dailyState, "uptrend");
  assert.ok(risingResult.daily.emaUpsloping);
  assert.ok((risingResult.daily.ema10SlopePct ?? 0) > 0);
});

test("weekly stage is determined by price and moving averages, not benchmark ratios", () => {
  const rising = bars(Array.from({ length: 320 }, (_, index) => 80 + index * 0.5));
  const risingBenchmark = bars(Array.from({ length: 320 }, (_, index) => 40 + index * 1.2));
  const fallingBenchmark = bars(Array.from({ length: 320 }, (_, index) => 400 - index * 0.8));
  assert.equal(calculateStage(rising, risingBenchmark, risingBenchmark).stage, "stage2");
  assert.equal(calculateStage(rising, fallingBenchmark, fallingBenchmark).stage, "stage2");
});

test("an emerging breakout is not actionable without a higher low", () => {
  const values = Array.from({ length: 320 }, (_, index) => index < 310 ? 100 + index * 0.15 : 150 + (index - 310) * 3);
  const benchmark = bars(Array.from({ length: 320 }, (_, index) => 100 + index * 0.05));
  const result = calculateStage(bars(values, (index) => index === 319 ? 5_000_000 : 1_000_000), benchmark, benchmark);
  assert.notEqual(result.setupState, "higher_low_armed");
  assert.ok(["emerging_pop", "extended_do_not_chase", "pullback_pending", "confirmed_stage_2"].includes(result.setupState));
});

test("daily regime exposes an early rotation when 10/21EMA turn up through the 50D", () => {
  const values = Array.from({ length: 340 }, (_, index) => {
    if (index < 300) return 100 - index * 0.03;
    if (index < 324) return 91 + (index - 300) * 0.04;
    return 92 + (index - 324) * 0.22;
  });
  const benchmark = bars(Array.from({ length: 340 }, () => 100));
  const result = calculateStage(bars(values), benchmark, benchmark);
  assert.ok(["emerging_rotation", "early_uptrend", "uptrend"].includes(result.dailyState));
  assert.ok(result.daily.emaUpsloping);
  assert.ok(result.daily.ema10SlopePct !== null && result.daily.ema21SlopePct !== null);
  assert.equal(result.daily.crossing50, true);
});
