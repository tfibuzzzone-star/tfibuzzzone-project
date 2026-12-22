// Light entry point: geometry and seat facts only (no three.js). The WebGL viewers live in
// '@tbz/seatview/viewer' and are loaded on demand.
export * from './geometry.ts';
export { trailerLight, TRAILER_LENGTH, type TrailerTitles } from './trailer.ts';
// Real Hall view: manifest, network (prefetch) and comfort maths, without three.js.
export { type HallManifest, pickStill } from './realhall/manifest.ts';
export { loadManifest, prefetchHall, fetchBytes, forgetHallFiles, isFetched } from './realhall/loader.ts';
export { comfort, seatedEyeFor, type Comfort, type ComfortNote } from './realhall/ergonomics.ts';

export { isAppleMobileBrowser, WebGLContextError } from './webgl.ts';
