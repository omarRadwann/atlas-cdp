# Atlas CDP

A study project: a small customer data platform front end where every file teaches a topic.
Read these before writing code, and follow them exactly:

1. `docs/ARCHITECTURE.md`: stack, layout, dependency rules, state rules.
2. `docs/TEACHING-STANDARD.md`: the comment and lesson format. Every file must follow it.
3. `docs/BUILD-PLAN.md`: phases, scope and acceptance checks. Build only your phase.

Rules:

- TypeScript strict. No `any` (use `unknown` and narrow). No `@ts-ignore`.
- pnpm only. Use the latest stable versions; read current library docs before using an API.
- A feature touches only its own folder. Shared files are changed only in the phase that owns them.
- Comments and lessons in simple, plain English.
- Original product: made-up data, no real company names, no copied designs.
- Before finishing a phase run: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`. All must pass.
- Do not commit, push or deploy unless asked.
