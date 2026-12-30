# Theme Tracker

**Which themes are leading, and which are only having a good week?** Theme Tracker compares market groups over five timeframes, checks the underlying trend and explains why each group appears in a particular category.

I built this to shorten a repetitive research task. A one-week leaderboard is easy to scan, but it can put a short rebound ahead of a sustained advance. I wanted a view that exposed both the move and its context, with enough detail to challenge a ranking.

![Ranked fictional themes with five return windows, a benchmark chart and a score breakdown.](docs/rankings.png)

## Try the dashboard

Use Node.js 24 or later. All data is synthetic. The example runs offline without an install, credentials or paid feeds.

```sh
node --run demo
node --run test
node --run build
```

Open `dist/index.html` in a browser. The build runs the TypeScript engines and packages the resulting snapshot with a standalone interface.

1. **Sort by 1W.** Satellite links leads the sample with a 2.7% week. Its three-month return is just 0.9%.
2. **Sort by Score.** Optical networks leads with a score of 95 and an 18.4% three-month return.
3. **Choose Watch and open Cloud security.** The daily trend shows early rotation. It still trails over three months. [Inspect the recovery example](docs/recovery.png).
4. Switch chart windows to compare the theme with both benchmarks. Export the current filtered and sorted rows as CSV.

These values describe one deterministic fixture. They provide no evidence of investment performance.

## Architecture

![Snapshot pipeline from two synthetic benchmarks and twelve themes to a fixed comparison group.](docs/architecture.svg)

The score is computed once across the full universe. Filtering the display cannot quietly turn an average theme into a leader. Sorting by a horizon changes the view and leaves the scoring policy intact.

| Module | Responsibility |
| --- | --- |
| [Sample generator](samples/generate.mjs) | Produce 320 synthetic weekday bars for each of 12 themes and two benchmarks. |
| [Snapshot boundary](src/snapshot.ts) | Reject mismatched calendars, impossible prices, duplicates or the wrong cutoff. |
| [Stage engine](src/stage-engine.ts) | Aggregate weekly bars and evaluate moving averages, trend, price structure and benchmark ratios. |
| [Ranking engine](src/ranking-engine.ts) | Compute peer percentiles, score established and emerging leadership, and explain the classification. |
| [Dashboard](web/app.js) | Sort, filter, compare chart windows and export the displayed data. |

[Scoring method and trade-offs](docs/method.md) · [Test results](docs/tests.md) · [Sample inputs](samples/themes.json)

## AI-assisted development

I defined the questions, the distinction between an emerging theme and an established leader, and the cases where a high return can mislead. I used Codex to work through the indicators, implement the dashboard and develop counterexamples. For instance, a theme can be trending up in absolute terms while trailing a stronger benchmark. The tests keep those two judgments separate.

I also used a direct, slower calculation as a reference when simplifying the ranking code. The new implementation sorts each column once. A regression test checks the optimized ranks against counts of peers above and below each observation, including ties and gaps.

## Scope and technology

TypeScript, JavaScript, Node.js, SVG, HTML, CSS, the built-in test runner and GitHub Actions. This repository isolates the analytical core and a reproducible dashboard. The larger application also deals with data acquisition and persistence. Those integrations, account information, live alerts, portfolio logic and position sizing are outside this example.

The model is a descriptive research tool. Scores are relative to the chosen comparison group. No score predicts a return or places an order.
