/**
 * WHAT   Route module for /learn (Stage 1 placeholder): lists the tracks and any lessons found.
 * TOPIC  React Router lazy route modules; reading a glob registry.
 * HOW    Shows the placeholder plus the number of lessons per track, proving the registry works.
 *        Stage 2F replaces this with the full lesson framework.
 * SEE    apps/portal/src/features/learn/registry.ts
 * WHY    The navigation and permissions for Learn work from day one; Stage 2 replaces only this file's content.
 * TRADE-OFF  A placeholder ships no feature value yet, but lets parallel builders start from a working route.
 * SAY IT "Route modules export `Component`, so React Router can lazy-load each page as its own chunk."
 */
import { Badge } from '@atlas/ui';
import { PlaceholderPage } from '@/shared/components/PlaceholderPage.tsx';
import { lessonsByTrack } from '../registry.ts';
import { TRACKS } from '../types.ts';

/** The Learn page. @example <Component /> */
export function Component() {
  return (
    <div className="grid gap-4">
      <PlaceholderPage featureId="learn" />
      <ul className="flex flex-wrap gap-2" aria-label="Tracks">
        {TRACKS.map((track) => (
          <li key={track}>
            <Badge tone="outline">
              {track}: {lessonsByTrack(track).length}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
