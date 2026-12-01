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
