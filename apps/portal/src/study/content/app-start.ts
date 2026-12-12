/**
 * WHAT   Study cards for the sign-in page and for the app shell with the Home page.
 * WHY    They explain boot, sessions, roles, guards, the shell and its requests.
 * TOPIC  Content as typed data; RBAC, Redux session state machine, feature manifests.
 * HOW    Two `StudyPage` entries: '/sign-in' and '/'. Shell requests live on the Home card.
 * SEE    docs/walkthrough/01-sign-in-shell-home.md
 */
import type { StudyPage } from './types.ts';

export const pages: readonly StudyPage[] = [
  {
    id: 'sign-in',
    chapter: 1,
    title: 'Sign in, roles and boot',
    routes: ['/sign-in'],
    summary:
      'There is no password. You pick one of four roles and the mock server makes a session for it. In a CDP the role decides which products you see and whether personal data is masked. This page also shows what happens before the first screen.',
    screen: [
      {
        name: 'Mock badge and language switcher (top row)',
        component: 'MockBadge, LanguageSwitcher',
        file: 'apps/portal/src/shell/MockBadge.tsx',
        note: 'Says the data is served in your browser. The language button flips the layout to RTL.',
      },
      {
        name: 'Role radio group with descriptions',
        component: 'SignInPage',
        file: 'apps/portal/src/shell/pages/SignInPage.tsx',
        note: 'The chosen role is local useState. Only this form needs it.',
      },
      {
        name: 'Sign in button',
        component: 'SignInPage',
        file: 'apps/portal/src/shell/pages/SignInPage.tsx',
        note: 'Dispatches the signIn thunk, then goes back to the page you first asked for.',
      },
    ],
    tryIt: [
      {
        id: 'deep-link-signed-out',
        action: 'While signed out, open /atlas-cdp/customers in the address bar.',
        notice: 'The URL becomes /atlas-cdp/sign-in. Only GET /flags is sent. No token, so no session request.',
      },
      {
        id: 'pick-marketer',
        action: 'Pick Marketer and press Sign in.',
        notice: 'POST /session is sent. You land on /customers, not Home. The router kept location.state.from.',
      },
      {
        id: 'check-storage',
        action: 'Open DevTools > Application > Local Storage.',
        notice: 'atlas.token holds the session and atlas.preferences holds theme and language. No cookies.',
      },
      {
        id: 'reload-signed-in',
        action: 'Reload the page while signed in.',
        notice:
          'GET /flags and GET /session start together, before React renders. A spinner shows until the session answers.',
      },
      {
        id: 'sign-out',
        action: 'Press Sign out in the header.',
        notice: 'DELETE /session is sent with no token. You go to /sign-in, and all cached data is cleared.',
      },
      {
        id: 'switch-language',
        action: 'On the sign-in page, click the language button.',
        notice: 'html gets lang="ar" dir="rtl" and the layout mirrors. Reload keeps the choice.',
      },
      {
        id: 'already-signed-in',
        action: 'Sign in, then open /atlas-cdp/sign-in again.',
        notice: 'The page redirects away at once, because you already have a session.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/flags',
        when: 'App start, always (also the first request on the sign-in page).',
        permission: null,
        sends: 'Nothing.',
        returns: 'Array of { key, enabled, description } (5 flags).',
        cache: 'Redux flags slice, not TanStack Query.',
        explain: 'Flags are public and guards need them at once. So they start before React renders and live in Redux.',
      },
      {
        method: 'GET',
        path: '/session',
        when: 'App start when a saved token exists in localStorage.',
        permission: null,
        sends: 'Authorization: Bearer token.',
        returns: '{ token, user: { id, name, role }, permissions[] }.',
        cache: 'Redux session slice (status: restoring, then authenticated).',
        explain: 'Only a 401 means signed out. A network error or 5xx keeps the token and shows a "Try again" page.',
      },
      {
        method: 'POST',
        path: '/session',
        when: 'You press Sign in.',
        permission: null,
        sends: '{ "role": "admin" } (no password).',
        returns: '201 and the same session shape. A bad role gives 400.',
        cache: 'Redux session slice. A listener saves the token to localStorage.',
        explain: 'The token is btoa(JSON) and is not signed, so anyone can forge it. This is a demo.',
      },
      {
        method: 'DELETE',
        path: '/session',
        when: 'You press Sign out (button or command palette).',
        permission: null,
        sends: 'No body, and no token.',
        returns: '204, empty.',
        cache: 'Nothing. The state is reset locally and queryClient.clear() runs.',
        explain:
          'The thunk clears the token first, then calls the server and ignores a failure. So sign-out always works locally.',
      },
    ],
    state: [
      {
        what: 'Session (status, token, user, permissions)',
        home: 'redux',
        why: 'Guards, nav and masking read it synchronously, and it changes rarely.',
      },
      {
        what: 'Saved token (atlas.token)',
        home: 'local-storage',
        why: 'Survives reload. A listener writes it, so reducers stay pure.',
      },
      {
        what: 'Preferences (theme, language, density, brand colour)',
        home: 'local-storage',
        why: 'Global UI settings, re-read on boot and checked with zod because storage is untrusted.',
      },
      {
        what: 'Chosen role in the form',
        home: 'local-state',
        why: 'Only the sign-in form needs it.',
      },
      {
        what: 'Where to go after sign-in (from)',
        home: 'url',
        why: 'It is per-navigation data in router location.state, not global state.',
      },
      {
        what: 'html class, lang, dir, data-density',
        home: 'dom',
        why: 'They live outside React. ThemeSync writes them from Redux.',
      },
    ],
    flows: [
      {
        title: 'What happens before the first screen (boot)',
        steps: [
          'main.tsx dynamically imports the mock server and awaits startMockWorker, so the first fetch is already intercepted.',
          'createAppContext (composition root) builds the HttpClient, preferences, Redux store, realtime client, QueryClient and i18n.',
          'startApp dispatches fetchFlags() always, and restoreSession() if a token exists. Both start before React renders.',
          'createAppRouter(features) builds the routes from the feature manifests found with import.meta.glob.',
          'React renders <StrictMode><App/></StrictMode> with providers: Redux, Query, i18n, clients, direction, tooltips, ThemeSync, router.',
          'ThemeSync writes the dark class, lang, dir and density onto <html>.',
          'The router matches the URL. Lazy page code downloads, and RequireSession decides what to show.',
        ],
      },
      {
        title: 'Deep link, sign-in and restore',
        steps: [
          'Signed out, you open /customers?x=1. RequireSession redirects to /sign-in with state.from.',
          'You pick a role and submit. The signIn thunk calls POST /session. The handler validates { role } with zod.',
          'signIn.fulfilled stores the session. A listener saves the token to localStorage.',
          'navigate(from, { replace: true }) returns you to /customers?x=1. Back does not return to the form.',
          'On reload the status is "restoring". GET /session runs with the Bearer token.',
          '401 goes back to anonymous. A network error or 5xx becomes restore-failed with a Try again page.',
        ],
      },
      {
        title: 'How a page gets blocked (guards)',
        steps: [
          'RequireSession: restoring shows a spinner, anonymous redirects, restore-failed shows a retry page.',
          'FeatureGuard (one per manifest): no permission renders "No access" in place, so the URL stays.',
          'If the manifest has a flag and it is off, the page shows "This product is switched off".',
          'Unknown URLs hit the * route and show "Page not found" inside the shell.',
          'These are for experience only. The mock server answers 403 itself, and that is the real guard.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Session as a state machine',
        file: 'apps/portal/src/app/store/session-slice.ts',
        why: 'anonymous | restoring | restore-failed | authenticated rules out states like "loading and signed in".',
      },
      {
        name: 'RBAC: permissions, never role names',
        file: 'packages/domain/src/auth/permissions.ts',
        why: 'One table is shared by the UI and the mock server, so they cannot disagree.',
      },
      {
        name: 'Guards as layout routes',
        file: 'apps/portal/src/app/guards/guards.tsx',
        why: 'Permission, flag and session checks compose by nesting.',
      },
      {
        name: 'Listener middleware for side effects',
        file: 'apps/portal/src/app/store/listeners.ts',
        why: 'Saving the token and showing error toasts stay out of reducers.',
      },
      {
        name: 'Validate at the boundary with zod',
        file: 'apps/portal/src/app/store/session-slice.ts',
        why: 'The session response and saved preferences are checked because they cross a trust boundary.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'All 13 permissions, including flags:write, identity:write and pii:read. 7 products.',
      },
      {
        role: 'marketer',
        sees: 'customers and segments read/write, identity:read, pipelines:read, copilot:use. No pii:read. 7 products.',
      },
      {
        role: 'analyst',
        sees: 'pii:read, identity:read, pipelines read/write, but no customers:write and no copilot:use. 6 products.',
      },
      {
        role: 'viewer',
        sees: 'Only customers, segments, dashboard and learn read. No pii:read, no identity or pipelines. 4 products.',
      },
    ],
    tests: [
      {
        action: 'Set the Dev panel error rate to 100 % and reload while signed in.',
        expect:
          'GET /session returns 500. A full page "We could not check your session" with Try again. The token stays.',
      },
      {
        action: 'Edit atlas.token in localStorage to another base64 JSON and reload.',
        expect: 'The server trusts it, because the token is not signed. Good talking point.',
      },
      {
        action: 'Set latency to 3000-5000 ms and reload with a saved token.',
        expect: 'A spinner shows while the session restores. The Sign in button shows a loading state.',
      },
      {
        action: 'Open /atlas-cdp/customers?x=1 signed out, then sign in.',
        expect: 'You land on /customers?x=1 with the query string kept.',
      },
      {
        action: 'Press Back after signing in.',
        expect: 'You do not return to the sign-in form, because navigate used replace.',
      },
      {
        action: 'Switch to Arabic on this page.',
        expect: 'lang="ar" dir="rtl", the layout mirrors, and the choice survives a reload.',
      },
    ],
    sayIt: [
      {
        question: 'Walk me through app start-up.',
        answer:
          'main.tsx awaits the MSW worker, then a composition root builds the HTTP client, store, query client, realtime client and i18n. startApp fires flags and session requests before React renders. Then the router mounts and guards decide what to show.',
      },
      {
        question: 'How do you do authorization on the front end?',
        answer:
          'A role maps to permissions in one shared table. The code checks permissions, never role names. UI guards hide and explain, but the server checks the same table and returns 403. The server is the real guard.',
      },
      {
        question: 'Why is the session in Redux, not TanStack Query?',
        answer:
          'Guards, nav and many components read it synchronously and it rarely changes. TanStack Query is for server data that goes stale.',
      },
      {
        question: 'What if restoring the session fails?',
        answer:
          'Only a 401 signs you out. A network error or 5xx keeps the token and shows a Try again page, so a server hiccup does not log users out.',
      },
      {
        question: 'How do deep links work with sign-in?',
        answer:
          'The guard redirects to /sign-in and keeps the wanted URL in router location.state.from. After sign-in we navigate there with replace, so Back skips the form.',
      },
      {
        question: 'How do you keep side effects out of reducers?',
        answer:
          'Reducers stay pure. Saving the token and preferences, and showing error toasts, happen in Redux listener middleware. Dependencies like the HTTP client are injected through the thunk extra argument.',
      },
    ],
    files: [
      {
        path: 'apps/portal/src/main.tsx',
        why: 'The boot order, step by step.',
      },
      {
        path: 'apps/portal/src/app/bootstrap.ts',
        why: 'The composition root that builds every shared object.',
      },
      {
        path: 'apps/portal/src/app/store/session-slice.ts',
        why: 'The session state machine and isSessionRejected.',
      },
      {
        path: 'apps/portal/src/app/guards/guards.tsx',
        why: 'RequireSession, FeatureGuard and the permission and flag guards.',
      },
      {
        path: 'packages/domain/src/auth/permissions.ts',
        why: 'The role to permission table used by UI and server.',
      },
    ],
    walkthrough: 'docs/walkthrough/01-sign-in-shell-home.md',
  },
  {
    id: 'home',
    chapter: 1,
    title: 'App shell and Home',
    routes: ['/'],
    summary:
      'The shell is the frame around every page: one login, many products, and a role that changes what each person sees. Home is a grid of cards, one per product your role may use. It makes no request of its own.',
    screen: [
      {
        name: 'Header: logo, product switcher, command palette button',
        component: 'AppLayout, ProductSwitcher',
        file: 'apps/portal/src/shell/AppLayout.tsx',
        note: 'A sticky 56 px header. The switcher lists only visible products.',
      },
      {
        name: 'Header right side: live status, language, theme, dev gear, role select, sign out',
        component: 'ConnectionStatus, SettingsMenus',
        file: 'apps/portal/src/shell/SettingsMenus.tsx',
        note: 'The role select switches roles without a password. Status shows Live or Reconnecting.',
      },
      {
        name: 'Sidebar (Home plus Products)',
        component: 'Sidebar',
        file: 'apps/portal/src/shell/Sidebar.tsx',
        note: 'Built from feature manifests by useVisibleFeatures, so it matches your role.',
      },
      {
        name: 'Home: welcome and product cards',
        component: 'HomePage',
        file: 'apps/portal/src/shell/pages/HomePage.tsx',
        note: 'Cards come from data already in Redux. Hover or focus a card to prefetch its code.',
      },
      {
        name: 'Command palette (Ctrl+K)',
        component: 'CommandPalette',
        file: 'apps/portal/src/shell/CommandPalette.tsx',
        note: 'Visible products plus four actions: theme, language, dev panel, sign out.',
      },
      {
        name: 'Developer panel (gear icon)',
        component: 'DevPanel',
        file: 'apps/portal/src/shell/DevPanel.tsx',
        note: 'Latency, error rate, live event sliders, flag switches and Drop the live connection.',
      },
    ],
    tryIt: [
      {
        id: 'home-quiet',
        action: 'Press Home in the sidebar and watch the Network tab.',
        notice: 'No API request is sent. The cards come from the session and flags already in Redux.',
      },
      {
        id: 'hover-card',
        action: 'Hover an "Open ..." button on a Home card, then check the Network tab.',
        notice: 'The page chunk (for example PipelineListRoute-*.js) loads before you click. No API call is sent.',
      },
      {
        id: 'open-palette',
        action: 'Press Ctrl+K.',
        notice: 'It lists only the products your role may use, plus four actions. Esc closes it.',
      },
      {
        id: 'switch-role',
        action: 'Use the role select in the header to switch Marketer to Viewer.',
        notice: 'One POST /session. The sidebar shrinks from 7 products to 4 and the cache is cleared.',
      },
      {
        id: 'forbidden',
        action: 'As Viewer, open /atlas-cdp/pipelines in the address bar.',
        notice: 'A "No access" page inside the shell. The sidebar stays and the URL does not change.',
      },
      {
        id: 'flip-flag',
        action: 'Sign in as Admin, open the gear icon, and turn the copilot switch off.',
        notice:
          'PATCH /flags/copilot is sent. Co-pilot disappears from the sidebar at once. /copilot says "switched off".',
      },
      {
        id: 'open-dev-panel',
        action: 'Look at the Network tab when the Dev panel opens.',
        notice: 'GET /dev/settings runs only now. Move a slider and release: PUT /dev/settings.',
      },
      {
        id: 'drop-live',
        action: 'In the Dev panel press Drop the live connection.',
        notice: 'POST /dev/disconnect. The header status goes Reconnecting, then Live. The reconnects counter rises.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/flags',
        when: 'App start, before React renders.',
        permission: null,
        sends: 'Nothing.',
        returns: 'Array of { key, enabled, description }.',
        cache: 'Redux flags slice (status idle, loading, ready, error).',
        explain:
          'Flags are not in TanStack Query because guards need them synchronously. After sign-in or a role switch they are not fetched again.',
      },
      {
        method: 'GET',
        path: '/session',
        when: 'App start with a saved token.',
        permission: null,
        sends: 'Authorization: Bearer token.',
        returns: '{ token, user, permissions[] }.',
        cache: 'Redux session slice.',
        explain: 'Starts with GET /flags, in parallel with React rendering. Only a 401 signs you out.',
      },
      {
        method: 'POST',
        path: '/session',
        when: 'You switch role in the header select.',
        permission: null,
        sends: '{ "role": "viewer" }.',
        returns: '201 and the session of the new role.',
        cache: 'Redux session, then queryClient.clear().',
        explain:
          'Clearing the query cache matters. Data fetched for one role (unmasked emails) must never show for another.',
      },
      {
        method: 'PATCH',
        path: '/flags/:key',
        when: 'An admin flips a flag switch in the Dev panel.',
        permission: 'flags:write',
        sends: '{ "enabled": false }.',
        returns: 'The updated flag { key, enabled, description }. 404 for an unknown key, 400 for a bad body.',
        cache: 'Redux flags slice, optimistic update with rollback.',
        explain:
          'The UI flips first. If the server answers 403, the flag is put back and a toast shows. PATCH changes one field.',
      },
      {
        method: 'GET',
        path: '/dev/settings',
        when: 'You open the Dev panel.',
        permission: null,
        sends: 'Nothing.',
        returns: '{ latencyMinMs, latencyMaxMs, errorRate, eventRate, dropRate }.',
        cache: "['app','dev-settings'], enabled only while the panel is open.",
        explain:
          'The settings belong to the mock server, so they are server state. /dev/* has no latency and no permission check.',
      },
      {
        method: 'PUT',
        path: '/dev/settings',
        when: 'You release a Dev panel slider.',
        permission: null,
        sends: 'Partial settings, for example { errorRate: 0.5 }.',
        returns: 'The full settings.',
        cache: "Written with setQueryData on ['app','dev-settings'].",
        explain:
          'Sliders keep a local draft and commit on release, so dragging does not spam the server. PUT is used only here.',
      },
      {
        method: 'POST',
        path: '/dev/disconnect',
        when: 'You press Drop the live connection.',
        permission: null,
        sends: '{}.',
        returns: '{ closed: <number of sockets> }.',
        cache: 'None (a mutation).',
        explain: 'It closes the open WebSockets from the server side, so you can watch the client reconnect.',
      },
      {
        method: 'DELETE',
        path: '/session',
        when: 'You press Sign out in the header or palette.',
        permission: null,
        sends: 'No body, no token.',
        returns: '204, empty.',
        cache: 'None. State is reset locally.',
        explain: 'The token is cleared first, so this call has no Bearer header. A failure is ignored.',
      },
      {
        method: 'WS',
        path: '/ws/events',
        when: 'The shell mounts (AppLayout effect calls realtime.connect()).',
        permission: null,
        sends: 'Opens the socket only. The shell subscribes to no topic.',
        returns: 'Connection status events only.',
        cache: 'RealtimeClient object read with useSyncExternalStore, not a cache.',
        explain:
          'The header shows Live from this. Cleanup calls disconnect() when the shell unmounts, for example on sign-out.',
      },
    ],
    state: [
      {
        what: 'Feature flags',
        home: 'redux',
        why: 'Guards need them synchronously. updateFlag is optimistic with rollback.',
      },
      {
        what: 'Server-side flag overrides (atlas.mock-flags)',
        home: 'server',
        why: 'This is the mock back end state, so a PATCH survives reload.',
      },
      {
        what: 'Dev settings (latency, error rate, ...)',
        home: 'tanstack-query',
        why: 'The server owns them, so they are server state under key app/dev-settings.',
      },
      {
        what: 'Toasts',
        home: 'redux',
        why: 'Any thunk or listener can show one.',
      },
      {
        what: 'Visible products',
        home: 'derived',
        why: 'Derived by useVisibleFeatures from permissions and flags with useMemo, never stored.',
      },
      {
        what: 'Palette open, dev panel open, mobile nav open',
        home: 'local-state',
        why: 'UI-only state shared by two siblings through props in AppLayout.',
      },
      {
        what: 'Slider drag value',
        home: 'local-state',
        why: 'A local draft makes the thumb smooth. The server is called on release.',
      },
      {
        what: 'Live connection status',
        home: 'external-store',
        why: 'RealtimeClient is an external mutable source. useSyncExternalStore avoids tearing.',
      },
    ],
    flows: [
      {
        title: 'How the sidebar knows what to show',
        steps: [
          'Each feature folder exports a manifest with defineFeature: id, path, permission, optional flag, navOrder, routes.',
          'registry.ts finds all manifests with import.meta.glob and checks ids and paths are unique.',
          'useVisibleFeatures filters by hasPermission and, if there is a flag, by the flag being on.',
          'Sidebar, ProductSwitcher, CommandPalette and Home cards all use that one hook, so they cannot disagree.',
          'Adding a feature folder is the whole registration (open/closed principle).',
        ],
      },
      {
        title: 'Flipping a feature flag (admin)',
        steps: [
          'The Dev panel switch calls dispatch(updateFlag({ key, enabled })).',
          'updateFlag.pending flips the flag in Redux at once (optimistic). The sidebar updates immediately.',
          'PATCH /flags/:key is sent. The handler needs flags:write and validates the key and body.',
          'The mock saves the override to localStorage atlas.mock-flags.',
          'If the server refuses, updateFlag.rejected flips it back and the error listener shows a toast.',
        ],
      },
      {
        title: 'Prefetch on hover (code, not data)',
        steps: [
          'You hover, focus or touch an "Open ..." button on a Home card.',
          'useIntentPrefetch finds the matching routes with matchRoutes.',
          'It calls their lazy functions, so the page chunk starts downloading.',
          'Each lazy runs once, and no API request is sent.',
          'On click, the page is already there. (Link prefetch="intent" does nothing in a data router.)',
        ],
      },
    ],
    patterns: [
      {
        name: 'Plugin registry (open/closed principle)',
        file: 'apps/portal/src/app/features/registry.ts',
        why: 'A new feature folder registers itself. No shared file is edited.',
      },
      {
        name: 'Derived state, not stored',
        file: 'apps/portal/src/shell/use-visible-features.ts',
        why: 'One source for the nav, Home, palette and switcher.',
      },
      {
        name: 'Optimistic update with rollback',
        file: 'apps/portal/src/app/store/flags-slice.ts',
        why: 'The flag switch feels instant and is put back if the server refuses.',
      },
      {
        name: 'useSyncExternalStore for connection status',
        file: 'apps/portal/src/shared/realtime/hooks.ts',
        why: 'Reads an external mutable source without tearing.',
      },
      {
        name: 'Prefetch on intent',
        file: 'apps/portal/src/shared/feature/preload-route.ts',
        why: 'Hover loads the page code early, with no wasted API calls.',
      },
      {
        name: 'Draft vs committed input',
        file: 'apps/portal/src/shell/DevPanel.tsx',
        why: 'Sliders keep a local draft and commit on release, so dragging does not spam the server.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'All 7 product cards. Dev panel flag switches work (flags:write).',
      },
      {
        role: 'marketer',
        sees: 'All 7 product cards. Flag switches are disabled: "Only admins can change flags."',
      },
      {
        role: 'analyst',
        sees: '6 cards. No Co-pilot, and /copilot shows "No access". Flag switches disabled.',
      },
      {
        role: 'viewer',
        sees: '4 cards (Customers, Segments, Live dashboard, Learn). /pipelines, /identity and /copilot show "No access".',
      },
    ],
    tests: [
      {
        action: 'Turn copilot off as Admin, then open /copilot and reload.',
        expect: '"This product is switched off", the sidebar item is gone, and it stays off after reload.',
      },
      {
        action: 'Press Tab once on a fresh page load.',
        expect: 'The first stop is "Skip to content". Ctrl+K opens the palette, arrows move, Enter runs, Esc closes.',
      },
      {
        action: 'Click the language button.',
        expect: 'Layout flips to RTL, the sidebar moves right, and the theme menu is fully Arabic.',
      },
      {
        action: 'Pick Dark in the theme menu, or use Ctrl+K and switch the theme.',
        expect: 'A dark class appears on <html>. With System, changing the OS theme updates the app live.',
      },
      {
        action: 'Open Customers as Analyst, then switch to Viewer in the header.',
        expect: 'The cache is cleared, so unmasked data never shows under another role.',
      },
      {
        action: 'Set the Dev panel error rate to 100 % and press Drop the live connection.',
        expect: 'The panel keeps working, because /dev/* skips failure injection. Status flips Reconnecting then Live.',
      },
      {
        action: 'Open /atlas-cdp/nope while signed in.',
        expect: '"Page not found" inside the shell. Signed out, the same URL redirects to sign-in first.',
      },
    ],
    sayIt: [
      {
        question: 'How do features plug into the shell?',
        answer:
          'Each feature exports a manifest with id, permission, optional flag, nav order and lazy routes. A glob finds them at build time. Sidebar, palette, switcher and Home use one derived hook, so adding a feature is adding a folder.',
      },
      {
        question: 'What happens when the user switches role?',
        answer:
          'The app signs in again as that role and clears the whole query cache. Data from one role can never leak into another.',
      },
      {
        question: 'How does a feature flag change work?',
        answer:
          'It is optimistic: the UI flips at once and rolls back if the server answers 403. The flag needs the flags:write permission, which only the admin has.',
      },
      {
        question: 'Why does Home send no request?',
        answer:
          'Its cards are computed from the session permissions and flags already in Redux. On hover it only preloads the page code, not data.',
      },
      {
        question: 'Why useSyncExternalStore for the live status?',
        answer:
          'The realtime client is an external object that changes outside React. useSyncExternalStore reads it safely and avoids tearing.',
      },
      {
        question: 'How is the layout ready for Arabic?',
        answer:
          'i18next sets lang and dir on html, and Radix Direction flips too. Layout uses logical classes like ms- and border-e, so it mirrors without extra CSS.',
      },
    ],
    files: [
      {
        path: 'apps/portal/src/shell/AppLayout.tsx',
        why: 'The shell: header, sidebar, outlet and overlays.',
      },
      {
        path: 'apps/portal/src/shell/use-visible-features.ts',
        why: 'The one hook that decides which products you see.',
      },
      {
        path: 'apps/portal/src/app/features/registry.ts',
        why: 'How feature manifests are found and checked.',
      },
      {
        path: 'apps/portal/src/shell/DevPanel.tsx',
        why: 'Dev settings, flag switches and Drop the live connection.',
      },
      {
        path: 'packages/mock-server/src/middleware/api-route.ts',
        why: 'Latency, failure injection and 401/403 for every endpoint.',
      },
    ],
    walkthrough: 'docs/walkthrough/01-sign-in-shell-home.md',
  },
];
