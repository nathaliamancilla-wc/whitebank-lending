# AI-assisted development log

Tool: Claude Code (Claude Opus 5.5), the only AI tool used. One row per session.
"Owned by me" is what I decided or changed; "AI" is what Claude produced.

| Date | Step / change | Context given to Claude | AI output | How I verified | Correction / rejection | Owned by me |
|---|---|---|---|---|---|---|
| 2026-11-28 | Planning | PRD, Port Kit, mechanics, prototype (read via links) | Domain explainer, AC list, slice plan, playbook | Read against the mechanics doc; asked follow-ups on AI in decisions and fraud checks | Ruled out any AI/LLM in the decision path (my call, privacy and explainability risk) | Scope: F1 + F2 first; deferrals |
| 2026-11-28 | 0.1 Scaffold | Port Kit reference stack | Monorepo, Nest API (health, RFC 9457 errors, request ID), Next backoffice, CI | `pnpm build`, 12 tests, lint, typecheck; ran both apps and hit /health | CI workflow was missing after the first pass; added | Stack choice per Port Kit |
| 2026-11-28 | 0.2 Workflow kit | Port Kit steps 1-7, AC list | AGENTS.md draft, config.yaml, review skills, proposal verifier, PR template, seed specs | `openspec validate --specs --strict` | Renamed referral ACs F1-F4 to V1-V4 (clashed with flow names F1/F2) | Read the 16 non-negotiables and accepted them without edits |
| 2026-11-28 | 0.3 Domain + ADRs | Mechanics, PRD sections 4/6/7/8, prototype config values | domain.md, ADR-001 to 005, assumptions.md, AC updates; worked examples computed with a script | Schedule and score examples recomputed by script (Joel ₱120k/36: ₱5,253.33 × 35 + ₱5,253.45 = ₱189,120.00) | Claude caught that a ₱1M approver could never be blocked on a ₱500k-max product; I chose two approvers | Interest method, rounding rule, approver authorities, DTI rules. Confirmed A-06 to A-12; asked why OCR was deferred, which led to rewording A-07 to separate 'not in MVP' from 'PRD deferral' |
