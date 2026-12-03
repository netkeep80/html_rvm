# PC3-S4 bounded effects and generated EXEC

Design #61/7372562736. Frozen increments F #61/7372852843, HC #61/7372937554, G #61/7373008133, HB #61/7373190873, E #61/7373286987.

E01 fixture copies the exact pinned PrepareFullReport[5] subtree and 28 column strings; only the outer synthetic row and warmup wrapper are new. The temporary old C++ hook records the actual generated model and the result immediately after bare string EXEC. The new test reads actual generated model P/N from execution trace and committed MO. Expected literal address strings are deliberate: old COPY does not implicitly dereference its O string. No full corpus or general parallel semantics claim. Native workflow verifies pinned source/tree/blob and exact extraction before instrumentation. No production Studio integration in this draft.

Limited self-review delta D #61/7373445308: baseline region writes require dynamic structural reachability at each mutation, fresh IDs retain branch-local origin; explicit shared fuel accounting and separate speculative materialization count. Ten additional original native local controls reuse existing frozen F/G/HB/E inputs. No budget increase, no full-corpus claim.
