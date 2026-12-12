/**
 * WHAT   Study cards for the Live dashboard screen (/live).
 * WHY    Omar can revise real-time React (batching, ring buffer, useSyncExternalStore, reconnect,
 *        resync, ECharts, LTTB) from short cards while he watches the page move.
 * TOPIC  WebSocket streaming, external stores, performance, server state vs client state.
 * HOW    One `StudyPage`. REST calls are listed with their real paths; WebSocket messages use
 *        method `WS` and the message type as `path`. Every path and file was checked.
 * SEE    docs/walkthrough/06-live-dashboard.md
 */
import type { StudyPage } from './types.ts';

const FEATURE = 'apps/portal/src/features/live-dashboard';

export const pages: readonly StudyPage[] = [
  {
    id: 'live-dashboard',
    chapter: 6,
    title: 'Live dashboard (real-time)',
    routes: ['/live'],
    summary:
      'A live dashboard shows what customers do right now: a rate chart, a feed, counts per channel, plus history from normal requests. The hard part is not charts. It is staying fast with hundreds of messages a second, and staying correct when the connection drops or a message is lost.',
    screen: [
      {
        name: 'Connection banner (reconnecting, paused, caught up, resynced)',
        component: 'ConnectionBanner',
        file: `${FEATURE}/components/ConnectionBanner.tsx`,
        note: 'role="status" messages driven by connection status and store holds.',
      },
      {
        name: 'Controls: rate slider, time range, Pause, Naive, Drop connection',
        component: 'ControlsBar',
        file: `${FEATURE}/components/ControlsBar.tsx`,
        note: 'The teaching controls. Range and Naive are URL state.',
      },
      {
        name: 'KPI tiles (1 live, 3 from the server)',
        component: 'KpiTiles',
        file: `${FEATURE}/components/KpiTiles.tsx`,
        note: 'Live tile reads the store (1 s throttle). Others come from GET /metrics/summary.',
      },
      {
        name: 'Events per second (last 60 s)',
        component: 'LiveLineChart',
        file: `${FEATURE}/components/LiveLineChart.tsx`,
        note: 'ECharts updated with setOption, no React render per message.',
      },
      {
        name: 'Events by channel',
        component: 'ChannelBars',
        file: `${FEATURE}/components/ChannelBars.tsx`,
        note: 'Bar chart plus a hidden text list for screen readers; at most every 250 ms.',
      },
      {
        name: 'Live events feed',
        component: 'EventFeed',
        file: `${FEATURE}/components/EventFeed.tsx`,
        note: 'Virtualized, newest first, keeps 1,000. Scroll down and it freezes with a "N new events" pill.',
      },
      {
        name: 'Performance meter',
        component: 'PerfMeter',
        file: `${FEATURE}/components/PerfMeter.tsx`,
        note: 'FPS, renders/s, store updates/s, messages/s, gaps, reconnects.',
      },
      {
        name: 'History chart (LTTB downsampling)',
        component: 'HistoryChart',
        file: `${FEATURE}/components/HistoryChart.tsx`,
        note: 'Server time series cut to about one point per pixel.',
      },
      {
        name: 'Top cities table',
        component: 'TopCitiesTable',
        file: `${FEATURE}/components/TopCitiesTable.tsx`,
        note: 'Server numbers plus a live column counted from the socket.',
      },
    ],
    tryIt: [
      {
        id: 'open-live',
        action: 'Sign in as admin and open Live dashboard.',
        notice:
          'Header badge "Live connection: Live". The request log shows summary, timeseries and dev/settings, plus WS welcome, subscribe and snapshot.',
      },
      {
        id: 'raise-rate',
        action: 'Drag the Event rate slider to about 300 and let go.',
        notice:
          'One PUT /dev/settings on release. In the meter, messages/s goes near 300 but store updates/s stays small and "Events per store update" grows. That is batching.',
      },
      {
        id: 'naive',
        action: 'Switch Naive mode on and wait 5 seconds.',
        notice:
          'URL gets ?naive=1. FPS falls, widget renders/s jumps, events per store update becomes 1. Switch it off to compare.',
      },
      {
        id: 'drop',
        action: 'Press Drop connection.',
        notice:
          'POST /dev/disconnect returns {closed: 1}. Banner "Connection lost. Reconnecting…", then it comes back. Reconnects (total) goes up by 1.',
      },
      {
        id: 'drop-rate',
        action: 'Developer panel: set Dropped live events to about 20% at rate 60. Then set it back to 0.',
        notice:
          '"Sequence gaps" climbs, each gap sends a WS snapshot, and the banner says "Resynced from a server snapshot…".',
      },
      {
        id: 'pause',
        action: 'Press Pause dashboard, wait, then Resume.',
        notice: 'Events are still collected (messages/s stays high) but renders drop. Banner "Caught up on N events…".',
      },
      {
        id: 'feed-scroll',
        action: 'Scroll down a little in the feed.',
        notice: 'The feed freezes and a pill shows "N new events". Press it to go back to the top.',
      },
      {
        id: 'range',
        action: 'Change Time range to 24 hours, then the history metric to Error rate.',
        notice:
          'URL gets ?range=24h and ?metric=errorRate. New GET summary and timeseries; old numbers stay until the new ones arrive.',
      },
    ],
    requests: [
      {
        method: 'GET',
        path: '/metrics/summary',
        when: 'You open the page, change the time range, or every 15 s.',
        permission: 'dashboard:read',
        sends: 'Query ?range= (15m, 1h, 24h or 7d).',
        returns:
          '{range, generatedAt, kpis{events, activeProfiles, matchRate, errorRate: {value, previous}}, byChannel, topCities[8]}',
        cache: "['live-dashboard','summary',{range}], staleTime 15 s, refetchInterval 15 s, keepPreviousData",
        explain:
          'Server state, so TanStack Query. keepPreviousData keeps the old numbers on screen while the new range loads. Polling pauses in a background tab. A bad range gets 400.',
      },
      {
        method: 'GET',
        path: '/metrics/timeseries',
        when: 'You open the page, change the range or change the history metric.',
        permission: 'dashboard:read',
        sends: 'Query ?metric= and ?range= (no resolution).',
        returns: '{metric, range, resolution, points: [[ms, value], …]}. 1h gives 3,600 points; 24h gives 8,640.',
        cache: "['live-dashboard','timeseries',{metric,range}], staleTime 60 s, keepPreviousData",
        explain:
          'The server sends raw points. The client downsamples with LTTB. Over 20,000 points the server answers 400 too_many_points.',
      },
      {
        method: 'GET',
        path: '/dev/settings',
        when: 'You open the page (the slider needs the current rate).',
        permission: null,
        sends: 'Nothing.',
        returns: '{latencyMinMs, latencyMaxMs, errorRate, eventRate, dropRate}. Defaults 150, 600, 0, 20, 0.',
        cache: 'appKeys.devSettings(): same key as the Developer panel.',
        explain:
          'One cache key means the slider and the Developer panel always agree. Dev endpoints skip the fake latency.',
      },
      {
        method: 'PUT',
        path: '/dev/settings',
        when: 'You release the Event rate slider.',
        permission: null,
        sends: '{eventRate}',
        returns: 'The full settings object.',
        cache: 'The answer is written into the same key with setQueryData.',
        explain:
          'The slider draft is local state while you drag. Only on release do we send one request, so dragging does not flood the server.',
      },
      {
        method: 'POST',
        path: '/dev/disconnect',
        when: 'You press Drop connection.',
        permission: null,
        sends: '{}',
        returns: '{closed: <number of sockets closed>}, e.g. {"closed":1}.',
        cache: 'None (a mutation).',
        explain:
          'It makes the mock close every socket with code 4000 so you can watch the reconnect and resync repair.',
      },
      {
        method: 'WS',
        path: '/ws/events',
        when: 'The socket opens after sign-in, closes, or reconnects.',
        permission: null,
        sends: 'Nothing: this is the connection itself.',
        returns: 'The server sends welcome after it opens.',
        cache: 'RealtimeClient is an external store; status is read with useSyncExternalStore.',
        explain: 'One shared socket for the whole app, mocked by MSW. Messages for the events topic are sent over it.',
      },
      {
        method: 'WS',
        path: 'welcome',
        when: 'The socket opens after sign-in (/ws/events).',
        permission: null,
        sends: 'Nothing (server to browser).',
        returns: '{type: "welcome", connectionId}',
        cache: 'Not cached. Status is read with useSyncExternalStore.',
        explain:
          'The socket is mocked by MSW, so there is no real network connection. One shared client serves all widgets.',
      },
      {
        method: 'WS',
        path: 'subscribe',
        when: 'The first listener of topic "events" is added, and again after every reconnect.',
        permission: null,
        sends: '{type: "subscribe", topics: ["events"]}',
        returns: 'Nothing directly; events then arrive.',
        cache: 'Client keeps the listener list per topic.',
        explain:
          'First listener sends subscribe, last sends unsubscribe. Many widgets, one socket. After a reconnect it re-sends for every topic.',
      },
      {
        method: 'WS',
        path: 'snapshot',
        when: 'Right after subscribe, after a reconnect, and after a seq gap.',
        permission: null,
        sends: '{type: "snapshot", topic: "events"} (browser asks).',
        returns: '{type: "snapshot", topic, seq, data: {totalEvents, byChannel, byType, recent[]}}',
        cache: 'store.reset(snapshot) replaces the feed and totals.',
        explain: 'A snapshot is the full current state. It is how the client repairs itself after any loss.',
      },
      {
        method: 'WS',
        path: 'event',
        when: 'The mock simulator ticks every 100 ms (eventRate x 0.1 events per tick), topic "events".',
        permission: null,
        sends: 'Nothing (server to browser).',
        returns:
          '{type: "event", topic: "events", seq, sentAt, payload: {id, customerId, type, channel, city, occurredAt, properties}}',
        cache: 'Parsed, batched per animation frame, then pushed into the ring buffer store.',
        explain:
          'seq starts at 1 per connection. A jump (41 then 43) means a lost message, so the client asks for a snapshot. Bad payloads are counted, not thrown.',
      },
      {
        method: 'WS',
        path: 'ping',
        when: 'Every 15 s from the client (heartbeat).',
        permission: null,
        sends: '{type: "ping", at}',
        returns: 'The server answers with pong.',
        cache: 'None.',
        explain:
          'If no pong comes within 5 s the client closes the socket (code 4001) and repairs. This catches half-open sockets that look open but carry nothing.',
      },
      {
        method: 'WS',
        path: 'pong',
        when: 'Right after a ping.',
        permission: null,
        sends: 'Nothing (server to browser).',
        returns: '{type: "pong", at}',
        cache: 'None.',
        explain: 'Proof the connection is alive. It clears the 5 s timeout.',
      },
    ],
    state: [
      {
        what: 'Time range, history metric, naive mode',
        home: 'url',
        why: '?range=, ?metric=, ?naive=1 make the view shareable and survive refresh and Back. Defaults are removed from the URL.',
      },
      {
        what: 'Summary, time series, dev settings',
        home: 'tanstack-query',
        why: 'Server state: caching, abort, refetch, retry.',
      },
      {
        what: 'Feed (last 1,000), per-second counts, channel and city counts',
        home: 'zustand',
        why: 'Vanilla store from createLiveStore() in context. Mutated in place in ring buffers; views redraw when version changes.',
      },
      {
        what: 'version, holds (pause, hidden tab), caughtUp, resyncs',
        home: 'zustand',
        why: 'Small values views can select.',
      },
      {
        what: 'Connection status',
        home: 'external-store',
        why: 'Lives inside the WebSocket client, read with useSyncExternalStore (useRealtimeStatus). The socket is outside React.',
      },
      {
        what: 'FPS and render counters',
        home: 'ref',
        why: 'createPerfMeter() uses plain mutable counters, so measuring does not cause renders. PerfMeter copies them to state every 500 ms.',
      },
      {
        what: 'LTTB-downsampled history series',
        home: 'derived',
        why: 'Computed in useMemo from the server points and the chart width. Never stored.',
      },
      {
        what: 'Slider draft value',
        home: 'local-state',
        why: 'Matters only until you let go.',
      },
      {
        what: 'Feed "frozen" snapshot',
        home: 'local-state',
        why: 'A local view choice in EventFeed.',
      },
      {
        what: 'Latest naive flag in the pipeline (naiveRef)',
        home: 'ref',
        why: 'Toggling must not unsubscribe and resubscribe.',
      },
    ],
    flows: [
      {
        title: 'A live event reaches the screen (batched)',
        steps: [
          'The simulator timer creates events and calls publish("events", event); each gets a seq.',
          'The client handleMessage parses JSON with ServerMessageSchema and checks seq.',
          'The pipeline validates the payload with CustomerEventSchema.safeParse (bad ones are counted).',
          'The batcher collects events and flushes once per animation frame (or at 1,000 items).',
          'store.addMany pushes into the ring buffer, per-second buckets and counters, then bumps version ONCE.',
          'LiveLineChart and ChannelBars call chart.setOption directly. Feed and tiles use useLiveValue (useSyncExternalStore, throttled).',
        ],
      },
      {
        title: 'Connection drops, then repairs',
        steps: [
          'Drop connection sends POST /dev/disconnect; the server closes sockets with code 4000.',
          'The client moves to "reconnecting" and the banner shows.',
          'scheduleReconnect waits backoffDelay: exponential from 500 ms to 15 s with equal jitter.',
          'On open it re-sends subscribe and snapshot for every topic and restarts the heartbeat.',
          'onSnapshot flushes the batcher, then store.reset replaces feed and totals.',
          'Banner says "Resynced…".',
        ],
      },
      {
        title: 'Change the time range',
        steps: [
          'Select calls setRange("24h"), which writes ?range=24h with replace: true.',
          'KpiTiles, TopCitiesTable and HistoryChart build new query keys.',
          'TanStack Query sends GET summary and timeseries; keepPreviousData holds the old numbers.',
          'HistoryChart measures width with ResizeObserver and runs lttb(points, threshold) in useMemo.',
          'chart.setOption({series:[{id:"history", data}]}) draws about one point per pixel.',
        ],
      },
    ],
    patterns: [
      {
        name: 'Batching per animation frame',
        file: 'packages/domain/src/batching/batcher.ts',
        why: 'At most one store update per painted frame, however many messages arrive.',
      },
      {
        name: 'Naive mode as a teaching switch (flushSync per message)',
        file: `${FEATURE}/hooks/useLivePipeline.ts`,
        why: 'Shows the cost of one render per message next to the batched version.',
      },
      {
        name: 'Ring buffer + mutable data + version number',
        file: `${FEATURE}/store.ts`,
        why: 'No copying 1,000 items 60 times a second. The mutation stays inside one file.',
      },
      {
        name: 'useSyncExternalStore with cached snapshot and throttle',
        file: `${FEATURE}/hooks/useLiveValue.ts`,
        why: 'Tear-free reads from outside React. getSnapshot must return the same object until version moves.',
      },
      {
        name: 'Connection state machine',
        file: 'apps/portal/src/shared/realtime/connection-machine.ts',
        why: 'A TRANSITIONS table makes impossible states impossible.',
      },
      {
        name: 'Sequence numbers, snapshot resync, backoff with jitter, heartbeat',
        file: 'apps/portal/src/shared/realtime/realtime-client.ts',
        why: 'Detect loss, drop duplicates, repair, and avoid many clients retrying at the same instant.',
      },
      {
        name: 'Imperative ECharts updates with series id',
        file: `${FEATURE}/charts/useEChart.ts`,
        why: 'setOption merges by series id; animation is off so tweens do not fight the stream. ECharts is imported by module to keep the chunk small.',
      },
      {
        name: 'LTTB downsampling',
        file: 'packages/domain/src/live-dashboard/lttb.ts',
        why: 'Keeps peaks while cutting 10,000 points to about 600.',
      },
      {
        name: 'Virtualized feed',
        file: `${FEATURE}/components/EventFeed.tsx`,
        why: 'Only visible rows exist in the DOM. Stable getItemKey and aria-posinset.',
      },
      {
        name: 'URL state with schema fallback',
        file: `${FEATURE}/hooks/useDashboardSearch.ts`,
        why: '?range=2y falls back to 1 hour because the zod schema uses .catch(default).',
      },
    ],
    roles: [
      { role: 'admin', sees: 'Full page. Slider and Drop connection work (checked in the browser).' },
      {
        role: 'marketer',
        sees: 'Same page: the role has dashboard:read. Not run in the browser; from ROLE_PERMISSIONS.',
      },
      {
        role: 'analyst',
        sees: 'Same page: dashboard:read. Not run in the browser; from ROLE_PERMISSIONS.',
      },
      {
        role: 'viewer',
        sees: 'Same page, no buttons disabled, no data masked. Dev endpoints use permission null, so any signed-in role can use them.',
      },
    ],
    tests: [
      {
        action: 'Developer panel: latency 2,000 to 5,000 ms, then reload.',
        expect: 'KPI tiles and history show skeletons; the live feed is unaffected because it uses the socket.',
      },
      {
        action: 'Set Error rate to 100% and change the range.',
        expect: 'KPI tiles show "—" with a Retry button; the live feed keeps working.',
      },
      {
        action: 'Set rate to 1 per second, then 500 per second.',
        expect: 'At 1/s the line chart is spiky. At 500/s batched stays smooth and naive collapses.',
      },
      {
        action: 'Press Drop connection several times quickly.',
        expect: 'Status goes Live, Reconnecting, Live. Reconnects (total) counts only successful reconnects.',
      },
      {
        action: 'Switch to another browser tab for 10 seconds and come back.',
        expect: 'A banner says how many events you missed. The feed is already up to date.',
      },
      {
        action: 'Open /live?range=2y, then /live?range=7d&metric=errorRate&naive=1.',
        expect: '2y falls back to 1 hour. The second link restores the exact view.',
      },
      {
        action: 'Switch to Arabic and tab through the controls.',
        expect:
          'Layout mirrors but charts stay left-to-right on purpose. Every control is reachable with the keyboard.',
      },
    ],
    sayIt: [
      {
        question: 'How do you handle hundreds of messages per second in React?',
        answer:
          'I do not call setState per message. Messages go into a buffer; once per animation frame I flush the batch into a store with one update. Charts update imperatively. Naive mode and the meter show the difference: about 300 events/s stays at 60 FPS batched and falls to a few FPS naive.',
      },
      {
        question: 'What if the connection drops or a message is lost?',
        answer:
          'Every event has a per-topic sequence number. If it jumps, the client asks for a snapshot and replaces its state. On reconnect it does the same. Reconnect uses exponential backoff with jitter, and ping/pong finds dead sockets.',
      },
      {
        question: 'Why a mutable ring buffer in a Zustand store?',
        answer:
          'Copying 1,000 items 60 times a second costs more than the render. I mutate in place, keep that inside one file, and publish a version number. Views redraw when the version moves.',
      },
      {
        question: 'Why useSyncExternalStore?',
        answer:
          'The socket and store live outside React. It reads them without tearing in concurrent rendering. The snapshot must be cached per version or React loops. I throttle the subscription, not the data.',
      },
      {
        question: 'How do you draw 10,000 points?',
        answer:
          'The server returns raw points; the client downsamples with LTTB to about one per pixel. LTTB keeps peaks, so error spikes survive. It runs in useMemo, only when data or width change.',
      },
      {
        question: 'Server state or client state here?',
        answer:
          'KPIs, history and settings are server state in TanStack Query. The live stream is client state in a store. View settings are in the URL so a link reproduces the view.',
      },
      {
        question: 'Why jitter in the backoff?',
        answer:
          'If a server restarts, every client would retry at the same moment. Jitter spreads them out. I use equal jitter: half fixed, half random.',
      },
    ],
    files: [
      {
        path: `${FEATURE}/live-pipeline.ts`,
        why: 'Socket to batcher to store, and Naive mode. The heart of the page.',
      },
      {
        path: `${FEATURE}/store.ts`,
        why: 'Ring buffers, addMany, reset, holds and the version number.',
      },
      {
        path: 'apps/portal/src/shared/realtime/realtime-client.ts',
        why: 'Subscribe by topic, seq and gap detection, reconnect, heartbeat. Read with connection-machine.ts.',
      },
      {
        path: 'packages/mock-server/src/realtime/simulator.ts',
        why: 'The server side: topics, seq, drop rate and snapshots.',
      },
      {
        path: `${FEATURE}/hooks/useLiveValue.ts`,
        why: 'Throttled useSyncExternalStore with a cached snapshot.',
      },
    ],
    walkthrough: 'docs/walkthrough/06-live-dashboard.md',
  },
];
