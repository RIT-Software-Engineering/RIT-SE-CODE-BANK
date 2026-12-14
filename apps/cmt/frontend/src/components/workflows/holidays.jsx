import { useState, useEffect, useCallback } from 'react'
import { Row, Col, Spinner, Button, Card, Modal, Alert } from 'react-bootstrap'
import { RefreshCcw } from 'lucide-react'
import { CMTDangerAlert, createErrorHandler } from '../../utils/error'
import { CMTJsonFetch } from '../../utils/api'
import { useParams } from 'react-router-dom'
import { NotifyMessage, toNotifyResult } from '../NotifyMessage'
import { toNotifyBody, emptyNotifyBody, NotifyOptions, isNotifyReady } from '../NotifyOptions'
import { extractUserFacingError } from '@se-code-bank/cmt-shared-utilities'
import { notifyListChanged } from '../PendingNotification'

/**
 * Card representing a single holiday entry from the database
 * @param {Object} props
 * @param {Object} props.holiday - holiday entry with shape {courseId,  date, endDate, id, name} 
 * @param {Function} props.onChange - callback triggered when holiday is updated
 * @param {Function} props.onDelete - callback triggered when holiday is deleted
 * @returns HolidayCard component
 */
function HolidayCard({ holiday, onChange, onDelete }) {
    // local state from holiday prop
    const [name, setName] = useState(holiday.name)
    const [date, setDate] = useState((holiday.date).split('T')[0])
    const [endDate, setEndDate] = useState((holiday.endDate)?.split('T')[0] ?? '')

    // tracks if any edits have been made - used to disable/enable buttons
    const [isUpdated, setIsUpdated] = useState(false)
    const badRange = (date && endDate) && endDate < date;

    return (
        <Col md={12} key={holiday.id} className='mb-3'>
            <Card>
                <Card.Body>
                    <Card.Title>{holiday.name}</Card.Title>
                    <Card.Text className='flex flex-row items-end gap-4 flex-wrap'>
                        <div className='flex flex-col'>
                            <p className='mb-1'>Holiday Name:</p>
                            <input type="text" 
                            value = {name}
                            onChange = {(e) => {
                                setName(e.target.value)
                                setIsUpdated(true)
                            }} 
                            className="form-control" 
                            placeholder="e.g. Thanksgiving" />
                        </div>
                        
                        <div className='flex flex-col'>
                            <p className='mb-1'>Start Date:</p>
                            <input type="date" 
                            value={date}
                            onChange = {(e) => {
                                setDate(e.target.value)
                                setIsUpdated(true)
                            }} 
                            className="form-control" />
                        </div>

                        <div className='flex flex-col'>
                            <p className='mb-1'>End Date:</p>
                            <input type="date" 
                            className="form-control" 
                            value={endDate}
                            min={date}
                            onChange = {(e) => {
                                setEndDate(e.target.value)
                            setIsUpdated(true)
                            }} />
                        </div>

                        <Button disabled={!isUpdated || badRange} onClick = {() => onChange(holiday.id, {name, date, endDate})}>
                            Edit Holiday</Button>
                        <Button onClick = {() => onDelete(holiday.id)}>
                            Remove Holiday</Button>
                        {badRange && <p className='text-red-600 mb-0'>End date cannot be before start date.</p>}
                    </Card.Text>
                </Card.Body>
            </Card>
        </Col>
    )
}

export const HOLIDAYS_CHANGED = "cmt:holidays-changed"

/**
 * Holiday component for managing course-level holiday information
 */
export function Holidays() {
    const {id} = useParams() // course id
    const [holidays, loading, loadHolidays, error] = useHolidays(parseInt(id))

    // holiday form state
    const [holidayName, setHolidayName] = useState('')
    const [startDate, setDate] = useState('')
    const [endDate, setEndDate] = useState('')

    const [pendingHoliday, setPendingHoliday] = useState(null);
    const [notifyResult, setNotifyResult] = useState(null);
    const [started, setStarted] = useState(false);
    const badRange = (startDate && endDate) && endDate < startDate;

    // check if the course has started - needed to determine if holiday notification modal should appear
    useEffect(() => {
        CMTJsonFetch('GET', `course/${id}`)
            .then(json => setStarted(Boolean(json.started)))
            .catch(createErrorHandler("Encountered error while trying to see if course has started."))
    }, [id])

    const onSubmit = () => setPendingHoliday({change: 'add', name: holidayName, date: startDate, endDate})
    const onChange = (holidayId, updated) => setPendingHoliday({change: 'update', holidayId, ...updated})
    const onDelete = (holidayId) => {
        const {name} = holidays.find(holiday => holiday.id === holidayId);
        setPendingHoliday({change: 'delete', holidayId, name});
    }

    // save the change to the holiday list and notify if necessary
    async function saveAndNotify(notificationOption) {
        const {change, holidayId, name, date, endDate} = pendingHoliday;
        const isAdd = change === 'add';
        const isDelete = change === 'delete';
        
        if (isDelete){
            await CMTJsonFetch('DELETE', `holidays/${holidayId}`);                                                                                                                                                                                                                                                                          
            setPendingHoliday(null);
            loadHolidays();
            window.dispatchEvent(new Event(HOLIDAYS_CHANGED)) // trigger an event when there is a change to holidays so the holidays in session.jsx isn't stale
            notifyListChanged();
            return
        }

        const body = {
            name,
            date: new Date(date).toISOString(),
            endDate: endDate ? new Date(endDate).toISOString() : null,
            id: parseInt(id),
            ...toNotifyBody(notificationOption)
        }

        const json = isAdd ? await CMTJsonFetch('POST', 'holidays', body) : await CMTJsonFetch('PUT', `holidays/${holidayId}`, body);

        setPendingHoliday(null)
        loadHolidays()
        window.dispatchEvent(new Event(HOLIDAYS_CHANGED)) // trigger an event when there is a change to holidays so the holidays in session.jsx isn't stale
        notifyListChanged();

        if (isAdd){ 
            setHolidayName('');
            setDate('');
            setEndDate('');
        }

        if (!json.notifyPrompt || notificationOption.option === 'none') return
        
        try {
            const result = await CMTJsonFetch('POST', `holidays/${json.holiday.id}/notify`, {change, ...toNotifyBody(notificationOption)})
            setNotifyResult(toNotifyResult(result.notified, result.scheduled))
            notifyListChanged()
        } catch {
            setNotifyResult(toNotifyResult(false))
        }
    }

    return (
        <div>
            <NotifyMessage notifyResult={notifyResult} onClose={() => setNotifyResult(null)} />
            <HolidayModal
                holiday={pendingHoliday}
                showNotify={started}
                onConfirm={saveAndNotify}
                onClose={() => setPendingHoliday(null)}
            />
            <div className='flex gap-4 py-2 mb-4 border-b items-center'>
                <Button onClick={loadHolidays} className="h-10" variant="outline-secondary">
                    {loading ? <Spinner animation='border'  /> : <RefreshCcw /> }
                </Button>
            </div>
            {loading ? (
                <div className='text-center'>
                    <Spinner animation='border' />
                    <p className='mt-2'>Loading holidays...</p>
                </div>
            ) : error ? (
                <CMTDangerAlert error={error} />
            ) : (
                <div className='flex flex-col gap-2 w-4/5 flex-wrap'>
                    <div className="flex flex-row items-center">
                        <p className='mb-1 w-1/5 form-label'>Holiday Name:</p>
                        {/* <div className='w-4/5'> */}
                            <input type="text" 
                            value = {holidayName}
                            onChange = {(e) => setHolidayName(e.target.value)} 
                            className="form-control" 
                            placeholder="e.g. Thanksgiving" />
                        {/* </div> */}
                    </div>
                    
                    <div className='flex flex-row gap-4 items-center'>
                        <div className='flex flex-row w-1/2'>
                            <p className='mb-1 w-1/2 form-label'>Start Date:</p>
                            <input type="date" 
                            value = {startDate}
                            onChange = {(e) => setDate(e.target.value)} 
                            className="form-control" />
                        </div>
                        
                        <div className='flex flex-row w-2/3'>
                            <p className='mb-1 w-2/3 form-label'>End Date (optional): </p>
                            <input type="date" 
                            value = {endDate}
                            min={startDate}
                            onChange = {(e) => setEndDate(e.target.value)} 
                            className="form-control" />
                        </div>
                    </div>
                    
                    <Button disabled={!holidayName || !startDate || badRange} onClick = {() => onSubmit()}>Add Holiday</Button>
                    {badRange && <p className='text-red-600 mb-0'>End date cannot be before start date.</p>}

                    {holidays.length > 0 && ( 
                    <Row className='max-h-72 overflow-y-scroll'>
                        {holidays.map((holiday) => {
                            return (
                                <HolidayCard key={holiday.id} holiday={holiday} onChange={onChange} onDelete={onDelete} />
                            )
                        })}
                    </Row>
                    )}
                </div>
            )}
        </div>
    )
}

function HolidayModal({holiday, showNotify, onConfirm, onClose}) {
    const [notificationOption, setNotificationOption] = useState(emptyNotifyBody);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    function close() {
        setNotificationOption(emptyNotifyBody);
        setSubmitting(false);
        setError(null);
        onClose();
    }

    async function confirmHoliday() {
        setSubmitting(true);
        setError(null);
        try{
            await onConfirm(notificationOption);
            setNotificationOption(emptyNotifyBody);
        } catch(error){
            setError(extractUserFacingError(error));
        } finally{
            setSubmitting(false);
        }
    }

    const isAdd = holiday?.change === 'add';
    const isDelete = holiday?.change === 'delete';
    const askNotify = showNotify && !isDelete;

    return (
        <Modal show={Boolean(holiday)} onHide={close} centered>
            <Modal.Header closeButton>
                <Modal.Title>
                    {isAdd ? 'Add' : isDelete ? 'Remove' : 'Save Changes to'} <strong>{holiday?.name}</strong>
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <p>
                    {isDelete
                        ? 'This removes the holiday from the schedule. Any waiting reminder for it will be cancelled.'
                        : isAdd ? (showNotify
                            ? 'This adds the holiday to the course schedule.'
                            : 'This adds the holiday to the course schedule. If it is more than 7 days away, a reminder is scheduled for 7 days before it.')
                        : 'The changes will be reflected on the schedule.'}
                </p>
                {askNotify &&
                    <>
                        <p>
                        Notify students about this schedule change?
                        </p>
                        <NotifyOptions value={notificationOption} onChange={setNotificationOption} />
                    </>
                }
                {error && <Alert variant="danger" className="mt-2">{error}</Alert>}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={close} disabled={submitting}>Cancel</Button>
                <Button variant={isDelete ? "danger" : "primary"} onClick={confirmHoliday} disabled={submitting || (askNotify && !isNotifyReady(notificationOption))}>
                    {submitting ? 'Saving changes...' : 'Continue'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

/**
 * Hook to simplify calling holidays across other components
 * @param {Number} courseId 
 * @returns {[any[], boolean, () => Promise<void>, string | undefined]} [list of holidays, whether its loading, function to refresh holidays, error message if any]
 */
export function useHolidays(courseId) {
    const [holidays, setHolidays] = useState([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)

    const loadHolidays = useCallback(() => {
        if (courseId){
            setError(null)
            setLoading(true)

            return CMTJsonFetch('GET', `holidays/${courseId}`)
                .then(async json => setHolidays(json.holidays || []))
                .catch(createErrorHandler("Failed to load holidays.", setError))
                .finally(() => setLoading(false))
        } else return
    }, [courseId])

    useEffect(() => {
        if (courseId) loadHolidays()
    }, [courseId, loadHolidays])

    return [holidays, loading, loadHolidays, error]
}
