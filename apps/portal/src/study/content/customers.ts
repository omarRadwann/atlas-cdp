/**
 * WHAT   Study cards for the Customers list and the Customer 360 profile.
 * WHY    They teach URL state, paging, virtualization, optimistic updates and per-panel Suspense.
 * TOPIC  Content as typed data; TanStack Query patterns and role-based masking.
 * HOW    Two `StudyPage` entries: '/customers' and '/customers/:customerId'.
 * SEE    docs/walkthrough/02-customers.md
 */
import type { StudyPage } from './types.ts';

export const pages: readonly StudyPage[] = [
  {
    id: 'customers-list',
    chapter: 2,
    title: 'Customers list',
    routes: ['/customers'],
    summary:
      'The front door to the customer records. You can search, filter and sort 100,000 invented customers, in two paging styles: numbered pages and infinite scroll. Filters live in the URL, and some roles see masked emails and phones.',
    screen: [
      {
        name: 'Page header with "Personal data masked" badge',
        component: 'CustomerListRoute',
        file: 'apps/portal/src/features/customers/routes/CustomerListRoute.tsx',
        note: 'Only composes the page. The badge shows for roles without pii:read.',
      },
      {
        name: 'Filter bar: search, city, tier, view toggle',
        component: 'CustomerFilters',
        file: 'apps/portal/src/features/customers/components/CustomerFilters.tsx',
        note: 'Search is debounced 300 ms and written to the URL.',
      },
      {
        name: 'Paged list with page size and pagination',
        component: 'PagedCustomerList',
        file: 'apps/portal/src/features/customers/components/PagedCustomerList.tsx',
        note: 'Keeps old rows dimmed while the next page loads, and prefetches the next page.',
      },
      {
        name: 'Infinite list ("Loaded so far", Load more)',
        component: 'InfiniteCustomerList',
        file: 'apps/portal/src/features/customers/components/InfiniteCustomerList.tsx',
        note: 'Loads 100 rows at a time as you scroll near the end.',
      },
      {
        name: 'The table: toolbar, sort headers, rows',
        component: 'CustomerGrid',
        file: 'apps/portal/src/features/customers/components/CustomerGrid.tsx',
        note: 'Shared by both modes. Sorting is done by the server. Rows are virtual in infinite mode.',
      },
      {
        name: 'Bulk "Add tags" dialog',
        component: 'BulkTagDialog',
        file: 'apps/portal/src/features/customers/components/BulkTagDialog.tsx',
        note: 'Only for roles with customers:write.',
      },
    ],
    tryIt: [
      {
        id: 'first-rows',
        action: 'Sign in as Admin and open Customers. Look at the URL.',
        notice: 'It is plain /customers. Default state is never written to the URL. Real emails show.',
      },
      {
        id: 'search',
        action: 'Type "aisha" in Search.',
        notice:
          'A spinner shows and the URL gets ?q=aisha only about 300 ms after you stop typing. Then one GET /customers.',
      },
      {
        id: 'tier-and-page',
        action: 'Pick Tier = Gold, then click Next page, then reload.',
        notice: 'URL gets tier=gold and page=2. After reload the same page 2 returns, because the URL is the state.',
      },
      {
        id: 'back-button',
        action: 'Press the browser Back button twice.',
        notice: 'The page, then the filter, are undone one by one.',
      },
      {
        id: 'sort',
        action: 'Click the column header "Lifetime value".',
        notice: 'URL gets sort=lifetimeValue and a new GET /customers is sent. The server sorts, not the browser.',
      },
      {
        id: 'infinite',
        action: 'Click "Infinite scroll" and scroll to the bottom.',
        notice: 'view=infinite and "Loaded so far: 100". A second request with cursor=... loads 100 more.',
      },
      {
        id: 'count-rows',
        action: 'In DevTools Elements, count the <tr> elements with 200 rows loaded.',
        notice: 'About 30. That is virtualization: only visible rows are in the DOM.',
      },
      {
        id: 'hover-name',
        action: 'Hover a customer name for a moment and check the Network tab.',
        notice: 'One GET /customers/cus_... already ran. That is the hover prefetch, before you click.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/customers/facets',
        when: 'The list opens, because the filters need options.',
        permission: 'customers:read',
        sends: 'Nothing.',
        returns: '{ cities[], tags[] }.',
        cache: "['customers','facets'], staleTime Infinity.",
        explain: 'The options almost never change, so we fetch them once and never mark them stale.',
      },
      {
        method: 'GET',
        path: '/customers',
        matchQuery: ['page'],
        when: 'Pages mode: open, filter, search, sort, or change page. Also the next page (prefetch).',
        permission: 'customers:read',
        sends: 'Query string: sort, page, pageSize, plus search, city, tier when set.',
        returns: '{ items[], page, pageSize, total }.',
        cache: "['customers','list','paged',{...filters,page,pageSize}], staleTime 30 s, keepPreviousData.",
        explain:
          'Old rows stay dimmed while the new page loads. Changing the key aborts the old request, so an old answer cannot overwrite a new one.',
      },
      {
        method: 'GET',
        path: '/customers',
        matchQuery: ['limit'],
        when: 'Infinite mode: on open (limit=100) and when you scroll near the end (cursor=...).',
        permission: 'customers:read',
        sends: 'Query string: sort, limit=100, cursor (opaque) and any filters.',
        returns: '{ items[], nextCursor }. nextCursor is null at the end.',
        cache: "['customers','list','infinite',{filters,sort}], staleTime 5 min.",
        explain:
          'The same URL does two paging styles: limit or cursor means cursor paging, otherwise offset. A cursor made for another sort gets 400 bad_cursor.',
      },
      {
        method: 'GET',
        path: '/customers/:id',
        when: 'You hover or focus a customer name for 80 ms (prefetch).',
        permission: 'customers:read',
        sends: 'Nothing.',
        returns: 'One Customer.',
        cache: "['customers','detail',id], staleTime 30 s.",
        explain:
          'Prefetch on intent warms the cache, so the profile usually opens at once. The 80 ms delay avoids wasted calls when the mouse just passes.',
      },
      {
        method: 'POST',
        path: '/customers/bulk-tag',
        when: 'You submit the bulk "Add tags" dialog.',
        permission: 'customers:write',
        sends: '{ ids[], tags[] }.',
        returns: '{ updated, notFound[] }.',
        cache: "Invalidates ['customers','list'] and ['customers','detail'].",
        explain:
          'Without customers:write the server returns 403, even though the UI hides the button. The handler is registered before /customers/:id so :id cannot swallow it.',
      },
    ],
    state: [
      {
        what: 'Search, city, tier, sort, page, size, view',
        home: 'url',
        why: 'Shareable links, and reload and Back work. Each field is parsed with zod and falls back to a default.',
      },
      {
        what: 'Search text before debounce (draft)',
        home: 'local-state',
        why: 'It changes on every key. The URL changes only 300 ms after the last key.',
      },
      {
        what: 'Lists, facets, customers',
        home: 'tanstack-query',
        why: 'Server state: needs caching, refetching, deduping and abort.',
      },
      {
        what: 'Row selection',
        home: 'local-state',
        why: 'Held by TanStack Table inside the grid. It is reset when filters change.',
      },
      {
        what: 'Hover timer for prefetch',
        home: 'ref',
        why: 'It is not for rendering, so a ref avoids re-renders.',
      },
      {
        what: 'Latest onNearEnd and table in the grid',
        home: 'ref',
        why: 'One scroll listener can always call the newest function, with no effect loop.',
      },
      {
        what: 'Role and permissions',
        home: 'redux',
        why: 'Read with useHasPermission to hide controls and show the masked badge.',
      },
      {
        what: 'Where the user came from (listSearch)',
        home: 'url',
        why: 'Passed in router location.state so the profile breadcrumb restores the exact list.',
      },
    ],
    flows: [
      {
        title: 'Search, filter and page (pages mode)',
        steps: [
          'You type. onChange sets the draft and calls a debounced write.',
          'After 300 ms, update({ search }, { replace: true }) runs, so there is no history entry per word.',
          'useCustomerListState parses the URL, applies the patch (page resets to 1), and calls setSearchParams.',
          'The URL change gives a new query key, so useQuery sends GET /customers and the old request is aborted.',
          'keepPreviousData shows the old rows dimmed with "Updating..." until the new data arrives.',
          'The handler validates the query with zod, runs the query, and masks each customer with maskCustomer.',
          'Once the page shows, an effect prefetches page+1 so "Next" feels instant.',
        ],
      },
      {
        title: 'Infinite scroll',
        steps: [
          '?view=infinite mounts InfiniteCustomerList. useInfiniteQuery asks for limit=100 with no cursor.',
          'rows is pages.flatMap(page => page.items). The grid renders only the visible rows (height 560, row 44).',
          'A scroll listener checks the distance to the bottom. Under 440 px it calls loadMore.',
          'loadMore calls fetchNextPage only if there is a next page and no fetch or error is in flight.',
          'getNextPageParam returns lastPage.nextCursor. The server answers 100 more rows and a new cursor.',
          'A null cursor means the end: "All N customers loaded". Keyboard users have a Load more button.',
        ],
      },
      {
        title: 'Hover prefetch',
        steps: [
          'You hover or focus a name link.',
          'usePrefetchCustomer starts an 80 ms timer kept in a ref.',
          'If the mouse stays, queryClient prefetches the detail query for that id.',
          'Mouse leave or unmount clears the timer.',
          'On click, Customer 360 finds the data already cached.',
        ],
      },
    ],
    patterns: [
      {
        name: 'URL as state, parsed with zod per field',
        file: 'apps/portal/src/features/customers/hooks/useCustomerListState.ts',
        why: 'A bad ?page=banana falls back to page 1 without losing ?tier=gold.',
      },
      {
        name: 'Debounce the write, not a copy of the state',
        file: 'apps/portal/src/features/customers/components/CustomerFilters.tsx',
        why: 'No sync effect, so the Back button cannot fight the debounce.',
      },
      {
        name: 'Query key factory and queryOptions',
        file: 'apps/portal/src/features/customers/api.ts',
        why: 'Keys go general to specific. Components never see URLs, and one options object serves useQuery and prefetch.',
      },
      {
        name: 'Cancellation with the abort signal',
        file: 'apps/portal/src/features/customers/api.ts',
        why: 'Every queryFn passes TanStack signal to fetch, so stale requests are aborted.',
      },
      {
        name: 'Virtualization',
        file: 'apps/portal/src/features/customers/components/CustomerGrid.tsx',
        why: 'About 30 DOM rows for any number of loaded rows, with a Load more button for keyboard users.',
      },
      {
        name: 'Server-side sorting (manualSorting)',
        file: 'apps/portal/src/features/customers/components/CustomerGrid.tsx',
        why: 'The browser holds one page of 100,000 rows, so a local sort would be wrong.',
      },
      {
        name: 'Server-side data minimisation (masking)',
        file: 'packages/mock-server/src/middleware/pii.ts',
        why: 'Real emails and phones never reach a browser whose role may not see them.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'Real emails and phones. Row checkboxes and the Add tags bulk button work. No masked badge.',
      },
      {
        role: 'marketer',
        sees: 'Masked emails (o***@post.example) and phones, with a "Personal data masked" badge. Can bulk-tag.',
      },
      {
        role: 'analyst',
        sees: 'Real emails and phones, but row checkboxes are disabled and there is no bulk button (no customers:write).',
      },
      {
        role: 'viewer',
        sees: 'Masked data and the badge. Everything is read-only, like the analyst.',
      },
    ],
    tests: [
      {
        action: 'Set the Dev panel latency to 1500 ms and change page in pages mode.',
        expect: 'Old rows stay dimmed with "Updating...", with no skeleton flash.',
      },
      {
        action: 'Add ?fail=500 to one request, or use a high Dev panel error rate (not 1, it breaks the session).',
        expect: 'First load: an error state with Try again. A refetch: a warning line above the old rows.',
      },
      {
        action: 'Search for "zzzz", then open ?page=9999.',
        expect: 'An empty state for no match, and an "out of range" state with a First page button.',
      },
      {
        action: 'Open /customers?page=banana&size=7&sort=xyz&view=foo.',
        expect: 'The page opens with defaults and does not crash.',
      },
      {
        action: 'Type quickly, then change a filter while a slow request runs.',
        expect: 'Only the last request data shows, because older requests are aborted.',
      },
      {
        action: 'Use only the keyboard: Tab to search, selects, a sort header, a name link, and Load more.',
        expect: 'All are reachable. Enter in the search box searches at once. Focus on a name also prefetches.',
      },
      {
        action: 'Switch to Arabic.',
        expect: 'Layout flips, but emails and ids stay left-to-right (dir="ltr").',
      },
    ],
    sayIt: [
      {
        question: 'Offset or cursor paging?',
        answer:
          'Offset gives page numbers and a total, but rows can repeat if data changes. Cursor is stable and cheap, but you cannot jump to page N. My list uses both on one endpoint: page and pageSize, or cursor and limit.',
      },
      {
        question: 'Where does the filter state live, and why?',
        answer:
          'In the URL, so links are shareable and reload and Back work. Each param is parsed with zod, and only non-default values are written. Typing is debounced 300 ms and uses replace.',
      },
      {
        question: 'How do you stop old search results overwriting new ones?',
        answer:
          'The debounce makes fewer keys, and every queryFn passes TanStack signal to fetch. When the key changes, the old request is aborted.',
      },
      {
        question: 'How does virtualization work?',
        answer:
          'Only the visible rows plus a few extra are in the DOM, with spacer space for the scrollbar. With 200 rows loaded I count about 30 tr. I added a Load more button and a live region for keyboard and screen reader users.',
      },
      {
        question: 'Why sort on the server?',
        answer:
          'The browser holds only one page of 100,000 rows, so a local sort would sort the wrong set. The grid uses manualSorting and sends sort in the URL.',
      },
      {
        question: 'How do you protect personal data?',
        answer:
          'The server masks email and phone unless the role has pii:read, so the real value never reaches the browser. The UI only shows a badge.',
      },
      {
        question: 'Why prefetch on hover?',
        answer:
          'It makes the profile open at once. An 80 ms delay, kept in a ref and cleared on leave, avoids wasted requests when the mouse just passes over.',
      },
    ],
    files: [
      {
        path: 'apps/portal/src/features/customers/api.ts',
        why: 'Query keys, query options, stale times and the write functions.',
      },
      {
        path: 'apps/portal/src/features/customers/hooks/useCustomerListState.ts',
        why: 'URL state: parse, patch, serialize.',
      },
      {
        path: 'apps/portal/src/features/customers/components/CustomerFilters.tsx',
        why: 'Debounced search and syncing the draft with the URL.',
      },
      {
        path: 'apps/portal/src/features/customers/components/CustomerGrid.tsx',
        why: 'TanStack Table, server sorting and virtualization.',
      },
      {
        path: 'packages/mock-server/src/customers/handlers.ts',
        why: 'Validation, cursor and offset paging, masking and 403.',
      },
    ],
    walkthrough: 'docs/walkthrough/02-customers.md',
  },
  {
    id: 'customer-360',
    chapter: 2,
    title: 'Customer 360',
    routes: ['/customers/:customerId'],
    summary:
      'The full profile of one person on one page: identifiers, consent switches, tags, activity charts and an event timeline. Each panel loads and fails on its own. It also shows how roles work: masked data and read-only controls.',
    screen: [
      {
        name: 'Breadcrumb back to the same list',
        component: 'Customer360Route',
        file: 'apps/portal/src/features/customers/routes/Customer360Route.tsx',
        note: 'Uses location.state to return to the exact filters.',
      },
      {
        name: 'Profile header (name, tier, Identity graph button)',
        component: 'ProfileHeader',
        file: 'apps/portal/src/features/customers/components/customer360/ProfileHeader.tsx',
        note: 'The button shows only with identity:read.',
      },
      {
        name: 'Identifiers panel',
        component: 'IdentifiersPanel',
        file: 'apps/portal/src/features/customers/components/customer360/IdentifiersPanel.tsx',
        note: 'Shows a "Masked" note when you have no pii:read.',
      },
      {
        name: 'Consent panel (3 switches)',
        component: 'ConsentPanel',
        file: 'apps/portal/src/features/customers/components/customer360/ConsentPanel.tsx',
        note: 'Optimistic update. Disabled without customers:write.',
      },
      {
        name: 'Tags panel',
        component: 'TagsPanel',
        file: 'apps/portal/src/features/customers/components/customer360/TagsPanel.tsx',
        note: 'Pessimistic update: the tag appears only after the server answers.',
      },
      {
        name: 'Activity charts (weekly bars, channel donut)',
        component: 'ActivityCharts',
        file: 'apps/portal/src/features/customers/components/customer360/ActivityCharts.tsx',
        note: 'Hand-made SVG with role="img" and a text label.',
      },
      {
        name: 'Event timeline with Show more',
        component: 'EventTimeline',
        file: 'apps/portal/src/features/customers/components/customer360/EventTimeline.tsx',
        note: 'Cursor pages of 10 events.',
      },
      {
        name: 'Panel wrapper (card, Suspense, error boundary)',
        component: 'PanelBoundary',
        file: 'apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx',
        note: 'Each panel has its own skeleton and its own Try again.',
      },
    ],
    tryIt: [
      {
        id: 'open-profile',
        action: 'From the list, click a customer name.',
        notice:
          'Four panels share one GET /customers/:id. Activity and events are separate requests. Each panel fills in on its own.',
      },
      {
        id: 'flip-consent',
        action: 'Flip a consent switch.',
        notice: 'It changes at once, then PATCH /customers/:id finishes. The body holds only the changed channel.',
      },
      {
        id: 'add-tag',
        action: 'Type "new" in Tags and add it.',
        notice: 'The button shows a spinner. The tag appears only after the PATCH answers. No extra GET is sent.',
      },
      {
        id: 'bad-tag',
        action: 'Try a tag with 30 letters, or an empty tag.',
        notice: 'An inline error shows and nothing is sent.',
      },
      {
        id: 'show-more',
        action: 'Click "Show more" under the timeline.',
        notice: 'GET /customers/:id/events?limit=10&cursor=... loads. Focus moves to the first new item.',
      },
      {
        id: 'identity-link',
        action: 'Click "Identity graph" in the profile header.',
        notice: 'A link to the next chapter. No request here, the Identity page makes its own.',
      },
      {
        id: 'back-breadcrumb',
        action: 'Click the breadcrumb back to Customers.',
        notice:
          'You return to the same filters and page (from location.state). A direct load goes to plain /customers.',
      },
      {
        id: 'compare-roles',
        action: 'Switch role to Marketer, Analyst, then Viewer on the same customer.',
        notice: 'Masking, disabled switches and the missing tag form and Identity button change with each role.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/customers/:id',
        when: 'Customer 360 opens. Four panels use it, but one request is sent.',
        permission: 'customers:read',
        sends: 'Nothing.',
        returns: 'Customer (consent, tags, identifiers). Email and phone are masked without pii:read.',
        cache: "['customers','detail',id], staleTime 30 s.",
        explain:
          'useCustomer is a useSuspenseQuery on one key, so TanStack shares one request across panels. An unknown id gives 404.',
      },
      {
        method: 'GET',
        path: '/customers/:id/activity',
        when: 'Customer 360 opens.',
        permission: 'customers:read',
        sends: 'Nothing.',
        returns: '{ eventCount, purchaseCount, purchaseTotal, weekly[], weekEndingAt, byChannel }.',
        cache: "['customers','detail',id,'activity'].",
        explain: 'It is separate from the profile, so slow charts do not block the rest of the page.',
      },
      {
        method: 'GET',
        path: '/customers/:id/events',
        when: 'Customer 360 opens, and each time you click Show more.',
        permission: 'customers:read',
        sends: 'Query string: limit=10 and cursor (after the first page).',
        returns: '{ items[], nextCursor }.',
        cache: "['customers','detail',id,'events'], infinite query.",
        explain: 'A timeline grows over time, so it uses cursor paging and a Show more button.',
      },
      {
        method: 'PATCH',
        path: '/customers/:id',
        matchBody: ['consent'],
        when: 'You flip a consent switch.',
        permission: 'customers:write',
        sends: '{ consent: { sms: true } } (one key only).',
        returns: 'The updated Customer.',
        cache: "Writes ['customers','detail',id] first (optimistic), then invalidates it.",
        explain:
          'The switch moves at once. On error the snapshot is put back and a toast shows. The server merges consent key by key.',
      },
      {
        method: 'PATCH',
        path: '/customers/:id',
        matchBody: ['tags'],
        when: 'You add or remove a tag.',
        permission: 'customers:write',
        sends: '{ tags: [...] } (the full new list).',
        returns: 'The updated Customer.',
        cache: "setQueryData on the detail key, and invalidates ['customers','list'].",
        explain:
          'Pessimistic on purpose: tags feed segments, so the screen shows only saved values. No rollback code and no extra GET.',
      },
    ],
    state: [
      {
        what: 'Customer, activity, events',
        home: 'tanstack-query',
        why: 'Server state. Four panels share one detail query through useCustomer.',
      },
      {
        what: 'Tag draft and invalid flag',
        home: 'local-state',
        why: 'Short-lived UI state inside TagsPanel.',
      },
      {
        what: 'Toasts for failed saves',
        home: 'redux',
        why: 'App-wide UI feedback through addToast in the notifications slice.',
      },
      {
        what: 'Role and permissions',
        home: 'redux',
        why: 'useHasPermission decides which controls are enabled and whether to show masking notes.',
      },
      {
        what: 'Customer id',
        home: 'url',
        why: 'It comes from the route param. A key on the wrapper resets all panel state when it changes.',
      },
      {
        what: 'Where the user came from (listSearch)',
        home: 'url',
        why: 'Router location.state, validated with a small zod schema, so the breadcrumb restores the list.',
      },
    ],
    flows: [
      {
        title: 'Consent switch (optimistic with rollback)',
        steps: [
          'You click a switch. ConsentPanel calls mutation.mutate({ channel, value }).',
          'onMutate cancels the detail query (exact: true), saves a snapshot, and writes the new value to the cache.',
          'The switch moves at once. mutationFn sends PATCH /customers/:id with only that channel.',
          'On error, onError puts the snapshot back and dispatches a toast.',
          'onSettled always invalidates the detail key, so the cache ends equal to the server.',
        ],
      },
      {
        title: 'Tags (pessimistic update)',
        steps: [
          'The text goes through normalizeTag: lower case, spaces become dashes, 1 to 24 characters.',
          'An invalid tag shows an inline error and sends nothing.',
          'save.mutate sends PATCH with the full tag list. The button shows a spinner and inputs are disabled.',
          'Nothing changes on screen until the server answers.',
          'onSuccess writes the returned customer with setQueryData and invalidates the list so rows show the new tag.',
        ],
      },
      {
        title: 'Panels with their own Suspense and error boundary',
        steps: [
          'The route mounts six PanelBoundary cards.',
          'Four panels call useCustomer. Same key, so TanStack sends one request.',
          'While a panel waits, its own Suspense shows skeleton bars.',
          'If a query throws, only that panel shows an error with Try again.',
          'Try again calls QueryErrorResetBoundary.reset(), so the query runs again. Other panels keep working.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Optimistic update with rollback',
        file: 'apps/portal/src/features/customers/hooks/useConsentMutation.ts',
        why: 'Consent is a cheap, predictable toggle, so an instant switch feels best.',
      },
      {
        name: 'Pessimistic update using the response',
        file: 'apps/portal/src/features/customers/hooks/useTagMutations.ts',
        why: 'Tags feed segments, so only saved values are shown. setQueryData avoids an extra GET.',
      },
      {
        name: 'Suspense and error boundary per panel',
        file: 'apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx',
        why: 'Slow or failing parts do not block the rest. Retry needs QueryErrorResetBoundary.',
      },
      {
        name: 'Shared query through a hook',
        file: 'apps/portal/src/features/customers/hooks/useCustomer.ts',
        why: 'Several panels, one request, no prop drilling.',
      },
      {
        name: 'Server-side data minimisation (masking)',
        file: 'packages/mock-server/src/middleware/pii.ts',
        why: 'The real value never reaches a browser that may not see it.',
      },
      {
        name: 'Exhaustive switch with assertNever',
        file: 'apps/portal/src/features/customers/lib/describe-error.ts',
        why: 'Adding a new error kind breaks the build until it is handled.',
      },
    ],
    roles: [
      {
        role: 'admin',
        sees: 'Real email and phone. Consent switches and tag form work. Identity graph button visible.',
      },
      {
        role: 'marketer',
        sees: 'Masked email and phone with a "Masked" note. Can flip consent and add tags. Identity graph button visible.',
      },
      {
        role: 'analyst',
        sees: 'Real data. Consent switches disabled ("can view consent but not change it"), tag form hidden. A direct PATCH returns 403. Identity button visible.',
      },
      {
        role: 'viewer',
        sees: 'Masked data, disabled switches, no tag form, and no Identity graph button (no identity:read).',
      },
    ],
    tests: [
      {
        action: 'Set Dev panel latency to 1500 ms and open a profile.',
        expect: 'Each panel shows its own skeleton and fills in on its own.',
      },
      {
        action: 'Set a high error rate (0.5, not 1) or add ?fail=500, then flip a consent switch.',
        expect: 'The switch flips, then returns after the 500, and a toast says it was put back.',
      },
      {
        action: 'With the same errors, add a tag.',
        expect: 'No tag appears and a toast says "Could not save the tags". Nothing to roll back.',
      },
      {
        action: 'Open /customers/cus_999999.',
        expect: 'The panels show a not-found message. The server returns 404.',
      },
      {
        action: 'Reload on /customers/cus_000042, and also use the breadcrumb after a direct load.',
        expect: 'The profile restores. A direct load has no state, so the breadcrumb goes to plain /customers.',
      },
      {
        action: 'Use the keyboard only on the timeline: Tab to Show more and press Enter.',
        expect: 'Focus moves to the first new item and the count is announced.',
      },
      {
        action: 'Switch to Arabic.',
        expect: 'The layout flips, but emails and ids stay left-to-right. Numbers and dates use the active locale.',
      },
    ],
    sayIt: [
      {
        question: 'Explain your optimistic update.',
        answer:
          'In onMutate I cancel the detail query with exact: true, take a snapshot, and write the new consent into the cache. On error I restore the snapshot and show a toast. On settle I invalidate, so the cache matches the server.',
      },
      {
        question: 'Why are tags not optimistic?',
        answer:
          'Tags drive segments, so I wait for the server. On success I write the returned customer with setQueryData, so there is no extra request and no rollback code.',
      },
      {
        question: 'Why a Suspense and error boundary per panel?',
        answer:
          'The panels have different speeds. With one boundary, the slowest request blocks everything and one failure blanks the page. Per panel, each shows when ready and fails alone with its own retry.',
      },
      {
        question: 'Why does retry need QueryErrorResetBoundary?',
        answer:
          'Without it, the boundary clears but the cached error is thrown again. The reset tells TanStack Query to run the query again.',
      },
      {
        question: 'How do four panels share one request?',
        answer:
          'They all call useCustomer, a useSuspenseQuery on the same key. TanStack Query dedupes the calls and shares the result.',
      },
      {
        question: 'How do you protect personal data and writes?',
        answer:
          'The server masks email and phone without pii:read. PATCH without customers:write returns 403. The UI also disables controls, but only for comfort. The server is the real guard.',
      },
      {
        question: 'Why does the consent PATCH send only one key?',
        answer:
          'It sends just the changed channel and the server merges key by key. That avoids overwriting a change made elsewhere.',
      },
    ],
    files: [
      {
        path: 'apps/portal/src/features/customers/hooks/useConsentMutation.ts',
        why: 'The optimistic update: cancel, snapshot, write, rollback, invalidate.',
      },
      {
        path: 'apps/portal/src/features/customers/hooks/useTagMutations.ts',
        why: 'The pessimistic update with setQueryData.',
      },
      {
        path: 'apps/portal/src/features/customers/components/customer360/PanelBoundary.tsx',
        why: 'Suspense, error boundary and retry per panel.',
      },
      {
        path: 'apps/portal/src/features/customers/hooks/useCustomer.ts',
        why: 'The shared suspense query behind four panels.',
      },
      {
        path: 'packages/mock-server/src/middleware/pii.ts',
        why: 'maskEmail and maskPhone, applied before data leaves the server.',
      },
    ],
    walkthrough: 'docs/walkthrough/02-customers.md',
  },
];
