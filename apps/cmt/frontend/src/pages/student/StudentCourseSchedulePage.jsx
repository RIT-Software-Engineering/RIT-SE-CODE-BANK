import { useState } from "react";
import { Accordion, Badge } from "react-bootstrap";
import { Link, useParams } from "react-router-dom";
import StudentPageLayout, { semesterLabel } from "../../components/student/StudentPageLayout.jsx";
import { ReadOnlyEditor } from "../../components/RichTextEditor/RichTextEditor";
import useStudentData from "../../hooks/useStudentData.js";

export default function StudentCourseSchedulePage() {
    const {id} = useParams();
    const {data, loading, error, refresh} = useStudentData(`me/courses/${encodeURIComponent(id)}/schedule`, "sessions");
    const [activeSession, setActiveSession] = useState(null);
    const course = data?.course;
    const sessions = data?.sessions || [];
    return <StudentPageLayout title={course ? `${course.classId} — Schedule` : "Course Schedule"}
        loading={loading} error={error} refresh={refresh}>
        <Link to="/student/courses" className="btn btn-outline-secondary mb-3">Back to My Courses</Link>
        {course?.hasCommunity && <Link to={`/student/courses/${id}/team`} className="btn btn-primary mb-3 ms-2">View your team</Link>}
        {course && <div className="d-flex flex-wrap gap-3 text-secondary small mb-3">
            <span className="text-body text-break">{course.name}</span>
            <span>Section: {course.section || "Not specified"}</span>
            <span>Semester: {semesterLabel(course)}</span>
            {course.days && <span>Days: {course.days}</span>}
        </div>}
        {course && !sessions.length && <p className="text-secondary">No sessions scheduled yet.</p>}
        <Accordion activeKey={activeSession} onSelect={setActiveSession}>
            {sessions.map(session => <Accordion.Item key={session.id} eventKey={String(session.id)}>
                <Accordion.Header>
                    <span className="d-flex align-items-center flex-wrap gap-2">
                        Session {session.sessionNum}{session.date && ` — ${session.date}`}
                        {session.teachingWeek != null && <Badge bg="light" text="dark">Week {session.teachingWeek}</Badge>}
                        {session.canceled && <Badge bg="danger">Canceled</Badge>}
                    </span>
                </Accordion.Header>
                <Accordion.Body>
                    {session.blocks.map(block => <section key={block.id} className="border rounded p-3 mb-3">
                        <h3 className="h6 mb-2">{block.name}</h3>
                        <Materials items={session.material.filter(item => item.blockId === block.id)} />
                    </section>)}
                    <Materials items={session.material.filter(item => !session.blocks.some(block => block.id === item.blockId))} />
                    {!session.blocks.length && !session.material.length && <p className="text-secondary mb-0">No planned topics or materials.</p>}
                </Accordion.Body>
            </Accordion.Item>)}
        </Accordion>
    </StudentPageLayout>;
}

function Materials({items}) {
    return items.map(item => <div key={item.id} className="mb-3">
        <span className="small text-secondary">{item.type}</span>
        <ReadOnlyEditor value={item.label} />
        {item.body && <ReadOnlyEditor value={item.body} />}
    </div>);
}
