import { fromByteArray } from 'base64-js';

const stagingUrl = 'https://staging.tfibuzzzone.com/';
const keyPattern = /^[a-f0-9]{64}$/;
const attemptStates = ['held', 'confirmed', 'released', 'expired', 'reset'] as const;

interface Attempt {
  state: typeof attemptStates[number];
  seats: string[];
  expiresAt: number;
  reference: string | null;
}

export interface StagingSnapshot {
  showId: string;
  price: number;
  serverNow: number;
  unavailable: string[];
  attempt: Attempt | null;
  nextHoldKey: string;
}

type Mutation = { action: 'hold'; seats: string[] } | { action: 'confirm' | 'release' };
type PilotMutation = Mutation | { action: 'start_gateway' | 'check_gateway' };
type Transport = (url: string, options: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;
export type StagingClient = (show: string, hold?: string, change?: Mutation) => Promise<StagingSnapshot>;

interface PilotSeat {
  key: string;
  label: string;
  kind: 'standard' | 'premium' | 'recliner' | 'wheelchair' | 'companion';
  column: number;
  group: number;
}

interface PilotShow {
  venue: string;
  screen: string;
  film: string;
  startsAt: string;
  priceMinor: number;
  currency: 'INR';
  paymentMode: 'razorpay_test' | 'simulation';
  rows: { section: string; label: string; aisleBefore: boolean; seats: PilotSeat[] }[];
}

interface PilotPayment {
  mode: PilotShow['paymentMode'];
  amountMinor: number;
  currency: 'INR';
  status: 'awaiting' | 'approved' | 'created' | 'paid' | 'partially_paid' | 'expired' | 'cancelled';
  url?: string;
}

export interface PilotSnapshot extends StagingSnapshot {
  show: PilotShow;
  payment?: PilotPayment;
}

export type PilotClient = (hold?: string, change?: PilotMutation) => Promise<PilotSnapshot>;

export class StagingRequestError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** Name used by the checkout recovery code and tests. */
export { StagingRequestError as StagingResponseError };

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function parseSnapshot(value: unknown, show: string): StagingSnapshot {
  if (!record(value) || value.showId !== show || typeof value.price !== 'number' || !Number.isFinite(value.price) || value.price < 0
    || typeof value.serverNow !== 'number' || !Number.isSafeInteger(value.serverNow) || !strings(value.unavailable)
    || typeof value.nextHoldKey !== 'string' || !keyPattern.test(value.nextHoldKey)) {
    throw new Error('Staging returned an unexpected booking response.');
  }
  const attempt = value.attempt;
  if (attempt !== null && (!record(attempt) || !attemptStates.some((state) => state === attempt.state)
    || !strings(attempt.seats) || typeof attempt.expiresAt !== 'number' || !Number.isSafeInteger(attempt.expiresAt)
    || !(attempt.reference === null || (typeof attempt.reference === 'string' && /^TBZ-DEMO-[A-F0-9]{20}$/.test(attempt.reference))))) {
    throw new Error('Staging returned an unexpected seat hold.');
  }
  return value as unknown as StagingSnapshot;
}

function createStagingTransport(pairingKey: string, username: string, password: string, fetcher: Transport) {
  const user = username.trim();
  if (!user || user.includes(':') || !password) throw new Error('Enter your staging browser username and password.');
  const authorization = 'Basic ' + fromByteArray(new TextEncoder().encode(user + ':' + password));

  return async (route: string, hold?: string, change?: PilotMutation): Promise<unknown> => {
    const endpoint = stagingUrl + '?rest_route=' + encodeURIComponent(route);
    const headers: Record<string, string> = { Authorization: authorization, 'X-TBZ-Mobile': pairingKey, Accept: 'application/json' };
    if (hold) headers['X-TBZ-Hold'] = hold;
    if (change) headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      let reply: Awaited<ReturnType<Transport>>;
      try {
        reply = await fetcher(endpoint, {
          method: change ? 'POST' : 'GET', credentials: 'omit', redirect: 'error',
          headers, body: change ? JSON.stringify(change) : undefined, signal: controller.signal,
        });
      } catch {
        throw new Error('Could not reach staging. Refresh availability before retrying.');
      }
      if (reply.status === 401) throw new StagingRequestError('Staging authentication failed. Check the browser login.', undefined, 401);
      const result: unknown = await reply.json().catch(() => null);
      if (!reply.ok) {
        const error = record(result) ? result : null;
        throw new StagingRequestError(
          typeof error?.message === 'string' ? error.message : 'Staging could not complete the request.',
          typeof error?.code === 'string' ? error.code : undefined,
          reply.status,
        );
      }
      return result;
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createStagingClient(pairing: string, username: string, password: string, fetcher: Transport): StagingClient {
  const matched = /^([1-9][0-9]{0,17})-([a-f0-9]{64})$/.exec(pairing.trim());
  if (!matched) throw new Error('Copy the full pairing key from WordPress.');
  const [, page, key] = matched;
  const send = createStagingTransport(key, username, password, fetcher);
  return async (show, hold, change) => parseSnapshot(await send('/tbz/v1/mobile/drafts/' + page + '/shows/' + show, hold, change), show);
}

function integer(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
}

function parsePilot(value: unknown, showId: string): PilotSnapshot {
  const snapshot = parseSnapshot(value, 'pilot-' + showId);
  if (!record(value) || !record(value.show)) throw new Error('Staging did not provide an allocated pilot show.');
  const show = value.show;
  if (typeof show.venue !== 'string' || typeof show.screen !== 'string' || typeof show.film !== 'string'
    || typeof show.startsAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(show.startsAt)
    || !Number.isFinite(Date.parse(show.startsAt)) || show.currency !== 'INR' || !integer(show.priceMinor, 0)
    || (show.paymentMode !== 'razorpay_test' && show.paymentMode !== 'simulation')
    || !Array.isArray(show.rows) || !show.rows.length) {
    throw new Error('Staging returned invalid pilot show details.');
  }
  const keys = new Set<string>();
  for (const row of show.rows) {
    if (!record(row) || typeof row.section !== 'string' || typeof row.label !== 'string'
      || typeof row.aisleBefore !== 'boolean' || !Array.isArray(row.seats) || !row.seats.length) {
      throw new Error('Staging returned an invalid seat row.');
    }
    for (const seat of row.seats) {
      if (!record(seat) || typeof seat.key !== 'string' || !/^\d{12}$/.test(seat.key) || keys.has(seat.key)
        || typeof seat.label !== 'string' || !['standard', 'premium', 'recliner', 'wheelchair', 'companion'].some((kind) => kind === seat.kind)
        || !integer(seat.column, 1) || !integer(seat.group, 1)) {
        throw new Error('Staging returned an invalid pilot seat.');
      }
      keys.add(seat.key);
    }
  }
  if ([...snapshot.unavailable, ...(snapshot.attempt?.seats ?? [])].some((seat) => !keys.has(seat))) {
    throw new Error('Staging included seats outside the pilot allocation.');
  }
  const payment = value.payment;
  if (payment !== undefined && (!record(payment) || payment.mode !== show.paymentMode || payment.currency !== 'INR'
    || !integer(payment.amountMinor, 0)
    || !['awaiting', 'approved', 'created', 'paid', 'partially_paid', 'expired', 'cancelled'].some((status) => status === payment.status)
    || (payment.url !== undefined && (payment.mode !== 'razorpay_test' || payment.status !== 'created'
      || typeof payment.url !== 'string' || payment.url.includes('\\')
      || !/^https:\/\/(rzp\.io|razorpay\.com)\/\S+$/.test(payment.url))))) {
    throw new Error('Staging returned an invalid pilot payment.');
  }
  return value as unknown as PilotSnapshot;
}

function parsePairing(pairing: string) {
  const matched = /^([1-9][0-9]{0,17})-([1-9][0-9]{0,17})-([a-f0-9]{64})$/.exec(pairing.trim());
  if (!matched) throw new Error('Copy the full pilot pairing code from WordPress.');
  const [, showId, owner, key] = matched;
  return { showId, owner, key };
}

export function pilotPairingScope(pairing: string) {
  const { showId, owner } = parsePairing(pairing);
  return showId + '-' + owner;
}

export function createPilotClient(pairing: string, username: string, password: string, fetcher: Transport, expectedScope?: string): PilotClient {
  const { showId, owner, key } = parsePairing(pairing);
  if (expectedScope && expectedScope !== showId + '-' + owner) {
    throw new Error('Use a replacement code from the same WordPress account and show to recover this checkout.');
  }
  const send = createStagingTransport(owner + '-' + key, username, password, fetcher);
  return async (hold, change) => parsePilot(await send('/tbz/v1/mobile/pilot-shows/' + showId + '/checkout', hold, change), showId);
}
