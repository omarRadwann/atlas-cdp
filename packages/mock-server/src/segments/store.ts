/**
 * WHAT   The mock "segments table": saved segments with versions, kept in memory and in localStorage.
 * WHY    The builder needs a real server contract: create, read, update with a version check
 *        (409 on conflict), delete, and a way to simulate a teammate editing the same segment.
 * TOPIC  Optimistic concurrency control (version numbers); mock server state.
 * HOW    Each segment has a `version`. An update must send the version it started from; if the
 *        stored version is newer, the update is refused with a conflict, and nothing is lost.
 *        A successful update stores the new data and bumps the version by one.
 *        Stored data is re-validated with zod when it is loaded back from localStorage.
 * TRADE-OFF  Last-writer-wins would be simpler but silently loses work. Real-time merging
 *        (CRDTs) avoids conflicts but is far more complex than a rule builder needs.
 * SAY IT "Every write says which version it was based on, so the server can detect lost updates."
 * SEE    packages/mock-server/src/segments/handlers.ts, apps/portal/src/features/segments/hooks/useAutosave.ts
 */
import { makeSegmentId } from '@atlas/domain';
import {
  countConditions,
  segmentToText,
  SegmentSchema,
  type Segment,
  type SegmentDraft,
  type SegmentGroup,
  type SegmentSummary,
} from '@atlas/domain/segments';
import { z } from 'zod';
import { REFERENCE_DATE } from '../db/seed.ts';

const STORAGE_KEY = 'atlas.mock-segments';

/** localStorage in a browser, undefined in Node (tests). */
function browserStorage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

const at = (daysAgo: number) => new Date(REFERENCE_DATE.getTime() - daysAgo * 86_400_000).toISOString();

/** Fixed ids keep the seeded trees identical on every load (stable keys and tests). */
function seedSegments(): Segment[] {
  const goldDubai: SegmentGroup = {
    kind: 'group',
    id: 'seed1_root',
    op: 'and',
    not: false,
    children: [
      {
        kind: 'condition',
        id: 'seed1_c1',
        fieldType: 'enum',
        field: 'city',
        operator: 'in',
        value: ['Dubai', 'Abu Dhabi'],
      },
      {
        kind: 'condition',
        id: 'seed1_c2',
        fieldType: 'enum',
        field: 'tier',
        operator: 'in',
        value: ['gold', 'platinum'],
      },
    ],
  };
  const lapsedApp: SegmentGroup = {
    kind: 'group',
    id: 'seed2_root',
    op: 'and',
    not: false,
    children: [
      { kind: 'condition', id: 'seed2_c1', fieldType: 'enum', field: 'tags', operator: 'in', value: ['app-user'] },
      {
        kind: 'condition',
        id: 'seed2_c2',
        fieldType: 'date',
        field: 'lastSeenAt',
        operator: 'notInLastDays',
        value: 30,
      },
    ],
  };
  const shoppers: SegmentGroup = {
    kind: 'group',
    id: 'seed3_root',
    op: 'and',
    not: false,
    children: [
      {
        kind: 'condition',
        id: 'seed3_c1',
        fieldType: 'boolean',
        field: 'consent.email',
        operator: 'isTrue',
        value: null,
      },
      {
        kind: 'group',
        id: 'seed3_g1',
        op: 'or',
        not: false,
        children: [
          {
            kind: 'condition',
            id: 'seed3_c2',
            fieldType: 'event',
            field: 'event.purchase',
            operator: 'atLeast',
            value: 2,
            withinDays: 90,
          },
          {
            kind: 'condition',
            id: 'seed3_c3',
            fieldType: 'number',
            field: 'lifetimeValue',
            operator: 'gte',
            value: 5000,
          },
        ],
      },
    ],
  };
  return [
    {
      id: makeSegmentId('seg_1'),
      name: 'Gold shoppers in the Emirates',
      description: 'Gold and platinum members in Dubai or Abu Dhabi.',
      status: 'active',
      schedule: { kind: 'daily', hourUtc: 4 },
      root: goldDubai,
      version: 3,
      owner: 'Majid Marketer',
      size: null,
      createdAt: at(40),
      updatedAt: at(2),
    },
    {
      id: makeSegmentId('seg_2'),
      name: 'Lapsed app users',
      description: 'App users not seen for a month. Good for a win-back push.',
      status: 'draft',
      schedule: { kind: 'manual' },
      root: lapsedApp,
      version: 1,
      owner: 'Aisha Analyst',
      size: null,
      createdAt: at(12),
      updatedAt: at(12),
    },
    {
      id: makeSegmentId('seg_3'),
      name: 'Engaged email buyers',
      description: 'Email opt-in, and either repeat buyers or high lifetime value.',
      status: 'active',
      schedule: { kind: 'weekly', weekday: 1, hourUtc: 6 },
      root: shoppers,
      version: 2,
      owner: 'Dana Admin',
      size: null,
      createdAt: at(90),
      updatedAt: at(7),
    },
  ];
}

const StoredSchema = z.object({ nextId: z.number().int().min(1), items: z.array(SegmentSchema) });

interface State {
  nextId: number;
  items: Map<string, Segment>;
}

function fresh(): State {
  const items = seedSegments();
  return { nextId: items.length + 1, items: new Map(items.map((segment) => [segment.id, segment])) };
}

function load(): State {
  try {
    const raw = browserStorage()?.getItem(STORAGE_KEY);
    if (raw) {
      // Stored data is untrusted too (an old version of the app may have written it).
      const parsed = StoredSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return {
          nextId: parsed.data.nextId,
          items: new Map(parsed.data.items.map((segment) => [segment.id, segment])),
        };
      }
    }
  } catch {
    // Broken or blocked storage: start from the seed.
  }
  return fresh();
}

let state: State = load();

function persist(): void {
  try {
    browserStorage()?.setItem(STORAGE_KEY, JSON.stringify({ nextId: state.nextId, items: [...state.items.values()] }));
  } catch {
    // Ignore quota or privacy-mode errors; memory still works.
  }
}

/** Back to the seeded segments (tests). @example resetSegments() */
export function resetSegments(): void {
  state = fresh();
  try {
    browserStorage()?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

/** A list row for a segment. @example toSummary(segment) */
export function toSummary(segment: Segment): SegmentSummary {
  const { root, ...rest } = segment;
  return {
    ...rest,
    conditionCount: countConditions(root),
    summary: { en: segmentToText(root, 'en'), ar: segmentToText(root, 'ar') },
  };
}

/**
 * Segments whose name or description contains `q`, newest update first.
 * @example listSegments('gold')
 */
export function listSegments(q = ''): Segment[] {
  const needle = q.trim().toLowerCase();
  return [...state.items.values()]
    .filter((s) => !needle || s.name.toLowerCase().includes(needle) || s.description.toLowerCase().includes(needle))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One segment or null. @example getSegment('seg_1') */
export function getSegment(id: string): Segment | null {
  return state.items.get(id) ?? null;
}

/**
 * Stores a new segment, version 1.
 * @example createSegment(draft, 'Majid Marketer', new Date())
 */
export function createSegment(draft: SegmentDraft, owner: string, now: Date = new Date()): Segment {
  const id = makeSegmentId(`seg_${String(state.nextId)}`);
  state.nextId += 1;
  const segment: Segment = {
    ...draft,
    id,
    version: 1,
    owner,
    size: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  state.items.set(id, segment);
  persist();
  return segment;
}

export type UpdateOutcome =
  | { readonly kind: 'ok'; readonly segment: Segment }
  | { readonly kind: 'conflict'; readonly current: Segment }
  | { readonly kind: 'missing' };

/**
 * Updates a segment if `baseVersion` is still the latest. Otherwise reports a conflict.
 * @example updateSegment('seg_1', draft, 3)
 */
export function updateSegment(
  id: string,
  draft: SegmentDraft,
  baseVersion: number,
  now: Date = new Date(),
): UpdateOutcome {
  const current = getSegment(id);
  if (!current) return { kind: 'missing' };
  // The heart of optimistic concurrency: refuse writes based on an old version.
  if (current.version !== baseVersion) return { kind: 'conflict', current };
  const segment: Segment = { ...current, ...draft, version: current.version + 1, updatedAt: now.toISOString() };
  state.items.set(current.id, segment);
  persist();
  return { kind: 'ok', segment };
}

/** Deletes a segment; false when it did not exist. @example deleteSegment('seg_2') */
export function deleteSegment(id: string): boolean {
  const removed = state.items.delete(id);
  if (removed) persist();
  return removed;
}

/** Remembers the last estimated size for the list page. @example setSegmentSize('seg_1', 1200) */
export function setSegmentSize(id: string, size: number): void {
  const current = getSegment(id);
  if (!current) return;
  state.items.set(current.id, { ...current, size });
  persist();
}

/**
 * Pretends a teammate saved the segment: flips the root group between AND and OR and bumps
 * the version. Used by the "simulate a teammate's edit" button to demonstrate the 409 flow.
 * @example simulateTeammateEdit('seg_1')
 */
export function simulateTeammateEdit(id: string, now: Date = new Date()): Segment | null {
  const current = getSegment(id);
  if (!current) return null;
  const root: SegmentGroup = { ...current.root, op: current.root.op === 'and' ? 'or' : 'and' };
  const segment: Segment = {
    ...current,
    root,
    description: current.description || 'Edited by a teammate.',
    version: current.version + 1,
    owner: current.owner,
    updatedAt: now.toISOString(),
  };
  state.items.set(current.id, segment);
  persist();
  return segment;
}
