import data from './generated/demo-shows.json' with { type: 'json' };

interface Layout {
  screen: string;
  rows: string[];
  groups: number[][];
  wheelchair: string[];
  aisleBefore: string;
}

interface Show {
  id: string;
  time: string;
  layout: keyof typeof data.layouts;
  price: number;
  blocked: string[];
}

export const shows: Show[] = data.shows.map((show) => ({
  ...show,
  layout: show.layout as keyof typeof data.layouts,
}));
export const layouts: Record<Show['layout'], Layout> = data.layouts;

export interface Booking {
  showId: string;
  selected: string[];
  expiresAt: number | null;
  sold: Record<string, string[]>;
  nextTicket: number;
  notice: string;
}

type Action =
  | { type: 'show' | 'seat'; id: string }
  | { type: 'hold' | 'confirm' | 'tick'; now: number }
  | { type: 'release' | 'reset' };

export const initialBooking: Booking = {
  showId: shows[0].id,
  selected: [],
  expiresAt: null,
  sold: {},
  nextTicket: 1,
  notice: '',
};

export function getShow(id: string): Show {
  const show = shows.find((candidate) => candidate.id === id);
  if (!show) throw new Error('Unrecognized demo show.');
  return show;
}

export function unavailable(seat: string, show: Show, booking: Booking): boolean {
  return show.blocked.includes(seat) || Boolean(booking.sold[show.id]?.includes(seat));
}

export function bookingReducer(booking: Booking, action: Action): Booking {
  const show = getShow(booking.showId);
  if ('now' in action && booking.expiresAt !== null && action.now >= booking.expiresAt) {
    return { ...booking, selected: [], expiresAt: null, notice: 'The test hold expired. Choose your seats again.' };
  }

  switch (action.type) {
    case 'show':
      return !booking.expiresAt && shows.some((candidate) => candidate.id === action.id)
        ? { ...booking, showId: action.id, selected: [], notice: '' }
        : booking;
    case 'seat': {
      const layout = layouts[show.layout];
      const valid = layout.rows.some((row) => layout.groups.some((group) => group.some((number) => row + number === action.id)));
      if (booking.expiresAt || !valid || unavailable(action.id, show, booking)) return booking;
      if (booking.selected.includes(action.id)) {
        return { ...booking, selected: booking.selected.filter((seat) => seat !== action.id), notice: '' };
      }
      if (booking.selected.length >= 4) return { ...booking, notice: 'Select up to four seats.' };
      return { ...booking, selected: [...booking.selected, action.id], notice: '' };
    }
    case 'hold':
      return !booking.expiresAt && booking.selected.length
        ? { ...booking, expiresAt: action.now + data.holdSeconds * 1000, notice: 'Test seats held.' }
        : booking;
    case 'confirm':
      if (!booking.expiresAt) return booking;
      return {
        ...booking,
        sold: { ...booking.sold, [show.id]: [...(booking.sold[show.id] || []), ...booking.selected] },
        selected: [],
        expiresAt: null,
        nextTicket: booking.nextTicket + 1,
        notice: 'Demo booking confirmed · TBZ-APP-DEMO-' + String(booking.nextTicket).padStart(4, '0'),
      };
    case 'release':
      return booking.expiresAt
        ? { ...booking, selected: [], expiresAt: null, notice: 'Test hold released.' }
        : booking;
    case 'reset':
      return { ...initialBooking, nextTicket: booking.nextTicket };
    case 'tick':
      return booking;
  }
}
