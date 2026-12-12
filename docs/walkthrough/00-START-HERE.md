# Atlas CDP walkthrough: start here

This guide walks you through the app **page by page**. For each page it tells you what you see,
which components draw it, which requests go to the back end and what comes back, where the state
lives, which patterns are used, and what to say in an interview.

Read it **next to the running app**, not alone. Click as you read.

> **Faster: use the Study panel.** In the running app, press the **Study** button in the header
> (or **Alt+Shift+S**). A panel opens beside the page with short cards for the page you are on,
> a live log of every API call with its explanation, and interview flashcards. "Full guide /
> print to PDF" opens all of it on one page (`/study`). This chapter is the long form.

## How to set up your screen

1. Start the app locally (VS Code terminal, in the project folder):

   ```powershell
   pnpm.cmd dev
   ```

   Then open `http://localhost:5173/atlas-cdp/`. You can also use the live site:
   <https://omarradwann.github.io/atlas-cdp/>.

2. Put the app on one half of the screen and this guide on the other half (VS Code Markdown
   preview: `Ctrl+Shift+V`, or read it on GitHub).
3. Open Chrome DevTools (`F12`) → **Network** tab:
   - Type `/api/` in the filter box to see only back-end calls.
   - Click **WS** to see the WebSocket. Click the `events` row → **Messages** to see each message.
   - Tick **Preserve log** so requests stay when the page changes.
   - Click a request → **Payload** (what we sent) and **Preview** (what came back).

## The big picture in one diagram

```mermaid
flowchart LR
  UI[React pages and components] --> Q[TanStack Query hooks]
  Q --> HC[HttpClient<br/>adds Bearer token, parses errors]
  HC -->|fetch /atlas-cdp/api/...| SW[MSW service worker<br/>mockServiceWorker.js]
  SW --> H[Mock handlers<br/>packages/mock-server]
  H --> MW[apiRoute middleware<br/>latency, failures, permission check]
  MW --> DB[(In-memory data<br/>made with faker, fixed seed)]
  UI <-->|WebSocket /ws/events| RC[RealtimeClient] <--> WS[MSW ws.link handler]
```

There is **no real server**. GitHub Pages only serves static files. So the app starts a **mock
back end inside your browser** using MSW (Mock Service Worker):

- A service worker (`mockServiceWorker.js`) sits between the page and the network. When the app
  calls `fetch('/atlas-cdp/api/customers')`, the worker catches the call and a **handler** in
  [packages/mock-server](../../packages/mock-server/src) answers it, like a real server would.
- The app code does not know it is a mock. It uses real `fetch`, real headers, real status codes.
  To use a real back end, you would change the base URL and stop loading the mock. That is why we
  chose MSW over a fake API object.
- Every handler goes through one middleware,
  [api-route.ts](../../packages/mock-server/src/middleware/api-route.ts). It:
  1. waits a random **latency** (150–600 ms by default), so loading states are real;
  2. can **fail on purpose**: add `?fail=500` (or `?fail=network`) to a request, or set an error
     rate in the Dev panel;
  3. reads the `Authorization: Bearer <token>` header and checks the **permission** for that
     endpoint. No session → `401`. Wrong role → `403`.
- The data is made with faker using a **fixed seed**, so the same customers appear every time.

## "Why do I see so many requests?"

We measured this on 2026-12-12. There are three different things in the Network tab:

| Where | What you see | Why |
|---|---|---|
| **Local dev** (`pnpm.cmd dev`) | About **229 requests** on the first page. Only **2** are API calls (`GET /api/flags`, `GET /api/session`). The rest are source files. | Vite does not bundle in dev. It sends each source file (`.ts`, `.tsx`) and each library as its own file, so a change can reload just that file (HMR). This is normal and only happens in dev. |
| **Live site, first load** | Before today's fix: **72 requests**, of which 49 were the first-page JS files (one tiny file per icon or Radix part). After the fix: **9 first-page files**. | The production build splits code into chunks. Too many tiny chunks means many small requests. We added a `vendor` chunk group in [vite.config.ts](../../apps/portal/vite.config.ts) for the small shared libraries. |
| **Live site, after sign-in** | Only **3** requests: `POST /api/session`, the `HomePage` JS file, the icon. | Each page's code loads only when you open it (lazy routes). |

Two more things that look strange but are correct:

- **A 404 on the first request of a deep link** on the live site (for example
  `/atlas-cdp/sign-in`). GitHub Pages has no route for it, so it serves `404.html`. That page
  redirects to `/?/sign-in`, and the app restores the real URL. This is the usual trick for
  single-page apps on GitHub Pages.
- **`mockServiceWorker.js`** and the MSW files (`browser-*.js`, `http-response-*.js`) load at
  start. That is the mock back end starting. In a real product they would not be there.
- **Some requests appear twice in local dev only.** For example `GET /api/pipelines`, `GET /api/pipelines/:id`, and on the
  Live dashboard the socket messages `subscribe`, `snapshot`, `unsubscribe`, `subscribe`, `snapshot`. This is React
  **Strict Mode**: in development React mounts each component, unmounts it and mounts it again, to find effects without a
  cleanup. So every effect runs twice. Each query passes an abort `signal`, so the first request is cancelled; each
  subscription is undone by its cleanup. We checked the production build (`pnpm.cmd build` + `vite preview`) on 2026-12-12:
  one `GET /api/pipelines`, one `GET /api/pipelines/pip_seed1`, and only `subscribe` + `snapshot` on the socket.
  No code change is needed.

## What a CDP is, in plain words

A **Customer Data Platform** collects data about customers from many places (website, mobile
app, store, CRM), joins it into **one profile per person**, and lets marketing teams use it.

| Term | Meaning | Where in Atlas |
|---|---|---|
| Event | One thing a customer did (page view, purchase) | Live dashboard |
| Profile / Customer 360 | Everything we know about one person, on one page | Customers |
| Identity resolution | Deciding that an email, a phone and a device belong to the same person | Identity graph |
| PII | Personal data (email, phone). Must be protected. | Masked for some roles |
| Consent | Whether the person agreed to be contacted on a channel | Customer 360 |
| Segment | A group of customers defined by rules ("UAE, spent > 500") | Segments, Co-pilot |
| Pipeline | Data flow: sources → transforms → destinations | Pipelines |

## The chapters

Read them in this order. Each one has the same parts: **Try it now**, **What is on the screen**,
**Requests**, **Component tree**, **Where the state lives**, **How it works**, **Patterns**,
**Roles**, **Things to test**, **Say it in the interview**, **Open these files first**.

1. [Sign in, roles, the app shell and Home](01-sign-in-shell-home.md): start, boot, sessions,
   permissions, sidebar, flags, language and theme.
2. [Customers and Customer 360](02-customers.md): big tables, filters in the URL, optimistic
   updates.
3. [Identity graph](03-identity-graph.md): React Flow vs canvas, Web Worker, 5,000 nodes.
4. [Segments and the Co-pilot](04-segments-copilot.md): recursive rule builder, undo, 409
   conflicts, sentence → segment.
5. [Pipelines](05-pipelines.md): React Flow editor, connection rules, autosave, live runs.
6. [Live dashboard](06-live-dashboard.md): WebSocket, batching per frame, reconnect.
7. [Learn hub and the Topics map](07-learn.md): lessons and the job-description checklist.

## The stack, and what each part does here

| Tool | Job in Atlas |
|---|---|
| React 19 + TypeScript (strict) | UI and types. No `any`. |
| Vite 8 (Rolldown) | Dev server and production build; code splitting. |
| React Router 8 | Pages, lazy routes, guards (sign-in, permissions). |
| TanStack Query | **Server data**: fetching, cache, retries, cancel, optimistic updates. |
| Redux Toolkit | **App-wide state** that changes rarely: session, flags, preferences. |
| Zustand | **Fast editor state** inside one feature: pipeline canvas, live event stream. |
| URL search params | **View state** you can share: filters, search, page, mode. |
| React Flow 13 | Node-and-edge canvases: pipelines, small identity graphs. |
| Canvas 2D + d3-force + Web Worker | Big identity graph (5,000 nodes). |
| ECharts | Live dashboard charts. |
| Tailwind v4 + Radix + cva (shadcn style) | Styling and accessible components. |
| react-hook-form + zod | Forms and validation; zod also checks API data. |
| i18next | English and Arabic, with RTL. |
| MSW | Mock back end (HTTP and WebSocket) in the browser and in tests. |
| Vitest + Testing Library, Playwright + axe | Unit/UI tests; browser tests and accessibility checks. |

## A 2–3 day study plan

**Day 1 (about 4 hours).** Read this page, then chapters 1 and 2 with the app open. For every
request in the tables, find it in the Network tab. Then open the "Open these files first" list for
each chapter and read the top comment (WHAT / WHY / HOW) of each file.

**Day 2 (about 4 hours).** Chapters 3, 4 and 5. These are the hard, interesting ones (React Flow,
Web Worker, undo/redo, 409 conflicts). Try every "Things to test" item.

**Day 3 (about 3 hours).** Chapters 6 and 7. Then open `/learn/topics` in the app and go line by
line: for each job-description line, say out loud where Atlas shows it. Finish with
[INTERVIEW-GUIDE.md](../INTERVIEW-GUIDE.md): the 60-second tour and the questions.

**The night before:** only the "Say it in the interview" sections of each chapter and the
60-second tour. Sleep.

## Honest framing

Atlas is a **study project** with invented data, built with an AI coding assistant and read and
tested by you. Say that plainly if asked. Your production experience comes from your real jobs;
Atlas shows you understand how these problems are solved. See "How to talk about Atlas honestly"
in [INTERVIEW-GUIDE.md](../INTERVIEW-GUIDE.md).
