/**
 * WHAT   The Study panel's overview card: the big picture of Atlas CDP.
 * WHY    It is the fallback shown on any page without its own card (404, "No access").
 * TOPIC  Content as typed data; how a request travels; why the Network tab shows many requests.
 * HOW    One `StudyPage` with `routes: []`. The registry uses it when no other page matches.
 * SEE    docs/walkthrough/00-START-HERE.md
 */
import type { StudyPage } from './types.ts';

export const pages: readonly StudyPage[] = [
  {
    id: 'overview',
    chapter: 0,
    title: 'Atlas CDP: the big picture',
    routes: [],
    summary:
      'Atlas is a small Customer Data Platform (CDP): it joins data about people from many places into one profile per person, and lets marketing teams use it. There is no real server. A mock back end runs inside your browser, so the app behaves like it talks to a real API.',
    screen: [
      {
        name: 'App shell (header, sidebar, main area)',
        component: 'AppLayout',
        file: 'apps/portal/src/shell/AppLayout.tsx',
        note: 'Wraps every signed-in page. Pages render inside its Outlet.',
      },
      {
        name: 'Sidebar of products',
        component: 'Sidebar',
        file: 'apps/portal/src/shell/Sidebar.tsx',
        note: 'Built from feature manifests, filtered by your role and flags.',
      },
      {
        name: 'Study panel (this panel)',
        component: 'Study panel',
        file: 'apps/portal/src/study/content/types.ts',
        note: 'Cards for the current page and a live log of API calls.',
      },
    ],
    tryIt: [
      {
        id: 'open-devtools',
        action: 'Press F12, open the Network tab, and type /api/ in the filter box.',
        notice: 'Only back-end calls stay in the list. Tick "Preserve log" so they stay between pages.',
      },
      {
        id: 'reload-signed-out',
        action: 'Reload the app while signed out and watch the Network tab.',
        notice:
          'In dev there are about 229 requests, but only 2 are API calls. The rest are source files that Vite serves one by one.',
      },
      {
        id: 'open-requests-tab',
        action: 'Open the Requests tab in this panel and click through one page.',
        notice: 'Each API call appears in the live log with an explanation. Compare it with the Network tab.',
      },
      {
        id: 'click-request',
        action: 'In DevTools, click one /api/ request, then open Payload and Preview.',
        notice: 'Payload is what we sent. Preview is what the mock server sent back.',
      },
      {
        id: 'find-sw',
        action: 'Look for mockServiceWorker.js in the Network tab (clear the /api/ filter).',
        notice: 'That file is the mock back end starting. A real product would not load it.',
      },
      {
        id: 'ws-tab',
        action: 'Click the WS filter in the Network tab and open the events row, then Messages.',
        notice: 'This is the WebSocket (/ws/events). The shell opens it but subscribes to nothing yet.',
      },
      {
        id: 'fail-on-purpose',
        action: 'In the console run: fetch("/atlas-cdp/api/flags?fail=503").',
        notice: 'The mock answers 503 on purpose. ?fail=500 or ?fail=network also work on any API URL.',
      },
    ],
    requests: [],
    state: [
      {
        what: 'Session, feature flags, preferences',
        home: 'redux',
        why: 'App-wide, read synchronously by guards and nav, and changes rarely.',
      },
      {
        what: 'Server data (customers, segments, pipelines)',
        home: 'tanstack-query',
        why: 'It goes stale. It needs caching, retries, cancel and optimistic updates.',
      },
      {
        what: 'Filters, search, page, mode',
        home: 'url',
        why: 'Links can be shared, and reload and Back work.',
      },
      {
        what: 'Pipeline canvas and live event stream',
        home: 'zustand',
        why: 'Fast-changing state inside one feature.',
      },
      {
        what: 'Mock data and dev settings',
        home: 'server',
        why: 'The in-memory data (fixed faker seed) plays the part of the real back end.',
      },
    ],
    flows: [
      {
        title: 'How one request travels',
        steps: [
          'A component calls a TanStack Query hook (for example useQuery).',
          'The hook runs a queryFn that calls the HttpClient and passes an abort signal.',
          'HttpClient adds the Bearer token and calls fetch("/atlas-cdp/api/...").',
          'The MSW service worker catches the fetch and a mock handler answers it.',
          'The apiRoute middleware waits (latency), may fail on purpose, and checks the permission (401 or 403).',
          'The handler reads the in-memory data and returns JSON.',
          'HttpClient checks the JSON with zod, and TanStack Query caches it and re-renders.',
        ],
      },
      {
        title: 'Why you see so many requests',
        steps: [
          'Local dev: Vite sends each source file on its own (HMR), so the first page loads about 229 requests. Only 2 are API calls.',
          'Live site, first load: the build is split into chunks. A vendor chunk group cut the first page from 49 tiny files to 9.',
          'Live site, after sign-in: only 3 requests, because each page loads its code only when you open it (lazy routes).',
          'On a deep link, a first 404 is normal on GitHub Pages. 404.html redirects to /?/path and the app restores the URL.',
        ],
      },
      {
        title: 'Why some requests run twice (dev only)',
        steps: [
          'React StrictMode mounts each component, unmounts it, and mounts it again in development.',
          'So every effect runs twice, to help you find effects without a cleanup.',
          'Each query passes an abort signal, so the first request is cancelled.',
          'Each WebSocket subscription is undone by its cleanup (subscribe, unsubscribe, subscribe).',
          'The production build sends them once. No code change is needed.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Middleware that decorates every handler',
        file: 'packages/mock-server/src/middleware/api-route.ts',
        why: 'Latency, failure injection and the 401/403 permission check live in one place.',
      },
      {
        name: 'Composition root (dependency injection)',
        file: 'apps/portal/src/app/bootstrap.ts',
        why: 'Objects are built in one place and passed in, so tests build their own.',
      },
      {
        name: 'Plugin registry with import.meta.glob',
        file: 'apps/portal/src/app/features/registry.ts',
        why: 'Adding a feature folder registers it. No shared file needs an edit.',
      },
      {
        name: 'Code splitting with lazy routes',
        file: 'apps/portal/src/app/router.tsx',
        why: 'Each page downloads only when opened, so the first load stays small.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'Everything: all 7 products, unmasked personal data, can write, can change feature flags.',
      },
      {
        role: 'marketer',
        sees: 'All 7 products and can write customers and segments. Personal data is masked (no pii:read).',
      },
      {
        role: 'analyst',
        sees: '6 products (no Co-pilot). Sees real personal data, but cannot write customers or segments.',
      },
      {
        role: 'viewer',
        sees: 'Only 4 products (Customers, Segments, Live dashboard, Learn). Read-only and masked.',
      },
    ],
    tests: [
      {
        action: 'Open /atlas-cdp/nope while signed in.',
        expect: '"Page not found" appears inside the shell. This overview card is shown for it.',
      },
      {
        action: 'As Viewer, open /atlas-cdp/pipelines.',
        expect: 'A "No access" page inside the shell. The URL does not change.',
      },
      {
        action: 'Add ?fail=500 to an API URL from the console.',
        expect: 'The mock returns 500 with code "injected". Nothing else breaks.',
      },
      {
        action: 'Use the Dev panel to set latency to 3000-5000 ms.',
        expect: 'Spinners and skeletons stay visible, so loading states are easy to study.',
      },
    ],
    sayIt: [
      {
        question: 'There is no server. How does the app get data?',
        answer:
          'A mock service worker (MSW) runs in the browser and answers real fetch calls with handlers. The app code uses real fetch, headers and status codes, so a real back end only needs a new base URL.',
      },
      {
        question: 'What is a CDP?',
        answer:
          'A Customer Data Platform collects data about people from many sources, joins it into one profile per person, and lets marketing use it. Atlas shows profiles, identity resolution, segments, pipelines and live events.',
      },
      {
        question: 'Why so many requests in the Network tab?',
        answer:
          'In dev, Vite serves each source file separately, so there are about 229 requests but only 2 API calls. In production the code is split into chunks and pages load lazily.',
      },
      {
        question: 'Why do some requests appear twice?',
        answer:
          'React StrictMode mounts, unmounts and mounts components again in dev. Our effects clean up, and queries pass an abort signal, so the production build sends each one once.',
      },
      {
        question: 'Which state tool do you use for what?',
        answer:
          'TanStack Query for server data, Redux for app-wide state that rarely changes, Zustand for fast state inside one feature, and the URL for view state you want to share.',
      },
      {
        question: 'Is this a real product?',
        answer:
          'No. It is a study project with invented data, built with an AI assistant and read and tested by me. It shows how these problems are solved.',
      },
    ],
    files: [
      {
        path: 'apps/portal/src/main.tsx',
        why: 'The start-up order: mock worker, context, flags and session, then React.',
      },
      {
        path: 'apps/portal/src/app/bootstrap.ts',
        why: 'The composition root that builds the HTTP client, store and query client.',
      },
      {
        path: 'packages/mock-server/src/middleware/api-route.ts',
        why: 'Latency, failure injection and permission checks for every endpoint.',
      },
      {
        path: 'apps/portal/vite.config.ts',
        why: 'Code splitting and the vendor chunk group behind the request count.',
      },
    ],
    walkthrough: 'docs/walkthrough/00-START-HERE.md',
  },
];
