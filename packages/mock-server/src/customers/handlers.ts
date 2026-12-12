/**
 * WHAT   Mock endpoints for customers:
 *          GET   /api/customers?search&city&tier&sort&page&pageSize   offset page (with total)
 *          GET   /api/customers?cursor&limit&search&city&tier&sort    cursor page (no total)
 *          GET   /api/customers/facets                                options for the filters
 *          GET   /api/customers/:id                                   one customer
 *          GET   /api/customers/:id/events?cursor&limit               event timeline, newest first
 *          GET   /api/customers/:id/activity                          summary for the charts
 *          PATCH /api/customers/:id                                   tags and consent
 *          POST  /api/customers/bulk-tag                              add tags to many customers
 * WHY    The Customers feature needs a back end that pages, filters, fails and checks permissions
 *        like a real one, so the UI must handle every state honestly.
 * TOPIC  MSW handlers; validating query strings and bodies with zod; offset vs cursor endpoints.
 * HOW    One list URL serves both paging styles: if the request has `cursor` or `limit`, it is a
 *        cursor request. Query strings are parsed with the shared domain schemas (400 on bad
 *        input). Every customer leaves through `maskCustomer`, so PII is hidden on the server.
 *        Reads need `customers:read`; writes need `customers:write`.
 * TRADE-OFF  Two paging styles on one URL keeps the API small, but the handler must branch. Two
 *        URLs would be more explicit; we chose one so the reader compares like with like.
 * SAY IT "The mock validates input and enforces permissions like a real server, so the UI cannot cheat."
 * SEE    packages/mock-server/src/customers/query.ts, packages/domain/src/customers/list-query.ts
 */
import {
  BulkTagRequestSchema,
  CustomerCursorQuerySchema,
  mergeTags,
  CustomerPageQuerySchema,
  CustomerPatchSchema,
  summarizeActivity,
  type BulkTagResponse,
  type CustomerActivity,
  type CustomerCursorPage,
  type CustomerEventPage,
  type CustomerFacets,
  type CustomerListPage,
} from '@atlas/domain/customers';
import { HttpResponse, http, type AnyHandler } from 'msw';
import { z } from 'zod';
import { CITIES, TAGS, getCustomer, getCustomerById, getCustomerEvents, updateCustomer } from '../db/index.ts';
import { apiRoute, errorResponse, maskCustomer } from '../middleware/index.ts';
import { decodeListCursor, decodeOffsetCursor, encodeListCursor, encodeOffsetCursor } from './cursor.ts';
import { queryCustomerCursor, queryCustomerPage } from './query.ts';

type IdParams = { id: string };

const EventQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

/** Turns zod issues into one short message for a 400 response. */
function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`).join('; ');
}

/** Body as unknown; a body that is not JSON becomes null (and fails validation). */
async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

export const handlers: AnyHandler[] = [
  // PITFALL: static paths (/facets, /bulk-tag) must come before '/:id', or ':id' would match them.
  http.get(
    '*/api/customers/facets',
    apiRoute({ permission: 'customers:read' }, () => {
      const facets: CustomerFacets = { cities: CITIES.map((c) => c.city), tags: [...TAGS] };
      return HttpResponse.json(facets);
    }),
  ),

  http.get(
    '*/api/customers',
    apiRoute({ permission: 'customers:read' }, async ({ url, session }) => {
      const raw = Object.fromEntries(url.searchParams);
      const isCursor = url.searchParams.has('cursor') || url.searchParams.has('limit');

      if (isCursor) {
        const query = CustomerCursorQuerySchema.safeParse(raw);
        if (!query.success) return errorResponse(400, 'bad_request', describeIssues(query.error));
        const start = query.data.cursor === undefined ? 0 : decodeListCursor(query.data.cursor, query.data.sort);
        if (start === null)
          return errorResponse(400, 'bad_cursor', 'The cursor is invalid or was made for another sort.');
        const { indexes, next } = await queryCustomerCursor(query.data, start, query.data.limit);
        const body: CustomerCursorPage = {
          items: indexes.flatMap((i) => {
            const customer = getCustomer(i);
            return customer ? [maskCustomer(customer, session)] : [];
          }),
          nextCursor: next === null ? null : encodeListCursor(next, query.data.sort),
        };
        return HttpResponse.json(body);
      }

      const query = CustomerPageQuerySchema.safeParse(raw);
      if (!query.success) return errorResponse(400, 'bad_request', describeIssues(query.error));
      const { page, pageSize } = query.data;
      const { indexes, total } = await queryCustomerPage(query.data, page, pageSize);
      const body: CustomerListPage = {
        items: indexes.flatMap((i) => {
          const customer = getCustomer(i);
          return customer ? [maskCustomer(customer, session)] : [];
        }),
        page,
        pageSize,
        total,
      };
      return HttpResponse.json(body);
    }),
  ),

  http.post(
    '*/api/customers/bulk-tag',
    apiRoute({ permission: 'customers:write' }, async ({ request }) => {
      const body = BulkTagRequestSchema.safeParse(await readJson(request));
      if (!body.success) return errorResponse(400, 'bad_request', describeIssues(body.error));
      const notFound: string[] = [];
      let updated = 0;
      for (const id of body.data.ids) {
        const customer = getCustomerById(id);
        if (!customer) {
          notFound.push(id);
          continue;
        }
        updateCustomer(id, { tags: mergeTags(customer.tags, body.data.tags) });
        updated++;
      }
      const result: BulkTagResponse = { updated, notFound };
      return HttpResponse.json(result);
    }),
  ),

  http.get<IdParams>(
    '*/api/customers/:id',
    apiRoute<IdParams>({ permission: 'customers:read' }, ({ params, session }) => {
      const customer = getCustomerById(params.id);
      return customer
        ? HttpResponse.json(maskCustomer(customer, session))
        : errorResponse(404, 'not_found', `No customer with id "${params.id}".`);
    }),
  ),

  http.get<IdParams>(
    '*/api/customers/:id/events',
    apiRoute<IdParams>({ permission: 'customers:read' }, ({ params, url }) => {
      if (!getCustomerById(params.id)) return errorResponse(404, 'not_found', `No customer with id "${params.id}".`);
      const query = EventQuerySchema.safeParse(Object.fromEntries(url.searchParams));
      if (!query.success) return errorResponse(400, 'bad_request', describeIssues(query.error));
      const offset = query.data.cursor === undefined ? 0 : decodeOffsetCursor(query.data.cursor);
      if (offset === null) return errorResponse(400, 'bad_cursor', 'The cursor is invalid.');
      const events = getCustomerEvents(params.id);
      const end = offset + query.data.limit;
      const body: CustomerEventPage = {
        items: events.slice(offset, end),
        nextCursor: end < events.length ? encodeOffsetCursor(end) : null,
      };
      return HttpResponse.json(body);
    }),
  ),

  http.get<IdParams>(
    '*/api/customers/:id/activity',
    apiRoute<IdParams>({ permission: 'customers:read' }, ({ params }) => {
      if (!getCustomerById(params.id)) return errorResponse(404, 'not_found', `No customer with id "${params.id}".`);
      const activity: CustomerActivity = summarizeActivity(getCustomerEvents(params.id));
      return HttpResponse.json(activity);
    }),
  ),

  http.patch<IdParams>(
    '*/api/customers/:id',
    apiRoute<IdParams>({ permission: 'customers:write' }, async ({ params, request, session }) => {
      const existing = getCustomerById(params.id);
      if (!existing) return errorResponse(404, 'not_found', `No customer with id "${params.id}".`);
      const body = CustomerPatchSchema.safeParse(await readJson(request));
      if (!body.success) return errorResponse(400, 'bad_request', describeIssues(body.error));
      const { tags, consent } = body.data;
      const updated = updateCustomer(params.id, {
        ...(tags === undefined ? {} : { tags }),
        // Consent is merged key by key, so a client can flip one switch without sending the rest.
        // WHY `??` per key and not a spread: a key sent as undefined must not erase a stored value.
        ...(consent === undefined
          ? {}
          : {
              consent: {
                email: consent.email ?? existing.consent.email,
                sms: consent.sms ?? existing.consent.sms,
                ads: consent.ads ?? existing.consent.ads,
              },
            }),
      });
      return updated
        ? HttpResponse.json(maskCustomer(updated, session))
        : errorResponse(404, 'not_found', `No customer with id "${params.id}".`);
    }),
  ),
];
