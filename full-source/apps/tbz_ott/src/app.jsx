import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bell, Check, CircleUserRound, Film, Play, Plus, Search, X } from 'lucide-react';
import { catalog, featured, filmBySlug, isContinuing, languages, watchPath } from './catalog.js';
import { api, useSession } from './session.jsx';
import { runtime } from './runtime.js';
import { ContentCarousel, FilmCard } from './collections.jsx';

const Theater = lazy(() => import('./theater.jsx'));
const navigation = [['Home', '/ott'], ['Languages', '/ott/language'], ['My List', '/ott/my-list']];

function Brand() {
  return <Link className="brand" to="/ott" aria-label="TBZ OTT home">
    <span className="brand-mark" aria-hidden="true"><Play size={15} fill="currentColor" /></span>
    <span>TBZ <strong>OTT</strong></span>
  </Link>;
}

function Header() {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const search = useRef(null);
  const searchBox = useRef(null);
  const location = useLocation();
  const matched = query.trim() ? catalog.filter(film => [film.title, film.genre, film.languageLabel]
    .some(field => field.toLowerCase().includes(query.trim().toLowerCase()))) : [];

  useEffect(() => {
    setSearchOpen(false);
    setQuery('');
  }, [location.pathname, location.search]);

  useEffect(() => {
    function closeOutside(event) {
      if (!searchBox.current?.contains(event.target)) setSearchOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  useEffect(() => { if (searchOpen) search.current?.focus(); }, [searchOpen]);

  return <header className="site-header">
    <div className="header-inner">
      <Brand />
      <nav id="main-nav" aria-label="OTT navigation" className="site-nav">
        {navigation.map(([label, path]) => <NavLink key={path} to={path} end={path === '/ott'}>{label}</NavLink>)}
      </nav>
      <div className="header-actions">
        <div className="search-box" ref={searchBox} onKeyDown={event => {
          if (event.key === 'Escape') {
            setSearchOpen(false);
            searchBox.current.querySelector('button')?.focus();
          }
        }}>
          <button className="icon-button" onClick={() => setSearchOpen(!searchOpen)}
            aria-label="Search titles" aria-expanded={searchOpen}><Search size={20} /></button>
          {searchOpen && <div className="search-panel">
            <input ref={search} type="search" aria-label="Search films" placeholder="Search films" value={query} onChange={event => setQuery(event.target.value)} />
            {query.trim() && (matched.length ? <ul>{matched.map(film => <li key={film.slug}>
              <Link to={watchPath(film.slug)} state={{ from: location.pathname }}><Play size={15} /> {film.title}</Link>
            </li>)}</ul> : <p role="status">No titles match your search.</p>)}
          </div>}
        </div>
      </div>
    </div>
  </header>;
}

function AccountButton() {
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  return <>
    <button className="button secondary" onClick={() => setOpen(true)}><CircleUserRound size={18} /> Your account</button>
    <dialog className="account-dialog" aria-labelledby="account-title" ref={dialog} onClose={() => setOpen(false)}>
      {open && <AccountPanel close={() => setOpen(false)} />}
    </dialog>
  </>;
}

function AccountPanel({ close }) {
  const { user, ready, signIn, signOut } = useSession();
  const [mode, setMode] = useState('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (user) await signOut();
      else {
        const form = new FormData(event.currentTarget);
        await signIn(form.get('email'), form.get('password'), mode);
      }
      close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="icon-button dialog-close" aria-label="Close account" onClick={close}><X size={20} /></button>
    <h2 id="account-title">{user ? 'Your account' : mode === 'signin' ? 'Sign in' : 'Create your account'}</h2>
    <p className="muted">{user ? user.email : 'Keep your watchlist and progress in sync across devices.'}</p>
    <form onSubmit={run} className="account-form">
      {!user && <>
        <label>Email<input type="email" name="email" autoComplete="email" required /></label>
        <label>Password<input type="password" name="password" minLength={mode === 'register' ? 12 : undefined}
          maxLength={128} required autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} /></label>
        {mode === 'register' && <p className="muted small">Use at least 12 characters.</p>}
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="button primary" disabled={busy || !ready}>{user ? 'Sign out' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
    </form>
    {!user && <button className="text-button" onClick={() => { setMode(mode === 'signin' ? 'register' : 'signin'); setError(''); }}>
      {mode === 'signin' ? 'Create an account' : 'Use an existing account'}
    </button>}
  </>;
}

function Shell() {
  const { syncWarning } = useSession();
  return <>
    <a href="#main" className="skip-link">Skip to content</a>
    <Header />
    {syncWarning && <p className="sync-warning" role="status">{syncWarning}</p>}
    <main id="main"><Outlet /></main>
  </>;
}

export function ListButton({ film }) {
  const { state, ready, toggleList } = useSession();
  const saved = state.list.includes(film.slug);
  return <button className="button secondary" aria-pressed={saved} disabled={!ready} onClick={() => toggleList(film.slug)}>
    {saved ? <Check size={19} /> : <Plus size={19} />} My List
  </button>;
}

function Hero({ film }) {
  const { pathname } = useLocation();
  return <section className="hero" aria-labelledby="featured-title">
    <img className="hero-image" src={film.artwork} alt="" fetchPriority="high" />
    <div className="hero-content page-gutters">
      <p className="eyebrow">FREE TO WATCH</p>
      <h1 id="featured-title">{film.title}</h1>
      <p className="film-meta">
        <span>{film.year}</span><span>{film.durationLabel}</span><span>{film.genre}</span><span>{film.languageLabel}</span><span>{film.advisory}</span>
      </p>
      <p className="hero-description">{film.description}</p>
      <div className="button-row">
        <Link className="button primary" to={watchPath(film.slug)} state={{ from: pathname }}><Play size={18} fill="currentColor" /> Watch Now</Link>
        <ListButton film={film} />
      </div>
    </div>
  </section>;
}

function LanguageLinks({ active, allLabel = 'All' }) {
  return <nav className="language-links" aria-label="Browse by language">
    <NavLink to="/ott/language" end className={!active ? 'is-active' : undefined}>{allLabel}</NavLink>
    {Object.entries(languages).map(([key, label]) => <NavLink key={key} to={'/ott/language/' + key}>{label}</NavLink>)}
  </nav>;
}

function Home() {
  const { state } = useSession();
  const continuing = catalog.filter(film => isContinuing(state.progress[film.slug])).sort((a, b) =>
    state.progress[b.slug].updatedAt - state.progress[a.slug].updatedAt);
  return <>
    <Hero film={featured} />
    <nav className="home-languages page-gutters" aria-label="Language collections">
      <LanguageLinks />
    </nav>
    <UpcomingRegional />
    {!!continuing.length && <ContentCarousel title="Continue watching" id="continue-watching" items={continuing} progress={state.progress} />}
    <ContentCarousel title="Free to watch" id="free-to-watch" items={catalog.filter(film => film.free && film.slug !== featured.slug)} />
  </>;
}

function UpcomingRegional() {
  return <section className="collection region-collection page-gutters" aria-labelledby="upcoming-title">
    <div className="section-heading"><h2 id="upcoming-title">Coming soon to TBZ OTT</h2></div>
    <div className="carousel region-rail">
      {Object.entries(languages).map(([key, label]) => <Link key={key}
        to={'/ott/language/' + key + '?notify=1'} className={'film-card region-card region-' + key}
        aria-label={'Notify me about upcoming ' + label + ' films'}>
        <div className="region-art">
          <span className="region-status">COMING SOON</span>
          <strong>{label}</strong>
          <span className="notify-badge"><Bell size={13} /> Notify Me</span>
        </div>
      </Link>)}
    </div>
  </section>;
}

function Movies() {
  return <div className="inner-page">
    <div className="page-heading page-gutters"><h1>Movies</h1></div>
    <ContentCarousel title="Free to watch" id="free-to-watch" items={catalog.filter(film => film.free)} />
  </div>;
}

function LanguageAlert({ language }) {
  const { user } = useSession();
  const location = useLocation();
  const [formOpen, setFormOpen] = useState(() => new URLSearchParams(location.search).has('notify'));
  const [status, setStatus] = useState({ pending: false, saved: false, error: '' });
  const label = languages[language];

  async function save(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    setStatus({ pending: true, saved: false, error: '' });
    try {
      await api('language-alerts', { email, language });
      setStatus({ pending: false, saved: true, error: '' });
    } catch (error) {
      setStatus({ pending: false, saved: false, error: error.message });
    }
  }

  return <div className="empty-card">
    <span className="empty-icon"><Bell size={24} /></span>
    <h2>{label} titles are coming soon</h2>
    {!formOpen && <button className="button primary" onClick={() => setFormOpen(true)}>Notify Me</button>}
    {formOpen && (status.saved ? <p role="status">Your interest in {label} releases is saved.</p> :
      <form onSubmit={save} className="notification-form">
        <label>Email for {label} release alerts<input autoFocus type="email" name="email" autoComplete="email" defaultValue={user?.email} required /></label>
        <button className="button primary" disabled={status.pending}>Save alert preference</button>
        {status.error && <p className="form-error" role="alert">{status.error}</p>}
      </form>)}
  </div>;
}

function Language() {
  const { lang } = useParams();
  if (lang && !Object.hasOwn(languages, lang)) return <NotFound />;
  const label = lang ? languages[lang] : 'Languages';
  const languageTitles = lang ? catalog.filter(film => film.language === lang) : catalog;
  return <div className="inner-page">
    <div className="page-heading page-gutters">
      <h1>{label}</h1><LanguageLinks active={lang} />
    </div>
    {languageTitles.length ? <ContentCarousel title={lang ? label + ' films' : 'All films'} id="language-films" items={languageTitles} />
      : <div className="page-gutters"><LanguageAlert key={lang} language={lang} /></div>}
  </div>;
}

function MyList() {
  const { state, ready } = useSession();
  const films = state.list.map(filmBySlug).filter(Boolean);
  return <div className="inner-page">
    <div className="page-heading page-gutters list-heading"><h1>My List</h1>{runtime.accountUi && <AccountButton />}</div>
    {!ready ? <p className="page-gutters" role="status">Loading your list…</p> : films.length ?
      <div className="page-gutters list-grid">{films.map(film => <div key={film.slug}>
        <FilmCard film={film} /><ListButton film={film} />
      </div>)}</div> :
      <div className="page-gutters"><div className="empty-card">
        <span className="empty-icon"><Plus size={24} /></span>
        <h2>Save films for later</h2>
        <Link className="button primary" to="/ott/movies">Browse movies <ArrowRight size={17} /></Link>
      </div></div>}
  </div>;
}

function NotFound() {
  return <div className="inner-page page-gutters"><div className="empty-card">
    <span className="empty-icon"><Film size={25} /></span><h1>Page not found</h1>
    <Link to="/ott" className="button secondary"><ArrowLeft size={18} /> TBZ OTT home</Link>
  </div></div>;
}

function Watch() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { ready } = useSession();
  const film = filmBySlug(slug);
  if (!film) return <NotFound />;
  if (!ready) return <p className="theater-loading" role="status">Loading player…</p>;
  return <Suspense fallback={<p className="theater-loading" role="status">Loading player…</p>}>
    <Theater key={slug} film={film} goBack={() => navigate(state?.from ?? '/ott')} />
  </Suspense>;
}

export function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo({ top: 0, behavior: 'instant' });
    else requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
  }, [pathname, hash]);
  return <Routes>
    <Route element={<Shell />}>
      <Route path="/ott" element={<Home />} />
      <Route path="/ott/movies" element={<Movies />} />
      <Route path="/ott/language/:lang?" element={<Language />} />
      <Route path="/ott/my-list" element={<MyList />} />
      <Route path="*" element={<NotFound />} />
    </Route>
    <Route path="/ott/watch/:slug" element={<Watch />} />
  </Routes>;
}
