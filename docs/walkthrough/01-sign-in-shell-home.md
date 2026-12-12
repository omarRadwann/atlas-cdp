# 1. Sign in, roles, the app shell and Home  (routes: /atlas-cdp/sign-in and /atlas-cdp/)

> This chapter is the frame around everything else. It covers what happens before the first screen
> (boot), how a user "signs in" as one of four roles (no password), how the app decides who may see
> which product (permissions and feature flags), the shell that wraps every page (sidebar, header
> menus, command palette, live status, dev panel), and the Home page. In a CDP (customer data
> platform) the shell is the multi-product portal: one login, many products, and a role that
> changes what each person sees. Everything here was checked in a real browser with all four roles.

## Try it now

1. Open `http://localhost:5173/atlas-cdp/customers` while signed out. Notice: the URL changes to
   `/atlas-cdp/sign-in` and only `GET /api/flags` is sent (there is no token, so no session request).
2. On the sign-in page, pick **Marketer** and press **Sign in**. Notice: you land back on
   `/customers` (the page you first asked for), not on Home. The router remembers it in `location.state.from`.
3. Open DevTools > Application > Local Storage. Notice: `atlas.token` (the session) and
   `atlas.preferences` (theme, language, density, brand colour). There are no cookies.
4. Press Home. Notice: the Network tab stays quiet. Home makes no request of its own.
5. Press **Ctrl+K**. Notice: the palette lists only the products your role may use, plus four actions.
6. Use the role select in the header (right side) to switch Marketer > Viewer. Notice: one
   `POST /api/session`, the sidebar shrinks from 7 products to 3 (Customers, Segments, Live dashboard) plus Learn,
   and the welcome name changes. All cached data is cleared.
7. Type `/atlas-cdp/pipelines` in the address bar as Viewer. Notice: a "No access" page inside the
   shell (the sidebar stays). The URL does not change.
8. Sign in as **Admin**. Open the gear icon (Developer panel). Turn the `copilot` switch off.
   Notice: `PATCH /api/flags/copilot`, and Co-pilot vanishes from the sidebar at once. Open
   `/atlas-cdp/copilot`: "This product is switched off". Turn it back on.
9. Click the language button (shows "العربية"). Notice: the whole layout flips to right-to-left and the sidebar
   moves to the right. Click it again to go back. Open the theme menu and pick Dark.
10. In the Dev panel press **Drop the live connection**. Notice: the header status flips to
    "Reconnecting", then back to "Live" within a second. The panel's "reconnects" counter goes up.

## What is on the screen

**Sign-in page** (`/sign-in`, no shell):

- Top row: mock badge and language switcher. `MockBadge.tsx`, `LanguageSwitcher` in `SettingsMenus.tsx`.
- Card with a radio group of four roles, each with a one-line description, and a **Sign in** button. [SignInPage.tsx](../../apps/portal/src/shell/pages/SignInPage.tsx).

**Signed-in shell** ([AppLayout.tsx](../../apps/portal/src/shell/AppLayout.tsx)), top to bottom:

- "Skip to content" link (visible only on keyboard focus).
- `PendingBar` — thin bar at the very top while a route is loading. [PendingBar.tsx](../../apps/portal/src/shell/PendingBar.tsx).
- Header (sticky, 56 px), left to right:
  - Menu button (below the `md` breakpoint only). Opens the same `Sidebar` inside a `Sheet`.
  - Logo link to Home.
  - `ProductSwitcher` — dropdown of visible products. [ProductSwitcher.tsx](../../apps/portal/src/shell/ProductSwitcher.tsx).
  - Command palette button with `Ctrl K` (shown from `lg` up).
  - Right side: `ConnectionStatus` ("Live"), `LanguageSwitcher`, `ThemeMenu` (theme + density), `BrandColorPicker` (only while the `brand-theming` flag is on),
    Dev panel gear, `RoleSwitcher` (a select), Sign out. The four menu components are in [SettingsMenus.tsx](../../apps/portal/src/shell/SettingsMenus.tsx).
- Left column (from `md` up): `Sidebar` (Home + "Products" list), then the signed-in user name and `MockBadge` at the bottom.
- `<main id="main-content">` with the route `<Outlet />`.
- Overlays: `CommandPalette`, `DevPanel`, `Toaster` (toasts come from the Redux `notifications` slice).

**Home page** ([HomePage.tsx](../../apps/portal/src/shell/pages/HomePage.tsx)): an `h1` "Welcome, <name>", one intro line, and a grid of cards.
Each card = icon, title, description, and an **Open <product>** button. One card per product the role may see
(Admin and Marketer 7, Analyst 6, Viewer 4 including Learn).
Hover or focus an **Open <product>** button and that product's page code starts to download (see "Prefetch on hover" below).

## Requests to the back end

All requests below were captured in the browser (MSW answers them inside a service worker, so they still
show in the Network tab). The HTTP client adds `Authorization: Bearer <token>` when a token exists.

| When (user action) | Method + URL | Permission | Sends | Returns (shape, 1 line) | Query key / cache |
|---|---|---|---|---|---|
| App start (always) | `GET /api/flags` | public | nothing | array of `{ key, enabled, description }` (5 flags) | Redux `flags` slice, not TanStack Query |
| App start with a saved token | `GET /api/session` | needs a valid token, else 401 | Bearer token | `{ token, user: {id,name,role}, permissions[] }` | Redux `session` slice |
| Press "Sign in" | `POST /api/session` | public | `{ "role": "admin" }` | 201 + same session shape | Redux `session` slice |
| Header role select | `POST /api/session` | public | `{ "role": "viewer" }` | 201 + session of the new role | Redux, then `queryClient.clear()` |
| Sign out (button or palette) | `DELETE /api/session` | public | no body, and no token (see below) | 204, empty | state reset locally |
| Open Dev panel | `GET /api/dev/settings` | none, no latency | nothing | `{ latencyMinMs, latencyMaxMs, errorRate, eventRate, dropRate }` | `['app','dev-settings']`, enabled only when the panel is open |
| Move a Dev slider and release | `PUT /api/dev/settings` | none, no latency | partial settings, e.g. `{ errorRate: 0.5 }` | full settings | result written with `setQueryData` on `['app','dev-settings']` |
| "Drop the live connection" | `POST /api/dev/disconnect` | none, no latency | `{}` | `{ closed: <number of sockets> }` | none (mutation) |
| Flip a flag switch (admin) | `PATCH /api/flags/:key` | `flags:write` | `{ "enabled": false }` | the updated flag `{ key, enabled, description }` | Redux `flags` slice (optimistic) |
| Shell mounts | WebSocket `ws://<host>/atlas-cdp/ws/events` | none | opens the socket only; the shell subscribes to no topic | status events only | `RealtimeClient` object (not a cache) |
| Home page | none | n/a | n/a | n/a | n/a |

Things worth knowing:

- **Why Home sends nothing.** Its cards are computed from data already in Redux (the permissions in the
  session and the flags). Nothing new is needed. The only requests near Home are the start-up ones above.
- **Prefetch on hover (code, not data).** The cards used to have `<Link prefetch="intent">`. That prop does nothing in our setup:
  in React Router 8 it only works in framework mode (its `usePrefetchBehavior` returns no handlers when there is no
  `FrameworkContext`), and we use a data router. Now each card uses `useIntentPrefetch`
  ([preload-route.ts](../../apps/portal/src/shared/feature/preload-route.ts)): on hover, focus or touch it finds the matching
  routes with `matchRoutes` and calls their `lazy` functions. In the Network tab you see the page chunk (for example
  `PipelineListRoute-*.js`) load before you click. Each `lazy` runs once. No API request is sent.
- **Start-up order on a reload with a saved token.** `GET /api/flags` and `GET /api/session` start
  together, before React renders ([bootstrap-start.ts](../../apps/portal/src/app/bootstrap-start.ts)).
  Until the session answers, `status` is `restoring` and the guard shows a spinner.
  Only a 401 means "signed out". A network error or a 5xx keeps the token and shows a full-page error with
  "Try again" (state `restore-failed`, see flow 2).
- **After sign-in, flags are not fetched again.** The sign-in page already triggered `GET /api/flags`
  (public), so by then the flags are in the store. A role switch does not refetch flags either.
- **The token.** It is `btoa(JSON.stringify({ userId, name, role }))`. It is not signed, so anyone can forge it. This is a demo.
  Source: [sessions.ts](../../packages/mock-server/src/db/sessions.ts).
- **DELETE /api/session is sent without a token.** The `signOut` thunk's `pending` action clears the token
  in the store first, and only then does the thunk call the server. The mock does not care (it returns 204 and forgets nothing, because tokens are stateless).
  The thunk also ignores a failed DELETE (`.catch(() => undefined)`), so sign-out always works locally.
- **Errors.** `?fail=network` or `?fail=<3-digit status>` on any API URL makes the mock fail on purpose.
  I saw `GET /api/flags?fail=503` return `503 { code: 'injected', ... }`.
  Without a token, `GET /api/session` returns `401 { code: 'unauthenticated', message: 'No session.' }`. `POST /api/session` with a bad role returns `400 bad_request`.
  A viewer calling `PATCH /api/flags/copilot` gets `403 { code: 'forbidden', message: 'Your role needs the "flags:write" permission.' }`.
- **Latency.** Every `apiRoute` handler waits a random 150-600 ms by default (dev settings), except the `/dev/*` handlers (`noLatency: true`).
- **No retries here.** These calls go through Redux thunks, not TanStack Query, so the query retry policy
  (`shouldRetry` in [query-client.ts](../../apps/portal/src/app/query-client.ts): max 2 retries, never for 4xx or aborted) does not apply to them.
  The only TanStack Query call in the shell is the Dev panel's `GET /dev/settings`.
- **Cancelling.** `fetchFlags` passes the thunk's `AbortSignal` to the HTTP client, so a cancelled dispatch cancels the fetch.

### The four roles and their exact permissions

From [permissions.ts](../../packages/domain/src/auth/permissions.ts) (`ROLE_PERMISSIONS`). There are 13 permissions in total.

| Permission | Admin | Marketer | Analyst | Viewer |
|---|:-:|:-:|:-:|:-:|
| `customers:read` | yes | yes | yes | yes |
| `customers:write` | yes | yes | no | no |
| `pii:read` (unmasked email and phone) | yes | no | yes | no |
| `identity:read` | yes | yes | yes | no |
| `identity:write` | yes | no | no | no |
| `segments:read` | yes | yes | yes | yes |
| `segments:write` | yes | yes | no | no |
| `pipelines:read` | yes | yes | yes | no |
| `pipelines:write` | yes | no | yes | no |
| `dashboard:read` | yes | yes | yes | yes |
| `copilot:use` | yes | yes | no | no |
| `learn:read` | yes | yes | yes | yes |
| `flags:write` | yes | no | no | no |

Admin gets the whole `PERMISSIONS` array. Demo names: Dana Admin, Majid Marketer, Aisha Analyst, Victor Viewer.
Users are `usr_<role>`.

What each role sees in the sidebar (checked in the browser; order is by each feature's `navOrder`):

| Order | Product (route) | Needs permission | Admin | Marketer | Analyst | Viewer |
|---|---|---|:-:|:-:|:-:|:-:|
| 10 | Customers (`/customers`) | `customers:read` | yes | yes | yes | yes |
| 20 | Identity graph (`/identity`) | `identity:read` | yes | yes | yes | hidden, 403 page |
| 30 | Segments (`/segments`) | `segments:read` | yes | yes | yes | yes |
| 40 | Pipelines (`/pipelines`) | `pipelines:read` | yes | yes | yes | hidden, 403 page |
| 50 | Live dashboard (`/live`) | `dashboard:read` | yes | yes | yes | yes |
| 60 | Co-pilot (`/copilot`), also flag `copilot` | `copilot:use` | yes | yes | hidden, 403 page | hidden, 403 page |
| 70 | Learn (`/learn`) | `learn:read` | yes | yes | yes | yes |

Count of products on the sidebar and Home: Admin 7, Marketer 7, Analyst 6, Viewer 4.

## Component tree

```
main.tsx                                  boot (see "How it works", flow 1)
  <StrictMode>
    <App context router>                  app/App.tsx
      <AppProviders context>              app/providers.tsx
        <ReduxProvider store>
          <QueryClientProvider client>
            <I18nextProvider i18n>
              <ClientsProvider {http, realtime}>      shared/api/ClientsProvider.tsx
                <DirectionFromPreferences>            Radix Direction (ltr / rtl)
                  <TooltipProvider>
                    <ThemeSync />                     app/theme/ThemeSync.tsx (renders nothing)
                    <RouterProvider router>
        <QueryDevtools />                             dev only, lazy
          RootLayout                      app/RootLayout.tsx  (<Outlet/> + <ScrollRestoration/>)
            sign-in  (lazy)               shell/pages/SignInPage.tsx
              MockBadge, LanguageSwitcher, RadioGroup of ROLES, Button
            RequireSession                app/guards/guards.tsx
              AppLayout                   shell/AppLayout.tsx
                PendingBar, header (ProductSwitcher, ConnectionStatus, LanguageSwitcher,
                  ThemeMenu, BrandColorPicker, RoleSwitcher), Sidebar, MockBadge
                <Outlet>
                  index (lazy)            shell/pages/HomePage.tsx -> cards from useVisibleFeatures()
                  forbidden               ForbiddenRoute (StatusPages.tsx)
                  FeatureGuard x 7        one per manifest, children = feature.routes
                  *                       NotFoundPage
                CommandPalette, DevPanel, Toaster
```

Error handling: `RouteErrorBoundary` is set on the root route and again on `AppLayout`, so a crashing
page keeps the nav visible ([RouteErrorBoundary.tsx](../../apps/portal/src/app/errors/RouteErrorBoundary.tsx)).

## Where the state lives

| State | Lives in | Why there |
|---|---|---|
| Session (`status`, `token`, `user`, `permissions`, `error`) | Redux `session` slice ([session-slice.ts](../../apps/portal/src/app/store/session-slice.ts)) | Read synchronously by guards, nav, and masking logic; changes rarely; devtools show role switching. |
| Saved token | `localStorage['atlas.token']`, written by a listener ([listeners.ts](../../apps/portal/src/app/store/listeners.ts)) | Survives reload. Reducers stay pure, so the write is a side effect in middleware. |
| Preferences (`theme`, `language`, `density`, `brandColor`) | Redux `preferences` slice + `localStorage['atlas.preferences']` | Global UI settings; re-read on boot and checked with zod (`loadPreferences`) because storage is untrusted. |
| Feature flags | Redux `flags` slice (`status: idle/loading/ready/error`, `items`) | Guards need them synchronously. Optimistic update with rollback in `updateFlag`. |
| Server-side flag overrides | mock server memory + `localStorage['atlas.mock-flags']` | So a PATCH survives reload. This is the "back end" state, not app state. |
| Dev settings (latency, error rate, ...) | TanStack Query `['app','dev-settings']`; truth lives in the mock + `localStorage['atlas.mock-settings']` | They belong to the server, so they are server state. |
| Toasts | Redux `notifications` slice | Anything (a thunk, a listener) can show one. |
| Visible products | Derived by `useVisibleFeatures()`, never stored | Computed from permissions + flags with `useMemo`. |
| Sign-in role choice | local `useState` in `SignInPage` | Only that form needs it. |
| Palette open, dev panel open, mobile nav open | local `useState` in `AppLayout` | UI-only, shared by two siblings through props. |
| Slider drag value | local `useState` draft in `DevPanel` `Slider` | Thumb moves smoothly; the server is called only on release. |
| Live connection status | `RealtimeClient` object, read with `useSyncExternalStore` ([hooks.ts](../../apps/portal/src/shared/realtime/hooks.ts)) | External mutable source; avoids tearing. |
| `<html>` class / `lang` / `dir` / `data-density` / brand CSS variable | the DOM, written by `ThemeSync` | Lives outside React's tree; one effect syncs it from Redux. |
| Where to go after sign-in | router `location.state.from` | Per-navigation data, not global state. |

## How it works, step by step

### Flow 1: App start (boot)

Before the first screen appears, [main.tsx](../../apps/portal/src/main.tsx) does this, in order:

1. `await import('@atlas/mock-server/browser')` — the mock server is a **dynamic import**, so a real
   deployment could drop it. Then `await startMockWorker(base)` ([browser.ts](../../packages/mock-server/src/browser.ts)):
   registers the MSW service worker `/atlas-cdp/mockServiceWorker.js` with scope `/atlas-cdp/`. I confirmed one active
   registration with that scope. The app waits here, so the first `fetch` is already intercepted.
   `onUnhandledFrame: 'bypass'` lets images and fonts go to the network.
2. `createAppContext(...)` ([bootstrap.ts](../../apps/portal/src/app/bootstrap.ts)) — the **composition root**. It builds, in this order:
   - `FetchHttpClient` with `baseUrl: '/atlas-cdp/api'` and `getToken: () => store?.getState().session.token` (a closure that runs later, at request time, so it can be created before the store).
   - Saved preferences via `loadPreferences(localStorage)` and the saved token `localStorage['atlas.token']`.
   - The Redux store (`makeStore`), with `{ http }` as the thunk "extra argument" and the listener middleware prepended.
     Initial session state is `restoring` if a token exists, else `anonymous`.
   - `WebSocketRealtimeClient` pointed at `ws://<host>/atlas-cdp/ws/events` (not connected yet).
   - The `QueryClient` (`staleTime` 30 s, `refetchOnWindowFocus: false`, retry policy above, mutations never retry).
   - The i18next instance in the saved language. Texts are bundled; `initAsync: false` makes init synchronous, so the first render already has text.
     Each feature's `locales/<lng>.json` becomes its own namespace (found with `import.meta.glob`).
3. `startApp(context)` ([bootstrap-start.ts](../../apps/portal/src/app/bootstrap-start.ts)) dispatches `fetchFlags()` always,
   and `restoreSession()` if the status is `restoring`. These start **before** React renders.
4. `createAppRouter(features)`. `features` comes from [registry.ts](../../apps/portal/src/app/features/registry.ts),
   which uses `import.meta.glob('../../features/*/index.ts', { eager: true })`. It checks each manifest's `id` equals its folder, ids and paths are unique, then sorts by `navOrder`.
   The router uses `basename: '/atlas-cdp'`.
5. `createRoot(...).render(<StrictMode><App/></StrictMode>)`. Provider order: Redux, TanStack Query, i18n, clients (http + realtime),
   Radix direction, tooltips, `ThemeSync`, then `RouterProvider`. Redux is first because the others may read it.
6. `ThemeSync` effects write `dark` class, `lang`, `dir`, brand colour and density onto `<html>`.
   In dev, `ReactQueryDevtools` loads lazily (bottom-left button).
7. The router matches the URL. Pages are `lazy`, so their code downloads on first visit. `RequireSession` decides what shows (flow 2).
8. When the shell mounts, an effect in `AppLayout` calls `realtime.connect()`. Its cleanup calls `disconnect()` (sign-out unmounts the shell).

### Flow 2: Deep link, sign-in, restore, sign-out

1. Signed out, you open `/customers?x=1`. `RequireSession` sees `status === 'anonymous'` and renders
   `<Navigate to="/sign-in" replace state={{ from: '/customers?x=1' }} />`.
2. You pick a role (local `useState`) and submit. `dispatch(signIn(role)).unwrap()` -> thunk calls
   `extra.http.post('/session', { role }, SessionSchema)` -> mock handler
   [session/handlers.ts](../../packages/mock-server/src/session/handlers.ts) validates `{ role }` with zod, calls `createSession(role)`
   and answers `201`.
3. `signIn.fulfilled` runs `applySession` (Immer): `status: 'authenticated'`, token, user, permissions.
   A listener sees `signIn.fulfilled` and saves the token to `localStorage`.
4. `navigate(location.state.from, { replace: true })` returns you to `/customers?x=1`. If `from` is missing, it goes to `/`.
   If you open `/sign-in` while already signed in, the page redirects away at once.
5. Reload later: the store starts as `restoring` (token found). `restoreSession` calls `GET /api/session` with the Bearer token.
   The mock decodes the token (`sessionFromRequest`), looks up the role's permissions and returns the session. `RequireSession` shows a spinner until then.
6. If restore fails, the kind of error decides what happens:
   - **401** (the token is dead): the state goes back to `anonymous` and a listener removes the token. You see the sign-in page. No toast.
   - **Network error or 5xx** (the server could not answer): the state goes to `restore-failed`. The token **stays** in localStorage.
     `RequireSession` shows a full page: "We could not check your session", the error text, a **Try again** button
     (it dispatches `restoreSession()` again: `restore-failed -> restoring`) and a "Sign out instead" button. No toast: the page is the message.
   The check is `isSessionRejected(error)` in [session-slice.ts](../../apps/portal/src/app/store/session-slice.ts). The reducer and the token listener both use it.
7. Sign-out: `signOut` -> `pending` resets the session at once and removes the token -> `DELETE /api/session` (ignored if it fails) ->
   `queryClient.clear()` -> `navigate('/sign-in')`.
8. Role switch ([SettingsMenus.tsx](../../apps/portal/src/shell/SettingsMenus.tsx), `RoleSwitcher`): `dispatch(signIn(next))` then `queryClient.clear()`.
   Clearing the cache matters because data fetched for one role (for example unmasked emails) must never show for another.

### Flow 3: How a page gets blocked (guards)

Guards are layout routes that render `<Outlet />` when allowed ([guards.tsx](../../apps/portal/src/app/guards/guards.tsx)).

1. `RequireSession` — `restoring` = spinner, `anonymous` = redirect to sign-in, `restore-failed` = full-page error with "Try again", else Outlet.
2. `FeatureGuard` (one per manifest) — no permission = `ForbiddenPage` (title "No access", names your role and the missing permission), rendered in place so the URL stays.
   If the manifest has a `flag`: while flags are `idle`/`loading` a spinner; flag off = `NotFoundPage` variant `flag-off` ("This product is switched off").
3. Inside Segments, `/segments/new` adds `RequirePermission('segments:write')` then `RequireFlag('segment-wizard')` ([segments/index.ts](../../apps/portal/src/features/segments/index.ts)).
4. Unknown URLs hit the `*` route: "Page not found" (inside the shell).
5. These checks are for experience only. The mock server answers 403 on its own (`apiRoute` checks `hasPermission`), which is the real guard.

### Flow 4: How the sidebar knows what to show

1. Each feature folder exports `feature = defineFeature({ id, titleKey, descriptionKey, icon, path, requiredPermission, flag?, navOrder, routes })` from its `index.ts` ([manifest.ts](../../apps/portal/src/shared/feature/manifest.ts)).
2. `registry.ts` finds all of them with `import.meta.glob`. Adding a folder is the whole registration (open/closed principle).
3. `useVisibleFeatures()` ([use-visible-features.ts](../../apps/portal/src/shell/use-visible-features.ts)) filters by `hasPermission(permissions, f.requiredPermission)` and, if `f.flag` exists, the flag must be enabled.
4. The same hook feeds the Sidebar, ProductSwitcher, Command palette and Home cards. They cannot disagree.
5. Today only `copilot` sets `flag` in its manifest. The other flags are read inside features (`identity-canvas` in the identity pages,
   `pipeline-run` in `PipelineEditor.tsx`, `segment-wizard` in the segment list and route, `brand-theming` in the shell: see "Brand colour" below).

### Flow 5: Flipping a feature flag (admin)

1. Dev panel switch `onCheckedChange` -> `dispatch(updateFlag({ key, enabled }))`.
2. `updateFlag.pending` flips the flag in Redux at once (**optimistic**). The sidebar updates immediately.
3. `PATCH /api/flags/:key` with `{ enabled }`. Handler [flags/handlers.ts](../../packages/mock-server/src/flags/handlers.ts): needs `flags:write`; validates the key with `FlagKeySchema` (404 if unknown) and the body (400 if bad); `setFlag` saves to `localStorage['atlas.mock-flags']`.
4. If the server refuses, `updateFlag.rejected` flips it back (**rollback**) and the error listener shows a toast. Non-admins cannot hit this from the UI: the switches are disabled and the panel says "Only admins can change flags."
   I confirmed the 403 by sending the PATCH by hand with a viewer token.
   Note: flags use **PATCH** (change one field). `PUT` (replace) is used only for `/api/dev/settings`.

### What each header control does

- **Command palette** ([CommandPalette.tsx](../../apps/portal/src/shell/CommandPalette.tsx)): a window `keydown` listener (Ctrl/Cmd+K toggles); removed in the effect cleanup.
  Items: visible products, then actions: toggle light/dark (`setTheme`), switch language (`setLanguage`), open dev panel, sign out. Built on `cmdk` inside a Radix `Dialog`.
- **Language**: `setLanguage` -> `ThemeSync` calls `i18n.changeLanguage`, sets `<html lang>` and `<html dir>` (`rtl` for Arabic). Radix `Direction.Provider` also flips. Layout uses logical classes (`ms-`, `ps-`, `border-e`), so it mirrors without extra CSS.
- **Theme**: light / dark / system. `dark` class on `<html>`. In `system` mode a `matchMedia('(prefers-color-scheme: dark)')` listener is added and removed in cleanup. Density (comfortable/compact) sits in the same menu, written as `data-density`. All its labels come from the shell's locale files (`density.*` in `app/i18n/locales/en.json` and `ar.json`).
- **Brand colour**: 6 swatches plus a colour input. `setBrandColor` ignores invalid hex (`isHexColor`). `applyBrandColor` (from `@atlas/ui`) updates CSS variables.
  The `brand-theming` flag controls it. Flag off: the picker is not in the header, and `ThemeSync` applies the **default** colour.
  The saved choice stays in `atlas.preferences`, so it comes back when the flag is on again. The applied colour is derived, not stored:
  `selectEffectiveBrandColor` in [preferences-slice.ts](../../apps/portal/src/app/store/preferences-slice.ts). Until the flags have loaded, the flag counts as off.
- **Live status** ([ConnectionStatus.tsx](../../apps/portal/src/shell/ConnectionStatus.tsx)): states `idle`, `connecting`, `open` ("Live"), `reconnecting`, `closed` ("Offline"), each with a dot colour. It has `role="status"`.
- **PendingBar**: shows when `useNavigation().state !== 'idle'`, i.e. while a lazy route chunk loads. On a warm dev server it is hard to catch; throttle the network in DevTools.
- **Mock badge**: always visible text "Mock data, served in your browser", tooltip explains that MSW runs inside the page.
- **Dev panel** ([DevPanel.tsx](../../apps/portal/src/shell/DevPanel.tsx)): a side `Sheet`. Five sliders, all committed on release (pointer up, key up, blur):
  min latency 0-3000 ms (step 50), max latency 0-5000 ms (step 50), error rate 0-100 %, live events per second 1-500, dropped live events 0-50 %.
  Buttons: "Reset to defaults" (150/600 ms, 0 %, 20/s, 0 %) and "Drop the live connection". A line shows realtime stats (messages, gaps, reconnects).
  Below, five flag switches (`copilot`, `identity-canvas`, `pipeline-run`, `segment-wizard`, `brand-theming`), enabled only for admins.
  The mock clamps max latency up to min latency if you set it lower ([settings.ts](../../packages/mock-server/src/db/settings.ts)).

## Patterns and best practices here

- **Composition root / dependency injection** -> [bootstrap.ts](../../apps/portal/src/app/bootstrap.ts) -> objects are built in one place and passed in, so tests build their own context (own store, own fetch).
- **Store factory, not a singleton** -> [store.ts](../../apps/portal/src/app/store/store.ts) `makeStore` -> every test gets a fresh store.
- **Thunk "extra argument" for the HttpClient** -> [thunk.ts](../../apps/portal/src/app/store/thunk.ts) -> thunks never import a global client.
- **Listener middleware (observer pattern)** -> [listeners.ts](../../apps/portal/src/app/store/listeners.ts) -> storage writes and error toasts stay out of reducers and components.
- **State machine for the session** (`anonymous | restoring | restore-failed | authenticated`) -> [session-slice.ts](../../apps/portal/src/app/store/session-slice.ts) -> no impossible combos like "loading and signed in".
- **RBAC (role-based access control) with `satisfies`** -> [permissions.ts](../../packages/domain/src/auth/permissions.ts) -> code checks permissions, never role names; `satisfies Record<Role, ...>` forces a row for each role and keeps literal types.
- **One permission table for UI and server** -> `@atlas/domain` imported by both the app and the mock -> they cannot disagree. The server is the real guard.
- **Guards as layout routes** -> [guards.tsx](../../apps/portal/src/app/guards/guards.tsx) -> compose permission, flag and session checks by nesting.
- **Plugin registry / open-closed principle** -> `defineFeature` + `import.meta.glob` -> a new feature needs no edit in shared files.
- **Derived state, not stored** -> `useVisibleFeatures` -> one source for nav, home, palette and switcher.
- **Narrow selectors** -> [hooks.ts](../../apps/portal/src/app/store/hooks.ts) `useHasPermission` returns a boolean, so components re-render only when that boolean changes.
- **Optimistic update with rollback** -> [flags-slice.ts](../../apps/portal/src/app/store/flags-slice.ts) `updateFlag`.
- **Validate at the boundary with zod** -> `SessionSchema` on every session response; `PreferencesSchema` on localStorage data; `DevSettingsSchema` shared by client and mock.
- **Adapter / dependency inversion** -> `HttpClient` interface with `FetchHttpClient`; `RealtimeClient` interface with `WebSocketRealtimeClient`. Features depend on the interface.
- **Decorator / middleware** -> `apiRoute` in [api-route.ts](../../packages/mock-server/src/middleware/api-route.ts) adds latency, failure injection, 401/403 to every handler in one place.
- **Convention-based registration, twice** -> handlers are found with `import.meta.glob('./*/handlers.ts')`; translations with `import.meta.glob('.../locales/*.json')`.
- **`useSyncExternalStore`** for the connection status; **effect cleanups** for the Ctrl+K listener, the matchMedia listener, and `realtime.connect/disconnect`.
- **Code splitting** -> `lazy` on every page route, `import()` for the mock worker, lazy React Query devtools.
- **Accessibility** -> skip link, landmarks (`header`, `nav`, `main`), `aria-current` from `NavLink`, `role="status"` regions, label-in-name (WCAG 2.5.3) in the language and product buttons.
- **Controlled-dialog palette** -> the parent owns `open` (button and shortcut both open it).
- **Draft vs committed input** -> dev panel sliders keep a local draft and commit on release, so dragging does not spam the server.

## Roles: what changes

| Role | What they see or can do here |
|---|---|
| Admin | All 7 products in nav, palette, switcher and on Home. Dev panel flag switches are enabled and work (`PATCH /api/flags/:key`). Sees the whole permission list including `flags:write`. |
| Marketer | Also all 7 products (they have `identity:read`, `pipelines:read`, `copilot:use`). Flag switches are disabled with "Only admins can change flags." No `pii:read`, so personal data is masked in later chapters. |
| Analyst | 6 products: no Co-pilot (`copilot:use` missing). `/copilot` shows "No access". Flag switches disabled. Has `pii:read`. |
| Viewer | 4 products: Customers, Segments, Live dashboard, Learn. `/pipelines`, `/identity`, `/copilot` show "No access" with the role and permission name. Flag switches disabled. |

The Dev panel sliders and "Drop the live connection" work for every role (the `/dev/*` endpoints have no permission check). The role select in the header is available to every role: the demo lets anyone switch.

## Things to test like a pro

- **Slow network.** Open the Dev panel, set Minimum and Maximum latency to 3000 and 5000, reload. Expected: a spinner on a saved-token reload while the session restores; the sign-in button shows a loading state; lazy pages show the `PendingBar`.
- **Server errors.** Set Error rate to 100 % in the Dev panel (the panel keeps working, its endpoints skip the failure), then reload while signed in.
  What you should see: `GET /api/session` returns 500 and the app shows a full page "We could not check your session",
  with the error text, a **Try again** button and "Sign out instead". The token is **still** in localStorage. No toast.
  "Try again" sends `GET /api/session` again (still 500 while the error rate is 100 %).
  Only a 401 signs you out. (Before the fix, a 500 here sent you to the sign-in page and deleted the token.)
  To get back: the Dev panel is not on this page, so either press "Sign out instead", or set `errorRate` to 0 in
  `localStorage['atlas.mock-settings']` from the console and reload. The saved token then restores the session.
  Note: the Home URL is `/atlas-cdp` (no slash). Vite only serves the app at `/atlas-cdp/`, so a small plugin in
  [vite.config.ts](../../apps/portal/vite.config.ts) (`baseSlashRedirect`) redirects it on the dev and preview servers.
  GitHub Pages adds the slash by itself.
- **Forced failure on one call.** From the console: `fetch('/atlas-cdp/api/flags?fail=503')` returns the injected 503; `?fail=network` makes the fetch reject.
- **Flags.** Turn `copilot` off as Admin, then open `/copilot`: "This product is switched off", the sidebar item disappears. Reload: it stays off (saved in `atlas.mock-flags`). Turn off `segment-wizard` and open `/segments/new`: also "switched off".
- **Deep link while signed out**, then sign in: you should land on the deep link. Also try `/atlas-cdp/customers?x=1` to see the query string kept.
- **Unknown URL** `/atlas-cdp/nope`: "Page not found" inside the shell. As a signed-out user the same URL redirects to sign-in first.
- **Back button.** After sign-in the sign-in entry is replaced (`replace: true`), so Back does not return to the sign-in form. After sign-out, `navigate('/sign-in')` pushes one entry.
- **Keyboard only.** Tab: first stop is "Skip to content". Ctrl+K opens the palette, arrows move, Enter runs, Esc closes. Every header control is a real button or select.
- **Arabic + RTL.** Click the language button: `<html lang="ar" dir="rtl">`, sidebar on the right, the sign-out icon mirrors. Reload: the choice is kept (`atlas.preferences`). The theme menu is fully Arabic, including "الكثافة" (Density), "مريحة" and "مضغوطة". The generic error toast title ("Something went wrong" / "حدث خطأ ما") and the Dev panel loading label also come from the locale files now.
- **Dark mode.** Theme menu > Dark, or Ctrl+K > "Switch light / dark theme". `dark` class appears on `<html>`. With "System", change your OS theme and the app follows live.
- **Live connection.** "Drop the live connection": status goes Reconnecting then Live in under a second; the stats line shows a reconnect. The "Dropped live events" slider (max 50 %) makes events go missing, which the live dashboard (later chapter) detects as gaps.
- **Role switch hygiene.** Open Customers as Analyst (unmasked emails), switch to Viewer in the header. The cache is cleared, so you never see the analyst's unmasked data under another role.
- **Forged token.** In localStorage change `atlas.token` to another base64 JSON and reload: the server trusts it (unsigned). Good talking point about why real servers sign tokens.

## Say it in the interview

1. **"Walk me through app start-up."** "main.tsx awaits the MSW service worker, then a composition root builds the HTTP client, store, query client, realtime client and i18n. `startApp` fires the flags and session requests before React renders, so network and rendering run in parallel. Then the router mounts and guards decide what to show."
2. **"How do you do authorization on the front end?"** "A role maps to permissions in one shared table. The code checks permissions, never role names. UI guards hide and explain, for the experience. The mock server checks the same table and returns 403, because the server is the real guard."
3. **"Why is the session in Redux and not TanStack Query?"** "It is read synchronously by guards, nav and many components, and it changes rarely, so a global store with devtools fits. TanStack Query is for server data that goes stale. The dev settings, which the server owns, are in TanStack Query."
4. **"How do features plug into the shell?"** "Each feature exports a manifest with id, permission, optional flag, nav order and lazy routes. A glob finds them at build time. The sidebar, palette, switcher and Home all use one derived hook, so adding a feature is adding a folder."
5. **"How do you keep side effects out of reducers?"** "Reducers stay pure. Saving the token and preferences, and showing error toasts, happen in the Redux listener middleware. Dependencies like the HTTP client are injected through the thunk extra argument, so tests can pass a fake."
6. **"What happens when the user switches role or flips a flag?"** "A role switch signs in again and clears the whole query cache, so data from one role never leaks into another. A flag change is optimistic: the UI flips at once and rolls back if the server answers 403."

## Open these files first

1. [main.tsx](../../apps/portal/src/main.tsx) and [bootstrap.ts](../../apps/portal/src/app/bootstrap.ts) — the full start-up sequence and what gets injected where.
2. [router.tsx](../../apps/portal/src/app/router.tsx) and [guards.tsx](../../apps/portal/src/app/guards/guards.tsx) — the route tree and the four guards.
3. [permissions.ts](../../packages/domain/src/auth/permissions.ts) and [session-slice.ts](../../apps/portal/src/app/store/session-slice.ts) — the roles table and the session state machine (with [listeners.ts](../../apps/portal/src/app/store/listeners.ts) for storage).
4. [AppLayout.tsx](../../apps/portal/src/shell/AppLayout.tsx), [use-visible-features.ts](../../apps/portal/src/shell/use-visible-features.ts) and [registry.ts](../../apps/portal/src/app/features/registry.ts) — the shell and how features register.
5. [api-route.ts](../../packages/mock-server/src/middleware/api-route.ts) — latency, failure injection, 401/403 for every mock endpoint (and the reason the Dev panel works).
