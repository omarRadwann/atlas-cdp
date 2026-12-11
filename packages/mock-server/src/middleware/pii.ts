/**
 * WHAT   Masks personal data (email, phone, identifier values) unless the caller has `pii:read`.
 * WHY    Privacy: most roles may see that a customer exists, but not their contact details.
 *        Masking on the server means the real values never reach a browser that may not see them.
 * TOPIC  Security: data minimisation; server-side enforcement.
 * HOW    If the session lacks `pii:read`, emails and phones are replaced with masked text,
 *        and email/phone identifiers are masked too.
 * TRADE-OFF  The client cannot "unmask" later without a new request; that is the point.
 * SAY IT "Mask PII on the server; hiding it with CSS still sends it over the wire."
 * SEE    packages/domain/src/entities/customer.ts
 */
import { hasPermission, maskEmail, maskPhone, type Customer, type Session } from '@atlas/domain';

/**
 * Returns the customer as the given session may see it.
 * @example
 * HttpResponse.json(maskCustomer(customer, session))
 */
export function maskCustomer(customer: Customer, session: Session | null): Customer {
  if (session && hasPermission(session.permissions, 'pii:read')) return customer;
  return {
    ...customer,
    email: maskEmail(customer.email),
    phone: maskPhone(customer.phone),
    identifiers: customer.identifiers.map((identifier) => {
      if (identifier.type === 'email') return { ...identifier, value: maskEmail(identifier.value) };
      if (identifier.type === 'phone') return { ...identifier, value: maskPhone(identifier.value) };
      return identifier;
    }),
  };
}
