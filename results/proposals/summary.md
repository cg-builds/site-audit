# Proposal eval

Every flawed fixture audit (46), seeds 41,42,43. "Unsupported" means refused by the claim checker in `src/claims.mjs`. Delivered is 0 by design: what fails twice is taken out and the proposal is flagged.

| Model | Proposals | Errors | Sentences | Unsupported, first draft | Unsupported, after one rewrite | Delivered | Flagged | Median time | Slowest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| qwen3:4b | 138 | 0 | 922 | 59 (6.4%) | 13 (1.4%) | 0 | 12 | 1.4 s | 3.7 s |
| qwen3:8b | 138 | 0 | 1077 | 64 (5.9%) | 30 (2.8%) | 0 | 21 | 2.0 s | 5.5 s |
| qwen3.8:27b | 138 | 0 | 881 | 27 (3.1%) | 4 (0.5%) | 0 | 4 | 2.8 s | 94.0 s |
