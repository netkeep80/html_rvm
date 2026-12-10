# A0 R2 — трассировка требований, evidence и открытых gates

Companion to [архитектурный синтез](ARCHITECTURE-A0.md), exact BASE d3332d79217fccb77ccddf72379dc985e9e9b840 TREE 5f3c6584ccfcbeb13f88a449dde7229d55463c0f. Read each of the 62 top-level YAML statements at BASE. IDs checked against exact tree (62/62 distinct). Lifecycle partition 45 current, 5 historical, 12 candidates; published=0, verified by existing REQ-AUTH normalization test. This is a review matrix, not a new requirement registry or new verified_by edges. Current normative source remains requirements/*.rg.yaml. Evidence references abbreviated paths under tests/ or exact accepted Issues; no full re-execution of historical external archives. C=current, K=candidate (not accepted), H=historical; E=established in stated narrow obligation, P=partial, D=contract/declaration only, G=missing implementation/evidence, H=historical routing. Even E does not promote lifecycle or prove unrelated obligations. All proposed deferrals subject to A0 author decision.

## 1. Per-ID disposition: 62/62

| Requirement | Lifecycle | Evidence | Stage / architecture | Review |
|---|---|---|---|---|
| [HRVM-ADAPT-001](../requirements/HRVM-ADAPT-001.rg.yaml) | C | G | S3; I4 contract | DBMSDocumentProvider maps documentId inside adapter; genesis/ancestry/snapshot + historical 2.2 gap remain; no live adapter evidence. |
| [HRVM-ARCH-001](../requirements/HRVM-ARCH-001.rg.yaml) | C | P | §5; I2/S3 | bootstrap-contract, Memory read-only, separation in actual tree. Transitive independence and DBMS adapter parity not established. |
| [HRVM-BOOT-001](../requirements/HRVM-BOOT-001.rg.yaml) | C | E | §7; existing | bootstrap-contract structural positives/negatives only; explicitly not behavior or author acceptance. |
| [HRVM-CASE-001](../requirements/HRVM-CASE-001.rg.yaml) | C | G | I3, S4 | PC3/4 report oracle not cash/warehouse. Require sign/unit/role, missing≠0, dates and operation identity; synthetic only. |
| [HRVM-GOAL-001](../requirements/HRVM-GOAL-001.rg.yaml) | K | P | §1, I5 | Studio Run/Step bounded; one production engine not yet. |
| [HRVM-GOAL-002](../requirements/HRVM-GOAL-002.rg.yaml) | K | P | §4–5, I2/I4 | working-session C20/21/22/25 and PC2 reflection; integrated session/persistence not complete. |
| [HRVM-GOAL-003](../requirements/HRVM-GOAL-003.rg.yaml) | K | P | §5, I2/S3 | S0 separation, Memory provider and contract; full integration pending. |
| [HRVM-LICENSE-001](../requirements/HRVM-LICENSE-001.rg.yaml) | C | P | I5 | LICENSE exists; verify future distribution metadata; no functional proof implied. |
| [HRVM-PERSIST-001](../requirements/HRVM-PERSIST-001.rg.yaml) | H | H | PERSIST-* | Historical superseded, preserve six atomics and WRITE provenance. |
| [HRVM-PERSIST-AUTH-001](../requirements/HRVM-PERSIST-AUTH-001.rg.yaml) | C | G | §5, I4 | Separate trusted host decision; no executable persistence gate yet. |
| [HRVM-PERSIST-DBMS-001](../requirements/HRVM-PERSIST-DBMS-001.rg.yaml) | C | P | §5, I4/S3 | Independence is contract; actual adapter not implemented. |
| [HRVM-PERSIST-FAIL-001](../requirements/HRVM-PERSIST-FAIL-001.rg.yaml) | C | G | I4 | C06/07/24 denial/no writer/conflict leaves publication untouched; current RAM rollback not proof. |
| [HRVM-PERSIST-HISTORY-001](../requirements/HRVM-PERSIST-HISTORY-001.rg.yaml) | C | G | I4 | C26 selected effect only; no automatic intermediate history, actual commit pending. |
| [HRVM-PERSIST-INTENT-001](../requirements/HRVM-PERSIST-INTENT-001.rg.yaml) | C | G | §5, I4 | C23 explicit intent and base/selection; exact syntax deferred, host.add not intent. |
| [HRVM-PERSIST-NEUTRAL-001](../requirements/HRVM-PERSIST-NEUTRAL-001.rg.yaml) | C | G | §5, I4 | Proposed neutral ChangeRequest; no actual integrated intent implementation. |
| [HRVM-PORT-001](../requirements/HRVM-PORT-001.rg.yaml) | H | H | PORT-* | Historical superseded; six atomics preserve declared surface and boundary. |
| [HRVM-PORT-BOUNDARY-001](../requirements/HRVM-PORT-BOUNDARY-001.rg.yaml) | C | E | §5, I2 | bootstrap-contract verifies declaration boundary, resolver inside engine; future provider conformance separate. |
| [HRVM-PORT-DATA-001](../requirements/HRVM-PORT-DATA-001.rg.yaml) | C | P | §5, I4 | document-port.d.ts JSONValue/Patch; read-only implementation; RFC6902 writer absent. |
| [HRVM-PORT-JSON-001](../requirements/HRVM-PORT-JSON-001.rg.yaml) | C | P | §3, I2/I4 | strict-json, memory/working C18; commit and all boundary checks not established. |
| [HRVM-PORT-READER-001](../requirements/HRVM-PORT-READER-001.rg.yaml) | C | E | §5, I2 | bootstrap-contract and Memory methods establish declaration; general read conformance separate. |
| [HRVM-PORT-VERSION-001](../requirements/HRVM-PORT-VERSION-001.rg.yaml) | C | D | §5, S3 | DocumentPort/1 version independent; no production DBMS version coupling; enforce on future changes. |
| [HRVM-PORT-WRITER-001](../requirements/HRVM-PORT-WRITER-001.rg.yaml) | C | E | §5, I4 | bootstrap-contract and C09 separate optional writer declaration; execution unimplemented. |
| [HRVM-PRODUCT-000](../requirements/HRVM-PRODUCT-000.rg.yaml) | C | P | §1–5, I1–I5 | R0/E1/PC2/PC4 and S1A partial; actual integrated autonomous VM not yet. |
| [HRVM-PROJECT-000](../requirements/HRVM-PROJECT-000.rg.yaml) | C | P | A0 gate, all stages | Exact Issue/PR/CI audit/author gate; this draft not independently accepted. Existing pinned guard; never infer acceptance from green. |
| [HRVM-READ-001](../requirements/HRVM-READ-001.rg.yaml) | C | P | I2/S3 | Memory C01/02/03/08/16 read detach & subset error codes; integrity/authorization/general provider still gap. |
| [HRVM-REF-001](../requirements/HRVM-REF-001.rg.yaml) | H | H | REF-* | Historical superseded; eight atomics keep semantic distinctions. |
| [HRVM-REF-CONTEXT-001](../requirements/HRVM-REF-CONTEXT-001.rg.yaml) | C | P | §4, I1 | E1/PC2 contextual $role/parents, H/V/VIEW finite oriented forest (§4), multiple roots permitted; selected profiles not all contexts. |
| [HRVM-REF-DBMS-001](../requirements/HRVM-REF-DBMS-001.rg.yaml) | C | P | §2/5, I2/S3 | N/P logical IDs and neutral declarations; future adapter test no physical head leakage. |
| [HRVM-REF-IDENTITY-001](../requirements/HRVM-REF-IDENTITY-001.rg.yaml) | C | P | §2, I1/I2 | R0 no resurrection/PJ stable occurrence; global logical document resolver and reimport not established. |
| [HRVM-REF-KINDS-001](../requirements/HRVM-REF-KINDS-001.rg.yaml) | C | P | §3/8, I1 | PC4 C2 explicit role forms; §3.1 fixes disjoint classification, DATA vs EXEC and live admission; I1 implementation/regression gate; no implicit legacy. |
| [HRVM-REF-LIMIT-001](../requirements/HRVM-REF-LIMIT-001.rg.yaml) | C | P | §4/5, I1/I2 | PC2 recursive reject + deadline worker, strict clone cap; complete resolver resource admission not proved. |
| [HRVM-REF-PATH-001](../requirements/HRVM-REF-PATH-001.rg.yaml) | C | P | §3/4, I1/I2 | PC2 typed path and RFC6901 witnesses; integrate document resolution. |
| [HRVM-REF-READ-001](../requirements/HRVM-REF-READ-001.rg.yaml) | C | P | §5, I2 | read-only Memory/working isolated; integrated reference reads against snapshot pending. |
| [HRVM-REF-WORK-001](../requirements/HRVM-REF-WORK-001.rg.yaml) | C | P | §4/5, I2 | working-session C20/25 and PC2 rollback separately; integrated resolver isolation required. |
| [HRVM-REQ-AUDIT-001](../requirements/HRVM-REQ-AUDIT-001.rg.yaml) | K | P | A0 gate | REQ-NORM previous audit; A0 independent audit pending; no authority migration. |
| [HRVM-REQ-GLOSSARY-001](../requirements/HRVM-REQ-GLOSSARY-001.rg.yaml) | K | P | §2–4 | existing GLOSSARY plus disambiguation; future normative additions require exact canonical definition. |
| [HRVM-REQ-PRIORITY-001](../requirements/HRVM-REQ-PRIORITY-001.rg.yaml) | K | P | §8 | priority map/test for 62 top-level; 38 research IDs outside frozen map; clarify candidate scope before accepting, not a current conflict. |
| [HRVM-REQ-VERIFY-001](../requirements/HRVM-REQ-VERIFY-001.rg.yaml) | K | P | §8, matrix | No new verified_by; existing evidence limits recorded. Per-ID complete behavioral coverage not claimed. |
| [HRVM-SEC-001](../requirements/HRVM-SEC-001.rg.yaml) | C | P | §5, I2/I4/S3 | strict JSON, scoped capabilities/worker, PJ-E synthetic boundary; arbitrary code isolation, C17, private report and authority policy not proven. |
| [HRVM-SNAP-001](../requirements/HRVM-SNAP-001.rg.yaml) | C | P | §5, I2/I4 | Memory C08/15/16; C04 postcommit immutable snapshot and integrity checks not executed. |
| [HRVM-TEST-001](../requirements/HRVM-TEST-001.rg.yaml) | H | H | TEST-* | Historical superseded; eight atomics preserve test boundaries, old links not proof of full behavior. |
| [HRVM-TEST-CAP-001](../requirements/HRVM-TEST-CAP-001.rg.yaml) | C | P | I1/I2/I4 | PC2 ownership, PC3 guarded growth, C09; actual writer/read capability C12/17/24 gaps. |
| [HRVM-TEST-EVIDENCE-001](../requirements/HRVM-TEST-EVIDENCE-001.rg.yaml) | C | E | §7, A0 gate | Native receipts vs docs/traceability distinguished; no claim complete conformance. |
| [HRVM-TEST-MATRIX-001](../requirements/HRVM-TEST-MATRIX-001.rg.yaml) | C | P | Cxx table below | Planned/partial/executed scoped distinctions recorded; no automatic promotion. |
| [HRVM-TEST-PARITY-001](../requirements/HRVM-TEST-PARITY-001.rg.yaml) | C | G | S3 | C10 identical provider scenarios pending; historical old/new not Memory/DBMS parity. |
| [HRVM-TEST-PERSIST-001](../requirements/HRVM-TEST-PERSIST-001.rg.yaml) | C | G | I4 | C23/24/26 actual authorization+commit missing. |
| [HRVM-TEST-POLARITY-001](../requirements/HRVM-TEST-POLARITY-001.rg.yaml) | C | P | I1–I5/S3 | R0/PC2/PC3 positive/negative subset; missing writer/DBMS cases block matching conformance. |
| [HRVM-TEST-READ-001](../requirements/HRVM-TEST-READ-001.rg.yaml) | C | P | I2/S3 | Memory tests pure read/identity/error subset; provider-integrated authority/integrity errors still needed. |
| [HRVM-TEST-WORK-001](../requirements/HRVM-TEST-WORK-001.rg.yaml) | C | P | I2 | working-session C21/22 million RAM-only operations no commit; integrated high-frequency RVM negative effects test needed. |
| [HRVM-TEST-WRITE-001](../requirements/HRVM-TEST-WRITE-001.rg.yaml) | C | G | I4 | C05/06/07 atomic multi-doc, invalid patch and stale conflict not implemented. |
| [HRVM-USER-001](../requirements/HRVM-USER-001.rg.yaml) | K | P | I2/I5 | Memory + working-session and UI drafts; integrated execution from snapshot pending. |
| [HRVM-USER-002](../requirements/HRVM-USER-002.rg.yaml) | K | P | I5 | S1A UI/working snapshot separation; persistent state view and commit not integrated. |
| [HRVM-USER-003](../requirements/HRVM-USER-003.rg.yaml) | K | G | I4 | Host explicitly allow/deny selected effect; not implemented. |
| [HRVM-USER-004](../requirements/HRVM-USER-004.rg.yaml) | K | P | I2/S3 | Neutral reader declaration and Memory; adapter without physical leakage remains pending. |
| [HRVM-VERSION-001](../requirements/HRVM-VERSION-001.rg.yaml) | K | E | I5 | versioning/playground tests and exact main01.49 deployment; candidate flag remains false, no architecture number change authorized. |
| [HRVM-WORK-001](../requirements/HRVM-WORK-001.rg.yaml) | C | P | §4–5, I2 | working-session C20/21/22/25 scoped; PC2/PC3 uses research session, not DocumentReader-integrated runtime. |
| [HRVM-WRITE-001](../requirements/HRVM-WRITE-001.rg.yaml) | H | H | WRITE-* | Historical superseded; five atomics preserve optional writer and single-provider atomicity. |
| [HRVM-WRITE-ATOMIC-001](../requirements/HRVM-WRITE-ATOMIC-001.rg.yaml) | C | G | I4 | C05/06/07 actual RFC6902 multi-document CAS single provider not implemented. |
| [HRVM-WRITE-CAP-001](../requirements/HRVM-WRITE-CAP-001.rg.yaml) | C | P | §5, I4 | separate optional interface and Memory no writer; actual trusted host admission untested. |
| [HRVM-WRITE-FAIL-001](../requirements/HRVM-WRITE-FAIL-001.rg.yaml) | C | G | I4 | C06/07/24 invalid patch/stale/denied no partial publish missing. |
| [HRVM-WRITE-SCOPE-001](../requirements/HRVM-WRITE-SCOPE-001.rg.yaml) | C | D | §5, I4 | document-port.d.ts and docs single provider; no global CAS/consensus; implement only scoped contract. |
| [HRVM-WRITE-TRIGGER-001](../requirements/HRVM-WRITE-TRIGGER-001.rg.yaml) | C | P | §5, I2/I4 | C21/22 no writer in working-session; actual explicit trigger test C23/24 missing. |

## 2. Research requirements: 38/38 BASE + 1 A0 candidate, separate from normative partition

The following 38 BASE IDs remain research artifacts (no automatic current promotion); scoped decisions are external author receipts, not changes to flags. One new [HRVM-MO-A0-001](../requirements/research/HRVM-MO-A0-001.rg.yaml) registers the already authorized A0 deliverable and causal links to both documents; all lifecycle flags false, no new behavioral verification claim. Total research IDs in candidate: 39. Each listed ID routes to its existing artifact/tests in the native graph and to the cited gate.
| IDs (HRVM- prefix) | Accepted evidence / disposition |
|---|---|
| [MO-EXEC-001](../requirements/research/HRVM-MO-EXEC-001.rg.yaml), [MO-PARITY-001](../requirements/research/HRVM-MO-PARITY-001.rg.yaml), [MO-COMPACT-001](../requirements/research/HRVM-MO-COMPACT-001.rg.yaml) | PC3/PC4 closed scoped; #18/7202378622; broader production execution/compactness not asserted; I1/I3 |
| [MO-REF-001](../requirements/research/HRVM-MO-REF-001.rg.yaml) | R0 #26 and docs/MO-REFERENCE-R0; exact G and δ; I1 reference |
| [MO-PC1-E1-001](../requirements/research/HRVM-MO-PC1-E1-001.rg.yaml), [MO-PC1-E2-001](../requirements/research/HRVM-MO-PC1-E2-001.rg.yaml), [MO-PC1-J1-001](../requirements/research/HRVM-MO-PC1-J1-001.rg.yaml) | PR41/42/44, E1 typed frames and J1 admission; general PC1 completeness open; I1 |
| [MO-PC2-A1-001](../requirements/research/HRVM-MO-PC2-A1-001.rg.yaml), [MO-PC2-A2-001](../requirements/research/HRVM-MO-PC2-A2-001.rg.yaml), [MO-UNIFIED-STUDIO-001](../requirements/research/HRVM-MO-UNIFIED-STUDIO-001.rg.yaml) | PR49/51/53 and #52/7261722791; reflection/VIEW/EXEC scoped; public Studio migration I5 |
| [MO-PC3-ORACLE-A-001](../requirements/research/HRVM-MO-PC3-ORACLE-A-001.rg.yaml), [MO-PC3-S1-001](../requirements/research/HRVM-MO-PC3-S1-001.rg.yaml), [MO-PC3-S2-001](../requirements/research/HRVM-MO-PC3-S2-001.rg.yaml), [MO-PC3-S3-001](../requirements/research/HRVM-MO-PC3-S3-001.rg.yaml), [MO-PC3-S4-001](../requirements/research/HRVM-MO-PC3-S4-001.rg.yaml) | PC3 #61/7389782857; actual old/new and nested iteration/host controls; I1/I3 |
| [MO-PC3-S5A-001](../requirements/research/HRVM-MO-PC3-S5A-001.rg.yaml), [MO-PC3-S5B1-001](../requirements/research/HRVM-MO-PC3-S5B1-001.rg.yaml), [MO-PC3-S5B2A-001](../requirements/research/HRVM-MO-PC3-S5B2A-001.rg.yaml), [MO-PC3-S5B2B-001](../requirements/research/HRVM-MO-PC3-S5B2B-001.rg.yaml), [MO-PC3-S5B2C-001](../requirements/research/HRVM-MO-PC3-S5B2C-001.rg.yaml), [MO-PC3-S5C1-001](../requirements/research/HRVM-MO-PC3-S5C1-001.rg.yaml), [MO-PC3-S5C2-001](../requirements/research/HRVM-MO-PC3-S5C2-001.rg.yaml), [MO-PC3-S5C3-001](../requirements/research/HRVM-MO-PC3-S5C3-001.rg.yaml) | PC3 #61 final; indexed transaction, admission, timeout and growth/lifetime evidence; I1/I2 |
| [MO-PC3-S6A-001](../requirements/research/HRVM-MO-PC3-S6A-001.rg.yaml), [MO-PC3-S6B-001](../requirements/research/HRVM-MO-PC3-S6B-001.rg.yaml), [MO-PC3-S6B2-001](../requirements/research/HRVM-MO-PC3-S6B2-001.rg.yaml) | PC3 #61 final; clock/exception/output/text/registry scope; I3, no production host persistence |
| [MO-PC4-A-001](../requirements/research/HRVM-MO-PC4-A-001.rg.yaml), [MO-PC4-B1-001](../requirements/research/HRVM-MO-PC4-B1-001.rg.yaml), [MO-PC4-B2A-001](../requirements/research/HRVM-MO-PC4-B2A-001.rg.yaml), [MO-PC4-B2B-001](../requirements/research/HRVM-MO-PC4-B2B-001.rg.yaml), [MO-PC4-C-001](../requirements/research/HRVM-MO-PC4-C-001.rg.yaml) | PC4 #78/7394382745; explicit C2 roles/actual comparison, I1/I3 |
| [MO-PJ-X1-001](../requirements/research/HRVM-MO-PJ-X1-001.rg.yaml), [MO-PJ-X2A-001](../requirements/research/HRVM-MO-PJ-X2A-001.rg.yaml), [MO-PJ-X2B-001](../requirements/research/HRVM-MO-PJ-X2B-001.rg.yaml), [MO-PJ-X2C-001](../requirements/research/HRVM-MO-PJ-X2C-001.rg.yaml) | PJ #57/7358457753; W1–W10 domains and counterexamples; no universal physical carrier; I1 |
| [MO-V4-A-001](../requirements/research/HRVM-MO-V4-A-001.rg.yaml), [MO-V5-A-001](../requirements/research/HRVM-MO-V5-A-001.rg.yaml) | V4/V5 #84/7588333715; finite physical evidence, no production carrier decision |
| [MO-PJ-E-A-001](../requirements/research/HRVM-MO-PJ-E-A-001.rg.yaml) | PJ-E #88/7588912914; retain ANet, negative replacement benefit |

## 3. C01–C26 contract obligations (actual scoped observations, not full suite)

| Case | Current evidence | Remaining gate |
|---|---|---|
| C01 | Memory repeated equal JSON, executed scoped | I2/S3 on actual integrated reader |
| C02 | Memory constructor and read result detached, executed scoped | I2/S3 |
| C03 | Missing vs null, no creation; Memory/working tests executed scoped | I2/S3 |
| C04 | PLANNED: old snapshot after commit | I4 |
| C05 | PLANNED: two docs atomic visible | I4 |
| C06 | PLANNED: invalid second patch no partial publish | I4 |
| C07 | PLANNED: stale base conflict | I4 |
| C08 | Memory invalid/foreign handle and working session no bypass, executed scoped | I2/S3 |
| C09 | Memory no writer, Studio independently runs; partial integrated execution | I2 |
| C10 | PLANNED: Memory/DBMS logical parity | S3 |
| C11 | PLANNED: DBMS integrity failure | S3 |
| C12 | PARTIAL: PC2/3 ownership/capability and no writer; trusted execution/write negative boundary not full | I2/I4 |
| C13 | PLANNED: verified head | S3 |
| C14 | PLANNED: document alias rename stable documentId | S3 (if aliases admitted) |
| C15 | PARTIAL: Memory read-only historical locator refusal/explicit handling; DBMS authorization pending | S3 |
| C16 | Memory fake/other-provider handle, executed scoped | I2/S3 |
| C17 | PLANNED: cross-worker/iframe handle cannot confer authority; worker execution alone insufficient | I2 |
| C18 | PARTIAL: Memory constructor, strict clone and working export negative; writer and all runtime boundaries pending | I2/I4 |
| C19 | PARTIAL: declaration pure read + PC2 pointer logic, integrated reader/resolver not yet | I2 |
| C20 | WorkingSession copy isolation including nonconforming reader, executed scoped | I2 integrated execution |
| C21 | PARTIAL: million RAM-only mutations no commit (working-session test), not integrated RVM throughput | I2 |
| C22 | PARTIAL: working-session no auto save, no full completion/tick integration | I2/I4 |
| C23 | PLANNED: explicit neutral intent w/o writer | I4 |
| C24 | PLANNED: trusted host authorizes; reject/conflict no publish | I4 |
| C25 | WorkingSession independent sessions, executed scoped | I2 |
| C26 | PLANNED: selected effect, no automatic intermediate history | I4 |

References: [DocumentPort/1](DOCUMENT-PORT-1.md), [Memory tests](../tests/memory-document-provider.test.mjs), [working tests](../tests/working-session.test.mjs), [bootstrap tests](../tests/bootstrap-contract.test.mjs). “Executed scoped” means actual test at named profile, not contract conformance across providers. No Cxx status upgraded to full executed by A0 design.

## 4. Golden cross-stage map — frozen existing oracles, no new corpus or alternate interpreter

| Witness / observation | Expected discriminator | Existing exact test/receipt | Disposition for I1–I5 |
|---|---|---|---|
| S0 read/working | no writer, detach, immutable snapshot, missing≠null | C01/02/03/08/16/18/20/21/22/25 above | PASS_SCOPED; I2 integrated |
| D1 structural identity | independent occurrence vs equal tuple; shared pair, typed coupling, cyclic finite G | #19/7163888083; mo-reference.test.mjs, pc1-e1-witness.test.mjs W1–W4/W7/W8 | scoped, retain 11 OPEN; no universal equivalence |
| R0 primitive δ | same-value no-op vs fresh reassert, delete referenced rejects, failed composite no committed history; exact G incl used | mo-reference.test.mjs, pc3-s5a.test.mjs, pc3-s5b1.test.mjs | PASS_SCOPED; R0 oracle |
| PJ W1/3/4 | []/[null]/nested, distinct equal values, typed key/index, empty/slash/tilde paths, path changes while identity stable | pj-x1.test.mjs, pj-x2a-oracle.test.mjs, #57/7358452330 | PASS_SCOPED / general raw/reimport UNKNOWN |
| PJ W2 | independent equal arrays local replacement vs explicit alias, independent nested control | #57/7358452330; pc2-a2-reflection.test.mjs COPY/ALIAS; pj-x2a-carrier.test.mjs | exact independent flat literal witness originally UNKNOWN; I1 focused control if missing |
| PJ W5–8/10 | null vs unbound vs absent/hole, size10^9 sparse 2 bindings, first-class P/virtual, exact finite G' and explicit refusal | pj-x2b.test.mjs, pj-x2c.test.mjs, v4-a.test.mjs, v5-a.test.mjs; #57/7358457753, #84/7588333715 | scoped experiments; sparse R0 production UNSUPPORTED; global equivalence UNKNOWN |
| E1 H/V/Q and parent | H sibling (root H creates another root), V child, VIEW requires parent; stable context slots, Q order/prefix vs outer transaction | pc1-e1-witness.test.mjs W4–W7, P3-01; pc1-e1-record.test.mjs | PASS_SCOPED; general alternating-frame theorem UNKNOWN |
| J1 natural syntax | explicit mode, null/scalar/array/object, role introspection, source projection | pc1-j1-natural-json.test.mjs, pc2-a1-contextual-json.test.mjs | scoped baseline; old profile not production |
| PC2 W9 | filter→patch→filter, source stable, COPY/ALIAS distinct, VIEW ancestry out:42, no foreign ownership, exact rollback | pc2-a2-reflection.test.mjs; #57/7358452330 | PASS_SCOPED; arbitrary range VIEW UNKNOWN |
| PC2 negatives | aliased H destination/read-write, cold host load, invalid recursion, malformed path/parent, iterator escape, no partial cache/allocator | pc2-a1-contextual-json.test.mjs, pc2-a2-reflection.test.mjs | PASS_SCOPED; I1 re-run |
| PC3 nested iteration and mutations | nested ownership/guarded materialization, exact staged state and diagnostics; numeric class M independent of grammar | pc3-s1/s2/s3/s4.test.mjs (individual files), pc3-s5b2a/s5b2b/s5b2c*.test.mjs | PASS_SCOPED; I1/I2 |
| Deadline and growth | timeout retains session, no late result, finite materialization, deferred grant and lifetime | pc3-s5c1-deadline/resource.test.mjs, pc3-s5c2-admission/indexed-admission.test.mjs, pc3-s5c3-deferred-grant/ledger-lifetime.test.mjs | PASS_SCOPED; I1/I2 |
| PC3 #17 industrial | actual pinned PrepareFullReport, CalculateMeanValues/TotalValues, SaveFullReport2/ShortReport2; numeric/report fields, deterministic clock, isolated file/registry and XML text witness | #61/7389782857, pc3-s6a-clock/comparison.test.mjs, pc3-s6b.test.mjs, pc3-s6b2.test.mjs | PARITY in declared domain; general XML/physical effects UNSUPPORTED/UNKNOWN |
| PC4 explicit role conflict | each pair conflict before prepare; caller reference/lvalue, child controller; B28–31 live re-admission/rollback, B35/B40 DATA, B36–37/B48–50 NO_CONTROLLER; direct old/new numeric M separate from C2 | pc4-a.test.mjs, pc4-b1.test.mjs, pc4-b2b.test.mjs, pc4-c.test.mjs; #78/7394382745 (318387 coordinates,133871 numeric paths exact) | INTENTIONAL syntax change, PARITY scoped; I1 fixed §3.1 admission, no nested fallback; I3 pinned corpus regression |
| PJ-E | actual P→P, identity/provenance, denied no source read; equal evidence larger G | pj-e-a.test.mjs, #88/7588912914 | PASS_SCOPED, negative replacement; not live RAG |
| Unified UI | source import, Run/Step, comparison doesn't replace model, V/G/trace | unified-session.test.mjs, smoke-mo-unified.mjs native69/69 | PASS_SCOPED; default PC2/J1 vs C2 candidate gap, I5 |
| Cash/warehouse #17/CASE | missing≠zero, signed amounts/unit/roles/dates/operation IDs; same pure result regardless UI/provider | no complete accepted cash/warehouse end-to-end witness | PLANNED I3 synthetic and S4 integration; do not use private data |
| Full authority | no implicit execution, no writer on mutation/timer, permitted commit only with explicit host grant | C12/17/21–26 partial/planned above | UNSUPPORTED writer until I4; no conformance claim |

Existing baseline native Node793/793, Unified69/69, guard345/345; A0 docs-only CI replays current normal suite, not pinned external C++ historical runs. Existing archived receipts preserve expected observations and corpus hashes. No new oracle or evidence fabricated. File shorthand with slash indicates separate existing files, not a path pattern required by runtime.

## 5. Conflicts and acceptance boundary

See architecture §8: six reconciliation items (C2 public entry, preservation of existing raw duplicate rejection, fixed entity/reference/H classification and dynamic admission, numeric M independent of C2, requirement/evidence scope, WorkingSession integration). No change to normative text or flags proposed in this PR. No new verified_by. Candidate 12 reviewed but not promoted. All 38 BASE research IDs routed unchanged; one new non-authoritative A0 candidate registers this deliverable only. A0 proposes bounded deferrals, not full D1–D4 closure. If a necessary operation contradicts an accepted law, isolate exact witness and revise only that slice. A0 independent read-only audit and separate author acceptance remain required before production. 

## 6. A0 R2 — limited audit delta

| Finding | Architecture correction | Evidence / boundary |
|---|---|---|
| P2-01 | §4 F finite oriented forest, no artificial root, H/V/VIEW preserve parent law | E1 validateE1State/createFrame and H/V, PC2 primitiveView; algebraic preservation under fresh add/leaf retire. No new runtime or test. |
| P2-02 | §3.1 mutually exclusive ordered object classes, mixed entity/data, role-without-controller refusal, live EXEC admission and rollback | B01–B03/B10/B13/B18/B20/B28–31/B35–40/B47–50 and 29 A fixtures; existing root-only guard explicitly distinguished from target all-depth rule. No whole-document validation of DATA, no retroactive reclassification of earlier steps. Accepted PC4 successful witnesses mandatory at I1/I3; no new native corpus replay in docs PR. |
| P3-01 | §3.3 C2 grammar independent of M, numeric tags as semantic observations | PC3 numeric profile, PC4-A C05/B1 C05/C direct numeric coordinates; V_j value equality not numeric class equality; no new grammar. |

Only three audit findings supplied by author. All prior scoped evidence/deferrals, requirement dispositions and C01–C26 unchanged in substance; independent delta review required. No new claims of tested production admission or full D3/D4 proof.
