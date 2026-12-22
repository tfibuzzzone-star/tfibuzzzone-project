import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { runtime } from './runtime.js';

const Session = createContext(null);
const key = 'tbz-ott:guest:v1';
const empty = () => ({ list: [], progress: {} });

function readGuest() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(value?.list) && value.progress && typeof value.progress === 'object') return value;
  } catch {
    return empty();
  }
  return empty();
}

function replaceGuest(value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // In private environments where storage is blocked, viewing still works.
  }
}

export async function api(path, body, method = body === undefined ? 'GET' : 'POST', keepalive = false) {
  const response = await fetch(runtime.apiBase + path, {
    method, keepalive,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(runtime.restNonce ? { 'X-WP-Nonce': runtime.restNonce } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || result.message || 'Something went wrong.');
  return result;
}

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [state, setState] = useState(readGuest);
  const [ready, setReady] = useState(false);
  const [syncWarning, setSyncWarning] = useState('');
  const snapshot = useRef({ user: null, state });
  const mutations = useRef(Promise.resolve());

  const replace = useCallback((nextUser, nextState) => {
    snapshot.current = { user: nextUser, state: nextState };
    setUser(nextUser);
    setState(nextState);
  }, []);

  useEffect(() => {
    let active = true;
    api('session').then(({ user: nextUser, state: next }) => {
      if (active && nextUser) replace(nextUser, next);
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [replace]);

  useEffect(() => {
    function syncGuest(event) {
      if (event.key === key && !snapshot.current.user) replace(null, readGuest());
    }
    addEventListener('storage', syncGuest);
    return () => removeEventListener('storage', syncGuest);
  }, [replace]);

  const change = useCallback((update, payload) => {
    const { user: currentUser, state: currentState } = snapshot.current;
    const next = update(currentState);
    replace(currentUser, next);
    if (!currentUser) {
      replaceGuest(next);
      return;
    }
    mutations.current = mutations.current.then(async () => {
      try {
        await api('state', payload, 'PUT', true);
        setSyncWarning('');
      } catch {
        setSyncWarning('Your changes are visible here. Sync is temporarily unavailable.');
      }
    });
  }, [replace]);

  const saveProgress = useCallback((slug, currentTime, duration) => {
    if (!Number.isFinite(currentTime) || !Number.isFinite(duration) || duration < 1) return;
    const progress = { currentTime, duration, updatedAt: Date.now() };
    change(current => ({ ...current, progress: { ...current.progress, [slug]: progress } }),
      { kind: 'progress', slug, progress });
  }, [change]);

  function toggleList(slug) {
    const saved = !snapshot.current.state.list.includes(slug);
    change(current => ({
      ...current,
      list: saved ? [slug, ...current.list] : current.list.filter(item => item !== slug),
    }), { kind: 'list', slug, saved });
  }

  async function signIn(email, password, mode) {
    const result = await api('auth', { email, password, mode, guest: readGuest() });
    replaceGuest(empty());
    replace(result.user, result.state);
    setSyncWarning('');
  }

  async function signOut() {
    await mutations.current;
    await api('signout', {});
    replace(null, readGuest());
    setSyncWarning('');
  }

  return <Session.Provider value={{
    user, ready, state, syncWarning, toggleList, saveProgress, signIn, signOut,
  }}>{children}</Session.Provider>;
}

export function useSession() {
  return useContext(Session);
}
