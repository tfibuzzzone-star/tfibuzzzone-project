// Seat inventory: the only code allowed to change show_seats.
// Rules (RULES.md 1, 3, 5): the server decides availability; every selected seat is checked together;
// a conflict leaves the whole selection unchanged; confirmed bookings survive retries.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { tx } from './db.ts';

export const HOLD_SECONDS = Number(process.env.TBZ_HOLD_SECONDS ?? 420); // 7 minutes
export const MAX_SEATS = 10;

export class InventoryError extends Error {
  code: string;
  status: number;
  detail?: unknown;
  constructor(code: string, message: string, status: number, detail?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export interface HoldResult {
  holdId: string;
  token: string; // bearer secret; only its hash is stored
  expiresAt: string;
  seats: string[];
  total: number;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function holdSeats(pool: pg.Pool, showId: string, seatKeys: string[]): Promise<HoldResult> {
  const keys = [...new Set(seatKeys)].sort(); // sorted locking order prevents deadlocks
  if (!keys.length || keys.length > MAX_SEATS) {
    throw new InventoryError('selection', `Choose between 1 and ${MAX_SEATS} seats.`, 400);
  }
  if (keys.length !== seatKeys.length) throw new InventoryError('selection', 'Each seat can be chosen once.', 400);

  const token = randomBytes(32).toString('base64url');
  const holdId = randomUUID();
  return tx(pool, async (db) => {
    const show = await db.query('select id, starts_at from shows where id = $1', [showId]);
    if (!show.rowCount) throw new InventoryError('show', 'This show does not exist.', 404);
    if (new Date(show.rows[0].starts_at).getTime() < Date.now()) {
      throw new InventoryError('show_started', 'This show has already started.', 409);
    }
    const rows = await db.query(
      `select seat_key, status, hold_expires_at, price from show_seats
        where show_id = $1 and seat_key = any($2::text[]) order by seat_key for update`,
      [showId, keys],
    );
    if (rows.rowCount !== keys.length) {
      const found = new Set(rows.rows.map((r) => r.seat_key));
      throw new InventoryError('seat', 'One or more seats do not exist in this show.', 400, { missing: keys.filter((k) => !found.has(k)) });
    }
    const now = Date.now();
    const unavailable = rows.rows
      .filter((r) => !(r.status === 'free' || (r.status === 'held' && new Date(r.hold_expires_at).getTime() <= now)))
      .map((r) => r.seat_key);
    if (unavailable.length) {
      throw new InventoryError('unavailable', 'Someone just took one of these seats. Your other choices are still free.', 409, { unavailable });
    }
    const expires = await db.query(`select now() + make_interval(secs => $1) as t`, [HOLD_SECONDS]);
    const expiresAt: Date = expires.rows[0].t;
    await db.query(
      `insert into holds (id, show_id, token_hash, seat_keys, expires_at) values ($1, $2, $3, $4, $5)`,
      [holdId, showId, hash(token), keys, expiresAt],
    );
    await db.query(
      `update show_seats set status = 'held', hold_id = $3, hold_expires_at = $4, version = version + 1
        where show_id = $1 and seat_key = any($2::text[])`,
      [showId, keys, holdId, expiresAt],
    );
    await db.query(`insert into seat_events (show_id, seat_keys, action, hold_id) values ($1, $2, 'hold', $3)`, [showId, keys, holdId]);
    await db.query(`select pg_notify('seats', $1)`, [showId]);
    const total = rows.rows.reduce((sum, r) => sum + r.price, 0);
    return { holdId, token, expiresAt: expiresAt.toISOString(), seats: keys, total };
  });
}

async function lockHold(db: pg.PoolClient, holdId: string, token: string) {
  const res = await db.query('select * from holds where id = $1 for update', [holdId]);
  if (!res.rowCount || res.rows[0].token_hash !== hash(token)) {
    throw new InventoryError('hold', 'This seat hold was not found.', 404);
  }
  return res.rows[0];
}

export interface Booking {
  reference: string;
  showId: string;
  seats: string[];
  total: number;
  createdAt: string;
}

export async function confirmHold(pool: pg.Pool, holdId: string, token: string): Promise<Booking> {
  return tx(pool, async (db) => {
    const hold = await lockHold(db, holdId, token);
    if (hold.state === 'confirmed') {
      // Idempotent retry: return the original booking.
      const existing = await db.query('select * from bookings where hold_id = $1', [holdId]);
      return toBooking(existing.rows[0]);
    }
    if (hold.state !== 'active' || new Date(hold.expires_at).getTime() <= Date.now()) {
      throw new InventoryError('expired', 'Your seat hold ended. Please choose seats again.', 410);
    }
    const seats = await db.query(
      `select seat_key, status, hold_id, price from show_seats
        where show_id = $1 and seat_key = any($2::text[]) order by seat_key for update`,
      [hold.show_id, hold.seat_keys],
    );
    if (seats.rows.some((s) => s.status !== 'held' || s.hold_id !== holdId)) {
      throw new InventoryError('expired', 'Your seat hold ended. Please choose seats again.', 410);
    }
    const bookingId = randomUUID();
    const reference = 'TBZ-' + randomBytes(5).toString('hex').toUpperCase();
    const total = seats.rows.reduce((sum, s) => sum + s.price, 0);
    const booking = await db.query(
      `insert into bookings (id, reference, hold_id, show_id, seat_keys, total) values ($1, $2, $3, $4, $5, $6) returning *`,
      [bookingId, reference, holdId, hold.show_id, hold.seat_keys, total],
    );
    await db.query(
      `update show_seats set status = 'booked', booking_id = $3, hold_expires_at = null, version = version + 1
        where show_id = $1 and seat_key = any($2::text[])`,
      [hold.show_id, hold.seat_keys, bookingId],
    );
    await db.query(`update holds set state = 'confirmed' where id = $1`, [holdId]);
    await db.query(`insert into seat_events (show_id, seat_keys, action, hold_id) values ($1, $2, 'confirm', $3)`, [hold.show_id, hold.seat_keys, holdId]);
    await db.query(`select pg_notify('seats', $1)`, [hold.show_id]);
    return toBooking(booking.rows[0]);
  });
}

export async function releaseHold(pool: pg.Pool, holdId: string, token: string): Promise<void> {
  await tx(pool, async (db) => {
    const hold = await lockHold(db, holdId, token);
    if (hold.state !== 'active') return;
    await db.query(
      `update show_seats set status = 'free', hold_id = null, hold_expires_at = null, version = version + 1
        where show_id = $1 and hold_id = $2 and status = 'held'`,
      [hold.show_id, holdId],
    );
    await db.query(`update holds set state = 'released' where id = $1`, [holdId]);
    await db.query(`insert into seat_events (show_id, seat_keys, action, hold_id) values ($1, $2, 'release', $3)`, [hold.show_id, hold.seat_keys, holdId]);
    await db.query(`select pg_notify('seats', $1)`, [hold.show_id]);
  });
}

/** Frees seats whose holds have expired. Safe to run often; reads already treat expired holds as free. */
export async function sweepExpired(pool: pg.Pool): Promise<number> {
  return tx(pool, async (db) => {
    const res = await db.query(
      `update show_seats set status = 'free', hold_id = null, hold_expires_at = null, version = version + 1
        where status = 'held' and hold_expires_at <= now() returning show_id`,
    );
    await db.query(`update holds set state = 'expired' where state = 'active' and expires_at <= now()`);
    for (const showId of new Set(res.rows.map((r) => r.show_id))) await db.query(`select pg_notify('seats', $1)`, [showId]);
    return res.rowCount ?? 0;
  });
}

export async function seatStatus(pool: pg.Pool, showId: string) {
  const res = await pool.query(
    `select seat_key, tier, price,
            case when status = 'held' and hold_expires_at <= now() then 'free' else status end as status
       from show_seats where show_id = $1`,
    [showId],
  );
  return res.rows as { seat_key: string; tier: string; price: number; status: string }[];
}

function toBooking(row: { reference: string; show_id: string; seat_keys: string[]; total: number; created_at: Date }): Booking {
  return { reference: row.reference, showId: row.show_id, seats: row.seat_keys, total: row.total, createdAt: row.created_at.toISOString() };
}
