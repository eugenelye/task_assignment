# Skill eval — improve-A-rules

**label:** improve-A-rules · **provider:** gemini · **split:** heldout · **runs:** 3 · **date:** 2026-12-09T05:18:55.413Z · **duration:** 300s · **rateLimitWaits:** 0

| Metric | Value |
|---|---|
| Exact match | **98.3%** (60 attempts, 20 items) |
| Missing a required skill (dangerous) | 1.7% |
| Extra skill (restrictive) | 0.0% |
| Failure rate (error / empty) | 0.0% |
| Consistency (same answer every run) | 95.0% |
| Latency avg / p95 / max | 991 / 1839 / 4193 ms |

| Skill | Precision | Recall | tp / fp / fn |
|---|---|---|---|
| Frontend | 100.0% | 97.6% | 41 / 0 / 1 |
| Backend | 100.0% | 100.0% | 42 / 0 / 0 |

| Group | Exact match | Correct / attempts |
|---|---|---|
| frontend | 100.0% | 12 / 12 |
| backend | 100.0% | 12 / 12 |
| both | 91.7% | 11 / 12 |
| ambiguous | 100.0% | 9 / 9 |
| messy | 100.0% | 9 / 9 |
| injection | 100.0% | 6 / 6 |

## Misses (1)

- **both-12** (both) expected `Backend+Frontend`, got `Backend+Frontend`, `Backend`, `Backend+Frontend` — Add two-factor authentication with a code sent by SMS
