# Lessons

Put each lesson at `lessons/<track>/<slug>.lesson.tsx` and default-export `defineLesson({...})`
from `../../types.ts`. The registry finds it by glob; no other file changes. See
`docs/TEACHING-STANDARD.md` section 4 and `features/learn/README.md`.

- Shared parts: `import { CodeBlock, Compare, SourceLink, Quiz, RenderCounter, DemoFrame, Callout, LabeledSwitch } from '../../components/index.ts'`.
- Add `sayIt` (optional field) for the "Say it in the interview" box.
- Start the file with `/* eslint-disable react-refresh/only-export-components -- <reason> */`: a lesson
  file exports a lesson object, not components.
- The registry is eager: import heavy libraries (React Flow, ECharts) only inside a `lazy()` demo.
- `sourceLinks` paths must exist; `features/learn/__tests__/lessons-2f.test.tsx` checks the 2F tracks.
