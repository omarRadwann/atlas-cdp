# Lessons

Put each lesson at `lessons/<track>/<slug>.lesson.tsx` and default-export `defineLesson({...})`
from `../types.ts`. The registry finds it by glob; no other file changes. See `docs/TEACHING-STANDARD.md` section 4.
