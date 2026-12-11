/**
 * WHAT   The sign-in page: choose a role and enter the portal (no password).
 * WHY    Roles drive permissions; the reader can try each role and see the nav change.
 * TOPIC  Forms with local state; async thunks; redirect after login with router state.
 * HOW    The role choice is local `useState` (only this form needs it). Submit dispatches
 *        `signIn`, waits with `.unwrap()` (throws on failure) and goes back to the page the
 *        user first asked for (`location.state.from`), or home.
 * SAY IT "Keep form state local; put only the result (the session) in global state."
 * SEE    apps/portal/src/app/store/session-slice.ts
 * TRADE-OFF  No password keeps the demo simple; a real app would use an identity provider (OIDC).
 */
import { ROLES, type Role } from '@atlas/domain';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  RadioGroup,
  RadioGroupItem,
} from '@atlas/ui';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAppDispatch, useAppSelector } from '@/app/store/hooks.ts';
import { signIn } from '@/app/store/session-slice.ts';
import { LanguageSwitcher } from '../SettingsMenus.tsx';
import { MockBadge } from '../MockBadge.tsx';

function redirectTarget(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state && typeof state.from === 'string')
    return state.from;
  return '/';
}

/** The sign-in route component. @example { path: 'sign-in', lazy: () => import('./SignInPage') } */
export function Component() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const status = useAppSelector((state) => state.session.status);
  const [role, setRole] = useState<Role>('admin');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated') return <Navigate to={redirectTarget(location.state)} replace />;

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await dispatch(signIn(role)).unwrap();
      await navigate(redirectTarget(location.state), { replace: true });
    } catch {
      // The error toast comes from the listener middleware.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-muted p-4">
      <div className="grid w-full max-w-md gap-4">
        <div className="flex items-center justify-between">
          <MockBadge />
          <LanguageSwitcher />
        </div>
        <Card>
          <CardHeader>
            <CardTitle as="h1" className="text-2xl">
              {t('signIn.title')}
            </CardTitle>
            <CardDescription>{t('signIn.intro')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">{t('signIn.roleLabel')}</legend>
                <RadioGroup
                  value={role}
                  onValueChange={(value) => {
                    const next = ROLES.find((r) => r === value);
                    if (next) setRole(next);
                  }}
                >
                  {ROLES.map((r) => (
                    <div
                      key={r}
                      className="flex items-start gap-3 rounded-md border p-3 has-[[data-state=checked]]:border-primary"
                    >
                      <RadioGroupItem
                        value={r}
                        id={`role-${r}`}
                        aria-describedby={`role-${r}-desc`}
                        className="mt-0.5"
                      />
                      <div className="grid gap-0.5">
                        <Label htmlFor={`role-${r}`}>{t(`roles.${r}`)}</Label>
                        <p id={`role-${r}-desc`} className="text-xs text-muted-foreground">
                          {t(`roleDescriptions.${r}`)}
                        </p>
                      </div>
                    </div>
                  ))}
                </RadioGroup>
              </fieldset>
              <Button type="submit" loading={submitting}>
                {t('signIn.submit')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('signIn.noPassword')}</p>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
