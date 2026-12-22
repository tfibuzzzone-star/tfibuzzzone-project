import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw,
  Volume2, VolumeX } from 'lucide-react';
import { catalog, formatTime, isContinuing } from './catalog.js';
import { ContentCarousel } from './collections.jsx';
import { useSession } from './session.jsx';

const speeds = [.75, 1, 1.25, 1.5, 1.75, 2];

export default function Theater({ film, goBack }) {
  const { state, saveProgress } = useSession();
  const media = useRef(null);
  const frame = useRef(null);
  const hls = useRef(null);
  const timer = useRef(null);
  const lastSaved = useRef(0);
  const initialProgress = useRef(state.progress[film.slug]);
  const resumePending = useRef(isContinuing(initialProgress.current));
  const desiredPlayback = useRef(!resumePending.current);
  const [resume, setResume] = useState(resumePending.current);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(film.duration);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [quality, setQuality] = useState(-1);
  const [levels, setLevels] = useState([]);
  const [audioTracks, setAudioTracks] = useState([]);
  const [captionTracks, setCaptionTracks] = useState([]);
  const [audio, setAudio] = useState(0);
  const [caption, setCaption] = useState(-1);
  const [preview, setPreview] = useState(null);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const video = media.current;
    let active = true;
    let fallback = false;

    function useMp4() {
      if (fallback) return setFailure(true);
      fallback = true;
      const previousTime = video.currentTime;
      hls.current?.destroy();
      hls.current = null;
      setLevels([]);
      setQuality(-1);
      setAudioTracks([]);
      setCaptionTracks([]);
      setAudio(0);
      setCaption(-1);
      if (previousTime > 0) {
        video.addEventListener('loadedmetadata', () => { video.currentTime = previousTime; }, { once: true });
      }
      video.src = film.mp4;
    }

    function startWhenReady() {
      if (desiredPlayback.current && !resumePending.current) void video.play().catch(() => {});
    }

    video.addEventListener('error', useMp4);
    video.addEventListener('canplay', startWhenReady);
    const nativeHls = video.canPlayType('application/vnd.apple.mpegurl');
    if (!film.hls) useMp4();
    else if (nativeHls && navigator.vendor === 'Apple Computer, Inc.') video.src = film.hls;
    else {
      import('hls.js').then(({ default: Hls }) => {
        if (!active || fallback) return;
        if (!Hls.isSupported()) {
          if (nativeHls) video.src = film.hls;
          else useMp4();
          return;
        }

        const stream = new Hls({ backBufferLength: 30, maxBufferLength: 35 });
        hls.current = stream;
        stream.on(Hls.Events.MANIFEST_PARSED, () => {
          setLevels(stream.levels.map((level, index) => ({ index, label: level.height + 'p' })));
        });
        stream.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_, event) => {
          setAudioTracks(event.audioTracks);
          setAudio(Math.max(0, stream.audioTrack));
        });
        stream.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_, event) => setAudio(event.id));
        stream.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_, event) => setCaptionTracks(event.subtitleTracks));
        stream.on(Hls.Events.SUBTITLE_TRACK_SWITCH, (_, event) => setCaption(event.id));
        stream.on(Hls.Events.ERROR, (_, event) => { if (event.fatal) useMp4(); });
        stream.loadSource(film.hls);
        stream.attachMedia(video);
      }).catch(() => { if (active && !fallback) useMp4(); });
    }

    return () => {
      active = false;
      video.removeEventListener('error', useMp4);
      video.removeEventListener('canplay', startWhenReady);
      hls.current?.destroy();
      hls.current = null;
      video.removeAttribute('src');
      video.load();
    };
  }, [attempt, film]);

  const persist = useCallback(() => {
    const video = media.current;
    if (!video || resumePending.current || !video.duration || !Number.isFinite(video.duration)) return;
    if (video.currentTime === 0 && !lastSaved.current) return;
    lastSaved.current = Date.now();
    saveProgress(film.slug, video.currentTime, video.duration);
  }, [film.slug, saveProgress]);

  useEffect(() => {
    addEventListener('pagehide', persist);
    return () => removeEventListener('pagehide', persist);
  }, [persist]);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const reveal = useCallback(() => {
    setVisible(true);
    clearTimeout(timer.current);
    if (!media.current?.paused) timer.current = setTimeout(() => setVisible(false), 3000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  function toggle() {
    const video = media.current;
    if (resumePending.current) {
      start(true);
      return;
    }
    if (video.paused) {
      desiredPlayback.current = true;
      void video.play().catch(() => {});
    } else {
      desiredPlayback.current = false;
      video.pause();
    }
    reveal();
  }

  function start(fromSaved) {
    const video = media.current;
    resumePending.current = false;
    setResume(false);
    desiredPlayback.current = true;
    if (fromSaved) {
      const point = initialProgress.current.currentTime;
      if (video.readyState) video.currentTime = point;
      else video.addEventListener('loadedmetadata', () => { video.currentTime = point; }, { once: true });
    }
    void video.play().catch(() => {});
    reveal();
  }

  function seek(position) {
    const video = media.current;
    if (!Number.isFinite(video.duration)) return;
    video.currentTime = Math.max(0, Math.min(video.duration, position));
    setTime(video.currentTime);
    reveal();
  }

  function skip(seconds) {
    seek(media.current.currentTime + seconds);
  }

  function toggleMute() {
    const video = media.current;
    if (video.volume === 0 && !video.muted) video.volume = .7;
    else video.muted = !video.muted;
    reveal();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.current.requestFullscreen) await frame.current.requestFullscreen();
      else if (media.current.webkitSupportsFullscreen) media.current.webkitEnterFullscreen();
    } catch {
      if (media.current.webkitSupportsFullscreen) media.current.webkitEnterFullscreen();
    }
    reveal();
  }

  function handleKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.matches('input, select, textarea')) return;
    if (event.key === ' ' && event.target.closest('a, button')) return;
    const action = {
      ' ': toggle,
      k: toggle,
      ArrowLeft: () => skip(-10),
      ArrowRight: () => skip(10),
      f: toggleFullscreen,
      m: toggleMute,
    }[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (action) {
      event.preventDefault();
      void action();
    }
  }

  useEffect(() => {
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  });

  function positionChanged() {
    const video = media.current;
    setTime(video.currentTime);
    if (!video.paused && Date.now() - lastSaved.current >= 5000) persist();
  }

  function leave() {
    persist();
    goBack();
  }

  const related = catalog.filter(item => item.slug !== film.slug &&
    (item.genre === film.genre || (film.language && item.language === film.language)));

  return <main className="theater-page">
    <section className={'theater-frame' + (!visible && playing ? ' is-idle' : '')}
      aria-label={film.title + ' theater'} ref={frame} onPointerMove={reveal} onFocus={reveal}>
      <video ref={media} poster={film.artwork} playsInline preload="metadata" aria-label={film.title}
        onClick={toggle} onTimeUpdate={positionChanged}
        onLoadedMetadata={() => { if (Number.isFinite(media.current.duration)) setDuration(media.current.duration); }}
        onPlay={() => { setPlaying(true); reveal(); }} onPause={() => {
          setPlaying(false); reveal(); persist();
        }}
        onVolumeChange={() => { setVolume(media.current.volume); setMuted(media.current.muted); }}
        onSeeked={persist} onEnded={persist} />
      <div className="theater-hud">
        <header className="theater-top">
          <button className="icon-button" aria-label="Back to catalog" onClick={leave}><ArrowLeft size={23} /></button>
          <h1>{film.title}</h1>
        </header>
        {!resume && !failure && <div className="transport">
          <button type="button" className="transport-button" onClick={() => skip(-10)} aria-label="Back 10 seconds">
            <RotateCcw size={16} /><span>10</span>
          </button>
          <button type="button" className="transport-button main-play" onClick={toggle}
            aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
          </button>
          <button type="button" className="transport-button" onClick={() => skip(10)} aria-label="Forward 10 seconds">
            <RotateCw size={16} /><span>10</span>
          </button>
        </div>}
        <div className="theater-bottom">
          <div className="scrubber">
            {preview !== null && <span className="scrub-preview" aria-hidden="true" style={{ left: preview * 100 + '%' }}>
              {formatTime(duration * preview)}
            </span>}
            <input type="range" min="0" max={duration} step=".1" value={Math.min(time, duration)}
              aria-label="Playback position" aria-valuetext={formatTime(time) + ' of ' + formatTime(duration)}
              onChange={event => seek(Number(event.target.value))} onPointerLeave={() => setPreview(null)}
              onPointerMove={event => {
                const box = event.currentTarget.getBoundingClientRect();
                setPreview(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)));
              }} />
          </div>
          <div className="control-row">
            <span className="time-label">{formatTime(time)} <span aria-hidden="true">/</span> {formatTime(duration)}</span>
            <span className="remaining">{formatTime(Math.max(0, duration - time))} left</span>
            <div className="control-options">
              <div className="volume-controls">
                <button className="icon-button" aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'} onClick={toggleMute}>
                  {muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                </button>
                <input type="range" min="0" max="1" step=".01" value={muted ? 0 : volume} aria-label="Volume" onChange={event => {
                  media.current.muted = false;
                  media.current.volume = Number(event.target.value);
                }} />
              </div>
              <select aria-label="Playback speed" value={speed} onChange={event => {
                setSpeed(Number(event.target.value));
                media.current.playbackRate = Number(event.target.value);
              }}>{speeds.map(value => <option key={value} value={value}>{value}×</option>)}</select>
              {levels.length > 1 && <select aria-label="Video quality" value={quality} onChange={event => {
                const value = Number(event.target.value);
                setQuality(value);
                if (hls.current) hls.current.currentLevel = value;
              }}><option value="-1">Auto</option>{levels.map(level => <option key={level.index} value={level.index}>{level.label}</option>)}</select>}
              {audioTracks.length > 1 && <select aria-label="Audio track" value={audio} onChange={event => {
                const id = Number(event.target.value);
                setAudio(id);
                if (hls.current) hls.current.audioTrack = id;
              }}>{audioTracks.map((track, index) => <option key={index} value={index}>{track.name || track.lang || 'Audio ' + (index + 1)}</option>)}</select>}
              {captionTracks.length > 0 && <select aria-label="Subtitles" value={caption} onChange={event => {
                const id = Number(event.target.value);
                setCaption(id);
                if (hls.current) hls.current.subtitleTrack = id;
              }}><option value="-1">Subtitles off</option>{captionTracks.map((track, index) =>
                <option key={index} value={index}>{track.name || track.lang || 'Subtitles ' + (index + 1)}</option>)}</select>}
              <button className="icon-button" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFullscreen}>
                {fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
              </button>
            </div>
          </div>
        </div>
      </div>
      {resume && !failure && <div className="theater-message">
        <h2>Continue watching?</h2>
        <div className="button-row">
          <button className="button primary" onClick={() => start(true)}><Play size={17} fill="currentColor" /> Resume at {formatTime(initialProgress.current.currentTime)}</button>
          <button className="button secondary" onClick={() => start(false)}>Start over</button>
        </div>
      </div>}
      {failure && <div className="theater-message">
        <h2>Playback couldn’t start</h2>
        <div className="button-row">
          <button className="button primary" onClick={() => { setFailure(false); setAttempt(value => value + 1); }}>Try again</button>
          <a className="button secondary" href={film.fileSource}>Other viewing options</a>
        </div>
      </div>}
    </section>
    <section className="theater-info page-gutters">
      <p className="film-meta"><span>{film.year}</span><span>{film.genre}</span><span>{film.languageLabel}</span><span>{film.advisory}</span></p>
      <p>{film.description}</p>
      <details><summary>Credits &amp; License</summary>
        <p>{film.credit} <a href={film.license}>Creative Commons Attribution 3.0 Unported</a>.</p>
        <p>Poster artwork was cropped from the film. The streaming copies were re-encoded and retain the full end credits.</p>
        <p><a href={film.source}>Original Blender project</a> · <a href={film.fileSource}>Film source</a></p>
      </details>
    </section>
    {related.length > 0 && <ContentCarousel title="Related films" id="related-films" items={related} />}
  </main>;
}
