import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { watchPath } from './catalog.js';

export function FilmCard({ film, progress }) {
  const { pathname } = useLocation();
  const landscape = Boolean(progress);
  const [loaded, setLoaded] = useState(false);
  return <Link to={watchPath(film.slug)} state={{ from: pathname }} className={'film-card' + (landscape ? ' is-landscape' : '')}>
    <div className={loaded ? "card-art" : "card-art is-loading"}>
      <img src={landscape ? film.artwork : film.poster} alt="" loading="lazy" onLoad={() => setLoaded(true)} onError={() => setLoaded(true)}
        width={landscape ? 854 : 320} height="480" />
      <span className="card-play" aria-hidden="true"><Play size={19} fill="currentColor" /></span>
      {progress && <progress aria-label="Watch progress" max={progress.duration} value={progress.currentTime} />}
    </div>
    <strong>{film.title}</strong>
    <span className="card-meta">{film.year} · {film.genre}</span>
  </Link>;
}

export function ContentCarousel({ title, items, id, progress }) {
  const rail = useRef(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const row = rail.current;
    if (!row) return;
    function measure() {
      setEdges({
        previous: row.scrollLeft > 2,
        next: row.scrollLeft < row.scrollWidth - row.clientWidth - 2,
      });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    row.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => { observer.disconnect(); row.removeEventListener('scroll', measure); };
  }, [items.length]);

  function scroll(direction) {
    rail.current.scrollBy({ left: direction * rail.current.clientWidth * .8, behavior: 'auto' });
  }

  if (!items.length) return null;
  return <section className="collection page-gutters" id={id} aria-labelledby={id + '-title'}>
    <div className="section-heading">
      <h2 id={id + '-title'}>{title}</h2>
      {(edges.previous || edges.next) && <div className="carousel-actions">
        <button className="icon-button" disabled={!edges.previous} onClick={() => scroll(-1)} aria-label={'Previous ' + title}><ChevronLeft size={20} /></button>
        <button className="icon-button" disabled={!edges.next} onClick={() => scroll(1)} aria-label={'Next ' + title}><ChevronRight size={20} /></button>
      </div>}
    </div>
    <div className="carousel" ref={rail}>
      {items.map(film => <FilmCard key={film.slug} film={film} progress={progress?.[film.slug]} />)}
    </div>
  </section>;
}
