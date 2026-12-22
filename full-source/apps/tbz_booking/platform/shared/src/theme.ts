// Design tokens from platform/docs/DESIGN.md. Screens read these; never hard-code colours.
export const colors = {
  bg: '#07080C',
  surface: '#11131A',
  surfaceRaised: '#1A1D27',
  line: '#2A2E3B',
  text: '#F5F3EE',
  textMuted: '#A3A7B4',
  gold: '#D4AF37',
  goldSoft: '#F0D78A',
  seatFree: '#2B3142',
  seatHeld: '#6B5A2A',
  seatTaken: '#1B1E27',
  // Seat numbers: ≥ 4.5:1 on every tier colour (classic 6.5, premium 5.2, recliner 5.9).
  seatText: '#B4B8C4',
  success: '#3CCB8B',
  warning: '#F2B84B',
  danger: '#FF6B6B',
} as const;

export const space = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const;
export const radius = { input: 8, card: 14, sheet: 22 } as const;
export const typeScale = [12, 14, 16, 19, 24, 30, 40, 56] as const;
export const fonts = { latin: 'Inter', telugu: 'Noto Sans Telugu' } as const;
