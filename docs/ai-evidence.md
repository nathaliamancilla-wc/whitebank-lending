# AI-Assisted Development and Verification Evidence

Draft for Nathalia to review and edit. The full per-session log is
`docs/ai-evidence-log.md`.

```mermaid
flowchart LR
  C["Context I gave<br/>PRD excerpt, mechanics, Port Kit,<br/>AGENTS.md non-negotiables, ADRs,<br/>domain.md, AC IDs"] --> P["Claude proposes<br/>OpenSpec change:<br/>specs, design, tasks"]
  P --> V{"proposal-verifier<br/>(fresh agent)"}
  V -- REJECT + cited reason --> P
  V -- APPROVE --> I["Claude implements<br/>interfaces → code → tests<br/>named by AC ID"]
  I --> T["pnpm build + test,<br/>live probes, browser walk"]
  T --> R["Fresh-session reviews:<br/>spec review + code review"]
  R --> H{"Me: decide,<br/>fix or defer"}
  H -- fix --> P
  H -- accept --> M["I merge the PR<br/>(agents never merge)"]
```

**Tool:** Claude Code (Claude Opus 5.5), the only AI tool used, including its
verifier and reviewer sub-agents.

**Task and context.** Build the application-to-booking slice. Before any code,
I gave Claude:
- the PRD, mechanics and Port Kit;
- the 16 `AGENTS.md` non-negotiables, which I accepted;
- six ADRs and `docs/domain.md`;
- acceptance-criteria IDs that every scenario and test name cites.

**One output I reviewed: the decide-again change (29 Nov).** The audit showed
that a case referred during a bureau outage could only end in a decline.
Claude's first design added `REFERRED → APPROVED` to the general
state-machine table. The verifier rejected it with a cited reason: the
existing concurrency test has a stale transaction moving `SUBMITTED →
APPROVED` while another commits `REFERRED`. With the new edge, that stale
write would succeed and approve a referred case.

The fix, made before any code was written, was a separate table of moves
allowed only with the decide-again action. Verification:
- the untouched concurrency test still passes;
- 21 new tests (X3, B7, R4, B6, D8);
- a live run where the outage case was approved after the bureau recovered,
  with both decision records kept;
- a browser walk of the "Decide again" dialog.

**Other corrections and rejections** (selected from 18 verifier rejections and
the review rounds):
- I ruled out any AI or LLM in the decision path (explainability, privacy).
- A review found that a JSON body nested about 5,000 levels deep crashed
  sign-in with a stack trace in the logs. It is now refused with a fixed 400.
- A down migration named the wrong table. It was fixed under A-69, and the up
  migration was never edited.
- A booking toast said "booked and disbursed" when the core had failed. It
  now checks the returned status.

**How I verified generally:**
- every requirement maps to a named test (566 tests, none skipped);
- money examples were recomputed by script (Joel: ₱5,253.33 × 35 +
  ₱5,253.45 = ₱189,120.00);
- live probes ran on isolated instances, for example 56 wrong-role calls
  (56 × 403) and two parallel bookings (one account);
- `docs/VERIFICATION.md` records the commands and their real output.

**What I decided and own:**
- scope (F1, F2 and failures first; F3–F8 deferred);
- add-on interest with the remainder in the last instalment;
- two approvers with different authority;
- DTI thresholds;
- a separate testing account for simulator faults;
- Vercel and Railway deployment;
- accepting or deferring each review finding;
- merging every PR.

Claude wrote the code, tests, specs and most documents; I directed, chose
and approved.

**Limitations of this evidence:**
- The reviewers and verifier are the same model family as the author, so
  they are not independent humans.
- My review of generated code was mostly through tests, specs and live
  behaviour, not line by line.
