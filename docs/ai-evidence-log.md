# AI-assisted development log

Tool: Claude Code (Claude Opus 5.5), the only AI tool used. One row per session.
"Owned by me" is what I decided or changed; "AI" is what Claude produced.

| Date | Step / change | Context given to Claude | AI output | How I verified | Correction / rejection | Owned by me |
|---|---|---|---|---|---|---|
| 2026-11-28 | Planning | PRD, Port Kit, mechanics, prototype (read via links) | Domain explainer, AC list, slice plan, playbook | Read against the mechanics doc; asked follow-ups on AI in decisions and fraud checks | Ruled out any AI/LLM in the decision path (my call, privacy and explainability risk) | Scope: F1 + F2 first; deferrals |
| 2026-11-28 | 0.1 Scaffold | Port Kit reference stack | Monorepo, Nest API (health, RFC 9457 errors, request ID), Next backoffice, CI | `pnpm build`, 12 tests, lint, typecheck; ran both apps and hit /health | CI workflow was missing after the first pass; added | Stack choice per Port Kit |
| 2026-11-28 | 0.2 Workflow kit | Port Kit steps 1-7, AC list | AGENTS.md draft, config.yaml, review skills, proposal verifier, PR template, seed specs | `openspec validate --specs --strict` | Renamed referral ACs F1-F4 to V1-V4 (clashed with flow names F1/F2) | Read the 16 non-negotiables and accepted them without edits |
