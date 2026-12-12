# Customers and Customer 360

## 1. What it does

Search, filter and sort 100,000 invented customers. The list has **two modes behind a toggle** so
you can compare them: server pagination (numbered pages, page in the URL) and infinite scroll
(cursor pages in a virtualized table). Click a customer to open **Customer 360**: profile,
identifiers (masked without `pii:read`), consent switches (optimistic with rollback), tags, small
SVG charts and a paged event timeline.

## 2. Data flow

```mermaid
flowchart LR
  URL["URL search params<br/>?q&city&tier&sort&page&size&view"] -->|parse with zod| State[useCustomerListState]
  Input[Search input] -->|debounce 300 ms| URL
  State --> Paged["useQuery<br/>keepPreviousData"]
  State --> Infinite["useInfiniteQuery<br/>getNextPageParam"]
  Paged -->|"GET /customers?page"| MSW[(Mock server)]
  Infinite -->|"GET /customers?cursor"| MSW
  Paged --> Grid["CustomerGrid<br/>TanStack Table"]
  Infinite --> Grid
  Grid -->|hover / focus| Prefetch["queryClient.query(detail)"]
  Grid -->|click| C360[Customer 360]
  C360 --> Panels["Panels: Suspense + error boundary each"]
  Panels -->|useSuspenseQuery| Cache[(Query cache)]
  Consent[Consent switch] -->|"onMutate: write cache"| Cache
  Consent -->|"PATCH /customers/:id"| MSW
  MSW -->|"error: rollback snapshot"| Cache
```

## 3. Key decisions

| Decision                                                                     | Why                                                                                                                           | Alternative we did not choose                                             |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| List state in the URL (`useSearchParams`), parsed per field with zod         | Shareable links, refresh and back button work; a bad value falls back instead of breaking the page                            | `useState` / Zustand: faster to write, but not shareable                  |
| Two list modes on one API URL                                                | Same filters and columns; only the paging style differs, so the comparison is fair                                            | Two endpoints: more explicit, more code                                   |
| Offset mode: `placeholderData: keepPreviousData` + prefetch next page        | Page changes dim the old page instead of flashing a skeleton; "Next" is usually instant                                       | Skeleton on every change                                                  |
| Infinite mode: cursor API + `useInfiniteQuery` + virtualized `DataTableGrid` | Cursor paging never repeats rows and does not count; virtualization keeps ~30 rows in the DOM                                 | Offset + "load more" (can repeat rows); rendering all rows (DOM explodes) |
| Debounce the **write** (event), not a copy of the state                      | No effect needed to sync back, so the back button cannot fight the debounce                                                   | `useDebouncedValue` + effect                                              |
| Request cancel through the query `signal`                                    | A new key leaves the old query without observers and TanStack aborts it                                                       | Manual `AbortController` per request                                      |
| Server sorting (`manualSorting`)                                             | The browser has one page of 100,000 rows; sorting it locally would lie                                                        | Client sort of the visible page                                           |
| Consent: **optimistic** with rollback; Tags: **pessimistic**                 | Toggles should feel instant; tags drive segments, so we show only saved values. Both styles side by side for study            | One style everywhere                                                      |
| One bulk-tag request (`POST /customers/bulk-tag`)                            | One round trip, all or nothing                                                                                                | N `PATCH` requests from the browser                                       |
| A Suspense + error boundary **per panel**                                    | One slow or failing request does not blank the whole profile                                                                  | One page-level boundary                                                   |
| Hand-written SVG charts                                                      | Two tiny static charts; no 1 MB chart library on this route                                                                   | ECharts (used for live data in the dashboard)                             |
| PII masked by the server                                                     | The real value never reaches a browser that may not see it                                                                    | Hiding with CSS (still sent over the wire)                                |
| Lazy, chunked search index in the mock                                       | Name search and value sorts need every customer generated once (about 2 s in our Node tests); chunks keep the page responsive | Generate on every request (seconds per search)                            |

## 4. File map

| File                                                          | Read it for                                                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `index.ts`                                                    | The manifest: nested lazy routes `/customers` and `/customers/:customerId`                     |
| `api.ts`                                                      | Query key factory, `queryOptions` / `infiniteQueryOptions`, write functions                    |
| `hooks/useCustomerListState.ts`                               | URL state: parse, serialise, "reset page on filter change", push vs replace                    |
| `hooks/useDebouncedCallback.ts`                               | Debounce with refs; stable callbacks; cleanup                                                  |
| `hooks/usePrefetchCustomer.ts`                                | Prefetch on hover and focus with an intent delay                                               |
| `hooks/useConsentMutation.ts`                                 | **Optimistic update and rollback** (cancel, snapshot, write, rollback, refetch)                |
| `hooks/useTagMutations.ts`                                    | Pessimistic mutation; updating the cache from the response; bulk invalidation                  |
| `hooks/useCustomer.ts`                                        | `useSuspenseQuery` shared by several panels (one request)                                      |
| `components/CustomerFilters.tsx`                              | Debounced search; syncing local input with URL state during render                             |
| `components/CustomerGrid.tsx`                                 | TanStack Table columns, server sorting via URL, selection, column chooser, scroll capture      |
| `components/PagedCustomerList.tsx`                            | Offset mode: loading, error, stale-while-refetching, empty and out-of-range states             |
| `components/InfiniteCustomerList.tsx`                         | Infinite mode: `fetchNextPage` guards, "Load more" for keyboards, live progress                |
| `components/BulkTagDialog.tsx`                                | Dialog form; show the normalised value before saving                                           |
| `components/customer360/PanelBoundary.tsx`                    | Suspense + error boundary + `QueryErrorResetBoundary` per panel                                |
| `components/customer360/ConsentPanel.tsx`                     | Accessible switches bound to the optimistic mutation                                           |
| `components/customer360/ActivityCharts.tsx`                   | SVG bar chart and donut; accessible chart labels                                               |
| `components/customer360/EventTimeline.tsx`                    | `useSuspenseInfiniteQuery`; moving focus to new items                                          |
| `routes/CustomerListRoute.tsx`, `routes/Customer360Route.tsx` | Route modules: composition only                                                                |
| `packages/domain/src/customers/`                              | The shared contract (zod), sort strings as template literal types, tag rules, activity summary |
| `packages/mock-server/src/customers/`                         | Handlers, offset vs cursor query engine, opaque cursors, lazy index                            |

## 5. Interview questions

**1. Offset or cursor pagination: when do you pick which?**
Offset paging ("page 3 of size 50") lets users jump to any page and see a total, which suits
admin tables and shared links. But the server must count every match, and if rows are added
between requests, rows can repeat or be skipped. Cursor paging ("50 items after X") is stable under
inserts and the server can stop as soon as the page is full, so it suits feeds and infinite scroll.
It cannot jump to page N and usually has no total. This feature shows both on the same data.
_Pocket:_ "Offset for jumping and totals, cursors for stable endless feeds."

**2. What does `placeholderData: keepPreviousData` do, and why not just show a spinner?**
When the query key changes (next page, new filter), TanStack has no data for the new key yet.
`keepPreviousData` shows the last key's data meanwhile and sets `isPlaceholderData` to true.
We dim the table and mark it `aria-busy`, so the user keeps their place instead of seeing the
layout collapse into a skeleton and jump back. It only works within one observer, which is why we
do not remount the list on filter changes. We also keep it out of the shared query options, because
prefetching uses the same options and has no screen to keep data on.
_Pocket:_ "Keep the old page dimmed while the new one loads; no layout flash."

**3. How do you cancel stale search requests?**
Two layers. First, the input debounces the write to the URL, so fewer keys are created. Second,
every `queryFn` passes TanStack's `signal` to `fetch`. When the key changes, the old query loses its
only observer, and because its signal was used, TanStack aborts the request. So a slow response
for "ai" can never arrive after, and overwrite, the result for "aisha". The `HttpClient` maps the
abort to an `aborted` error kind, which we never show to the user.
_Pocket:_ "Debounce reduces requests; the query signal aborts the ones that are no longer needed."

**4. Why put filters in the URL instead of component state?**
Because the URL is shareable, survives refresh, and the back button undoes a filter. We parse it
with zod per field, so `?page=banana` falls back to page 1 without throwing away `?tier=gold`. We
write only non-default values, so the plain list stays `/customers`. Typing uses
`replace` so history does not get an entry per keystroke; paging and filters use `push`. Any change
other than the page resets the page to 1.
_Pocket:_ "The URL is the state; parse it with a schema, write only what differs from the default."

**5. Walk me through an optimistic update with rollback.**
In `onMutate` we first `cancelQueries` for the customer (exactly that key), so an in-flight read
cannot land on top of our change. We snapshot the cached customer, write the new consent value into
the cache, and return the snapshot. If the request fails, `onError` receives the snapshot and puts
it back, then a toast explains it. `onSettled` invalidates the key so the cache ends with the
server's truth either way. The test controls server timing with a deferred promise to check all
three moments.
_Pocket:_ "Cancel, snapshot, write; roll back on error; refetch on settle."

**6. When would you NOT use an optimistic update?**
When the result is hard to predict or other systems depend on it. Tags here drive segments, so the
tags panel waits for the server and writes the returned customer into the cache with
`setQueryData`. It feels a little slower but never shows a value the server rejected, and it needs
no rollback code. Optimistic updates suit simple, likely-to-succeed toggles like consent switches.
_Pocket:_ "Optimistic for cheap, predictable toggles; pessimistic for data others depend on."

**7. How does virtualization work, and what breaks for accessibility?**
The virtualizer measures the scroll box and renders only the rows in view plus a few extra
(overscan); spacer rows above and below keep the scrollbar the right size. So 10,000 loaded rows
cost about 30 DOM rows. The risk is that screen readers lose the real size and keyboard users
cannot scroll a plain div. The design-system grid sets `aria-rowcount`/`aria-rowindex`, makes the
scroll box a focusable region, and we add a "Load more" button and a polite live region with the
loaded count.
_Pocket:_ "Render only what is visible, but tell assistive tech the real size and keep a keyboard path."

**8. How does infinite loading avoid duplicate or runaway requests?**
`fetchNextPage` is called only when the user scrolls near the end AND there is a next page AND no
fetch is running AND the last page did not fail. Scroll events fire many times per second, so
without the guards we would start the same page repeatedly, or retry a broken page in a loop. An
explicit "Retry" click is allowed. We also give the infinite query a longer stale time, because a
refetch of an infinite query refetches every loaded page in order.
_Pocket:_ "Guard fetchNextPage with hasNextPage, isFetchingNextPage and the error flag."

**9. Why one Suspense and error boundary per panel?**
Customer 360 loads three things: the customer, the activity summary and the events. With one
boundary, the slowest request decides when anything shows, and one failure blanks the page. Per
panel, each part appears when ready and fails alone with its own retry. The retry must reset both
the error boundary and the query's error state (`QueryErrorResetBoundary`); otherwise the boundary
re-renders and the cached error is thrown again at once.
_Pocket:_ "Boundaries per panel: slow parts wait alone, broken parts fail alone."

**10. Several panels need the same customer. Do you lift the fetch and pass props?**
No. Each panel calls `useCustomer(id)`, which uses the same query options and key. TanStack Query
de-duplicates the calls into one request and one cache entry, and all panels re-render when it
changes, for example after the optimistic consent write. This avoids prop drilling and keeps each
panel independent, which also makes per-panel Suspense possible.
_Pocket:_ "Same key, same request: the cache is shared, so we do not drill props."

**11. How do you design query keys?**
From general to specific with one factory: `['customers']`, then `['customers','list',...]`, then
`['customers','detail',id]` and its children `events` and `activity`. Invalidating
`customerKeys.lists()` refreshes both list modes after a bulk tag; invalidating one detail refreshes
that profile. The pitfall: `cancelQueries` on a detail key also matches its events and activity by
prefix, so the optimistic update uses `exact: true`. Unit tests pin the hierarchy with
`partialMatchKey`.
_Pocket:_ "Hierarchical keys from one factory, so a prefix invalidates exactly what I mean."

**12. How is personal data protected here?**
The server masks emails and phone numbers unless the session has `pii:read`, so the real values
never reach that browser. The UI only explains it with a badge. Permissions are also enforced on
writes: the mock returns 403 for `PATCH` without `customers:write`, while the UI disables the
controls for a better experience. UI checks are for experience; the server is the real guard.
_Pocket:_ "Mask on the server; the UI explains, it does not enforce."

## 6. Try it

1. **Add a sort.** Add `createdAt` to `CUSTOMER_SORT_FIELDS` in `packages/domain/src/customers/list-query.ts`.
   Watch the type errors guide you: the mock index needs an order for it, and the grid needs a
   column with id `createdAt`.
2. **Break the rollback.** In `hooks/useConsentMutation.ts`, remove the `setQueryData` in `onError`
   and run `pnpm vitest run --project portal src/features/customers`. The rollback test fails; read why.
3. **Feel the difference.** Open the developer panel, set latency to 1500 ms, then page through
   the list with and without `placeholderData: keepPreviousData` in `PagedCustomerList.tsx`.
