/**
 * WHAT   The developer panel: change mock latency, error rate, live event rate and drop rate;
 *        drop the live connection; flip feature flags (admins).
 * WHY    To learn loading, error and real-time handling, the reader must be able to cause them.
 * TOPIC  TanStack Query: `useQuery` + `useMutation` with cache update; draft vs committed
 *        input state; a zod contract shared with the server (`@atlas/domain`).
 * HOW    Settings are server state (the mock owns them), so they live in TanStack Query.
 *        A mutation PUTs a change and writes the response into the cache with `setQueryData`
 *        (no extra refetch). Range inputs commit on release, not on every pixel.
 *        Flags go through Redux (`updateFlag`) because guards read them synchronously.
 * SEE    packages/mock-server/src/dev/handlers.ts, apps/portal/src/app/store/flags-slice.ts
 * TRADE-OFF  A dev panel in the shipped app is unusual; here it is the point, because the site is a teaching tool.
 * SAY IT "Server-owned settings are server state, so they live in TanStack Query, not Redux."
 */
import { DEFAULT_DEV_SETTINGS, DevSettingsSchema, FLAG_KEYS, type DevSettings } from '@atlas/domain';
import {
  Button,
  Label,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Spinner,
  Switch,
} from '@atlas/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { useAppDispatch, useAppSelector, useHasPermission } from '@/app/store/hooks.ts';
import { updateFlag } from '@/app/store/flags-slice.ts';
import { useHttpClient, useRealtimeClient } from '@/shared/api/clients-context.ts';
import { appKeys } from '@/shared/api/query-keys.ts';

interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onCommit: (value: number) => void;
}

function Slider({ id, label, value, min, max, step = 1, onCommit }: SliderProps) {
  // Local draft so the thumb moves smoothly; the server is updated on release only.
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const commit = () => {
    if (draft !== null) onCommit(draft);
    setDraft(null);
  };
  return (
    <div className="grid gap-1">
      <div className="flex justify-between">
        <Label htmlFor={id}>{label}</Label>
        <output htmlFor={id} className="text-sm tabular-nums">
          {shown}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="accent-(--primary)"
      />
    </div>
  );
}

/** The developer panel in a side sheet. @example <DevPanel open={open} onOpenChange={setOpen} /> */
export function DevPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const http = useHttpClient();
  const realtime = useRealtimeClient();
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const flags = useAppSelector((state) => state.flags.items);
  const canEditFlags = useHasPermission('flags:write');

  const settings = useQuery({
    queryKey: appKeys.devSettings(),
    queryFn: ({ signal }) => http.get('/dev/settings', DevSettingsSchema, { signal }),
    enabled: open,
  });
  const update = useMutation({
    mutationFn: (patch: Partial<DevSettings>) => http.put('/dev/settings', patch, DevSettingsSchema),
    onSuccess: (data) => {
      queryClient.setQueryData(appKeys.devSettings(), data);
    },
  });
  const disconnect = useMutation({
    mutationFn: () => http.post('/dev/disconnect', {}, z.object({ closed: z.number() })),
  });
  const stats = realtime.getStats();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-96 overflow-y-auto" closeLabel={t('toast.dismiss')}>
        <SheetTitle className="text-lg font-semibold">{t('dev.title')}</SheetTitle>
        <SheetDescription className="text-sm text-muted-foreground">{t('dev.description')}</SheetDescription>
        {settings.data ? (
          <div className="grid gap-4">
            <Slider
              id="dev-lat-min"
              label={t('dev.latencyMin')}
              value={settings.data.latencyMinMs}
              min={0}
              max={3000}
              step={50}
              onCommit={(v) => update.mutate({ latencyMinMs: v })}
            />
            <Slider
              id="dev-lat-max"
              label={t('dev.latencyMax')}
              value={settings.data.latencyMaxMs}
              min={0}
              max={5000}
              step={50}
              onCommit={(v) => update.mutate({ latencyMaxMs: v })}
            />
            <Slider
              id="dev-err"
              label={t('dev.errorRate')}
              value={Math.round(settings.data.errorRate * 100)}
              min={0}
              max={100}
              onCommit={(v) => update.mutate({ errorRate: v / 100 })}
            />
            <Slider
              id="dev-rate"
              label={t('dev.eventRate')}
              value={settings.data.eventRate}
              min={1}
              max={500}
              onCommit={(v) => update.mutate({ eventRate: v })}
            />
            <Slider
              id="dev-drop"
              label={t('dev.dropRate')}
              value={Math.round(settings.data.dropRate * 100)}
              min={0}
              max={50}
              onCommit={(v) => update.mutate({ dropRate: v / 100 })}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => update.mutate(DEFAULT_DEV_SETTINGS)}>
                {t('dev.reset')}
              </Button>
              <Button variant="outline" size="sm" loading={disconnect.isPending} onClick={() => disconnect.mutate()}>
                {t('dev.disconnect')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('dev.stats', { ...stats })}</p>
          </div>
        ) : (
          <Spinner label={t('dev.loading')} />
        )}
        <Separator />
        <section aria-labelledby="dev-flags" className="grid gap-2">
          <h3 id="dev-flags" className="font-medium">
            {t('dev.flags')}
          </h3>
          {canEditFlags ? null : <p className="text-xs text-muted-foreground">{t('dev.flagsAdminOnly')}</p>}
          {FLAG_KEYS.map((key) => {
            const flag = flags.find((f) => f.key === key);
            return (
              <div key={key} className="flex items-center justify-between gap-2">
                <Label htmlFor={`flag-${key}`}>{key}</Label>
                <Switch
                  id={`flag-${key}`}
                  checked={flag?.enabled ?? false}
                  disabled={!canEditFlags}
                  onCheckedChange={(enabled) => void dispatch(updateFlag({ key, enabled }))}
                />
              </div>
            );
          })}
        </section>
      </SheetContent>
    </Sheet>
  );
}
