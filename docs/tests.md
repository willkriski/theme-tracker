# Verification

Run `node --run test` with Node.js 24 or newer. The local reference run used Node.js 24.22.3 and passed **16 tests** with zero failures or skips.

| File | Checks | Tests |
| --- | --- | ---: |
| [Stage tests](../tests/stage-engine.test.mjs) | Weekly aggregation, rising and falling regimes, benchmark independence, breakouts and early rotation | 5 |
| [Ranking tests](../tests/ranking-engine.test.mjs) | Return confirmation, trend, relative weakness, quote versus closing state, tie handling and a reference comparison | 6 |
| [Snapshot tests](../tests/snapshot.test.mjs) | Reproducibility, trailing intervals, cutoff dates, malformed data, duplicate symbols and stable ordering | 5 |

## Reproduce the example

The fixed snapshot ends on 28 March 2025 and contains three established, four emerging and five watch themes. Run `node --run demo` to print the table. Reversing the input array yields the same result.

The browser checks loaded the generated HTML offline in Chromium at widths of 320, 390, 768, 1024 and 1360 pixels. They exercised the table, classification filters, chart ranges, theme selection and CSV export. To repeat the export check, select **Watch** and export. The file should have one header and five theme rows.

The Node tests execute TypeScript through native type stripping. They check runtime behavior. A separate TypeScript compiler check, browser automation runner and live data feeds are outside the included workflow.
