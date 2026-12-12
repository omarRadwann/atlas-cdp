/**
 * WHAT   The run-time lists that match the types: operators per field type, and the field catalog.
 * WHY    Types vanish at run time. The builder needs real arrays to fill its operator menus, and
 *        the server needs to know that `city` is an enum with ten options.
 * TOPIC  `as const` + `satisfies`: run-time data that keeps literal types and is still checked.
 * HOW    `OPERATORS` lists each field type's operators. `satisfies` checks every entry is a real
 *        operator of that type, while `as const` keeps the exact literals.
 *        `SEGMENT_FIELDS` is the catalog: key, type, label in English and Arabic, and options
 *        for enum fields. Event fields have keys like `event.purchase`.
 * TRADE-OFF  The catalog is code, not data from a database. A real CDP would let admins add
 *        custom fields; the mock serves this list from `GET /api/segment-fields`, so the UI
 *        already reads it as data.
 * SAY IT "`satisfies` checks a constant against a type without widening its literal types."
 * SEE    packages/domain/src/segments/types.ts, apps/portal/src/features/segments/field-registry.ts,
 *        learn/typescript/satisfies
 */
import { CUSTOMER_TIERS, EVENT_TYPES } from '../entities/customer.ts';
import type { FieldType, Localized, OperatorFor } from './types.ts';

/**
 * Customer tags a rule can test. The mock seed uses the same list; a mock-server test checks
 * that they match, because the domain may not import mock code.
 */
export const TAGS_FOR_SEGMENTS = ['vip', 'new', 'churn-risk', 'newsletter', 'app-user', 'high-value', 'promo'] as const;

/** All field types, in menu order. */
export const FIELD_TYPES = [
  'string',
  'number',
  'date',
  'enum',
  'boolean',
  'event',
] as const satisfies readonly FieldType[];

/**
 * Operators per field type, in menu order.
 * @example OPERATORS.number // ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between']
 */
export const OPERATORS = {
  string: ['equals', 'notEquals', 'contains', 'startsWith', 'isSet', 'isNotSet'],
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between'],
  date: ['inLastDays', 'notInLastDays', 'before', 'after', 'between'],
  enum: ['in', 'notIn'],
  boolean: ['isTrue', 'isFalse'],
  event: ['atLeast', 'atMost', 'exactly'],
} as const satisfies { readonly [T in FieldType]: readonly OperatorFor<T>[] };

/**
 * Type guard: is `operator` valid for this field type?
 * @example isOperatorFor('number', 'between') // true
 */
export function isOperatorFor<T extends FieldType>(type: T, operator: string): operator is OperatorFor<T> {
  // WHY a widened read: `OPERATORS[type]` is a union of tuples; `includes` needs one array type.
  const allowed: readonly string[] = OPERATORS[type];
  return allowed.includes(operator);
}

/** One option of an enum field. */
export interface FieldOption {
  readonly value: string;
  readonly label: Localized;
}

/** Where a field appears in the field picker. */
export type FieldCategory = 'profile' | 'consent' | 'events';

/** One field a rule can test. */
export interface SegmentFieldDef {
  readonly key: string;
  readonly type: FieldType;
  readonly category: FieldCategory;
  readonly label: Localized;
  /** Options for enum fields. */
  readonly options?: readonly FieldOption[] | undefined;
  /** True when the customer has several values (tags): "in" means "has any of". */
  readonly multi?: boolean | undefined;
}

const CITY_OPTIONS: readonly FieldOption[] = [
  { value: 'Dubai', label: { en: 'Dubai', ar: 'دبي' } },
  { value: 'Abu Dhabi', label: { en: 'Abu Dhabi', ar: 'أبوظبي' } },
  { value: 'Sharjah', label: { en: 'Sharjah', ar: 'الشارقة' } },
  { value: 'Riyadh', label: { en: 'Riyadh', ar: 'الرياض' } },
  { value: 'Jeddah', label: { en: 'Jeddah', ar: 'جدة' } },
  { value: 'Dammam', label: { en: 'Dammam', ar: 'الدمام' } },
  { value: 'Doha', label: { en: 'Doha', ar: 'الدوحة' } },
  { value: 'Kuwait City', label: { en: 'Kuwait City', ar: 'مدينة الكويت' } },
  { value: 'Manama', label: { en: 'Manama', ar: 'المنامة' } },
  { value: 'Muscat', label: { en: 'Muscat', ar: 'مسقط' } },
];

const COUNTRY_OPTIONS: readonly FieldOption[] = [
  { value: 'AE', label: { en: 'United Arab Emirates', ar: 'الإمارات' } },
  { value: 'SA', label: { en: 'Saudi Arabia', ar: 'السعودية' } },
  { value: 'QA', label: { en: 'Qatar', ar: 'قطر' } },
  { value: 'KW', label: { en: 'Kuwait', ar: 'الكويت' } },
  { value: 'BH', label: { en: 'Bahrain', ar: 'البحرين' } },
  { value: 'OM', label: { en: 'Oman', ar: 'عُمان' } },
];

const TIER_LABELS: Record<(typeof CUSTOMER_TIERS)[number], Localized> = {
  bronze: { en: 'Bronze', ar: 'برونزي' },
  silver: { en: 'Silver', ar: 'فضي' },
  gold: { en: 'Gold', ar: 'ذهبي' },
  platinum: { en: 'Platinum', ar: 'بلاتيني' },
};

const TAG_LABELS: Record<(typeof TAGS_FOR_SEGMENTS)[number], Localized> = {
  vip: { en: 'VIP', ar: 'كبار العملاء' },
  new: { en: 'New', ar: 'جديد' },
  'churn-risk': { en: 'Churn risk', ar: 'خطر المغادرة' },
  newsletter: { en: 'Newsletter', ar: 'النشرة البريدية' },
  'app-user': { en: 'App user', ar: 'مستخدم التطبيق' },
  'high-value': { en: 'High value', ar: 'قيمة عالية' },
  promo: { en: 'Promo', ar: 'عروض' },
};

const EVENT_LABELS: Record<(typeof EVENT_TYPES)[number], Localized> = {
  page_view: { en: 'Viewed a page', ar: 'شاهد صفحة' },
  add_to_cart: { en: 'Added to cart', ar: 'أضاف إلى السلة' },
  purchase: { en: 'Made a purchase', ar: 'أتم عملية شراء' },
  email_open: { en: 'Opened an email', ar: 'فتح رسالة بريد' },
  app_open: { en: 'Opened the app', ar: 'فتح التطبيق' },
  sign_up: { en: 'Signed up', ar: 'سجّل حسابًا' },
};

/** Prefix of event field keys: `event.purchase`. */
export const EVENT_FIELD_PREFIX = 'event.';

/**
 * The field catalog. The mock server serves it; the evaluator reads customer values by key.
 * @example SEGMENT_FIELDS.find((f) => f.key === 'city')?.type // 'enum'
 */
export const SEGMENT_FIELDS: readonly SegmentFieldDef[] = [
  { key: 'firstName', type: 'string', category: 'profile', label: { en: 'First name', ar: 'الاسم الأول' } },
  { key: 'lastName', type: 'string', category: 'profile', label: { en: 'Last name', ar: 'اسم العائلة' } },
  { key: 'email', type: 'string', category: 'profile', label: { en: 'Email', ar: 'البريد الإلكتروني' } },
  { key: 'city', type: 'enum', category: 'profile', label: { en: 'City', ar: 'المدينة' }, options: CITY_OPTIONS },
  {
    key: 'country',
    type: 'enum',
    category: 'profile',
    label: { en: 'Country', ar: 'الدولة' },
    options: COUNTRY_OPTIONS,
  },
  {
    key: 'tier',
    type: 'enum',
    category: 'profile',
    label: { en: 'Loyalty tier', ar: 'فئة الولاء' },
    options: CUSTOMER_TIERS.map((tier) => ({ value: tier, label: TIER_LABELS[tier] })),
  },
  {
    key: 'tags',
    type: 'enum',
    category: 'profile',
    multi: true,
    label: { en: 'Tags', ar: 'الوسوم' },
    options: TAGS_FOR_SEGMENTS.map((tag) => ({ value: tag, label: TAG_LABELS[tag] })),
  },
  {
    key: 'lifetimeValue',
    type: 'number',
    category: 'profile',
    label: { en: 'Lifetime value (AED)', ar: 'القيمة الإجمالية (درهم)' },
  },
  { key: 'createdAt', type: 'date', category: 'profile', label: { en: 'Customer since', ar: 'عميل منذ' } },
  { key: 'lastSeenAt', type: 'date', category: 'profile', label: { en: 'Last seen', ar: 'آخر ظهور' } },
  {
    key: 'consent.email',
    type: 'boolean',
    category: 'consent',
    label: { en: 'Email consent', ar: 'الموافقة على البريد' },
  },
  {
    key: 'consent.sms',
    type: 'boolean',
    category: 'consent',
    label: { en: 'SMS consent', ar: 'الموافقة على الرسائل' },
  },
  {
    key: 'consent.ads',
    type: 'boolean',
    category: 'consent',
    label: { en: 'Ads consent', ar: 'الموافقة على الإعلانات' },
  },
  ...EVENT_TYPES.map((type): SegmentFieldDef => ({
    key: `${EVENT_FIELD_PREFIX}${type}`,
    type: 'event',
    category: 'events',
    label: EVENT_LABELS[type],
  })),
];

/**
 * Finds a field definition by key in a catalog (the built-in one by default).
 * @example findField('tier')?.options?.length // 4
 */
export function findField(
  key: string,
  fields: readonly SegmentFieldDef[] = SEGMENT_FIELDS,
): SegmentFieldDef | undefined {
  return fields.find((field) => field.key === key);
}
