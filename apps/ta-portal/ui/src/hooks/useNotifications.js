import { useEffect, useState, useRef, useCallback } from 'react';

// useNotifications - shared hook for notifications popup + full page
const MOCK_DELAY = 350;

function mockFetchRecent(appId, identifier, limit = 5, page = 0) {
  // Simple deterministic mock data (for demo). In production, call the real API.
  return new Promise((res) => {
    setTimeout(() => {
      const now = Date.now();
      const items = Array.from({ length: Math.min(30, limit || 10) }).map((_, i) => ({
        id: `mock-${page}-${i}`,
        title: `Application Update for Student ${i + page * (limit || 10)}`,
        message: `Status changed to ${i % 3 === 0 ? 'Interview' : i % 3 === 1 ? 'Offer' : 'Rejected'}`,
        timestamp: new Date(now - (i + page * (limit || 10)) * 1000 * 60 * 15).toISOString(),
        channel: i % 2 === 0 ? 'email' : 'slack',
        read: Math.random() > 0.5,
      }));
      res(items);
    }, MOCK_DELAY);
  });
}

function preferenceError(response) {
  if (response.status === 401 || response.status === 403) {
    return new Error('Please sign in again to manage notification preferences.');
  }
  return new Error('Could not update notification preferences. Please try again.');
}

export function useEventPreferences(identifier) {
  const [events, setEvents] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const url = process.env.NEXT_PUBLIC_BACKEND_URL + process.env.NEXT_PUBLIC_API_EXTENSION +
    '/notifications/event-preferences?expectedUser=' + encodeURIComponent(identifier);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { credentials: 'include', signal: controller.signal });
        if (!response.ok) throw preferenceError(response);
        setEvents(await response.json());
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    load();
    return () => controller.abort();
  }, [url]);

  async function updateEvent(key, enabled) {
    if (busy) return;
    setBusy(true);
    setError('');
    setEvents({ ...events, [key]: enabled });
    try {
      const response = await fetch(url, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: enabled }),
      });
      if (!response.ok) throw preferenceError(response);
      setEvents(await response.json());
    } catch (err) {
      setEvents(events);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return { events, busy, error, updateEvent };
}

export default function useNotifications({ appId = 'ta-portal', identifier = 'current-user' } = {}) {
  // API base for ta-portal server. In dev your server runs on 3300; the Next.js UI runs on 3000.
  // Set NEXT_PUBLIC_BACKEND_URL in your .env (e.g. https://localhost:3300) to override.
  const BASE_API_URL = process.env.NEXT_PUBLIC_BACKEND_URL + process.env.NEXT_PUBLIC_API_EXTENSION;
  const [recent, setRecent] = useState([]); // recent 5 for popup
  const [history, setHistory] = useState([]); // full history
  const [prefs, setPrefs] = useState({ notifyEmail: true, notifySlack: true });
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [page, setPage] = useState(0);
  const [preferenceErrorMessage, setPreferenceErrorMessage] = useState('');
  const preferenceUrl = BASE_API_URL + '/notifications/preferences/' +
    encodeURIComponent(appId) + '/' + encodeURIComponent(identifier);
  const inFlightUpdate = useRef(false);

  const loadPreferences = useCallback(async () => {
    setLoadingPrefs(true);
    setPreferenceErrorMessage('');
    try {
      const response = await fetch(preferenceUrl, { credentials: 'include' });
      if (!response.ok) throw preferenceError(response);
      setPrefs(await response.json());
    } catch (err) {
      setPreferenceErrorMessage(err.message);
    } finally {
      setLoadingPrefs(false);
    }
  }, [preferenceUrl]);

  useEffect(() => {
    if (identifier && identifier !== '__skip__') loadPreferences();
  }, [identifier, loadPreferences]);

  async function updatePreferences(patch) {
    if (inFlightUpdate.current) return;
    inFlightUpdate.current = true;
    setLoadingPrefs(true);
    setPreferenceErrorMessage('');
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      const response = await fetch(preferenceUrl, {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifyEmail: !!next.notifyEmail, notifySlack: !!next.notifySlack }),
      });
      if (!response.ok) throw preferenceError(response);
      const data = await response.json();
      const canonical = data.preference || data;
      setPrefs(canonical);
      window.dispatchEvent(new CustomEvent('notifications:preferences:updated', {
        detail: { identifier, prefs: canonical },
      }));
      return canonical;
    } catch (err) {
      setPrefs(prefs);
      setPreferenceErrorMessage(err.message);
    } finally {
      inFlightUpdate.current = false;
      setLoadingPrefs(false);
    }
  }

  async function loadRecent(limit = 5) {
    setLoadingRecent(true);
    try {
      try {
  const r = await fetch(`${BASE_API_URL}/notifications/recent/${encodeURIComponent(appId)}/${encodeURIComponent(identifier)}?limit=${encodeURIComponent(limit)}&page=0`);
        if (!r.ok) throw new Error(`status ${r.status}`);
        const items = await r.json();
        setRecent((items && Array.isArray(items) ? items.slice(0, limit) : []));
      } catch (e) {
        console.warn('useNotifications: failed to load recent from', `${BASE_API_URL}/notifications/recent/${appId}/${identifier}`, e?.message || e);
        const items = await mockFetchRecent(appId, identifier, limit, 0);
        setRecent(items.slice(0, limit));
      }
    } finally {
      setLoadingRecent(false);
    }
  }

  async function loadHistory(pageToLoad = 0, pageSize = 20, filters = {}, search = '') {
    setLoadingHistory(true);
    try {
      try {
        const r = await fetch(`${BASE_API_URL}/notifications/recent/${encodeURIComponent(appId)}/${encodeURIComponent(identifier)}?limit=${encodeURIComponent(pageSize)}&page=${encodeURIComponent(pageToLoad)}`);
        if (!r.ok) throw new Error(`status ${r.status}`);
        const items = await r.json();
        if (pageToLoad === 0) setHistory(items);
        else setHistory((prev) => [...prev, ...items]);
        setPage(pageToLoad);
        return items;
      } catch (e) {
        // fallback to mock for dev/offline
        console.warn('useNotifications: failed to load history from', `${BASE_API_URL}/notifications/recent/${appId}/${identifier}`, e?.message || e);
        const items = await mockFetchRecent(appId, identifier, pageSize, pageToLoad);
        if (pageToLoad === 0) setHistory(items);
        else setHistory((prev) => [...prev, ...items]);
        setPage(pageToLoad);
        return items;
      }
    } finally {
      setLoadingHistory(false);
    }
  }

  return {
    recent,
    history,
    prefs,
    loadingPrefs,
    preferenceErrorMessage,
    loadingRecent,
    loadingHistory,
    loadRecent,
    loadHistory,
    loadPreferences,
    updatePreferences,
    page,
  };
}
