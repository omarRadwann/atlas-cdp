/**
 * WHAT   Dashboard controls: event rate slider (1-500/s), pause/resume, time range, the
 *        "naive mode" switch and a button that drops the live connection.
 * WHY    The reader learns by changing things: raise the rate, flip naive mode, watch the
 *        meter; drop the connection, watch the reconnect and the resync.
 * TOPIC  Controlled inputs with a local draft; mutations that write into the query cache;
 *        `aria-pressed` toggle buttons; native range inputs for keyboard access.
 * HOW    - The rate is the mock server's dev setting (server state). The slider keeps a local
 *          draft while dragging and commits on release (pointer up, key up, blur), so we
 *          send one PUT, not one per pixel. `onSuccess` writes the server's answer into the
 *          cache with `setQueryData`: no refetch, and the dev panel shows the same value.
 *        - Pause holds the store (`setHold('user')`): data keeps arriving, views stop.
 *        - Range and naive mode are URL state (props from the route).
 * TRADE-OFF  Committing on release means the value is not applied while dragging. Applying
 *        live would need a debounce and would still send many requests.
 * SAY IT "Keep a draft locally, commit on release, and put the server's answer straight into the cache."
 * SEE    apps/portal/src/features/live-dashboard/api.ts, apps/portal/src/shell/DevPanel.tsx
 */
import { METRICS_RANGES, type MetricsRange } from '@atlas/domain/live-dashboard';
import { Button, Card, CardContent, Label, Select, Skeleton, Switch } from '@atlas/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, Unplug } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { devSettingsQuery, simulateDisconnect, updateDevSettings } from '../api.ts';
import { useLiveRuntime } from '../runtime.ts';

function RateSlider() {
  const { t } = useTranslation('live-dashboard');
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const settings = useQuery(devSettingsQuery(http));
  const update = useMutation({
    mutationFn: (eventRate: number) => updateDevSettings(http, { eventRate }),
    onSuccess: (data) => {
      queryClient.setQueryData(devSettingsQuery(http).queryKey, data);
    },
  });
  const [draft, setDraft] = useState<number | null>(null);

  if (settings.isPending) return <Skeleton className="h-9 w-56" />;
  if (settings.isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {t('controls.rateError')}{' '}
        <Button variant="link" size="sm" onClick={() => void settings.refetch()}>
          {t('states.retry')}
        </Button>
      </p>
    );
  }

  // Optimistic display: the draft, then the value being saved, then the server value.
  const shown = draft ?? (update.isPending ? update.variables : undefined) ?? settings.data.eventRate;
  const commit = () => {
    if (draft !== null && draft !== settings.data.eventRate) update.mutate(draft);
    setDraft(null);
  };

  return (
    <div className="grid min-w-56 gap-1">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="live-rate">{t('controls.rate')}</Label>
        <output htmlFor="live-rate" className="text-sm tabular-nums">
          {t('controls.rateValue', { value: shown })}
        </output>
      </div>
      <input
        id="live-rate"
        type="range"
        min={1}
        max={500}
        value={shown}
        onChange={(e) => {
          setDraft(Number(e.target.value));
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        aria-describedby={update.isError ? 'live-rate-error' : undefined}
        className="accent-(--primary)"
      />
      {update.isError ? (
        <p id="live-rate-error" role="alert" className="text-xs text-danger">
          {t('controls.rateSaveError')}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The control bar.
 * @example <ControlsBar range={range} onRangeChange={setRange} naive={naive} onNaiveChange={setNaive} />
 */
export function ControlsBar({
  range,
  onRangeChange,
  naive,
  onNaiveChange,
}: {
  range: MetricsRange;
  onRangeChange: (range: MetricsRange) => void;
  naive: boolean;
  onNaiveChange: (naive: boolean) => void;
}) {
  const { t } = useTranslation('live-dashboard');
  const http = useHttpClient();
  const { store } = useLiveRuntime();
  // A primitive selector: this component re-renders only when the pause flag flips.
  const paused = useStore(store, (s) => s.holds.user);
  const disconnect = useMutation({ mutationFn: () => simulateDisconnect(http) });
  const rangeOptions = METRICS_RANGES.map((r) => ({ value: r, label: t(`range.${r}`) }));

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-x-6 gap-y-4 pt-4">
        <RateSlider />
        <div className="grid gap-1">
          <Label htmlFor="live-range">{t('controls.range')}</Label>
          <Select<MetricsRange>
            id="live-range"
            className="w-40"
            value={range}
            onValueChange={onRangeChange}
            options={rangeOptions}
          />
        </div>
        <Button
          variant="outline"
          aria-pressed={paused}
          onClick={() => {
            store.getState().setHold('user', !paused);
          }}
        >
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          {paused ? t('controls.resume') : t('controls.pause')}
        </Button>
        <div className="grid max-w-xs gap-1">
          <div className="flex items-center gap-2">
            <Switch
              id="live-naive"
              checked={naive}
              onCheckedChange={onNaiveChange}
              aria-describedby="live-naive-help"
            />
            <Label htmlFor="live-naive">{t('controls.naive')}</Label>
          </div>
          <p id="live-naive-help" className="text-xs text-muted-foreground">
            {t('controls.naiveHelp')}
          </p>
        </div>
        <Button variant="ghost" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
          <Unplug aria-hidden />
          {t('controls.disconnect')}
        </Button>
      </CardContent>
    </Card>
  );
}
