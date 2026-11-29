# PJ-X2a — implementation work in progress
Accepted preregistration R1 + R2: #57/7263967580, #57/7264085059; acceptance #57/7264259171.
Exact base 05e41b67511c65233cec5dc7357aa93e1efd3226, tree 5394677d877252379a40c02545ea75aac2d5b543.
Phase 1: independent literal fixture transcription and native oracle runner/tests. 14 main / 46 transitions, one auxiliary A04b / one transition. No candidate carrier is implemented in this commit; no candidate parity or physical cost claim. Draft only, not ready for audit or merge. Next phase: independent aggregate and hybrid storage/dispatch, full comparison harness with fixed scenario admission, all observations and accounting.
Explicit generated IDs for A02/A03 follow the frozen default allocator order (N$/P$); fixtures never read oracle output to construct candidate input. Native test checks oracle statuses and selected discriminating observations, not yet full candidate comparison.
