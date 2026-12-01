import { useCallback, useEffect, useState } from 'react'
import { Button } from 'react-bootstrap'
import { CMTJsonFetch } from '../utils/api.js'
import { NOTIFICATIONS_CHANGED, notifyListChanged } from './PendingNotification.jsx';
import { isRemoved, jumpToTarget, liveLabel, useNoteTargets } from './noteTargets.js';
import { NoteTargetPicker } from './NoteTargetPicker.jsx';

// using ET as the default for now. consider localization needs later
//using sv-SE (Swedish) locale so the format matches that of the dueAt field (YYYY-MM-DDTHH:mm) - the alternative is longer and more confusing
const nowET = () => new Date().toLocaleString('sv-SE', {timeZone: 'America/New_York'}).slice(0, 16).replace(' ', 'T');
const isDue = note => note.status === 'open' && note.dueAt && note.dueAt <= nowET();
const formatDue = dueAt => new Date(dueAt).toLocaleString([], {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
}) + ' ET';

const messageFrom = (error, fallback) => (typeof error?.cause === 'string') ? error.cause : (error?.cause?.userFacingMessage ?? fallback);

export function NotesPanel({ courseId }) {
    const [open, setOpen] = useState(true);
    const [notes, setNotes] = useState([]);
    const [text, setText] = useState('');
    const [showArchived, setShowArchived] = useState(false);
    const [hideDone, setHideDone] = useState(false);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [busyId, setBusyId] = useState(null);
    const [dueAt, setDueAt] = useState('');
    const [, setSeconds] = useState(0);
    const [tab, setTab] = useState('notes');
    const [editingId, setEditingId] = useState(null);
    const [draftText, setDraftText] = useState('');
    const [draftDue, setDraftDue] = useState('');
    const [missingDue, setMissingDue] = useState(false);
    const [target, setTarget] = useState(null);
    const [draftTarget, setDraftTarget] = useState(null);
    const {targets, loaded, reload: reloadTargets} = useNoteTargets(courseId);

    useEffect(() => {
        const timer = setInterval(() => setSeconds(prevSec => prevSec + 1), 60000);
        return () => clearInterval(timer);
    }, [])

    const load = useCallback(
        () => CMTJsonFetch('GET', `notes/course/${courseId}?archive=${showArchived ? 1 : 0}`)
            .then(json => { setNotes(json.notes ?? []); setError(null) })
            .catch(() => setError('Could not load your notes.')),
        [courseId, showArchived]
    )
    useEffect(() => { void load() }, [load])

    useEffect(() => {
        window.addEventListener(NOTIFICATIONS_CHANGED, load);
        return () => window.removeEventListener(NOTIFICATIONS_CHANGED, load);
    }, [load])

    async function addNote(event, asNote=false) {
        event.preventDefault()
        if (!text.trim() || busy) return;

        const needsDue = isReminders && !asNote;
        if (needsDue && !dueAt){
            setMissingDue(true);
            return;
        }

        setBusy(true)
        try {
            await CMTJsonFetch('POST', `notes/course/${courseId}`, {text, dueAt: needsDue ? dueAt : null, target})
            setText('')
            setDueAt('');
            setTarget(null);
            setMissingDue(false);
            if (asNote){
                setTab('notes');
            }
            await load();
        } catch (error){
            setError(messageFrom(error, 'Could not save the note.'))
        } finally {
            setBusy(false)
        }
    }

    async function runRequest(note, request, fallback){
        if (busyId) return false;
        setBusyId(note.id);

        try {
            await request();
            notifyListChanged();
            return true;
        } catch (error) {
            setError(messageFrom(error, fallback));
            return false;
        } finally {
            setBusyId(null);
        }
    }

    async function setStatus(note, status) {
        runRequest(note, () => CMTJsonFetch('PATCH', `notes/course/${courseId}/${note.id}`, {status}), 'Could not update the note.');
    }

    async function setApproval(note, approve) {
        runRequest(note, () => CMTJsonFetch('POST', `notes/course/${courseId}/${note.id}/${approve ? 'approve' : 'unapprove'}`),
            approve ? 'Could not schedule this reminder.' : 'Could not undo the schedule.');
    }

    function startEdit(note) {
        setEditingId(note.id)
        setDraftText(note.text)
        setDraftDue(note.dueAt ?? '')
        setDraftTarget(note.target ?? null);
    }

    async function saveEdit(note) {
        if (!draftText.trim() || (isReminders && !draftDue)) return
        if (isReminders && draftDue !== note.dueAt && draftDue < nowET()) {
            setError('Pick a due time in the future.')
            return
        }

        const targetChanged = draftTarget?.type !== note.target?.type || draftTarget?.id !== note.target?.id;
        const saved = await runRequest(note, () => CMTJsonFetch('PUT', `notes/course/${courseId}/${note.id}`, {
            text: draftText,
            ...(isReminders ? {dueAt: draftDue} : {}),
            ...(targetChanged ? {target: draftTarget ? {type: draftTarget.type, id: draftTarget.id} : null} : {}),
        }), 'Could not save your changes.');

        if (saved){
            setEditingId(null);
        }
    }

    const openCount = notes.filter(note => note.status === 'open').length
    const dueCount = notes.filter(isDue).length;
    const isReminders = tab === 'reminders';
    const statusRank = {open: 0, done: 1, archived: 2};
    const byDue = (a, b) => Number(isDue(b)) - Number(isDue(a)) || a.dueAt.localeCompare(b.dueAt);
    const visible = notes
        .filter(note => (isReminders ? note.dueAt : !note.dueAt))
        .filter(note => !(hideDone && note.status === 'done'))
        .sort((a, b) => statusRank[a.status] - statusRank[b.status] || (isReminders ? byDue(a, b) : 0));

    if (!open) {
        return (
            <button
                className="sticky top-24 shrink-0 self-start rounded-l border bg-white px-2 py-3 shadow"
                style={{ writingMode: 'vertical-rl' }}
                onClick={() => setOpen(true)}
            >
                My notes ({openCount})
                {dueCount > 0 && (
                    <span className="mt-1 rounded-full bg-red-500 text-white py-2 text-xs font-semibold">{dueCount}</span>
                )}
            </button>
        )
    }

    return (
        <aside className="sticky top-24 flex h-[calc(100vh-7rem)] w-80 shrink-0 flex-col self-start rounded-l border bg-white shadow">
            <div className="flex items-center justify-between border-b p-3">
                <strong>My notes</strong>
                <button onClick={() => setOpen(false)} aria-label="Minimize notes">-</button>
            </div>

            <div className="flex border-b text-sm">
                {['notes', 'reminders'].map(name => (
                    <button key={name} className={`flex-1 p-2 ${tab === name ? 'border-b-2 border-black font-semibold' : 'text-gray-500'}`} onClick={() => {setTab(name); setMissingDue(false);}}>
                        {name === 'notes' ? 'Notes' : (
                            <>
                                Reminders
                                {dueCount > 0 && (
                                    <span className="ml-1 rounded-full bg-red-500 text-white px-2 text-xs font-semibold"
                                        aria-label={`${dueCount} due`}>{dueCount}</span>
                                )}
                            </>
                        )}
                    </button>
                ))}
            </div>
            
            <form onSubmit={addNote} className="border-b p-3">
                {isReminders && missingDue && (
                    <p className="mb-2 text-sm text-red-600">
                        Pick a due date and time or{' '}
                        <button type="button" className="underline" onClick={event => addNote(event, true)}>
                            add it as a note
                        </button>
                    </p>
                )}
                {isReminders && (<input type='datetime-local' min={nowET()} className='mb-2 w-full rounded border p-1'
                    value={dueAt} onChange={event => {
                        setDueAt(event.target.value);
                        setMissingDue(false);
                    }}
                />)}
                <NoteTargetPicker targets={targets} value={target} onChange={setTarget} onOpen={reloadTargets} />
                <textarea
                    className="mb-2 w-full rounded border p-2"
                    rows={3}
                    maxLength={2000}
                    placeholder={isReminders ? "Reminder to..." : "Note to self..."}
                    value={text}
                    onChange={event => setText(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={busy || !text.trim()}>{isReminders ? 'Add reminder' : 'Add note'}</Button>
            </form>

            {error && <p className="px-3 pt-2 text-sm text-red-600">{error}</p>}

            {dueCount > 0 && (
                <p className="mx-3 mt-2 rounded bg-amber-100 p-2 text-sm">{dueCount} note{dueCount > 1 ? 's' : ''} due</p>
            )}
            <ul className="flex-1 space-y-2 overflow-y-auto p-3">
                {visible.length === 0 && <li className="text-sm text-gray-500">{isReminders ? 'No reminders yet.' : 'No notes yet.'}</li>}
                {visible.map(note => {
                    const working = busyId === note.id;
                    return (
                        <li key={note.id} className={`rounded border p-2 ${isDue(note) ? 'border-red-400' : ''}`}>
                            <div className="flex items-start gap-2">
                                <input
                                    type="checkbox"
                                    checked={note.status === 'done'}
                                    disabled={working || note.status === 'archived'}
                                    onChange={() => setStatus(note, note.status === 'done' ? 'open' : 'done')}
                                    aria-label="Mark done"
                                />
                                <div className="min-w-0 flex-1">
                                    {note.dueAt && editingId !== note.id && (
                                        <div className={`mb-1 text-sm ${isDue(note) ? 'font-semibold text-red-600' : 'text-gray-500'}`}>
                                            Due: {formatDue(note.dueAt)}
                                        </div>
                                    )}
                                    {note.target && editingId !== note.id && (() => {
                                        const removed = isRemoved(note.target, targets, loaded);
                                        return (
                                            <button type="button" disabled={removed} title={removed ? 'This item no longer exists' : 'Show it on the page'}
                                                className={`mb-1 inline-block max-w-full truncate align-top rounded-full border px-2 text-xs ${removed ? 'text-gray-400 line-through' : 'text-blue-700 hover:bg-blue-50'}`}
                                                onClick={() => jumpToTarget(note.target, targets)}
                                            >
                                                {liveLabel(note.target, targets)}{removed ? ' (removed)' : ''}
                                            </button>
                                        );
                                    })()}
                                    {editingId === note.id ? (
                                        <div>
                                            <textarea className="mb-1 w-full rounded border p-1" rows={3} maxLength={2000}
                                                value={draftText} onChange={e => setDraftText(e.target.value)} />
                                            {isReminders && (
                                                <input type="datetime-local" min={nowET()} required className="mb-1 w-full rounded border p-1"
                                                    value={draftDue} onChange={e => setDraftDue(e.target.value)} />
                                            )}
                                            <NoteTargetPicker targets={targets} value={draftTarget} onChange={setDraftTarget} onOpen={reloadTargets} />
                                            {!draftText.trim() && (
                                                <p className="text-xs mb-1 text-gray-500">Text cannot be empty. Cancel and archive the note instead.</p>
                                            )}
                                            <Button size="sm" disabled={working || !draftText.trim()} onClick={() => saveEdit(note)}>Save</Button>{' '}
                                            <Button size="sm" variant="secondary" disabled={working} onClick={() => setEditingId(null)}>Cancel</Button>
                                        </div>
                                    ) : (
                                        <span className={`whitespace-pre-wrap break-words ${note.status !== 'open' ? 'text-gray-500' : ''} ${note.status === 'done' ? 'line-through' : ''}`}>
                                            {note.text}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="mt-1 text-right">
                                <button className="text-sm underline px-2 py-2" disabled={working} onClick={() => setStatus(note, note.status === 'archived' ? 'open' : 'archived')}>
                                    {note.status === 'archived' ? 'Restore' : 'Archive'}
                                </button>
                                {note.status !== 'archived' && editingId !== note.id && (
                                    <button className="mr-3 text-sm underline px-2 py-2" disabled={working} onClick={() => startEdit(note)}>Edit</button>
                                )}
                            </div>
                            {note.dueAt && note.status === 'open' && (
                                <div className="mt-1 text-sm">
                                    {!note.reminderStatus && !isDue(note) && (
                                        <button className="underline" disabled={working} onClick={() => setApproval(note, true)}>Schedule email</button>
                                    )}
                                    {['SCHEDULED', 'PROCESSING'].includes(note.reminderStatus) && (
                                        <>Email scheduled <button className="underline" disabled={working} onClick={() => setApproval(note, false)}>Undo</button></>
                                    )}
                                    {note.reminderStatus === 'SENT' && <>Email sent</>}
                                    {note.reminderStatus === 'FAILED' && <>Email failed to send</>}
                                </div>
                            )}
                        </li>
                    )
                })}
            </ul>

            <div className="border-t p-2 text-sm">
                <label>
                    <input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} /> Show archived
                </label>
                <label className="ml-3">
                    <input type="checkbox" checked={hideDone} onChange={event => setHideDone(event.target.checked)} /> Hide done
                </label>
            </div>
        </aside>
    )
}
