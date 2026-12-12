/**
 * WHAT   Route `/segments/new`: the multi-step "Create segment" wizard
 *        (details -> rules -> schedule -> review), behind the `segment-wizard` flag.
 * WHY    Creating a segment needs several kinds of input. Splitting them into steps, each
 *        validated before moving on, keeps every screen small and every error close to its cause.
 * TOPIC  react-hook-form + zod (`zodResolver`, per-step `trigger`); a state machine for steps;
 *        focus management between steps; mixing a form library with an external store.
 * HOW    - Plain fields (name, description, status, schedule) live in react-hook-form, validated
 *          by one zod schema. "Next" calls `trigger([...this step's fields])` and only then
 *          sends NEXT to the machine (`wizardReducer`).
 *        - The rule tree lives in its own builder store (it is too dynamic for a form library);
 *          the rules step checks it with `validateSegment`. The rules alert is DERIVED:
 *          "Next was pressed on this step" AND "the tree is invalid now", so it hides itself the
 *          moment the tree becomes valid.
 *        - When the step changes, focus moves to the new step's heading, so keyboard and screen
 *          reader users start at the top of the new content.
 *        - Submit: POST, then navigate to the new segment with `replace` (Back does not return
 *          to a finished wizard). A ref tells the unsaved-changes guard that leaving is fine.
 * TRADE-OFF  Two state homes (form + store) instead of one; each tool does what it is good at,
 *        and the review step joins them.
 * SAY IT "The form library owns flat fields, the store owns the tree, and a reducer owns the steps."
 * SEE    apps/portal/src/features/segments/wizard-machine.ts, apps/portal/src/features/segments/store.ts
 */
import type { TFunction } from 'i18next';
import {
  SegmentScheduleSchema,
  createGroup,
  segmentToText,
  validateSegment,
  type SegmentSchedule,
} from '@atlas/domain/segments';
import { Button, FormField, Input, Label, RadioGroup, RadioGroupItem, Skeleton, Textarea, cn } from '@atlas/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useReducer, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useBlocker, useNavigate } from 'react-router';
import { z } from 'zod';
import { useStore } from 'zustand';
import { addToast } from '@/app/store/notifications-slice.ts';
import { useAppDispatch } from '@/app/store/hooks.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { createSegment, segmentKeys } from '../api.ts';
import { AudienceEstimate } from '../components/AudienceEstimate.tsx';
import { UnsavedChangesDialog } from '../components/dialogs.tsx';
import { SegmentBuilder } from '../components/SegmentBuilder.tsx';
import { PreviewList } from '../components/wizard/PreviewList.tsx';
import { ScheduleField } from '../components/wizard/ScheduleField.tsx';
import { useAudienceEstimate } from '../hooks/useAudienceEstimate.ts';
import { BuilderContext } from '../hooks/useBuilder.ts';
import { useFieldCatalog, useLocale } from '../hooks/useFieldCatalog.ts';
import { createBuilderStore, selectIsDirty, type BuilderStore } from '../store.ts';
import { WIZARD_STEPS, initialWizardState, stepIndex, wizardReducer, type WizardStep } from '../wizard-machine.ts';

/** The form part of the wizard. Error messages are i18n keys under `wizard.errors`. */
const WizardFormSchema = z.object({
  name: z.string().trim().min(2, { error: 'nameShort' }).max(80, { error: 'nameLong' }),
  description: z.string().trim().max(280, { error: 'descriptionLong' }),
  status: z.enum(['draft', 'active']),
  schedule: SegmentScheduleSchema,
});
type WizardForm = z.input<typeof WizardFormSchema>;

const DEFAULTS: WizardForm = { name: '', description: '', status: 'draft', schedule: { kind: 'manual' } };

/** Which form fields each step validates before NEXT. */
const STEP_FIELDS = {
  details: ['name', 'description', 'status'],
  rules: [],
  schedule: ['schedule'],
  review: [],
} as const satisfies Record<WizardStep, readonly (keyof WizardForm)[]>;

const PREVIEW_LIMIT = 500;

/** The wizard page. @example { path: 'new', lazy: () => import('./routes/SegmentWizardRoute.tsx') } */
export function Component() {
  const { t } = useTranslation('segments');
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [machine, send] = useReducer(wizardReducer, initialWizardState);
  // Only "did the user try Next on the rules step?" is state. Whether the rules are wrong is
  // computed from the live tree on every render.
  // PITFALL: storing `rulesError` as state (set on Next) left the alert on screen after the user
  // fixed the rules, until the next press of Next: the stored copy went stale.
  const [rulesChecked, setRulesChecked] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const finished = useRef(false);
  const [store] = useState<BuilderStore>(() =>
    createBuilderStore({
      root: createGroup('and'),
      details: { name: '', description: '', status: 'draft', schedule: { kind: 'manual' } },
      version: 0,
    }),
  );
  const rulesDirty = useStore(store, selectIsDirty);
  const root = useStore(store, (s) => s.root);
  const rulesValid = useMemo(() => validateSegment(root).length === 0, [root]);
  const rulesError = rulesChecked && !rulesValid;

  const form = useForm({ resolver: zodResolver(WizardFormSchema), defaultValues: DEFAULTS, mode: 'onTouched' });
  const { register, control, trigger, handleSubmit, formState } = form;

  // Move focus to the new step's heading after the step changes (not on the first render).
  // PITFALL: a "first render" flag ref breaks under Strict Mode: the effect runs twice on mount,
  // the first run clears the flag and the second run steals focus on page load. Comparing with
  // the last step we focused is safe to run twice.
  const focusedStep = useRef(machine.step);
  useEffect(() => {
    if (focusedStep.current === machine.step) return;
    focusedStep.current = machine.step;
    headingRef.current?.focus();
  }, [machine.step]);

  // Unsaved-changes guard; `finished` lets the final navigation through.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !finished.current && (formState.isDirty || rulesDirty) && currentLocation.pathname !== nextLocation.pathname,
  );

  const create = useMutation({
    mutationFn: (values: z.output<typeof WizardFormSchema>) =>
      createSegment(http, { ...values, root: store.getState().root }),
    onSuccess: (segment) => {
      send({ type: 'SUBMIT_OK', segmentId: segment.id });
      void queryClient.invalidateQueries({ queryKey: segmentKeys.lists() });
      dispatch(addToast({ title: t('wizard.created', { name: segment.name }), tone: 'success' }));
      finished.current = true;
      void navigate(`/segments/${segment.id}`, { replace: true });
    },
    onError: (error) => {
      const apiError = toApiError(error);
      send({ type: 'SUBMIT_FAIL', message: apiError.kind === 'aborted' ? 'aborted' : apiError.message });
    },
  });

  const next = async () => {
    if (machine.step === 'rules') {
      setRulesChecked(true);
      if (!rulesValid) return;
    } else {
      const fields = STEP_FIELDS[machine.step];
      if (fields.length > 0 && !(await trigger([...fields]))) return;
    }
    send({ type: 'NEXT' });
  };

  const submit = handleSubmit((values) => {
    send({ type: 'SUBMIT' });
    create.mutate(values);
  });

  const index = stepIndex(machine.step);
  const errorText = (key: string | undefined) => (key ? t(`wizard.errors.${key}`) : undefined);
  const busy = machine.phase.kind === 'submitting' || machine.phase.kind === 'done';

  return (
    <section aria-labelledby="page-title" className="grid gap-4">
      <h1 id="page-title" className="text-2xl font-semibold">
        {t('wizard.title')}
      </h1>
      <nav aria-label={t('wizard.stepsLabel')}>
        <ol className="flex flex-wrap gap-2">
          {WIZARD_STEPS.map((step, i) => (
            <li key={step}>
              <button
                type="button"
                disabled={i > machine.reached || busy}
                aria-current={step === machine.step ? 'step' : undefined}
                onClick={() => {
                  send({ type: 'GOTO', step });
                }}
                className={cn(
                  'flex items-center gap-2 rounded-full border px-3 py-1 text-sm disabled:opacity-50',
                  step === machine.step && 'border-primary bg-primary-soft text-primary-soft-foreground',
                )}
              >
                <span className="tabular-nums">{i + 1}</span>
                {t(`wizard.steps.${step}`)}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (machine.step === 'review') void submit(event);
          else void next();
        }}
        className="grid gap-4"
      >
        <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
          {t(`wizard.steps.${machine.step}`)}{' '}
          <span className="text-sm font-normal text-muted-foreground">
            {t('wizard.stepOf', { current: index + 1, total: WIZARD_STEPS.length })}
          </span>
        </h2>

        {/* Steps stay mounted but hidden, so react-hook-form keeps their values and registrations. */}
        <div hidden={machine.step !== 'details'} className="grid max-w-xl gap-4">
          <FormField
            label={t('editor.name')}
            hint={t('wizard.nameHint')}
            error={errorText(formState.errors.name?.message)}
            required
          >
            {(control) => <Input {...control} {...register('name')} autoComplete="off" />}
          </FormField>
          <FormField
            label={t('editor.descriptionLabel')}
            hint={t('wizard.descriptionHint')}
            error={errorText(formState.errors.description?.message)}
          >
            {(control) => <Textarea {...control} rows={3} {...register('description')} />}
          </FormField>
          <Controller
            control={control}
            name="status"
            render={({ field }) => <StatusRadios value={field.value} onChange={field.onChange} />}
          />
        </div>

        {machine.step === 'rules' ? (
          <div className="grid gap-2">
            {rulesError ? (
              <p role="alert" className="text-sm text-danger">
                {t('wizard.rulesInvalid')}
              </p>
            ) : null}
            <BuilderContext value={store}>
              <SegmentBuilder />
            </BuilderContext>
          </div>
        ) : null}

        <div hidden={machine.step !== 'schedule'} className="max-w-xl">
          <Controller
            control={control}
            name="schedule"
            render={({ field }) => <ScheduleField value={field.value} onChange={field.onChange} />}
          />
        </div>

        {machine.step === 'review' ? <ReviewStep store={store} values={form.getValues()} /> : null}

        {machine.phase.kind === 'failed' ? (
          <p role="alert" className="text-sm text-danger">
            {t('wizard.createFailed', { message: machine.phase.message })}
          </p>
        ) : null}

        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={index === 0 || busy}
            onClick={() => {
              send({ type: 'BACK' });
            }}
          >
            {t('wizard.back')}
          </Button>
          {machine.step === 'review' ? (
            <Button type="submit" loading={busy}>
              {busy ? t('wizard.creating') : t('wizard.create')}
            </Button>
          ) : (
            <Button type="submit">{t('wizard.next')}</Button>
          )}
        </div>
      </form>

      <UnsavedChangesDialog
        open={blocker.state === 'blocked'}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </section>
  );
}

function StatusRadios({
  value,
  onChange,
}: {
  value: 'draft' | 'active';
  onChange: (next: 'draft' | 'active') => void;
}) {
  const { t } = useTranslation('segments');
  const id = useId();
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{t('editor.statusLabel')}</legend>
      <RadioGroup
        value={value}
        onValueChange={(next) => {
          if (next === 'draft' || next === 'active') onChange(next);
        }}
        className="flex gap-4"
      >
        {(['draft', 'active'] as const).map((status) => (
          <div key={status} className="flex items-center gap-2">
            <RadioGroupItem id={`${id}-${status}`} value={status} />
            <Label htmlFor={`${id}-${status}`} className="font-normal">
              {t(`status.${status}`)}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

function scheduleText(schedule: SegmentSchedule, t: TFunction<'segments'>): string {
  switch (schedule.kind) {
    case 'manual':
      return t('wizard.schedule.manual');
    case 'daily':
      return t('wizard.scheduleDaily', { hour: String(schedule.hourUtc).padStart(2, '0') });
    case 'weekly':
      return t('wizard.scheduleWeekly', {
        day: t(`wizard.weekdays.${String(schedule.weekday)}`),
        hour: String(schedule.hourUtc).padStart(2, '0'),
      });
  }
}

function ReviewStep({ store, values }: { store: BuilderStore; values: WizardForm }) {
  const { t } = useTranslation('segments');
  const locale = useLocale();
  const fields = useFieldCatalog();
  const root = useStore(store, (s) => s.root);
  const estimate = useAudienceEstimate(root, { sampleLimit: PREVIEW_LIMIT });
  const sample = estimate.estimate?.sample;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid content-start gap-4">
        <dl className="grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">{t('editor.name')}</dt>
          <dd className="font-medium">{values.name}</dd>
          <dt className="text-muted-foreground">{t('editor.descriptionLabel')}</dt>
          <dd>{values.description || '—'}</dd>
          <dt className="text-muted-foreground">{t('editor.statusLabel')}</dt>
          <dd>{t(`status.${values.status}`)}</dd>
          <dt className="text-muted-foreground">{t('wizard.reviewSchedule')}</dt>
          <dd>{scheduleText(values.schedule, t)}</dd>
          <dt className="text-muted-foreground">{t('wizard.reviewRules')}</dt>
          <dd data-testid="review-summary">{segmentToText(root, locale, { fields })}</dd>
        </dl>
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">{t('wizard.preview')}</h3>
          {!sample ? (
            <Skeleton className="h-72 w-full" aria-label={t('wizard.previewLoading')} />
          ) : sample.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('wizard.previewEmpty')}</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">{t('wizard.previewCaption', { shown: sample.length })}</p>
              <PreviewList customers={sample} label={t('wizard.preview')} />
            </>
          )}
        </div>
      </div>
      <AudienceEstimate result={estimate} valid />
    </div>
  );
}
