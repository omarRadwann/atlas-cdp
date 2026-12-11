# Stage 2 builder brief (read after CLAUDE.md)

You build ONE phase of Stage 2 from `docs/BUILD-PLAN.md`. Six other builders work in the same
checkout at the same time on other phases.

Read first, fully: `docs/ARCHITECTURE.md`, `docs/TEACHING-STANDARD.md`, your phase in
`docs/BUILD-PLAN.md`, and `docs/FOUNDATION-GUIDE.md` (how to register routes, handlers, lessons,
locales; the HttpClient, RealtimeClient, UI components and test utilities that already exist).
Then read the real foundation code you will call before using it.

Hard rules:
- Write ONLY inside the folders your phase owns. Never edit package.json, lockfiles, configs,
  `packages/ui`, `apps/portal/src/app`, `shell`, `shared`, or another feature. No new dependencies:
  everything is installed. If something shared is missing, build it inside your own folder and
  list it in your report under "promote to shared".
- Do not run `pnpm install`, `pnpm build`, `pnpm test:e2e`, `pnpm dev` on the default port, or any
  git command. Other builders' half-written files will be on disk, so check only your own work:
  `pnpm exec eslint <your folders>`, `pnpm exec vitest run <your folders>` (use the project's
  vitest config; see the guide), and type errors in your own files from `pnpm typecheck`
  (ignore errors located in other builders' folders, but fix every one in yours).
  Write your Playwright spec but do not run it; the integration stage runs all e2e together.
- Use the installed library versions (see node_modules; several are new majors: react-router 8,
  @xyflow/react 13, zod 4, @tanstack/react-table 9, msw 3, echarts 6, TypeScript 6). Read the
  installed package's types/README or current docs before using an API. Do not code from memory.
- TypeScript strict, no `any`, no `@ts-ignore`, no eslint-disable without a one-line reason.
- Every file follows `docs/TEACHING-STANDARD.md`: header (WHAT/WHY/TOPIC/HOW/TRADE-OFF/SAY IT/SEE),
  JSDoc with `@example` on exports, WHY and PITFALL comments, all in simple plain English.
  Write the feature `README.md` with 8-12 interview questions and model answers (section 3).
  The reader is preparing for a senior React/TypeScript interview; teaching quality matters as
  much as working code.
- English and Arabic locale files for all visible text; layout must work in RTL; keyboard access
  for every pointer action; loading, empty and error states everywhere.
- Invented data only. No real company names.

Final report (short, factual): what you built; files count; results of your scoped eslint, vitest
and typecheck; deviations from the plan and why; "promote to shared" list; anything not done or
not verified. Do not claim something works unless you ran it.
