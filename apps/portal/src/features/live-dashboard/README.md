# Live dashboard

## 1. What it does

The live dashboard shows customer events as they arrive over a WebSocket: KPI tiles with deltas,
a streaming events-per-second chart (sliding 60-second window), events by channel, a virtualized
live feed with pause and an "N new events" pill, top cities, and a history chart for 15 minutes to
7 days. A **naive mode** switch and a built-in **performance meter** let you see, with numbers
measured in your browser, why we batch socket messages instead of setting state per message.

All data is invented. The "server" is the MSW mock running in your browser.

## 2. Data flow

```mermaid
flowchart LR
  WS["/ws/events (MSW mock)"] --> RC["RealtimeClient<br/>seq check, reconnect, snapshot"]
  RC -->|event: unknown| P["live-pipeline.ts<br/>zod parse"]
  P -->|batched| B["createBatcher<br/>rAF scheduler, 16 ms"]
  P -.->|naive: flushSync per message| S
  B -->|addMany(batch): ONE update| S["Zustand store<br/>RingBuffer feed, SecondBuckets,<br/>version number"]
  RC -->|snapshot| P
  S -->|subscribe + setOption| LC["Line / bar charts (canvas)"]
  S -->|useLiveValue, throttled| V["KPI tiles, feed, cities"]
  Q["TanStack Query<br/>/metrics/summary, /metrics/timeseries"] --> V
  Q -->|LTTB| H["History chart"]
  M["perf-meter.ts<br/>rAF frames + render counts"] --> PM["Performance meter"]
```

```mermaid
sequenceDiagram
  participant S as Server (mock)
  participant C as RealtimeClient
  participant St as Live store
  S->>C: event seq 41
  S--xC: event seq 42 (lost)
  S->>C: event seq 43
  C->>C: gap 41 -> 43
  C->>S: snapshot request
  S->>C: snapshot { totalEvents, byChannel, recent }
  C->>St: reset(snapshot): adopt server totals, resyncs + 1
```

## 3. Key decisions (and the alternative)

| Decision                                                                                                                 | Why                                                                                     | Alternative                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Batch socket messages and flush once per animation frame (`createBatcher` + `animationFrameScheduler`, 16 ms, max 1,000) | 500 messages/s become at most ~60 store updates/s; React never renders per message      | `setState` per message (naive mode); a fixed `setInterval` flush (simpler, but not aligned to paint) |
| Zustand store with **mutable ring buffers + a `version` number**                                                         | Copying a 1,000-item buffer per update would cost more than the render                  | Immutable updates with immer (fine when updates are rare)                                            |
| Charts updated **imperatively** with `setOption({ series: [{ id, data }] })` from a store subscription                   | No React render per point; only the changed series is sent and merged by id             | Keep chart data in React state and pass it as props (re-renders the tree)                            |
| `SecondBuckets`: a **time-indexed ring** (slot = second mod size) for the 60-second window                               | Fixed memory, O(1) per event, handles out-of-order events                               | Keep raw events and filter by time (memory grows with the rate)                                      |
| **Holds**: pause and hidden tab keep collecting data but do not notify; release bumps the version once                   | Nothing is lost, nothing renders when nobody looks, one catch-up render                 | Unsubscribe while hidden and resync from a snapshot on return (loses the per-second history)         |
| `useLiveValue` = `useSyncExternalStore` + per-version snapshot cache + throttled subscribe                               | KPI tiles render once per second, the feed 5 times per second, and the data stays exact | Zustand `useStore` with a selector (no throttle; a new object per call loops)                        |
| **LTTB** downsampling to about one point per pixel                                                                       | 10,080 points become ~600 while peaks survive                                           | Every n-th point (drops spikes) or server-side rollups (better for bandwidth)                        |
| Summary polled every 15 s with `keepPreviousData`; history cached 60 s                                                   | Server state belongs in TanStack Query; no flash of skeletons on range change           | Push KPI updates over the socket and write them into the cache                                       |
| Range, metric and naive mode in the **URL**                                                                              | Shareable, survives refresh, back button works                                          | Local state (lost on refresh)                                                                        |
| Event rate slider writes the mock's dev setting through the API                                                          | The app never imports mock code; the dev panel and the slider share one cache key       | A client-only throttle (would not change what the server sends)                                      |
| Render meter counts commits in an effect; FPS from a rAF loop                                                            | Works in production builds; measuring does not cause renders                            | React `<Profiler onRender>` (does not run in production builds)                                      |

## 4. File map

| File                                            | Read it for                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `index.ts`                                      | The feature manifest: lazy route, permission `dashboard:read`                                       |
| `routes/LiveDashboardRoute.tsx`                 | Composition root: create the runtime once, start the pipeline, lay out widgets                      |
| `live-pipeline.ts`                              | **The core**: socket -> parse -> batcher -> store; naive mode; snapshot resync                      |
| `store.ts`                                      | Zustand vanilla store, mutable ring buffers + version, holds and catch-up                           |
| `selectors.ts`                                  | Derived values (rates, newest-first feed, city counts); why selectors must return fresh values      |
| `hooks/useLiveValue.ts`                         | `useSyncExternalStore` with a cached snapshot and a throttled subscription                          |
| `hooks/useLivePipeline.ts`                      | Effects that own the subscription, `flushSync` in naive mode, `visibilitychange`, render counting   |
| `hooks/useDashboardSearch.ts`                   | URL state parsed with zod `.catch()` defaults                                                       |
| `runtime.ts`                                    | Store + meter in context (store in context, not state)                                              |
| `api.ts`                                        | Query key factory, `queryOptions`, `refetchInterval`, `keepPreviousData`, the dev-settings mutation |
| `charts/echarts.ts`                             | Modular ECharts import (tree-shaking) and the seam tests replace                                    |
| `charts/useEChart.ts`                           | Imperative library inside React: init, resize, theme colours from CSS variables, dispose            |
| `components/LiveLineChart.tsx`                  | Streaming chart updated from a store subscription                                                   |
| `components/ChannelBars.tsx`                    | Throttling inside a subscription; a text alternative for a canvas                                   |
| `components/EventFeed.tsx`                      | Virtualization, freeze on pause, "N new events" pill, no `aria-live` flood                          |
| `components/KpiTiles.tsx`                       | Stream state + server state in one row; accessible deltas                                           |
| `components/HistoryChart.tsx`                   | LTTB with `useMemo`, width from `ResizeObserver`, "points in vs drawn"                              |
| `components/TopCitiesTable.tsx`                 | Accessible table; one query shared by two components                                                |
| `components/ConnectionBanner.tsx`               | Every connection state visible; `role="status"`                                                     |
| `components/PerfMeter.tsx`, `lib/perf-meter.ts` | Measuring FPS, long frames and renders honestly                                                     |
| `lib/format.ts`                                 | `Intl` formatters cached per language; UTC in, local time out                                       |
| `packages/domain/src/live-dashboard/`           | API schemas, `lttb`, `SecondBuckets`, snapshot schema, `percentChange` (pure, unit tested)          |
| `packages/mock-server/src/live-dashboard/`      | `/api/metrics/summary` and `/api/metrics/timeseries`; history as a pure function of time            |
| `__tests__/live-pipeline.test.ts`               | Fake timers, fake socket: one update per batch, holds, reconnect + resync                           |
| `__tests__/LiveDashboard.test.tsx`              | The whole page with MSW, a fake realtime client and a fake chart                                    |
| `apps/portal/e2e/live-dashboard.spec.ts`        | Real browser: stream, pause, reconnect, axe, Arabic                                                 |

## 5. Interview questions

**1. A WebSocket sends 500 messages per second. How do you show them in React without freezing the page?**
Never call `setState` once per message. Push each message into a buffer and flush the buffer once
per animation frame, so the store (and React) updates at most about 60 times a second with the whole
batch. Keep the data in a fixed-size ring buffer so memory does not grow. Draw fast-moving charts
imperatively (`chart.setOption`) from a store subscription instead of through React props. Throttle
the parts people read, like KPI tiles, to about once per second.
_Pocket:_ "Buffer, flush once per frame, ring buffer for memory, imperative charts, throttle what humans read."

**2. Why does `setState` per message hurt, if React 18 batches updates automatically?**
Automatic batching only merges updates made in the same task. Socket messages often arrive in
separate tasks, so each one can still cause its own render and commit. Each render also reruns
selectors, list diffing and chart updates. Naive mode in this feature uses `flushSync` to make the
cost visible: the meter shows renders per second equal to messages per second and the frame rate
drops. Batching makes the work per frame constant.
_Pocket:_ "Batching only helps inside one task; a socket gives you many tasks, so batch yourself."

**3. How do you detect lost messages and recover?**
The server gives every message a per-topic sequence number. The client remembers the last one; a
jump from 41 to 43 means 42 was lost, and an old or repeated number is dropped. On a gap, and after
every reconnect, the client asks for a snapshot: the full current state. The store then adopts the
server's totals instead of trying to replay the missing events. Here, `RealtimeClient` does the seq
check and `store.reset` applies the snapshot and counts a resync.
_Pocket:_ "Number every message, treat a gap as 'my state is wrong', and resync from a snapshot."

**4. How should a client reconnect?**
With exponential backoff and jitter: wait 0.5 s, 1 s, 2 s and so on up to a cap, with randomness so
thousands of clients do not reconnect at the same moment after a server restart. A heartbeat (ping
and pong with a timeout) detects "half-open" sockets that look open but carry nothing. After the
reconnect, re-subscribe to every topic and request a snapshot. The UI must show the state:
reconnecting banner, then a "resynced" note.
_Pocket:_ "Backoff with jitter, heartbeat for half-open sockets, then resubscribe and resync."

**5. Why does the store mutate a ring buffer instead of using immutable updates?**
Immutable updates mean copying the buffer on every change; for 1,000 events at 60 updates a second
that is more work than the rendering itself. So the buffers are mutable, private to the store, and a
`version` number changes with each batch. Components subscribe to the version and read the data when
it moves. The danger is a selector that returns the same mutable object: React compares with
`Object.is` and sees no change, so selectors return fresh copies once per version.
_Pocket:_ "Mutate the hot buffer in place, publish a version, copy only at the edge."

**6. What does `useSyncExternalStore` give you, and what is its most common bug?**
It is the React 18+ way to read an external mutable source (a store, a browser API) safely with
concurrent rendering: React subscribes, reads a snapshot, and re-renders when the snapshot changes,
without tearing. The common bug is a `getSnapshot` that returns a new object or array every call:
React thinks the value always changed and re-renders in a loop. Cache the snapshot (here, per store
version) and return the same reference until the source really changes.
_Pocket:_ "External stores go through useSyncExternalStore; getSnapshot must return a cached value."

**7. What is LTTB and when would you not use it?**
Largest-Triangle-Three-Buckets reduces a long series to N points for drawing. It keeps the first and
last points and, in each bucket, the point that forms the largest triangle with the previous chosen
point and the next bucket's average, so peaks and turns survive. It is O(n). It keeps the visual
shape, not the statistics: sums and averages of the output are wrong, so for "total per hour" you
aggregate instead, and for "every spike matters" you use min/max per bucket.
_Pocket:_ "LTTB keeps the shape with one point per pixel; it is for drawing, not for maths."

**8. Canvas or SVG for charts? What about accessibility?**
SVG creates a DOM node per mark: easy to style and inspect, but slow with thousands of points or
frequent updates. Canvas draws pixels: fast for many points and streaming, but it is one opaque
image. So a canvas chart needs a text alternative: a role and label, a hidden list of values, or the
same numbers elsewhere (here, KPI tiles and a hidden per-channel list). Live regions must be polite
and rare; announcing every event would make a screen reader unusable.
_Pocket:_ "Canvas for many or fast points, SVG for small interactive charts, and always a text alternative."

**9. What happens to a real-time UI when the tab is hidden?**
Browsers pause `requestAnimationFrame` and slow timers in hidden tabs, so a rAF-based batch waits
and the buffer must have a size limit. Rendering while hidden is wasted work anyway. Here a
`visibilitychange` listener puts the store on hold: data keeps flowing into the ring buffers, no
subscriber is told. When the tab returns, one version bump redraws everything and a note says how
many events were caught up.
_Pocket:_ "Pause drawing in hidden tabs, keep collecting into bounded buffers, catch up in one render."

**10. How do you test reconnect and batching logic?**
Make time and transport injectable. The pipeline takes a `Scheduler`, so tests use `setTimeout`
with fake timers and advance exactly one batch window, then assert "one store update for 100
messages". The real `RealtimeClient` takes a socket factory, so a fake socket can open, deliver
messages with a seq gap, close, and the test checks that a snapshot was requested and the store
counted a resync. No real network, no sleeps, no flaky waits.
_Pocket:_ "Inject the clock and the socket; then timing logic is a fast, exact unit test."

**11. Which state goes where on this page?**
The event stream is feature-local interactive state in a Zustand store, because it changes many
times per second and components need fine-grained subscriptions. Summary and history are server
state in TanStack Query: cached, refetched, cancelled. Range, metric and naive mode are URL state,
so a link reproduces the view. The event rate is a server setting, also in TanStack Query, shared
with the dev panel by key. Derived values like rates are computed in selectors, never stored.
_Pocket:_ "Stream in Zustand, server data in Query, view settings in the URL, derived values computed."

**12. How do you prove an optimisation worked?**
Measure before and after, in the same environment, with numbers the code produces. This page has a
meter: frames per second and long frames from a rAF loop, renders per second counted in effects,
store updates and messages per second from the store counters. Switch naive mode on at a high rate
and the numbers change in front of you. For deeper work use the browser Performance panel and the
React Profiler in a development build.
_Pocket:_ "No invented numbers: measure the same thing before and after, in the real browser."

## 6. Try it

1. **Feel the difference.** Open the dashboard, set the event rate to 400/s and switch naive mode on.
   Watch FPS, long frames and renders per second in the meter. Then switch it off. Next, change
   `BATCH_MAX_WAIT_MS` in `live-pipeline.ts` to `250` and see "events per store update" grow and the
   chart move in steps.
2. **Break the selector.** In `selectors.ts`, make `selectCityCounts` return `state.data.byCity`
   itself (as a record you build once). The live column of the city table stops updating. Explain
   why with `Object.is`, then restore it. Add a test for it in `__tests__/live-pipeline.test.ts`.
3. **Change the downsampler.** Add an "every n-th point" sampler next to `lttb` in
   `packages/domain/src/live-dashboard/lttb.ts`, add a toggle in `HistoryChart.tsx`, and compare the
   error-rate spikes on the 7-day range. Write a unit test that shows a spike surviving LTTB but not
   the naive sampler (one already exists to copy from).
