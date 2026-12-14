import { ArrowLeft } from 'lucide-react'
import { startTransition, useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from 'react-bootstrap'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { ResourceManager } from '../../components/resources/ResourceManager.jsx'
import { CMTWorkflow } from '../../components/workflows/workflow.jsx'
import { CMTFormFetch, CMTJsonFetch } from '../../utils/api.js'
import { flattenActionsWithContexts } from '../../utils/workflows.js'
import { Session } from './Session.jsx'
import { CMTDangerAlert, createErrorHandler } from '../../utils/error.jsx'
import { NotesPanel } from '../../components/NotesPanel.jsx'
import { PendingNotifications } from '../../components/PendingNotification.jsx'
import { NotificationPreview } from '../../components/NotificationPreview.jsx'
import { CourseSections } from './CourseSections.jsx'
import TeachingStaff from './TeachingStaff.jsx'
import CourseStudents from './CourseStudents.jsx'

/**
 * @import { FetchToCallback } from "@se-code-bank/workflows-ecosystem"
 */

export function CourseDashboard() {
    const { id } = useParams()
    const {hash, key} = useLocation()
    const navigate = useNavigate();

    const [course, setCourse] = useState(null)
    const [actionsWithContexts, setActionsWithContexts] = useState([])
    const [workflow, setWorkflow] = useState(null)
    const [sessionCount, setSessionCount] = useState(0)
    const [sessions, setSessions] = useState([]);
    const [error, setError] = useState(null)
    const [execState, setExecState] = useState(null);
    const [execWorkflow, setExecWorkflow] = useState(null);
    const [execActionsWithContexts, setExecActionsWithContexts] = useState([]);
    const [started, setStarted] = useState(false);

    const loaded = course !== null

    const update = useCallback(async () => 
        CMTJsonFetch('GET', `course/${id}`).then(async json => {
            setCourse(json.course)
            setSessions(json.course.sessions ?? [])
            startTransition(() => {
                setActionsWithContexts(json.actionsWithContexts ?? [])
                setWorkflow(json.workflow)
            })
            setExecState(json.execState)
            setExecWorkflow(json.execWorkflow)
            setExecActionsWithContexts(json.execActionsWithContexts ?? [])
            setStarted(json.started)
        }).catch(createErrorHandler("Failed to fetch course details.", setError)),
        [id]
    )
    useEffect(() => void update(), [id, update]);

    useEffect(() => {
        if (!hash || !loaded) return;
        document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    }, [hash, key, loaded])

    async function startCourse(){
        CMTJsonFetch('PUT', `course/${id}/start`)
        .then(update)
        .catch(createErrorHandler("Failed to start course.", setError))
    }


    /** @type FetchToCallback - This annotation is purely cosmetic and not needed! */
    const fetchToCallback = useCallback(
        (callback, outputValues) => {
            if (outputValues.syllabusName)
                return CMTFormFetch('POST', callback, outputValues.syllabusName)
            else
                return CMTJsonFetch('PUT', callback, outputValues)
        },
        []
    )

    const sessionActions = useMemo(
        () => flattenActionsWithContexts(actionsWithContexts).filter(
            awc => awc?.processedAction?.parsedMetadata?.code?.includes("SESSION_")
        ),
        [actionsWithContexts]
    )

    const teamActions = useMemo(
        () => execActionsWithContexts.filter(
            awc => flattenActionsWithContexts([awc]).some(
                item => item.processedAction?.parsedMetadata?.code?.startsWith("TEAM_")
            )
        ),[execActionsWithContexts]
    )

    const startCourseButton = (!course?.isTemplate && execState != null) 
        ? (started ? 
            <Button disabled>Course in Progress</Button> : <Button onClick={startCourse}>Start Course</Button>)
        : null; 
                    
    return (
        <>
            <div className='flex items-center mb-4'>
                <Button onClick={() => navigate('/courses')}><div className='flex items-center'><ArrowLeft/>Back</div></Button>
            </div>
            {error
                ? <CMTDangerAlert error={error} />
                : course === null
                ? <p> Loading </p>
                : <div className='flex items-start gap-2'>
                    <div className='min-w-0 flex-1'>
                        <CourseInfo course={course} action={startCourseButton} />
                        <div className="py-3"><TeachingStaff key={course.id} course={course} /></div>
                        <CourseStudents key={`students-${course.id}`} course={course} />
                        <CourseSections key={course.id} course={course}>
                            <div className="h-10"></div>
                            <div className="flex justify-center">
                                <div className="max-w-screen-xl w-full">
                                    {workflow && (
                                        <CMTWorkflow key={course.id} refresh={update} fetchToCallback={fetchToCallback} actionsWithContexts={actionsWithContexts} course={course} workflow={workflow}/>
                                    )}
                                    {/* remove the started check if teams should appear whether or not a course has started */}
                                    {started && teamActions.length > 0 && (
                                        <CMTWorkflow key={`teams-${course.id}`} refresh={update} fetchToCallback={fetchToCallback} actionsWithContexts={teamActions} course={course}
                                            workflow={{...execWorkflow, baseAction: {name: "Teams", description: "Set up teams for this course section"}}}
                                        />
                                    )}
                                    {/* displays course execution workflow & actions on page. decide whether to have on the page or on a separate page */}
                                    {/* {execWorkflow && (
                                        <CMTWorkflow refresh={update} fetchToCallback={fetchToCallback} actionsWithContexts={execActionsWithContexts} course={course} workflow={execWorkflow}/>
                                    )} */}
                                </div>
                            </div>
                            
                            <div className="h-10"></div>
                            <div id="materials">
                                <ResourceManager  key={course.id} courseId={course.id} />
                            </div>
                            {!course?.isTemplate && course.sectionRole === "Owner" && (
                                <>
                                    <PendingNotifications courseId={course.id} started={started} />
                                </>
                            )}
                            {started && !course?.isTemplate && (<NotificationPreview courseId={course.id} />)}
                            <div className='mb-5 border-b mt-10'>
                                <span className="text-3xl" id="sessions">Sessions</span>
                                <p>Sessions are a single ocurrence of a class lecture. Each session appears as a row in the course site.</p>
                            </div>
                            <div className="flex justify-center">
                                <div className="max-w-screen-xl w-full">
                                    <Session
                                        key={course.id}
                                        sessionCount={sessionCount} setSessionCount={setSessionCount}
                                        sessions={sessions} setSessions={setSessions}
                                        sessionActions={sessionActions}
                                        updateWorkflow={update}
                                        fetchToCallback={fetchToCallback}
                                        courseId={course.id}
                                        started={started}
                                    />
                                    <div className='flex justify-end pt-4 mb-4'>
                                        <Button onClick={() => {
                                            /** Makes a post request to add the session with no material.
                                             * ID is the class ID to identify where it belongs in the future
                                             */
                                            CMTJsonFetch('POST', 'session', {sessionCount, id}).then(async json => {
                                                setSessionCount(sessionCount+1);
                                                setSessions(prevSessions => [...prevSessions, json.session])
                                            })
                                        }}>Add extra session</Button>
                                    </div>
                                </div>
                            </div>
                        </CourseSections>
                    </div>
                    {!course?.isTemplate && execState != null && (
                        <div id="notes" className="self-stretch">
                            <NotesPanel courseId={course.id} />
                        </div>
                    )}
                </div>
            }
        </>
    )
}

function CourseInfo({ course, action }) {
    return (
        <>
            <div className="flex items-end gap-14 mt-2 w-100 p-6 pb-4 rounded-t-lg text-xl" style={{ borderBottomWidth: "6px", borderBottomColor: course.color, backgroundColor: `color-mix(in oklab, #fff 85%, ${course.color})` }}>
                <div>
                    <p className="text-4xl mb-0">{course.classId}</p>
                    <div className="flex gap-10 text-gray-600">
                        <p className="mb-0">{course.name}</p>
                    </div>
                </div>
                <div className="flex gap-10">
                    <p className="mb-0">Section: {course.section ?? "TBD"} </p>
                    <p className="mb-0">Semester: {course.season ?? "TBD"} {course.year}</p>
                    <p className="mb-0">Days: {course.days && course.days !== '' ? course.days : "TBD"}</p>
                    <p className="mb-0">Start Date: {course.startDate ?? "TBD"} </p>
                    {/* TODO maybe remove? Students are kinda silly to have and a pain to update */}
                    <p className={`mb-0 ${course.students ?? "hidden"}`}>Number of Students: {course.students ?? "TBD"}</p>
                </div>
                {action && <div className="ml-auto">{action}</div>}
            </div>
        </>
    )
}

