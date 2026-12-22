import data from './generated/directory.json' with { type: 'json' };

export const states = ['Andhra Pradesh', 'Telangana'] as const;
export type Region = typeof states[number];
export type Theatre = typeof data.venues[number];
const index = data.venues.map((venue) => ({
  venue,
  label: [venue.name, venue.city, venue.area, venue.address, venue.pin].join(' ').toLocaleLowerCase('en-IN'),
}));

export function findTheatres(query: string, state: Region | null): Theatre[] {
  const terms = query.toLocaleLowerCase('en-IN').trim().split(/\s+/).filter(Boolean);
  return index
    .filter(({ venue, label }) => (!state || venue.state === state) && terms.every((term) => label.includes(term)))
    .map(({ venue }) => venue);
}
