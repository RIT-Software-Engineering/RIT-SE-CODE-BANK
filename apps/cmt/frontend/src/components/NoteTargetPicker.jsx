import { TARGET_GROUPS } from './noteTargets.js';

// A component for selecting a target for a note from a list of available target items.
export function NoteTargetPicker({ targets, value, onChange, onOpen }) {
    const currentTarget = value ? `${value.type}:${value.id}` : '';
    const existsInCourse = TARGET_GROUPS.some(group => targets[group.type].some(item => `${group.type}:${item.id}` === currentTarget));

    return (
        <select className="mb-2 w-full rounded border p-1 text-sm" aria-label="Tie to"
            value={currentTarget}
            onFocus={onOpen}
            onChange={event => {
                if (!event.target.value) return onChange(null);
                const [type, id] = event.target.value.split(':');
                onChange({ type, id: Number(id) });
            }}
        >
            <option value="">Not tied to anything</option>
            {currentTarget && !existsInCourse && <option value={currentTarget}>{value.label ?? 'Item'} (removed)</option>}
            {TARGET_GROUPS.map(group => targets[group.type].length > 0 && (
                <optgroup key={group.type} label={group.title}>
                    {targets[group.type].map(item => (
                        <option key={item.id} value={`${group.type}:${item.id}`}>{item.label}</option>
                    ))}
                </optgroup>
            ))}
        </select>
    );
}
