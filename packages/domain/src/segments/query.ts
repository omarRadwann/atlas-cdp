/**
 * WHAT   `segmentToQuery`: turns a rule tree into a parameterised SQL `WHERE` clause.
 * WHY    It shows what a real back end would run for the segment, and it is the third
 *        interpretation of the same tree (with text and evaluation).
 * TOPIC  Visitor pattern; SQL injection safety with bound parameters.
 * HOW    Each condition becomes a SQL fragment with `?` placeholders and a list of values.
 *        Groups join their children's fragments with AND / OR and concatenate their values.
 *        A final pass numbers the placeholders `$1, $2, ...` in order. User text is NEVER
 *        put into the SQL string, only into `params`.
 * TRADE-OFF  The SQL is illustrative (Postgres flavour) and never executed in this app.
 *        Numbering at the end keeps the fold simple; the cost is one extra string pass.
 * SAY IT "Values go into params, never into the SQL text, so a quote in a name cannot break the query."
 * SEE    packages/domain/src/segments/visitor.ts, packages/domain/src/segments/text-query.test.ts
 */
import { assertNever } from '../core/assert-never.ts';
import { EVENT_FIELD_PREFIX } from './fields.ts';
import type { SegmentCondition, SegmentNode } from './types.ts';
import { foldSegment } from './visitor.ts';

/** A parameterised query. */
export interface SqlQuery {
  readonly sql: string;
  readonly params: readonly unknown[];
}

const MULTI_VALUE_COLUMNS = new Set(['tags']);

/** `consent.email` -> `c.consent_email`, `lifetimeValue` -> `c.lifetime_value`. */
function column(field: string): string {
  const snake = field.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  return `c.${snake}`;
}

/** Escapes LIKE wildcards so a user typing "%" searches for a real percent sign. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function conditionToSql(condition: SegmentCondition): SqlQuery {
  const col = column(condition.field);
  switch (condition.fieldType) {
    case 'string':
      switch (condition.operator) {
        case 'equals':
          return { sql: `LOWER(${col}) = LOWER(?)`, params: [condition.value] };
        case 'notEquals':
          return { sql: `LOWER(${col}) <> LOWER(?)`, params: [condition.value] };
        case 'contains':
          return { sql: `${col} ILIKE ?`, params: [`%${escapeLike(condition.value)}%`] };
        case 'startsWith':
          return { sql: `${col} ILIKE ?`, params: [`${escapeLike(condition.value)}%`] };
        case 'isSet':
          return { sql: `COALESCE(${col}, '') <> ''`, params: [] };
        case 'isNotSet':
          return { sql: `COALESCE(${col}, '') = ''`, params: [] };
        default:
          return assertNever(condition);
      }
    case 'number': {
      const ops = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' } as const;
      if (condition.operator === 'between') {
        return { sql: `${col} BETWEEN ? AND ?`, params: [condition.value[0], condition.value[1]] };
      }
      return { sql: `${col} ${ops[condition.operator]} ?`, params: [condition.value] };
    }
    case 'date':
      switch (condition.operator) {
        case 'before':
          return { sql: `${col} < ?::date`, params: [condition.value] };
        case 'after':
          return { sql: `${col} >= (?::date + INTERVAL '1 day')`, params: [condition.value] };
        case 'between':
          return {
            sql: `${col} >= ?::date AND ${col} < (?::date + INTERVAL '1 day')`,
            params: [condition.value[0], condition.value[1]],
          };
        case 'inLastDays':
          return { sql: `${col} >= NOW() - make_interval(days => ?)`, params: [condition.value] };
        case 'notInLastDays':
          return { sql: `${col} < NOW() - make_interval(days => ?)`, params: [condition.value] };
        default:
          return assertNever(condition);
      }
    case 'enum': {
      // Arrays use the overlap operator `&&`; single values use `= ANY(array)`.
      const test = MULTI_VALUE_COLUMNS.has(condition.field) ? `${col} && ?` : `${col} = ANY(?)`;
      const sql = condition.operator === 'in' ? test : `NOT (${test})`;
      return { sql, params: [condition.value] };
    }
    case 'boolean':
      return { sql: `${col} = ${condition.operator === 'isTrue' ? 'TRUE' : 'FALSE'}`, params: [] };
    case 'event': {
      const ops = { atLeast: '>=', atMost: '<=', exactly: '=' } as const;
      const count =
        '(SELECT COUNT(*) FROM events e WHERE e.customer_id = c.id AND e.type = ? ' +
        'AND e.occurred_at >= NOW() - make_interval(days => ?))';
      return {
        sql: `${count} ${ops[condition.operator]} ?`,
        params: [condition.field.slice(EVENT_FIELD_PREFIX.length), condition.withinDays, condition.value],
      };
    }
    default:
      return assertNever(condition);
  }
}

/**
 * Builds a parameterised SQL WHERE clause for the tree.
 * @example
 * segmentToQuery(root); // { sql: 'c.city = ANY($1) AND c.lifetime_value >= $2', params: [['Dubai'], 500] }
 */
export function segmentToQuery(node: SegmentNode): SqlQuery {
  const raw = foldSegment<SqlQuery>(node, {
    condition: (condition) => conditionToSql(condition),
    group: (group, children, path) => {
      let sql: string;
      if (children.length === 0) {
        // An empty AND is true for everyone; an empty OR matches nobody.
        sql = group.op === 'and' ? 'TRUE' : 'FALSE';
      } else {
        const joined = children.map((child) => child.sql).join(group.op === 'and' ? ' AND ' : ' OR ');
        sql = children.length > 1 && (path.length > 0 || group.not) ? `(${joined})` : joined;
      }
      if (group.not) sql = sql.startsWith('(') ? `NOT ${sql}` : `NOT (${sql})`;
      return { sql, params: children.flatMap((child) => child.params) };
    },
  });
  let n = 0;
  // Safe: values never appear in `sql`, so every `?` is one of our placeholders.
  const sql = raw.sql.replace(/\?/g, () => `$${String(++n)}`);
  return { sql, params: raw.params };
}
