import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useNotification } from '@/contexts/NotificationContext';

const selector = '[data-portal-card]';

function scroller(node) {
  for (let parent = node?.parentElement; parent; parent = parent.parentElement) {
    if (parent === document.body) break;
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) &&
        parent.scrollHeight > parent.clientHeight) return parent;
  }
  return window;
}

function visible(node) {
  return node?.isConnected && node.getBoundingClientRect().height > 0 &&
    !node.closest('.MuiCollapse-hidden, [hidden]');
}

// Capture just before changing the list, including any scrolling during the request.
function snapshot(id, created) {
  const cards = Array.from(document.querySelectorAll(selector)).filter(visible);
  const target = cards.find(card => card.dataset.portalCard === id);
  const root = scroller(target || cards[0]);
  const top = root === window ? 0 : root.getBoundingClientRect().top;
  const bottom = root === window ? innerHeight : root.getBoundingClientRect().bottom;
  const anchors = cards.filter(card => {
    const rect = card.getBoundingClientRect();
    return rect.bottom > top && rect.top < bottom;
  }).map(card => ({ node: card, top: card.getBoundingClientRect().top }));
  const position = () => root === window ? window.scrollY : root.scrollTop;
  return { id, created, root, anchors, position, offset: position(),
    targetTop: target?.getBoundingClientRect().top };
}

function restore(view) {
  const { id, root, anchors, position, offset, created, targetTop } = view;
  const card = Array.from(document.querySelectorAll(selector))
    .find(node => node.dataset.portalCard === id && visible(node));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (created && card) {
    card.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
  } else {
    const anchor = card && targetTop != null ? { node: card, top: targetTop } :
      anchors.find(entry => visible(entry.node));
    const top = anchor ? position() + anchor.node.getBoundingClientRect().top - anchor.top : offset;
    if (Math.abs(top - position()) > 1) root.scrollTo({ top, behavior: 'instant' });
  }
  if (!card || !card.animate) return;
  const glow = { outline: '2px solid #f76902', outlineOffset: '2px',
    boxShadow: 'inset 0 0 0 100vmax rgba(247,105,2,0.09)' };
  return card.animate(reduced ? [glow, glow] : [
    { ...glow, offset: 0 }, { ...glow, offset: 0.82 },
    { outline: '2px solid transparent', outlineOffset: '2px', boxShadow: 'none' },
  ], { duration: 2500 });
}

// read(...criteria) returns a commit function. Only the newest read may apply data.
export default function useCardInteraction(read, linkedId) {
  const { showNotification } = useNotification();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null);
  const criteria = useRef([]);
  const followed = useRef(null);
  const sequence = useRef(0);
  const animation = useRef(null);
  const active = useRef(null);

  useLayoutEffect(() => () => {
    sequence.current++;
    active.current?.abort();
    animation.current?.cancel();
  }, []);

  // Honor an incoming application link once, independently of action feedback.
  useLayoutEffect(() => {
    if (loading || !linkedId || followed.current === linkedId) return;
    const card = Array.from(document.querySelectorAll(selector))
      .find(node => node.dataset.portalCard === linkedId && visible(node));
    if (!card) return;
    followed.current = linkedId;
    card.focus({ preventScroll: true });
    animation.current = restore(snapshot(linkedId, true));
  }, [linkedId, loading]);

  useLayoutEffect(() => {
    if (!pending) return;
    const frame = requestAnimationFrame(() => {
      if (!pending.controller.signal.aborted && pending.request === sequence.current) {
        animation.current?.cancel();
        animation.current = restore(pending.view);
      }
      pending.controller.abort();
      setPending(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [pending]);

  const load = useCallback(async (...args) => {
    const request = ++sequence.current;
    active.current?.abort();
    criteria.current = args;
    setLoading(true);
    setError(null);
    try {
      const commit = await read(...args);
      if (request === sequence.current) commit?.();
    } catch (err) {
      if (request === sequence.current) setError(err.message || 'Unable to load cards.');
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [read]);

  async function refreshCard(id, { created = false, local = false, profile } = {}) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const request = local ? sequence.current : ++sequence.current;
    const view = snapshot(String(id), created);
    const cancel = () => controller.abort();
    // A later interaction takes precedence over automatic scrolling.
    for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
      window.addEventListener(event, cancel, { passive: true, signal: controller.signal });
    }
    try {
      if (!local) {
        const [list, user] = await Promise.allSettled([
          read(...criteria.current), profile?.(),
        ]);
        if (request !== sequence.current) return;
        setLoading(false);
        if (list.status === 'rejected') throw list.reason;
        list.value?.();
        if (user.status === 'rejected' || user.value === false) throw new Error('Profile refresh failed');
      }
      setPending({ request, view, controller });
    } catch (err) {
      controller.abort();
      console.error('Card refresh failed:', err);
      showNotification('Changes saved, but some details could not be refreshed. Reload to see the latest data.', 'warning');
    }
  }

  return { load, loading, error, refreshCard };
}
