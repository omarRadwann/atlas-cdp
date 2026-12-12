# 2. Customers and Customer 360  (routes: /atlas-cdp/customers and /atlas-cdp/customers/:customerId)

> A CDP (customer data platform) keeps one record per person. This feature is the front door to
> those records. The list lets you search, filter and sort 100,000 invented customers, in two
> paging styles (numbered pages and infinite scroll). Customer 360 is the full profile of one
> person: identifiers, consent switches, tags, activity charts and an event timeline. It is also
> where the app shows how roles work: some roles see masked emails and phones, and some cannot
> write at all.

## Try it now

Open http://localhost:5173/atlas-cdp/ and sign in as **Admin** first (pick the role radio, press
"Sign in"). Then open **Customers** in the left navigation.

1. Look at the first rows. Notice real emails like `omar.khoury0@post.example`. Look at the URL: it is
   plain `/customers`. The default state is never written to the URL.
2. Type `aisha` in Search. Notice the small spinner and that the URL changes only after you stop
   typing for about 300 ms (`?q=aisha`). The first name search is slow, because the mock builds an index.
3. Pick Tier = Gold. The URL gets `tier=gold`. Click "Next page": it gets `page=2`. Reload the page:
   the same page 2 comes back, because the URL is the state.
4. Press the browser Back button twice. The page, then the filter, are undone one by one.
5. Click the column header "Lifetime value". The URL gets `sort=lifetimeValue`. The sort is done by
   the server, not in the browser.
6. Click "Infinite scroll". Notice `view=infinite`, a text like "Loaded so far: 100. Scroll for more.",
   and a table that scrolls inside a box. Scroll to the bottom: a second request loads 100 more rows.
   In DevTools, count the `<tr>` elements: about 30, even with 200 rows loaded. That is virtualization.
7. Hover a customer name for a moment, then open the Network tab: one `GET /api/customers/cus_...`
   already ran. That is the hover prefetch. Click the name.
8. On Customer 360, flip a consent switch. It changes at once, then the PATCH finishes.
   Add a tag (for example `new`): the button shows a spinner and the tag appears only after the server answers.
9. Click "Identity graph" at the top right of the profile. That is a link to the next chapter's feature.
10. Sign out and sign in as **Marketer**, then **Analyst**, then **Viewer**. Compare the same
    customer each time (see "Roles" below). Open the Developer panel (gear icon in the header) to add
    latency or errors and watch the states change.

## What is on the screen

**List page** (`/customers`), top to bottom:

- Page header with title, a hint line and a "Personal data masked" badge (only for roles without
  `pii:read`) — [CustomerListRoute.tsx](../../apps/portal/src/features/customers/routes/CustomerListRoute.tsx).
  The route only composes; it holds no data logic.
- Filter bar: search box, City select, Tier select, view toggle (Pages / Infinite scroll), a clear
  button, and a spinner while fetching — [CustomerFilters.tsx](../../apps/portal/src/features/customers/components/CustomerFilters.tsx).
- The list, one of two components chosen by `?view=`:
  - [PagedCustomerList.tsx](../../apps/portal/src/features/customers/components/PagedCustomerList.tsx):
    total count, "Updating..." text, the grid, a page size select (25, 50, 100) and the Pagination bar.
  - [InfiniteCustomerList.tsx](../../apps/portal/src/features/customers/components/InfiniteCustomerList.tsx):
    "Loaded so far" text, a virtual grid, a "Load more" button (a keyboard path).
- The table itself, shared by both modes: toolbar (selection count, "Add tags" button, column
  chooser), header with sort buttons, rows — [CustomerGrid.tsx](../../apps/portal/src/features/customers/components/CustomerGrid.tsx).
  The grid is built on `DataTable` from the `@atlas/ui` package (TanStack Table inside).
- Bulk tag dialog, opened from the toolbar — [BulkTagDialog.tsx](../../apps/portal/src/features/customers/components/BulkTagDialog.tsx).
- Loading skeleton: [TableSkeleton.tsx](../../apps/portal/src/features/customers/components/TableSkeleton.tsx).
  Tier badge: [TierBadge.tsx](../../apps/portal/src/features/customers/components/TierBadge.tsx).

**Customer 360 page** (`/customers/:customerId`): a breadcrumb, then a grid of six panels. Each panel
is a card made by `PanelBoundary`:

| Panel | Component | Reads |
| --- | --- | --- |
| Profile header (name, tier, id, facts, "Identity graph" button) | [ProfileHeader.tsx](../../apps/portal/src/features/customers/components/customer360/ProfileHeader.tsx) | customer |
| Identifiers | [IdentifiersPanel.tsx](../../apps/portal/src/features/customers/components/customer360/IdentifiersPanel.tsx) | customer |
| Consent (3 switches) | [ConsentPanel.tsx](../../apps/portal/src/features/customers/components/customer360/ConsentPanel.tsx) | customer |
| Tags | [TagsPanel.tsx](../../apps/portal/src/features/customers/components/customer360/TagsPanel.tsx) | customer |
| Activity (weekly bars, channel donut, totals) | [ActivityCharts.tsx](../../apps/portal/src/features/customers/components/customer360/ActivityCharts.tsx) | activity |
| Event timeline ("Show more") | [EventTimeline.tsx](../../apps/portal/src/features/customers/components/customer360/EventTimeline.tsx) | events (cursor pages) |

The route is [Customer360Route.tsx](../../apps/portal/src/features/customers/routes/Customer360Route.tsx).
The breadcrumb link goes back to the list with the same filters. The list passes its query string
in the router `location.state`, and the route validates it with a small zod schema.

## Requests to the back end

All URLs start with `/atlas-cdp/api` in the browser (MSW, the mock service worker, answers them).
Every handler is wrapped by `apiRoute` ([api-route.ts](../../packages/mock-server/src/middleware/api-route.ts)),
which adds random latency (150-600 ms by default), failure injection, and the 401/403 checks.
I saw all of these in the browser as admin.

| When (user action) | Method + URL | Permission | Sends | Returns | Query key / cache |
| --- | --- | --- | --- | --- | --- |
| List opens (filters need options) | `GET /customers/facets` | `customers:read` | nothing | `{ cities[], tags[] }` | `['customers','facets']`, `staleTime: Infinity` |
| Pages mode: open, filter, sort, change page | `GET /customers?sort=id&page=1&pageSize=50` (adds `search`, `city`, `tier` when set) | `customers:read` | query string | `{ items[], page, pageSize, total }` | `['customers','list','paged',{search,city,tier,sort,page,pageSize}]`, default 30 s, `keepPreviousData` |
| Pages mode, right after a page shows | same URL with `page+1` (prefetch) | `customers:read` | query string | same | same key family (I saw `page=2` load right after `page=1`) |
| Infinite mode: open | `GET /customers?sort=id&limit=100` | `customers:read` | query string | `{ items[], nextCursor }` | `['customers','list','infinite',{search,city,tier,sort}]`, `staleTime: 5 min` |
| Infinite mode: scroll near the end | `GET /customers?...&limit=100&cursor=<opaque>` | `customers:read` | cursor from the last page | `{ items[], nextCursor }` (null at the end) | same key, next page param |
| Hover or focus a name for 80 ms | `GET /customers/:id` | `customers:read` | nothing | one `Customer` | `['customers','detail',id]`, default 30 s |
| Open Customer 360 | `GET /customers/:id` (shared by 4 panels, one request) | `customers:read` | nothing | `Customer` (consent, tags, identifiers) | `['customers','detail',id]` |
| Open Customer 360 | `GET /customers/:id/activity` | `customers:read` | nothing | `{ eventCount, purchaseCount, purchaseTotal, weekly[], weekEndingAt, byChannel }` | `['customers','detail',id,'activity']` |
| Open Customer 360, "Show more" | `GET /customers/:id/events?limit=10[&cursor=...]` | `customers:read` | cursor | `{ items[], nextCursor }` | `['customers','detail',id,'events']` |
| Flip a consent switch | `PATCH /customers/:id` | `customers:write` | `{ consent: { sms: true } }` (one key) | the updated `Customer` | writes `['customers','detail',id]` first (optimistic), then invalidates it |
| Add or remove a tag | `PATCH /customers/:id` | `customers:write` | `{ tags: [...] }` (the full new list) | the updated `Customer` | `setQueryData` on the detail key; invalidates `['customers','list']` |
| Bulk "Add tags" dialog | `POST /customers/bulk-tag` | `customers:write` | `{ ids[], tags[] }` | `{ updated, notFound[] }` | invalidates `['customers','list']` and `['customers','detail']` |

The query keys come from one factory, `customerKeys`, in [api.ts](../../apps/portal/src/features/customers/api.ts).
The app-wide defaults are in [query-client.ts](../../apps/portal/src/app/query-client.ts):
`staleTime` 30 s, no refetch on window focus, retry up to 2 times only for network errors and 5xx
(never for 4xx, aborted or validation errors), and mutations never retry.

Things worth knowing:

- **One URL, two paging styles.** If the request has `cursor` or `limit`, the handler treats it as a
  cursor request, otherwise as an offset request. Both go through `queryCustomerPage` / `queryCustomerCursor`
  in [query.ts](../../packages/mock-server/src/customers/query.ts). The cursor is opaque (base64 of position and sort),
  and it is rejected with `400 bad_cursor` if it was made for another sort.
- **Cancelling.** Every `queryFn` passes TanStack's `signal` to the HttpClient. When the key changes
  (you typed again), the old query has no observers and its request is aborted. When I typed `aisha`
  and switched mode quickly, the paged search request never logged a response, which fits an abort.
- **Validation.** The client parses every response with a zod schema (`CustomerSchema`, `CustomerListPageSchema`, ...).
  The server parses every query and body with the same schemas from `@atlas/domain`. I confirmed:
  `?sort=bogus` gives `400 bad_request`, `?cursor=abc` gives `400 bad_cursor`, an unknown id gives `404 not_found`.
- **Failure injection.** Add `?fail=500` (any 3-digit status) or `?fail=network` to a URL, or use the
  Developer panel (latency min/max, error rate). I confirmed `?fail=500` returns `500 {"code":"injected"}`.
  The error rate is a fraction from 0 to 1 (a value above 1 gets `400`).
- **403 on writes.** Without `customers:write`, `PATCH /customers/:id` and `POST /customers/bulk-tag`
  both return `403 {"code":"forbidden","message":"Your role needs the \"customers:write\" permission."}`.
  I confirmed this for the analyst by calling the endpoints directly with the analyst token.
- **Order of handlers matters.** `/customers/facets` and `/customers/bulk-tag` are registered before `/customers/:id`,
  or `:id` would swallow them (see the PITFALL comment in [handlers.ts](../../packages/mock-server/src/customers/handlers.ts)).

## Component tree

```
List route: CustomerListRoute.tsx                 (reads URL state through useCustomerListState)
├─ Badge "Personal data masked"                   (if no pii:read)
├─ CustomerFilters.tsx                            (useQuery facets, debounced search)
└─ PagedCustomerList.tsx   or   InfiniteCustomerList.tsx
   ├─ TableSkeleton / ErrorState / EmptyState
   ├─ CustomerGrid.tsx                            (TanStack Table via @atlas/ui DataTable)
   │  ├─ DataTableToolbar (selection, "Add tags", column toggle, page size select)
   │  ├─ DataTableGrid  (virtual in infinite mode: height 560, row 44)
   │  │  └─ name cell: <Link to=/customers/:id state={{listSearch}}>   TierBadge, tag Badges
   │  └─ BulkTagDialog.tsx                        (only if customers:write)
   └─ Pagination (paged mode only)

Customer 360 route: Customer360Route.tsx
├─ Breadcrumbs
└─ six PanelBoundary.tsx  (Card > QueryErrorResetBoundary > PanelErrorBoundary > Suspense)
   ├─ ProfileHeader        useCustomer, link to identityPath(id) if identity:read
   ├─ IdentifiersPanel     useCustomer, "Masked" note if no pii:read
   ├─ ConsentPanel         useCustomer + useConsentMutation
   ├─ TagsPanel            useCustomer + useSaveTags
   ├─ ActivityCharts       useSuspenseQuery(activity), WeeklyBars + ChannelDonut (hand-made SVG)
   └─ EventTimeline        useSuspenseInfiniteQuery(events), "Show more"
```

The feature plugs into the app through its manifest, [index.ts](../../apps/portal/src/features/customers/index.ts):
`requiredPermission: 'customers:read'`, nav order 10, two lazy routes (`CustomerListRoute`, `Customer360Route`),
and a helper `customerPath(id)` that other features use for links.

## Where the state lives

| State | Lives in | Why there |
| --- | --- | --- |
| Search text, city, tier, sort, page, page size, view (`q, city, tier, sort, page, size, view`) | URL search params (`useCustomerListState`) | Shareable links, reload and back button work; each field is parsed with zod and falls back to a default |
| Text typed in the search box (before debounce) | local `useState` (`draft`) in `CustomerFilters` | It changes on every key; the URL changes only 300 ms after the last key |
| Server data: lists, customer, events, activity, facets | TanStack Query cache | It is server state: needs caching, refetching, dedupe |
| Row selection | TanStack Table state inside `useDataTable` | Only the grid needs it; reset when filters change |
| Bulk dialog open, tag text, "touched" flag | local `useState` | Short-lived UI state |
| Tag draft and "invalid" flag in Customer 360 | local `useState` in `TagsPanel` | Same |
| Toasts for failed saves | Redux (`addToast` in `notifications-slice`) | App-wide UI feedback, used by every feature |
| Role / permissions | Redux session, read with `useHasPermission` | Needed by many components |
| Hover timer for prefetch | `useRef` in `usePrefetchCustomer` | Not for rendering; avoids re-renders |
| Latest `onNearEnd` and `table` | `useRef` in `CustomerGrid` | Lets one scroll listener always call the newest function |
| Where the user came from (`listSearch`) | router `location.state` | Back link restores the exact list |

## How it works, step by step

**A. Search, filter and page (pages mode)**

1. You type in the search input. `onChange` sets `draft` and calls `writeSearch.run(text)` from
   `useDebouncedCallback` ([shared/hooks/useDebouncedCallback.ts](../../apps/portal/src/shared/hooks/useDebouncedCallback.ts)).
   Pressing Enter calls `flush()` and writes at once.
2. After 300 ms the callback runs `update({ search }, { replace: true })`. `replace` means no history entry per word.
3. `update` (in [useCustomerListState.ts](../../apps/portal/src/features/customers/hooks/useCustomerListState.ts))
   parses the current URL, applies the patch (`applyListPatch` resets `page` to 1 unless only the page changed),
   serializes (only non-default values), and calls `setSearchParams`.
4. The URL changes, so `useMemo(parseCustomerListSearch)` returns a new `state`. `PagedCustomerList` builds a new
   query key and `useQuery` starts `GET /customers?...`. The old key loses its observer: its request is aborted.
5. While the new data loads, `placeholderData: keepPreviousData` shows the old rows, dimmed (`aria-busy`, "Updating...").
6. The mock handler `*/api/customers` ([handlers.ts](../../packages/mock-server/src/customers/handlers.ts))
   validates the query with `CustomerPageQuerySchema`, runs `queryCustomerPage`, and sends every customer through
   `maskCustomer`. It answers `{ items, page, pageSize, total }`.
7. When the page shows and a next page exists, a `useEffect` calls `queryClient.query(customerPageQuery(... page+1))` to
   prefetch it, so "Next" is usually instant.

**B. Infinite scroll**

1. `?view=infinite` mounts `InfiniteCustomerList`. `useInfiniteQuery(customerInfiniteQuery(http, filters))` asks for `limit=100`, no cursor.
2. `rows` is `pages.flatMap(page => page.items)`. `CustomerGrid virtual` renders only the visible rows (height 560 px, row 44 px).
3. A scroll listener on the grid wrapper (capture phase, passive) checks the distance to the bottom. Under 440 px it calls `onNearEnd` = `loadMore`.
4. `loadMore` calls `fetchNextPage()` only if `hasNextPage` and not `isFetchingNextPage` and not `isFetchNextPageError`. These guards stop duplicate and runaway requests.
5. `getNextPageParam` returns `lastPage.nextCursor`. The server decodes the cursor, scans on from that position, returns 100 items and a new cursor. `null` means the end ("All N customers loaded").
6. Keyboard users have the "Load more" button, and a polite live region announces the loaded count.

**C. Consent switch (optimistic) and tags (pessimistic)**

Consent, in [useConsentMutation.ts](../../apps/portal/src/features/customers/hooks/useConsentMutation.ts):

1. You click a switch. `ConsentPanel` calls `mutation.mutate({ channel, value })`.
2. `onMutate`: `cancelQueries({ queryKey, exact: true })`, save a snapshot with `getQueryData`, write the new value with `setQueryData`, return `{ previous }`. The switch moves at once. (`exact: true` is needed because the events and activity keys sit under the same prefix.)
3. `mutationFn` sends `PATCH /customers/:id` with only the changed channel. The server merges consent key by key.
4. On error, `onError` puts `previous` back with `setQueryData` and dispatches a toast: `Could not save "<channel>". The switch was put back.`
5. `onSettled` always invalidates the detail key (`exact: true`), so the cache ends equal to the server.
6. I tested this as admin with the error rate at 1 and latency 1500 ms: the switch went from true to false at once, the PATCH returned 500, then the switch returned to true. The refetch also returned 500 (see Things to test).

Tags, in [useTagMutations.ts](../../apps/portal/src/features/customers/hooks/useTagMutations.ts) (`useSaveTags`):

1. In `TagsPanel`, the typed text goes through `normalizeTag` (lower case, spaces become `-`, 1-24 chars). An invalid tag shows an inline error and sends nothing.
2. `save.mutate(mergeTags(customer.tags, [tag]))` sends `PATCH` with the full tag list. The button shows a spinner and the input and remove buttons are disabled (`save.isPending`).
3. Nothing changes on screen until the server answers. `onSuccess` writes the returned customer with `setQueryData` (no extra GET) and invalidates `['customers','list']` so list rows show the new tags.
4. On error there is nothing to roll back; a toast says `Could not save the tags`.

Why two styles: consent is a cheap, predictable toggle, so optimistic feels best. Tags feed segments, so the app shows only saved values.

**D. Customer 360 panels**

1. Clicking a name navigates with `state={{ listSearch }}`. The route mounts six `PanelBoundary` cards.
2. Four panels call `useCustomer(id)` ([useCustomer.ts](../../apps/portal/src/features/customers/hooks/useCustomer.ts)), a `useSuspenseQuery` on the detail key. Same key, so TanStack makes **one** request and shares the result.
3. While a panel waits, its own `Suspense` shows skeleton bars (and a hidden "loading" status text for screen readers).
4. If a panel's query throws, its own `PanelErrorBoundary` shows an `ErrorState` with "Try again". The retry calls `QueryErrorResetBoundary.reset()` and clears the boundary, so the query runs again. The other panels keep working.
5. `<div key={customerId}>` resets all panel state when you move to another customer.

## Patterns and best practices here

- **Query key factory** → `customerKeys` in [api.ts](../../apps/portal/src/features/customers/api.ts) → keys go from general to specific, so one prefix invalidates lists or one customer; no typos.
- **Repository pattern with `queryOptions` / `infiniteQueryOptions`** → `api.ts` → components never see URLs or schemas; the same options object works for `useQuery`, `useSuspenseQuery` and prefetch.
- **URL as state, parsed with zod per field** → `useCustomerListState.ts` → a bad `?page=banana` falls back to page 1 without losing `?tier=gold`.
- **Debounce the write, not a copy of the state** → `CustomerFilters.tsx`, `useDebouncedCallback.ts` → no sync effect, so the back button cannot fight the debounce; refs keep the callback fresh; cleanup on unmount.
- **Sync local input with the URL during render** → `CustomerFilters.tsx` (`urlSearch` compare) → when Back changes `q`, the box shows it, with no effect.
- **Cancellation with `signal`** → every `queryFn` in `api.ts` → stale requests are aborted, an old answer can never overwrite a new one.
- **`keepPreviousData` kept out of shared options** → `PagedCustomerList.tsx` → prefetch uses the same options but has no screen to keep data on.
- **Prefetch on intent** → `usePrefetchCustomer.ts` (80 ms delay, timer in a ref, cleared on mouse leave and unmount), and next-page prefetch in `PagedCustomerList` → faster navigation without wasted requests.
- **Cursor vs offset paging** → `handlers.ts`, `query.ts`, `cursor.ts` → offset gives totals and page jumps; cursor is stable and cheap for feeds.
- **Virtualization** → `CustomerGrid` with `virtual={{ height: 560, rowHeight: 44 }}` → about 30 DOM rows for any number of loaded rows, with accessible row counts.
- **Server-side sorting (`manualSorting`)** → `CustomerGrid.tsx` (`toSortingState` / `fromSortingState`) → the browser holds one page of 100,000 rows, so a local sort would be wrong. Sort strings are a template literal type (`CustomerSort = field | -field`).
- **Type guards instead of casts** → `isCustomerSort`, `isPageSize`, `parseSort` → narrow `string` safely, no `as`, no `any`.
- **Optimistic update with rollback** → `useConsentMutation.ts` → cancel, snapshot, write, roll back on error, refetch on settle.
- **Pessimistic update with `setQueryData` from the response** → `useSaveTags` → no rollback code, no extra request.
- **Suspense + error boundary per panel** → `PanelBoundary.tsx` (class component for the boundary, `QueryErrorResetBoundary` for retry) → slow or failing parts do not block the rest.
- **Shared query through a hook** → `useCustomer` → several panels, one request, no prop drilling.
- **Guarded `fetchNextPage`** → `InfiniteCustomerList.tsx` → no duplicate or looping requests.
- **Refs for latest values** → `CustomerGrid.tsx` (`nearEndRef`, `tableRef`) → avoids an endless effect loop, since the table object is new on every render.
- **Exhaustive switch with `assertNever`** → `lib/describe-error.ts` → adding a new error kind breaks the build until handled.
- **Middleware / decorator** → `apiRoute` in the mock server → latency, failures and permission checks in one place.
- **Server-side data minimisation** → `maskCustomer` in [pii.ts](../../packages/mock-server/src/middleware/pii.ts) → real values never reach a browser that may not see them.
- **Feature manifest (open/closed)** → `index.ts` with `defineFeature` → the shell mounts features without knowing them.
- **Accessibility details** → SVG charts have `role="img"` and a text label, tables are named, emails and ids use `dir="ltr"` inside RTL, live regions announce counts, timeline focus moves to the first new item after "Show more".

## Roles: what changes

I signed in as each role in the browser and checked the same customer (`cus_000001`).

| Role | What they see or can do here |
| --- | --- |
| Admin | Has every permission. Real email (`omar.khoury0@post.example`) and phone (`+971 52 871 1005`) in the list, in the profile and in the API response. Row checkboxes and the "Add tags" bulk button work. Consent switches enabled, tag input visible. "Identity graph" button visible. No "masked" badge. |
| Marketer | `customers:read` and `customers:write`, but **no** `pii:read`. List and API show `o***@post.example` and `•••• 05`; badge "Personal data masked"; identifiers panel shows a "Masked" note. Can bulk-tag, flip consent (PATCH returned 200 and the data stayed masked), add tags. Has `identity:read`, so the Identity graph button shows. |
| Analyst | `customers:read` and `pii:read`, **no** `customers:write`. Real emails and phones. Row checkboxes are disabled and there is no bulk button (no `enableRowSelection`). Consent switches are disabled with the note "Your role can view consent but not change it." The tag input and remove buttons are hidden. Identity graph button visible. A direct `PATCH` or `POST bulk-tag` returns 403 (confirmed). |
| Viewer | `customers:read` only. Masked emails and phones, badge visible. Everything read-only like the analyst: disabled checkboxes and switches, no tag form. No "Identity graph" button (no `identity:read`). |

Two layers exist on purpose. The UI hides or disables controls for a good experience
(`useHasPermission`). The server is the real guard: `apiRoute` returns 403, and `maskCustomer`
masks data before it leaves the mock server. Masking works by `maskEmail` (`s***@x.test`) and
`maskPhone` (`•••• 67`), also applied to email and phone entries in `identifiers`.

## Things to test like a pro

- **Slow network.** Open the Developer panel, set min and max latency to 1500 ms. In pages mode, change page: old rows stay, dimmed, with "Updating..." (no skeleton flash). Open Customer 360: each panel shows its own skeleton and fills in on its own.
- **Server errors.** Set the error rate to a high value (it is a fraction, 0 to 1; I used 1). In the list you get an `ErrorState` with "Try again" (first load) or a warning line above the old rows (refetch). Note the sign-in session request also fails at error rate 1, which sends you back to the sign-in page, so test with a smaller rate or use `?fail=500` on one request.
- **Rollback.** With error rate 1 and latency 1500 ms, flip a consent switch on Customer 360 as admin. It flips, then returns after the 500. The failed PATCH is followed by a refetch that also fails (retry applies to the refetch, not the mutation). Then add a tag: the page shows no new tag, as expected for the pessimistic style.
- **Cancel.** Type quickly, change the filter while a slow request runs: only the last request's data shows.
- **Empty state.** Search for `zzzz`: "no customers" empty state. Go to `?page=9999`: the "out of range" state with a "First page" button.
- **Bad URL.** Try `?page=banana&size=7&sort=xyz&view=foo`: the page opens with defaults, no crash.
- **Deep link and reload.** Reload on `/customers?tier=gold&page=2` and on `/customers/cus_000042`: both restore. Back from Customer 360 returns to the same filters (breadcrumb uses `location.state`; a direct load has no state, so the breadcrumb goes to plain `/customers`).
- **Unknown customer.** Open `/customers/cus_999999`: the panels show a not-found message (the unit test "shows a not-found message for an unknown id" covers it; the server returns 404).
- **Bulk tag.** As marketer or admin, select a few rows, press "Add tags", type `vip, new customer`: the preview shows normalised tags (`vip`, `new-customer`). Filtering the list clears the selection.
- **Keyboard only.** Tab to the search box, the selects, a sort header, a name link (focus also prefetches), and the "Load more" button in infinite mode. Press Enter in the search box to search without waiting.
- **Arabic and RTL.** Switch the language with the button on the sign-in page or in the header. Layout flips; emails and ids stay left-to-right (`dir="ltr"`). Numbers and dates use the active locale (`lib/format.ts`).
- **Dark mode.** The charts use theme colour classes (`fill-primary`, `stroke-success`), so they follow the theme.
- **Role switching.** Sign in as viewer and open a customer: switches are disabled and the Identity graph button is gone.

## Say it in the interview

1. **Offset or cursor paging?** "Offset gives page numbers and a total, but the server must count and rows can repeat if data changes. Cursor is stable and cheap, but you cannot jump to page N. My customer list shows both on one endpoint: `page` and `pageSize` for offset, `cursor` and `limit` for the infinite list."
2. **Where does the filter state live, and why?** "In the URL. It makes links shareable, and reload and Back work. I parse each param with zod and write only non-default values. Typing is debounced 300 ms and uses `replace`, so history has no entry per keystroke."
3. **How do you stop old search results from overwriting new ones?** "Two layers: debounce creates fewer keys, and every `queryFn` passes TanStack's `signal` to fetch, so a changed key aborts the old request."
4. **Explain your optimistic update.** "In `onMutate` I cancel the detail query with `exact: true`, take a snapshot, and write the new consent into the cache. On error I restore the snapshot and show a toast. On settle I invalidate, so the cache matches the server. For tags I did the opposite on purpose: wait for the server, because tags drive segments."
5. **Why a Suspense and error boundary per panel?** "The profile has three requests with different speeds. With one boundary, the slowest request blocks everything and one failure blanks the page. Per panel, each shows when ready and fails alone with its own retry. Retry needs `QueryErrorResetBoundary`, or the cached error is thrown again."
6. **How do you protect personal data?** "The server masks email and phone unless the role has `pii:read`, so the real value never reaches the browser. The UI only shows a badge. Writes are checked on the server too: `PATCH` without `customers:write` returns 403, while the UI disables the controls for comfort."
7. **How does virtualization work?** "Only the visible rows plus a few extra are in the DOM, with spacer space for the scrollbar. With 200 loaded rows I count about 30 `<tr>`. I add a 'Load more' button and a live region so keyboard and screen reader users are not left out."

## Open these files first

1. [features/customers/README.md](../../apps/portal/src/features/customers/README.md): the feature's own diagram, decision table and 12 interview answers.
2. [features/customers/api.ts](../../apps/portal/src/features/customers/api.ts): query keys, all query options, stale times, the two write functions.
3. [hooks/useCustomerListState.ts](../../apps/portal/src/features/customers/hooks/useCustomerListState.ts) and [components/CustomerFilters.tsx](../../apps/portal/src/features/customers/components/CustomerFilters.tsx): URL state and debounced search.
4. [hooks/useConsentMutation.ts](../../apps/portal/src/features/customers/hooks/useConsentMutation.ts), [hooks/useTagMutations.ts](../../apps/portal/src/features/customers/hooks/useTagMutations.ts) and [components/customer360/PanelBoundary.tsx](../../apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx): the three patterns interviewers ask about.
5. [mock-server customers/handlers.ts](../../packages/mock-server/src/customers/handlers.ts), [middleware/pii.ts](../../packages/mock-server/src/middleware/pii.ts) and [middleware/api-route.ts](../../packages/mock-server/src/middleware/api-route.ts): validation, masking, 403.
