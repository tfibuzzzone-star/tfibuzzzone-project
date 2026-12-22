import { runtime } from './runtime.js';

export const languages = {
  telugu: 'Telugu',
  tamil: 'Tamil',
  hindi: 'Hindi',
  english: 'English',
  malayalam: 'Malayalam',
  kannada: 'Kannada',
};

export const catalog = [{
  slug: 'big-buck-bunny',
  title: 'Big Buck Bunny',
  year: 2008,
  duration: 635,
  durationLabel: '10 min',
  genre: 'Animation',
  advisory: 'Cartoon violence',
  language: null,
  languageLabel: 'No dialogue',
  description: 'When three forest bullies push a gentle giant too far, he gives them a taste of their own tricks.',
  artwork: runtime.mediaBase + 'big-buck-bunny.jpg',
  poster: runtime.mediaBase + 'big-buck-bunny-poster.jpg',
  mp4: runtime.mediaBase + 'big-buck-bunny.mp4',
  hls: runtime.hls ? runtime.mediaBase + 'hls/master.m3u8' : null,
  credit: '© 2008 Blender Foundation / www.bigbuckbunny.org. Directed by Sacha Goedegebure.',
  license: 'https://creativecommons.org/licenses/by/3.0/',
  source: 'https://peach.blender.org/about/',
  fileSource: 'https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny_4K.webm',
  free: true,
}];

export const featured = catalog[0];

export function filmBySlug(slug) {
  return catalog.find(film => film.slug === slug);
}

export function watchPath(slug) {
  return '/ott/watch/' + slug;
}

export function formatTime(seconds) {
  const value = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(value / 60);
  const rest = String(value % 60).padStart(2, '0');
  return minutes + ':' + rest;
}

export function isContinuing(entry) {
  return entry && entry.currentTime > 5 && entry.currentTime < entry.duration - 10;
}
