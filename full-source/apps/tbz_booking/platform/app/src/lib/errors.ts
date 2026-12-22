// Plain-language error states (G-13, GOAL target 13: every error state offers a recovery action).
// Screens pass the caught error and what they were loading; this returns the kind of failure and the EN/TE
// title and body keys. The screen supplies the recovery buttons, because the right next step depends on the screen.
import { ApiError } from './api';
import type { Key } from './i18n';

export type ErrorKind = 'offline' | 'notFound' | 'taken' | 'started' | 'expired' | 'busy' | 'upgrading' | 'disabled' | 'generic';
export type Subject = 'film' | 'show' | 'cinema' | 'layout' | 'list';

export interface ErrorInfo { kind: ErrorKind; title: Key; body: Key }

const NOT_FOUND: Record<Subject, Key> = { film: 'errFilm', show: 'errShow', cinema: 'errCinema', layout: 'errLayout', list: 'errGeneric' };

export function errorInfo(error: unknown, subject: Subject = 'list'): ErrorInfo {
  const e = error instanceof ApiError ? error : null;
  const status = e?.status ?? -1;
  if (status === 0) return { kind: 'offline', title: 'errOffline', body: 'errOfflineBody' };
  if (status === 404) return { kind: 'notFound', title: NOT_FOUND[subject], body: 'errNotFoundBody' };
  if (status === 409 && e?.code === 'show_started') return { kind: 'started', title: 'errStarted', body: 'errStartedBody' };
  if (status === 409) return { kind: 'taken', title: 'errTaken', body: 'errTakenBody' };
  if (status === 410) return { kind: 'expired', title: 'errExpired', body: 'errExpiredBody' };
  if (status === 429) return { kind: 'busy', title: 'errBusy', body: 'errBusyBody' };
  // 503 "busy" (PR #31, B-010): the server is overloaded right now; api() has already retried it twice.
  if (status === 503 && e?.code === 'busy') return { kind: 'busy', title: 'errServerBusy', body: 'errServerBusyBody' };
  if (status === 503) return { kind: 'upgrading', title: 'errUpgrading', body: 'errUpgradingBody' };
  if (status === 403) return { kind: 'disabled', title: 'errDisabled', body: 'errDisabledBody' };
  return { kind: 'generic', title: 'errGeneric', body: 'errGenericBody' };
}
