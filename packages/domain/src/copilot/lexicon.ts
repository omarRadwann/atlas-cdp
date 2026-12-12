/**
 * WHAT   The co-pilot's vocabulary: which English and Arabic words mean which segment field,
 *        option, event, time window or comparison.
 * WHY    The parser is rule based. Keeping the words in plain tables (data) and the matching
 *        logic in parse.ts (code) means a new synonym is one line here, with no code change.
 * TOPIC  Data-driven design (open/closed principle); `as const satisfies` for checked tables.
 * HOW    Option values come from the segment field catalog, so a city the catalog does not
 *        know cannot be produced. Each table maps a value to the words that name it, in both
 *        languages. All words are normalised (normalize.ts) before they are used.
 * TRADE-OFF  A word list never covers every way people speak. That is the honest limit of a
 *        local parser; the UI shows which words it did not understand instead of guessing.
 * SAY IT "Vocabulary is data and the matcher is code, so adding a synonym never touches the parser."
 * SEE    packages/domain/src/copilot/parse.ts, packages/domain/src/segments/fields.ts
 */
import type { EventType } from '../entities/customer.ts';

/** Words for each option value of the enum fields the co-pilot understands. */
export const ENUM_WORDS = {
  city: {
    Dubai: ['dubai', 'dxb', 'دبي'],
    'Abu Dhabi': ['abu dhabi', 'abudhabi', 'auh', 'ابوظبي', 'ابو ظبي'],
    Sharjah: ['sharjah', 'الشارقة', 'شارقة'],
    Riyadh: ['riyadh', 'الرياض', 'رياض'],
    Jeddah: ['jeddah', 'jedda', 'jiddah', 'جدة', 'جده'],
    Dammam: ['dammam', 'الدمام', 'دمام'],
    Doha: ['doha', 'الدوحة', 'دوحة'],
    'Kuwait City': ['kuwait city', 'مدينة الكويت'],
    Manama: ['manama', 'المنامة', 'منامة'],
    Muscat: ['muscat', 'مسقط'],
  },
  country: {
    AE: ['uae', 'u.a.e', 'emirates', 'united arab emirates', 'the emirates', 'الإمارات', 'الامارات'],
    SA: ['saudi', 'saudi arabia', 'ksa', 'the kingdom', 'السعودية'],
    QA: ['qatar', 'قطر'],
    KW: ['kuwait', 'الكويت'],
    BH: ['bahrain', 'البحرين'],
    OM: ['oman', 'عمان', 'عُمان'],
  },
  tier: {
    bronze: ['bronze', 'برونزي', 'البرونزية', 'برونزية'],
    silver: ['silver', 'فضي', 'الفضية', 'فضية'],
    gold: ['gold', 'golden', 'ذهبي', 'الذهبية', 'ذهبية'],
    platinum: ['platinum', 'بلاتيني', 'البلاتينية', 'بلاتينية'],
  },
  tags: {
    vip: ['vip', 'vips', 'v.i.p', 'كبار العملاء'],
    new: ['new customers', 'new customer', 'new users', 'newcomers', 'العملاء الجدد', 'عملاء جدد'],
    'churn-risk': ['churn risk', 'at risk', 'likely to churn', 'about to leave', 'خطر المغادرة', 'معرضين للمغادرة'],
    newsletter: ['newsletter', 'newsletter subscribers', 'النشرة', 'النشرة البريدية'],
    'app-user': ['app users', 'app user', 'mobile app users', 'مستخدمي التطبيق', 'مستخدم التطبيق'],
    'high-value': ['high value', 'high-value', 'big spenders', 'high spenders', 'قيمة عالية'],
    promo: ['promo', 'promo lovers', 'deal hunters', 'bargain hunters', 'محبي العروض', 'العروض'],
  },
} as const satisfies Record<'city' | 'country' | 'tier' | 'tags', Record<string, readonly string[]>>;

/** The enum fields the co-pilot fills, in the order they are matched. City before country: "Kuwait City" must win over "Kuwait". */
export type EnumFieldKey = keyof typeof ENUM_WORDS;
export const ENUM_FIELD_ORDER: readonly EnumFieldKey[] = ['city', 'country', 'tier', 'tags'];

/** Words that turn an enum mention into "is not": "not in Dubai", "outside Riyadh", "خارج دبي". */
export const ENUM_NEGATION_WORDS = [
  'not in',
  'not from',
  'not living in',
  'outside',
  'outside of',
  'except',
  'excluding',
  'other than',
  'but not',
  'non',
  'not',
  'خارج',
  'ليس في',
  'ليسوا في',
  'ما عدا',
  'عدا',
  'غير',
];

/** Verbs (past tense and nouns) for each event type, in both languages. */
export const EVENT_WORDS: Record<EventType, readonly string[]> = {
  purchase: [
    'bought',
    'buy',
    'buys',
    'purchased',
    'purchase',
    'purchases',
    'ordered',
    'made a purchase',
    'made purchases',
    'shopped',
    'اشتري',
    'اشتروا',
    'اشترت',
    'يشتري',
    'يشتروا',
    'يشتر',
    'شراء',
    'تسوق',
  ],
  add_to_cart: [
    'added to cart',
    'added to their cart',
    'added items to cart',
    'added something to cart',
    'add to cart',
    'abandoned cart',
    'abandoned their cart',
    'اضاف الي السلة',
    'اضافوا الي السلة',
    'السلة',
  ],
  email_open: [
    'opened an email',
    'opened email',
    'opened emails',
    'opened our email',
    'opened our emails',
    'opened the newsletter email',
    'read an email',
    'read our emails',
    'email opens',
    'فتح رسالة',
    'فتحوا رسالة',
    'فتح البريد',
    'فتحوا البريد',
  ],
  app_open: [
    'opened the app',
    'opened our app',
    'used the app',
    'used our app',
    'app opens',
    'فتح التطبيق',
    'فتحوا التطبيق',
    'استخدم التطبيق',
    'استخدموا التطبيق',
  ],
  sign_up: ['signed up', 'registered', 'created an account', 'سجل', 'سجلوا', 'اشترك', 'اشتركوا'],
  page_view: [
    'viewed a page',
    'viewed pages',
    'visited the site',
    'visited the website',
    'visited our site',
    'browsed',
    'شاهد صفحة',
    'زار الموقع',
    'زاروا الموقع',
  ],
};

/** Words before an event verb that mean "did NOT do it": "never bought", "لم يشتر". */
export const EVENT_NEGATION_WORDS = [
  'did not',
  "didn't",
  'have not',
  "haven't",
  'has not',
  "hasn't",
  'never',
  'not',
  'no',
  'لم',
  'ما',
  'لا',
];

/** Fixed time windows, in days. */
export const WINDOW_WORDS: readonly { readonly days: number; readonly words: readonly string[] }[] = [
  { days: 1, words: ['today', 'اليوم'] },
  { days: 2, words: ['yesterday', 'امس'] },
  {
    days: 7,
    words: [
      'last week',
      'this week',
      'past week',
      'in the last week',
      'the last 7 days',
      'الاسبوع الماضي',
      'هذا الاسبوع',
      'اخر اسبوع',
    ],
  },
  { days: 14, words: ['last two weeks', 'past two weeks', 'last fortnight', 'اخر اسبوعين'] },
  {
    days: 30,
    words: ['last month', 'this month', 'past month', 'in the last month', 'الشهر الماضي', 'هذا الشهر', 'اخر شهر'],
  },
  {
    days: 90,
    words: ['last quarter', 'past quarter', 'last three months', 'last 3 months', 'اخر ثلاثة اشهر', 'اخر 3 اشهر'],
  },
  { days: 365, words: ['last year', 'this year', 'past year', 'السنة الماضية', 'العام الماضي', 'هذا العام'] },
];

/** Units for "last N days / weeks / months", with their size in days. */
export const WINDOW_UNITS: readonly { readonly days: number; readonly words: readonly string[] }[] = [
  { days: 1, words: ['days', 'day', 'يوم', 'ايام', 'يوما'] },
  { days: 7, words: ['weeks', 'week', 'اسبوع', 'اسابيع'] },
  { days: 30, words: ['months', 'month', 'شهر', 'اشهر', 'شهور'] },
];

/** Small number words, so "twice" or "three times" become counts. */
export const NUMBER_WORDS: Record<string, number> = {
  once: 1,
  twice: 2,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  مره: 1,
  مرتين: 2,
  واحده: 1,
  اثنين: 2,
  ثلاث: 3,
  ثلاثه: 3,
  اربع: 4,
  خمس: 5,
};

/** A comparison word and what it means for a number. */
export type Comparison = 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'between';

/** Words for comparisons, used for money ("spent more than 500") and counts ("more than 3 times"). */
export const COMPARISON_WORDS: readonly { readonly op: Comparison; readonly words: readonly string[] }[] = [
  { op: 'between', words: ['between', 'from', 'بين'] },
  { op: 'gte', words: ['at least', 'minimum', 'min', 'no less than', '>=', 'على الاقل'] },
  { op: 'lte', words: ['at most', 'maximum', 'max', 'no more than', 'up to', '<=', 'على الاكثر'] },
  { op: 'gt', words: ['more than', 'over', 'above', 'greater than', '>', 'اكثر من', 'فوق'] },
  { op: 'lt', words: ['less than', 'under', 'below', 'fewer than', '<', 'اقل من', 'تحت'] },
  { op: 'eq', words: ['exactly', 'equal to', '=', 'بالضبط'] },
];

/** Words that introduce money spent (the `lifetimeValue` field). */
export const MONEY_WORDS = [
  'spent',
  'spend',
  'spending',
  'spends',
  'lifetime value',
  'ltv',
  'total spend',
  'value',
  'انفق',
  'انفقوا',
  'صرف',
  'صرفوا',
  'القيمه',
  'قيمه مشترياتهم',
];

/** Words for "was active" (`lastSeenAt` in the last N days) and "was not active". */
export const ACTIVE_WORDS = ['active', 'seen', 'visited', 'logged in', 'نشط', 'نشطين', 'ظهر', 'ظهروا'];
export const INACTIVE_WORDS = [
  'inactive',
  'not active',
  'not seen',
  "haven't been seen",
  'have not been seen',
  'did not log in',
  "didn't log in",
  'have not logged in',
  "haven't logged in",
  'not logged in',
  'dormant',
  'lapsed',
  'غير نشط',
  'غير نشطين',
  'لم يظهر',
  'لم يظهروا',
];

/** Words for "became a customer" (`createdAt` in the last N days). */
export const JOINED_WORDS = ['joined', 'became customers', 'became a customer', 'انضم', 'انضموا'];

/** Consent channels and their field keys. */
export const CONSENT_WORDS = {
  'consent.email': ['email', 'emails', 'e-mail', 'البريد', 'الايميل'],
  'consent.sms': ['sms', 'text messages', 'texts', 'الرسائل', 'الرسائل النصية'],
  'consent.ads': ['ads', 'advertising', 'adverts', 'الاعلانات'],
} as const;
export type ConsentField = keyof typeof CONSENT_WORDS;

/** Phrases before a consent channel that mean "said yes". */
export const CONSENT_YES_WORDS = [
  'consent to',
  'consented to',
  'opted in to',
  'opted into',
  'opted-in to',
  'agreed to',
  'subscribed to',
  'can receive',
  'can get',
  'وافق علي',
  'وافقوا علي',
  'موافقه علي',
  'مشترك في',
  'مشتركين في',
];

/** Phrases before a consent channel that mean "said no". */
export const CONSENT_NO_WORDS = [
  'no consent to',
  'no consent for',
  'without consent to',
  'opted out of',
  'unsubscribed from',
  'cannot receive',
  "can't receive",
  'لم يوافق علي',
  'لم يوافقوا علي',
  'بدون موافقه علي',
];

/** Topics people often ask for that Atlas has no field for. The co-pilot says so instead of guessing. */
export const UNSUPPORTED_WORDS = {
  gender: [
    'women',
    'woman',
    'female',
    'females',
    'ladies',
    'men',
    'man',
    'male',
    'males',
    'gentlemen',
    'girls',
    'boys',
    'نساء',
    'النساء',
    'سيدات',
    'السيدات',
    'رجال',
    'الرجال',
  ],
  age: [
    'age',
    'aged',
    'years old',
    'older',
    'younger',
    'teens',
    'teenagers',
    'students',
    'seniors',
    'kids',
    'عمر',
    'العمر',
    'شباب',
    'الشباب',
  ],
  income: ['income', 'salary', 'rich', 'wealthy', 'الدخل', 'راتب'],
} as const;
export type UnsupportedTopic = keyof typeof UNSUPPORTED_WORDS;

/** Words with no meaning for a rule. Any other word the parser did not use is reported as "not understood". */
export const STOP_WORDS: readonly string[] = [
  'a',
  'all',
  'also',
  'an',
  'and',
  'any',
  'anyone',
  'are',
  'at',
  'audience',
  'based',
  'be',
  'been',
  'buyers',
  'by',
  'clients',
  'customer',
  'customers',
  'did',
  'do',
  'does',
  'during',
  'everyone',
  'find',
  'for',
  'from',
  'get',
  'give',
  'had',
  'has',
  'have',
  'i',
  'in',
  'is',
  'last',
  'list',
  'live',
  'lives',
  'living',
  'me',
  'members',
  'my',
  'of',
  'on',
  'only',
  'or',
  'our',
  'people',
  'please',
  'profiles',
  'segment',
  'shoppers',
  'show',
  'something',
  'that',
  'the',
  'their',
  'them',
  'they',
  'those',
  'tier',
  'time',
  'times',
  'to',
  'users',
  'want',
  'was',
  'were',
  'which',
  'who',
  'whose',
  'with',
  'within',
  'aed',
  'dirhams',
  'more',
  'than',
  'days',
  'least',
  'العملاء',
  'عملاء',
  'الذين',
  'اللذين',
  'التي',
  'الذي',
  'اللي',
  'في',
  'من',
  'و',
  'او',
  'علي',
  'الي',
  'كل',
  'مع',
  'هم',
  'اعطني',
  'اعرض',
  'ابحث',
  'عن',
  'الفئه',
  'فئه',
  'يعيشون',
  'يسكنون',
  'درهم',
  'مرات',
  'خلال',
  'اخر',
];
