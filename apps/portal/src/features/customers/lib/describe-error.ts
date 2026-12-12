/**
 * WHAT   `describeError`: turns any thrown value into a short, translated sentence for the UI.
 * WHY    The domain's `apiErrorMessage` is English only. Error states and toasts in this feature
 *        must also read well in Arabic.
 * TOPIC  Exhaustive switch over a discriminated union; i18n of error messages.
 * HOW    `toApiError` narrows `unknown` to the `ApiError` union; the switch picks a translation
 *        per `kind`. `assertNever` makes a new kind a compile error here.
 * TRADE-OFF  Server messages (`error.message`) are shown as they come, in English. Translating
 *        them would need error codes for every case; we translate the kind and the status only.
 * SAY IT "One switch over the error union gives every failure a human, translated message."
 * SEE    packages/domain/src/core/api-error.ts, apps/portal/src/shared/api/api-exception.ts
 */
import { assertNever } from '@atlas/domain';
import type { TFunction } from 'i18next';
import { toApiError } from '@/shared/api/api-exception.ts';

/**
 * A translated description of an error.
 * @example describeError(t, query.error) // 'Server answered 500: Injected failure (500)'
 */
export function describeError(t: TFunction<'customers'>, error: unknown): string {
  const apiError = toApiError(error);
  switch (apiError.kind) {
    case 'network':
      return t('errors.network');
    case 'http':
      if (apiError.status === 403) return t('errors.forbidden');
      if (apiError.status === 404) return t('errors.notFound');
      return t('errors.http', { status: apiError.status, message: apiError.message });
    case 'validation':
      return t('errors.validation');
    case 'aborted':
      return t('errors.aborted');
    default:
      return assertNever(apiError);
  }
}
