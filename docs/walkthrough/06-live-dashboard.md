# 6. Live dashboard (real-time)  (route: /atlas-cdp/live)

> A live dashboard shows what customers are doing right now. In a CDP (customer data platform) events such as page views and purchases arrive all day. This page shows them as they arrive: a rate chart, a feed, counts per channel. It also shows history (KPIs, a time chart, top cities) that comes from normal requests. The hard part is not drawing charts. It is keeping the page fast when hundreds of messages arrive every second, and keeping it correct when the connection drops or a message is lost.

## Try it now

1. Sign in as **admin** (pick the role radio, press "Sign in"). Open **Live dashboard** in the sidebar. Notice the header badge "Live connection: Live". That is the shared socket status.
2. Watch the **Live events** feed and the **Events per second** chart move. The mock server sends 20 events per second by default. Notice the feed header: "Showing N events" (the feed keeps at most 1,000).
3. Drag the **Event rate** slider to about 300 and let go. Notice the **Performance meter** card: "Messages per second" goes near 300, but "Store updates per second" stays small and "Events per store update" grows. That is the batching.
4. Switch **Naive mode** on. The URL becomes `?naive=1`. Wait 5 seconds. Notice "Frames per second" falls, "Widget renders per second" jumps, "Events per store update" becomes 1. Switch it off again to compare.
5. Press **Drop connection**. Notice the banner "Connection lost. Reconnecting…", then it comes back by itself. In the meter, "Reconnects (total)" goes up by 1.
6. Open the **Developer panel** (settings icon in the header). Raise **Dropped live events (%)** to about 20 and set a rate of 60. Notice "Sequence gaps (total)" climb in the meter and the banner "Resynced from a server snapshot…". Set it back to 0 afterwards.
7. Press **Pause dashboard**. A banner says events are still collected. Wait, then press **Resume dashboard**. Notice "Caught up on N events…".
8. In the feed, scroll down a little. The feed pauses itself and shows a pill "N new events". Press the pill to come back to the top.
9. Click an event type in the feed (for example "Purchase"). You land on `/customers/cus_...` (the customer 360 page). Press Back.
10. Change **Time range** to "24 hours". The URL gets `?range=24h`. KPI tiles keep the old numbers for a moment, then update. Change the history metric to "Error rate" (`?metric=errorRate`).
11. Reload the page with `?range=24h&naive=1` in the URL. The same view comes back: view settings are URL state.

## What is on the screen

Top to bottom (all in `features/live-dashboard/`):

- **Page header and route** — `LiveDashboardRoute.tsx` in `routes/`. Creates the store and meter, starts the pipeline, lays out the widgets.
- **Banner area** — `ConnectionBanner.tsx` in `components/`. Shows reconnecting, connecting, closed, paused, "caught up" and "resynced" messages. Uses `role="status"`.
- **Controls bar** — `ControlsBar.tsx`. Event-rate slider (`RateSlider`), time-range select, Pause button, Naive switch, "Drop connection" button.
- **KPI tiles** — `KpiTiles.tsx`. One live tile (events per second, from the socket) and three server tiles (active profiles, match rate, error rate, from `GET /metrics/summary`). Each has a delta badge.
- **Live line chart** — `LiveLineChart.tsx`. Events per second, last 60 seconds, drawn with ECharts.
- **Events by channel** — `ChannelBars.tsx`. A bar chart (ECharts) plus a hidden list for screen readers.
- **Live events feed** — `EventFeed.tsx`. Virtualized list (`@tanstack/react-virtual`), newest first, each row links to the customer.
- **Performance meter** — `PerfMeter.tsx`. FPS, long frames, renders per second, store updates per second, messages per second, gaps, reconnects, invalid payloads. Reads `shared/perf/perf-meter.ts`.
- **History chart** — `HistoryChart.tsx`. Time series of one metric for the chosen range, downsampled with LTTB. A line under the chart says how many points came in and how many were drawn.
- **Top cities table** — `TopCitiesTable.tsx`. Server numbers for the range plus a "live" column counted from the socket in this session.

Outside the feature folder: the header status badge and the Developer panel are in `apps/portal/src/shell/` (`AppLayout.tsx`, `DevPanel.tsx`).

## Requests to the back end

HTTP is mocked by MSW (Mock Service Worker, runs in the browser). I captured these on a fresh admin session. All HTTP paths start with `/atlas-cdp/api`.

| When (user action) | Method + URL | Permission | Sends | Returns (shape, 1 line) | Query key / cache |
|---|---|---|---|---|---|
| Open the page | `GET /api/metrics/summary?range=1h` | `dashboard:read` | `range` | `{ range, generatedAt, kpis{events,activeProfiles,matchRate,errorRate → {value,previous}}, byChannel, topCities[8] }` | `['live-dashboard','summary',{range}]`; `staleTime` 15 s, `refetchInterval` 15 s, `keepPreviousData` |
| Open the page | `GET /api/metrics/timeseries?metric=events&range=1h` | `dashboard:read` | `metric`, `range` (no `resolution`) | `{ metric, range, resolution, points:[[ms,value],…] }`; 1h gives resolution 1 (3,600 points), 24h gives 10 (8,640) | `['live-dashboard','timeseries',{metric,range}]`; `staleTime` 60 s, `keepPreviousData` |
| Open the page | `GET /api/dev/settings` | none | nothing | `{ latencyMinMs, latencyMaxMs, errorRate, eventRate, dropRate }` (defaults: 150, 600, 0, 20, 0) | `appKeys.devSettings()` (same key as the Developer panel) |
| Release the rate slider | `PUT /api/dev/settings` | none | `{ eventRate }` | the full settings object | writes the answer into the same key with `setQueryData` |
| Press "Drop connection" | `POST /api/dev/disconnect` | none | `{}` | `{ closed: <number of sockets closed> }`, `{"closed":1}` with one tab open | none (a mutation) |
| Change time range | `GET /api/metrics/summary?range=24h` and `GET /api/metrics/timeseries?metric=events&range=24h` | `dashboard:read` | as above | as above | new keys per range |
| Change history metric | `GET /api/metrics/timeseries?metric=errorRate&range=1h` | `dashboard:read` | as above | as above | new key per metric |
| Click an event type | `GET /api/customers/cus_…`, `/activity`, `/events?limit=10` | `customers:read` | | (customer 360 page, not this chapter) | |

Notes:

- Bad input: the summary handler answers **400** `bad_request` for a range other than `15m`, `1h`, `24h`, `7d`. The time-series handler answers 400 `too_many_points` over 20,000 points. The portal itself never sends bad values, because `useDashboardSearch` falls back to defaults (`?range=2y` shows 1 hour).
- Errors: raise **Error rate (%)** in the Developer panel. Requests then fail with 500. The KPI tiles show "—" and an error block with a **Retry** button (`KpiTiles.tsx`, `TopCitiesTable.tsx`). I saw the 500 responses for the 7-day range with error rate at 100%.
- Cancelling: every `queryFn` passes TanStack Query's `signal` to the HTTP client, so a request for an old range is aborted when the key changes.
- Polling: only the summary polls (every 15 s). TanStack Query pauses `refetchInterval` in background tabs.
- Latency: the Developer panel adds latency (default 150–600 ms) to `/api` calls. The dev endpoints skip it (`noLatency: true`).
- When I captured at browser-context level, each request showed twice (page plus service worker). At page level each showed once. Trust the page-level list.

### The WebSocket: `ws://<host>/atlas-cdp/ws/events`

MSW also mocks the socket (`ws.link('*/ws/events')` in `packages/mock-server/src/realtime/handlers.ts`). There is no real network connection. Because of that, Playwright's `page.on('websocket')` only sees Vite's own dev socket, not this one. I wrapped `window.WebSocket` in the page and logged `send` and `message` instead. These frames are real (trimmed):

```jsonc
// browser -> server, right after the socket opens (RealtimeClient.open / subscribe)
{"type":"subscribe","topics":["events"]}
{"type":"snapshot","topic":"events"}

// server -> browser, on connect
{"type":"welcome","connectionId":"b6d01cf69580b"}
{"type":"snapshot","topic":"events","seq":0,"data":{
  "totalEvents":32,
  "byChannel":{"store":9,"email":7,"web":7,"mobile":9},
  "byType":{"add_to_cart":5,"page_view":6,"app_open":8,"sign_up":9,"purchase":2,"email_open":2},
  "recent":[{"id":"live_1797086440158_1","customerId":"cus_065128","type":"add_to_cart",
             "channel":"store","city":"Dammam","occurredAt":"2026-12-12T14:40:40.158Z","properties":{}}, …]}}

// server -> browser, a live event (every one has a per-topic seq)
{"type":"event","topic":"events","seq":2,"sentAt":1797086442106,"payload":{
  "id":"live_1797086442106_34","customerId":"cus_054374","type":"purchase","channel":"email",
  "city":"Muscat","occurredAt":"2026-12-12T14:40:42.106Z","properties":{"amount":988,"currency":"AED"}}}

// heartbeat, every 15 s (browser -> server, then server -> browser)
{"type":"ping","at":1797086457005}
{"type":"pong","at":1797086457005}
```

What to notice:

- **seq** starts at 1 for each new connection, and the snapshot carries the current seq (0 on a fresh connection). In one capture, 352 events arrived with seq 1 to 352 and no gaps.
- Client messages: `subscribe`, `unsubscribe`, `snapshot`, `ping`. Server messages: `welcome`, `event`, `snapshot`, `pong`, `error`. The shapes are zod schemas in `packages/domain/src/realtime/protocol.ts`.
- The topic is `events` (constant `EVENTS_TOPIC`).
- Drop connection closes the socket with code **4000**, reason "Simulated disconnect" (`disconnectAll` in `simulator.ts`). The client then waits and reconnects, subscribes again and asks for a new snapshot.
- With one tab open the answer is `{"closed":1}`, in dev and in the production build. It used to say `{"closed":2}` in dev. The cause was not
  a reload (the simulator runs inside the page, so a reload starts it empty). It was React Strict Mode: in development the shell opens the
  socket, closes it at once and opens a second one. MSW delivered the "connection" event of the first socket after it had already
  closed, so its `close` listener came too late and the dead connection stayed in the simulator's set forever.
  Fix in `simulator.ts`: `acceptConnection` ignores a client whose socket is already closing or closed, and `disconnectAll` /
  `connectionCount` drop such clients (and `disconnectAll` removes each one it closes without waiting for the event).
  Test: "forgets a socket that closed before its connection was set up" in `packages/mock-server/src/mock-server.test.ts`.
  The Developer panel counters stayed correct: after one drop, "reconnects" went from 0 to 1 and the messages kept counting.
- With a drop rate above 0, the server still uses up the seq number but does not send the message (`publish` in `simulator.ts`). The client sees seq jump (41 then 43) and asks for a snapshot.

## Component tree

```
LiveDashboardRoute (routes/LiveDashboardRoute.tsx)       lazy route, composition root
  LiveRuntimeContext (runtime.ts)                        holds { store, meter }
    ConnectionBanner.tsx
    ControlsBar.tsx
      RateSlider (inside ControlsBar.tsx)                useQuery + useMutation on /dev/settings
    KpiTiles.tsx
      LiveRateTile (useLiveValue, 1 s throttle)
      Tile x3 (summary query) -> Delta
    LiveLineChart.tsx            -> charts/useEChart.ts -> charts/echarts.ts
    ChannelBars.tsx              -> charts/useEChart.ts
    EventFeed.tsx                -> FeedRow, useVirtualizer, useLiveValue (200 ms)
    PerfMeter.tsx                -> shared/perf/perf-meter.ts
    HistoryChart.tsx             -> charts/useEChart.ts, lttb() from @atlas/domain/live-dashboard
    TopCitiesTable.tsx

Not components, but part of the flow:
  hooks/useLivePipeline.ts   -> live-pipeline.ts -> store.ts          (socket -> batcher -> store)
  hooks/useDashboardSearch.ts                                         (URL state)
  hooks/useLiveValue.ts      + selectors.ts                           (store -> view)
  shared/realtime/realtime-client.ts + connection-machine.ts          (the one shared socket)
```

## Where the state lives

| State | Lives in (URL / TanStack Query / Redux / Zustand / local useState / ref) | Why there |
|---|---|---|
| Time range, history metric, naive mode | URL (`?range=`, `?metric=`, `?naive=1`) via `useDashboardSearch` | Shareable, survives refresh and Back. Defaults are removed from the URL. |
| Summary, time series, dev settings | TanStack Query | Server state: caching, cancelling, refetch, retry. |
| Event feed (last 1,000), per-second counts, channel and city counts | Zustand **vanilla store** made by `createLiveStore()`, held in React context | Hot data. Mutated in place in ring buffers; views redraw when `version` changes. |
| `version`, `holds` (user pause, hidden tab), `caughtUp`, `resyncs` | Same Zustand store | Small values views can select. |
| Connection status (`idle`, `connecting`, `open`, `reconnecting`, `closed`) | Inside `WebSocketRealtimeClient`, read with `useSyncExternalStore` (`useRealtimeStatus`) | The socket is outside React. |
| Per-topic last seq, stats (messages, gaps, reconnects) | Private fields of the realtime client | Needed only by the client. |
| FPS and render counts | `createPerfMeter()` (plain mutable counters), shown by `PerfMeter` through local `useState` every 500 ms | Measuring must not cause renders. |
| Slider draft value | local `useState` in `RateSlider` | Only matters until you let go. |
| Feed "frozen" snapshot | local `useState` in `EventFeed` | Local view choice. |
| Latest "naive" flag for the pipeline | a ref (`naiveRef` in `useLivePipeline`) | Toggling must not unsubscribe and resubscribe. |
| Chart size | local `useState` + `ResizeObserver` in `HistoryChart` | Used to pick the LTTB threshold. |

Redux is not used on this page.

## How it works, step by step

### A. A live event reaches the screen (batched mode)

1. `AppLayout.tsx` calls `realtime.connect()` after sign-in. The client opens `new WebSocket(url)`; MSW answers (`realtime/handlers.ts` → `acceptConnection` in `simulator.ts`) and sends `welcome`.
2. The route calls `useLivePipeline(store, naive)`, which calls `connectLivePipeline` (`live-pipeline.ts`). It does `realtime.subscribe('events', …)`. The first listener of a topic makes the client send `subscribe` and `snapshot`.
3. The simulator's timer (every 100 ms) creates `eventRate × 0.1` events with `createLiveEvent` and calls `publish('events', event)`. Each is sent as `{type:'event', seq, …}`.
4. `WebSocketRealtimeClient.handleMessage` parses the JSON, validates it with `ServerMessageSchema`, checks seq, then calls each listener's `onEvent`.
5. The pipeline parses `payload` with `CustomerEventSchema.safeParse`. A bad one is counted (`invalid`), not thrown. A good one gets an `at` timestamp (`toLiveEvent`) and goes to `batcher.push(event)`.
6. The batcher (`createBatcher` in `packages/domain/src/batching/batcher.ts`) waits up to 16 ms, using `animationFrameScheduler` (`shared/realtime/schedulers.ts`: timeout, then `requestAnimationFrame`). It flushes early at 1,000 items.
7. On flush, `store.addMany(batch)` pushes every event into the feed ring buffer (1,000), the per-second buckets (`SecondBuckets`, 120 s), and the channel and city counters. Then it calls `set({ version: version + 1 })` **once**.
8. Views react to `version`:
   - `LiveLineChart` subscribes to the store and calls `chart.setOption({ series: [{ id: 'rate', data }] })` directly. No React render for the chart.
   - `ChannelBars` does the same, at most every 250 ms.
   - `EventFeed`, KPI tile, cities table and the channel text list use `useLiveValue(store, selector, throttleMs)`, which is `useSyncExternalStore` with a cached snapshot per version and a throttle (200 ms, 1 s, 1 s, 1 s).

### B. The connection drops, then repairs

1. You press **Drop connection**. `ControlsBar` runs `simulateDisconnect(http)`, a `POST /api/dev/disconnect`.
2. The simulator closes every socket with code 4000. `socket.onclose` in the client sets status `reconnecting` (state machine in `connection-machine.ts`). The banner shows.
3. `scheduleReconnect` waits `backoffDelay(attempt)`: exponential from 500 ms up to 15 s, with "equal jitter" (half fixed, half random). Jitter stops many clients retrying at the same instant.
4. On open, the client resets `attempt`, counts a reconnect, re-sends `subscribe` and `snapshot` for every topic, and restarts the heartbeat.
5. The `snapshot` message reaches `onSnapshot` in the pipeline. It flushes the batcher, then `store.reset(snapshot, now)` replaces the feed and the totals. `resyncs` increases (only if events arrived since the last snapshot, so React Strict Mode double subscribes do not count). The banner shows "Resynced…".
6. Heartbeat: a `ping` every 15 s; if no `pong` within 5 s the client closes the socket (code 4001) and goes through the same repair. This catches "half-open" sockets that look open but carry nothing.

### C. Changing the time range

1. `Select` in `ControlsBar` calls `setRange('24h')` from `useDashboardSearch`. It writes `?range=24h` with `replace: true` (no extra history entries).
2. The route re-renders; `KpiTiles`, `TopCitiesTable` and `HistoryChart` get the new `range` and build new query keys.
3. TanStack Query sends `GET /api/metrics/summary?range=24h` and `/timeseries`. `keepPreviousData` keeps the old numbers on screen.
4. Mock handlers (`packages/mock-server/src/live-dashboard/handlers.ts`) validate the query, compute values with pure functions of time (`series.ts`: `metricValueAt`, `meanOver`) and answer.
5. `HistoryChart` measures its width with `ResizeObserver`, picks a threshold (width clamped to 200–1,200), and runs `lttb(points, threshold)` inside `useMemo`. It then calls `chart.setOption({ series: [{ id: 'history', data }] })`. 8,640 points go in, about one per pixel are drawn.

## Patterns and best practices here

- **One shared client behind an interface** → `shared/realtime/realtime-client.ts` (`RealtimeClient`, `WebSocketRealtimeClient`) → features depend on the interface, not on `WebSocket`. Timers, random and the socket factory are injected so tests use fakes (Adapter, dependency injection).
- **Observer / pub-sub by topic** → `subscribe(topic, listener)`; first listener sends `subscribe`, last sends `unsubscribe` → many widgets, one socket.
- **State machine for connection status** → `connection-machine.ts` (`TRANSITIONS` table typed as `Record<Status, Partial<Record<Event, Status>>>`) → impossible states cannot happen.
- **Sequence numbers + snapshot resync** → `handleMessage` in the client → detect loss, drop duplicates, repair.
- **Exponential backoff with jitter, heartbeat** → `backoffDelay`, `startHeartbeat`.
- **Parse at the boundary** → `ServerMessageSchema`, `CustomerEventSchema`, `EventsSnapshotSchema` (zod) → socket data is `unknown` until a schema says otherwise.
- **Batching per animation frame** → `createBatcher` + `animationFrameScheduler` → at most one store update per painted frame.
- **Naive mode as a teaching switch** → `applyNow: flushSync` in `useLivePipeline.ts` → shows the cost of one render per message.
- **Ring buffer + mutable data + version number** → `store.ts`, `RingBuffer`, `SecondBuckets` → no copying 1,000 items 60 times a second. The mutation stays inside one file.
- **Store per mount, passed by context** → `runtime.ts` (`createLiveRuntime`, `useState(createLiveRuntime)`) → no leaked state between visits or tests.
- **`useSyncExternalStore` with cached snapshot and throttle** → `useLiveValue.ts`, `useRealtimeStatus`, `usePageVisible` → tear-free reads; `getSnapshot` must return the same object until the version moves.
- **Imperative chart updates** → `useEChart.ts` creates and disposes the chart; widgets call `setOption({ series:[{ id, data }] })` → ECharts merges by series `id`; `animation: false` so tweens do not fight the stream. ECharts is imported by module (`charts/echarts.ts` registers only line, bar, grid, tooltip, canvas renderer) so the route chunk stays small.
- **LTTB downsampling** → `packages/domain/src/live-dashboard/lttb.ts` used in `HistoryChart.tsx` → keeps peaks while cutting 10,000 points to about 600.
- **Hidden-tab handling** → `useHoldWhileHidden` sets a `hidden` hold; `addMany` keeps collecting but skips `set`; on return one version bump catches up and the banner says how many events arrived.
- **Virtualized list** → `EventFeed.tsx` (`@tanstack/react-virtual`, stable `getItemKey`, `aria-posinset`/`aria-setsize`) → only visible rows exist in the DOM.
- **URL state with schema fallback** → `useDashboardSearch.ts` (`MetricsRangeSchema.catch(default)`).
- **Query options + key factory** → `api.ts` (`liveDashboardKeys`, `summaryQuery`, `timeseriesQuery`).
- **Latest-ref pattern** → `naiveRef`, and `useRealtimeTopic` in `shared/realtime/hooks.ts` → settings change without resubscribing.
- **Cleanup** → pipeline returns an unsubscribe that also calls `batcher.dispose()`; `useEChart` disposes the chart and observers.
- **Accessibility** → live chart has `role="img"` and a label; bar chart has a hidden text list; feed region is focusable; `aria-pressed` on toggles; banners in `role="status"`.
- **Single-source contracts** → `packages/domain/src/live-dashboard/metrics.ts` is shared by the mock server and the portal.

## Roles: what changes

| Role | What they see or can do here |
|---|---|
| admin | Full page. Sidebar has Customers, Identity graph, Segments, Pipelines, Live dashboard, Co-pilot, Learn. All controls work, including slider and Drop connection (checked in the browser). |
| marketer | Same page (the role has `dashboard:read`). Not run in the browser; taken from `ROLE_PERMISSIONS`. |
| analyst | Same page (`dashboard:read`). Not run in the browser; taken from `ROLE_PERMISSIONS`. |
| viewer | Same page. Sidebar shows only Customers, Segments, Live dashboard, Learn. No buttons are disabled and no data is masked here. The requests were the same (summary, timeseries, dev settings). Slider and Drop connection are visible (checked in the browser). |

Why no difference: all four roles have `dashboard:read` (`packages/domain/src/auth/permissions.ts`). The dev endpoints use `permission: null`, so any signed-in role can change the event rate or drop the connection. The page route itself needs `dashboard:read` (`requiredPermission` in `index.ts`). The feed links to customers need `customers:read`, which every role has.

## Things to test like a pro

- **Slow network**: Developer panel, set latency to 2,000–5,000 ms and reload. KPI tiles show skeletons, the cities table shows 5 skeleton rows, the history chart shows its own loading state. The live feed is not affected (it uses the socket).
- **Errors**: Developer panel, set Error rate to 100% and change the range. KPI tiles show "—" plus an error block with Retry; the cities table shows an error state. The live feed keeps working. Reset to 0 and press Retry.
- **Rate extremes**: 1 per second (feed fills slowly, line chart is spiky) and 500 per second (batched stays smooth; naive collapses).
- **Naive mode**: I measured at 300 events per second in headless Chromium. Batched: 61 FPS, 4 widget renders per second, 30 events per store update. Naive: 2 FPS, 244 renders per second, worst frame 633 ms. Your numbers will differ by machine; the shape of the result will not.
- **Dropped messages**: drop rate 20% at 60 events per second gave 52 gaps in 6 seconds. Each gap triggers a snapshot; the banner shows how many resyncs happened.
- **Reconnect**: press Drop connection several times quickly. Status goes Live, Reconnecting, Live. "Reconnects (total)" counts only successful reconnects.
- **Hidden tab**: switch to another tab for 10 seconds and come back. A banner reports how many events you missed; the feed is already up to date. Charts do not redraw while hidden.
- **Pause**: while paused the meter's messages per second stays high (data is still collected) but renders drop.
- **Feed**: scroll down, the feed freezes and the pill counts new events. Press Tab to focus the feed region and use arrow keys.
- **Empty state**: reload and look at the first second: the feed shows "Waiting for the first events…" until the first snapshot arrives.
- **Deep link and Back**: `/live?range=7d&metric=errorRate&naive=1` restores the view. `?range=2y` falls back to 1 hour. Changing range does not add Back entries (`replace: true`).
- **Arabic + RTL**: switch the language. Layout mirrors; the charts stay left-to-right on purpose (`dir="ltr"`); numbers use Arabic locale formatting through `getFormatters`.
- **Dark mode**: toggle the theme. Charts recolour through a `MutationObserver` on `<html>` in `useEChart`.
- **Keyboard only**: Tab through slider, select, Pause, Naive switch, Drop connection, feed region and links.

## Say it in the interview

- **"How do you handle a stream of hundreds of messages per second in React?"** I do not call `setState` per message. Messages go into a buffer; once per animation frame I flush the batch into a store with one update. Charts are updated imperatively. The page has a Naive mode and a meter that show the difference: about 300 events per second keeps 60 FPS batched and falls to a few FPS in naive mode.
- **"What if the connection drops or a message is lost?"** Every event has a per-topic sequence number. If the number jumps, the client asks for a snapshot and replaces its state. On reconnect it does the same. Reconnect uses exponential backoff with jitter, from 500 ms to 15 s, and a ping/pong heartbeat finds dead sockets.
- **"Why a mutable ring buffer in a Zustand store?"** For a hot stream, copying 1,000 items at 60 Hz costs more than the render. I mutate in place, keep the mutation inside one file, and publish a version number. Views redraw when the version moves. For rare updates I would use immutable state.
- **"Why `useSyncExternalStore`?"** The socket and the store live outside React. `useSyncExternalStore` reads them without tearing in concurrent rendering. The snapshot must be cached per version, or React loops. I also throttle the subscription, not the data.
- **"How do you draw 10,000 points?"** The server returns raw points; the client downsamples with LTTB to about one point per pixel. LTTB keeps peaks, so error spikes survive. I do it in `useMemo` so it runs only when data or width change.
- **"Server state or client state?"** KPIs, history and settings are server state in TanStack Query with a key factory. The live stream is client state in a store. View settings (range, metric, naive) are in the URL so a link reproduces the view.

## Open these files first

1. [live-pipeline.ts](../../apps/portal/src/features/live-dashboard/live-pipeline.ts) — socket to batcher to store, and Naive mode. The heart of the page.
2. [store.ts](../../apps/portal/src/features/live-dashboard/store.ts) — ring buffers, `addMany`, `reset`, holds, version number.
3. [realtime-client.ts](../../apps/portal/src/shared/realtime/realtime-client.ts) — subscribe by topic, seq and gap detection, reconnect, heartbeat. Read with [connection-machine.ts](../../apps/portal/src/shared/realtime/connection-machine.ts).
4. [simulator.ts](../../packages/mock-server/src/realtime/simulator.ts) — the mock server side: topics, seq, drop rate, snapshots. Also [protocol.ts](../../packages/domain/src/realtime/protocol.ts) for the messages.
5. [useLiveValue.ts](../../apps/portal/src/features/live-dashboard/hooks/useLiveValue.ts) and [HistoryChart.tsx](../../apps/portal/src/features/live-dashboard/components/HistoryChart.tsx) — throttled `useSyncExternalStore`, and LTTB with ECharts. Related lessons in Learn: "Batching messages: one render per frame", "Ordering, duplicates and gaps", "Reconnect: state machine, backoff and jitter".
