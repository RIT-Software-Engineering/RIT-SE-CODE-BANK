import { useCallback, useEffect, useState } from 'react';
import { CMTJsonFetch } from '../utils/api.js';
import { HOLIDAYS_CHANGED } from './workflows/holidays.jsx';

const MAX_LABEL_LENGTH = 40;
function getPlainLabel(text) {
    const plain = String(text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return (plain.length > MAX_LABEL_LENGTH) ? plain.slice(0, MAX_LABEL_LENGTH).trimEnd() + '...' : plain;
}

export const TARGET_GROUPS = [
    { type: 'holiday', title: 'Holidays' },
    { type: 'session', title: 'Sessions' },
    { type: 'material', title: 'Materials' }
];

const dayOf = value => String(value).slice(0, 10);

function flash(element) {
    element.style.transition = 'box-shadow 0.3s';
    element.style.boxShadow = '0 0 0 3px #f59e0b';
    setTimeout(() => { element.style.boxShadow = ''; }, 1500);
}

/**
 * Shows the session with the given index on the page.
 * @param {number} sessionIndex the 0-based index of the session to show
 * @returns {boolean} True if the session was found and shown, false otherwise 
 */
function showSession(sessionIndex) {
    const anchor = document.getElementById(`WORKFLOW_JUMPPOINT_SESSION_${sessionIndex}`);
    if (!anchor) return false;

    const header = anchor.closest('button');
    if (header?.getAttribute('aria-expanded') === 'false') header.click();

    anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
    flash(anchor.closest('.accordion-item') ?? anchor);
    return true;
}

// checks if the target has been removed
export function isRemoved(target, targets, loaded) {
    return loaded && !targets[target.type]?.some(item => item.id === target.id);
}

// the current label for a target item in the course
export function liveLabel(target, targets) {
    return targets[target.type]?.find(item => item.id === target.id)?.label ?? target.label;
}

// scroll to the target item on the page if it exists
export function jumpToTarget(target, targets) {
    const item = targets[target.type]?.find(candidate => candidate.id === target.id);
    if (!item) return;

    if (target.type === 'session') return showSession(item.sessionNum - 1);
    if (target.type === 'material') return showSession(item.sessionNum);

    // since a holiday has no spot on the page (falls within the workflow), just scroll to the session that falls on it (if there is one)
    const first = dayOf(item.date);
    const last = dayOf(item.endDate ?? item.date);
    const session = targets.session.find(candidate => candidate.date && dayOf(candidate.date) >= first && dayOf(candidate.date) <= last);

    if (session && showSession(session.sessionNum - 1)) return;
    document.getElementById('sessions')?.scrollIntoView({ behavior: 'smooth' });
}

/**
 * Gets a collection of items a note can target
 * @param {*} courseId The ID of the course to fetch note targets for.
 * @returns An object containing `targets`, `loaded`, and `reload`.
 */
export function useNoteTargets(courseId) {
    const [targets, setTargets] = useState({ holiday: [], session: [], material: [] });
    const [loaded, setLoaded] = useState(false);

    const reload = useCallback(async () => {
        try {
            const [holidayJson, sessionJson] = await Promise.all([
                CMTJsonFetch('GET', `holidays/${courseId}`),
                CMTJsonFetch('GET', `session/${courseId}`),
            ]);
            const materials = (sessionJson.sessionMaterials ?? []).filter(item => item.material).flatMap(item => item.material);

            setTargets({
                holiday: (holidayJson.holidays ?? []).map(holiday => ({
                    id: holiday.id, label: getPlainLabel(holiday.name), date: holiday.date, endDate: holiday.endDate,
                })),
                session: (sessionJson.sessions ?? [])
                    .slice().sort((a, b) => a.sessionNum - b.sessionNum)
                    .map(session => ({ id: session.id, label: `Session ${session.sessionNum}`, sessionNum: session.sessionNum, date: session.date })),
                material: materials
                    .filter(material => material.type !== 'Personal Notes')
                    .map(material => ({ id: material.id, label: getPlainLabel(`${material.type}: ${material.label}`), sessionNum: material.sessionNum })),
            });
            setLoaded(true);
        } catch (error) {
            console.error('Could not load list of target items for notes:', error);
        }
    }, [courseId]);

    useEffect(() => {
        void reload();
        window.addEventListener(HOLIDAYS_CHANGED, reload);
        return () => window.removeEventListener(HOLIDAYS_CHANGED, reload);
    }, [reload]);

    return { targets, loaded, reload };
}
