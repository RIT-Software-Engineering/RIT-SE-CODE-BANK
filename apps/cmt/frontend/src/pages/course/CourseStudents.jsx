import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Collapse, Form, Table } from "react-bootstrap";
import { ChevronDown, ChevronRight } from "lucide-react";
import { CMTFormFetch, CMTJsonFetch } from "../../utils/api.js";
import { CMTDangerAlert, createErrorHandler } from "../../utils/error.jsx";

export default function CourseStudents({course}) {
    const [isOpen, setOpen] = useState(false);
    const [students, setStudents] = useState([]);
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [message, setMessage] = useState(null);

    const fileInput = useRef(null);
    const isAllowed = !course.isTemplate && Boolean(course.capabilities?.manageTeams);

    const refresh = useCallback(async () => {
        const data = await CMTJsonFetch("GET", `/team-builder/courses/${course.id}/students`);
        setStudents(data.students);
    }, [course.id]);

    useEffect(() => {
        if (isAllowed) void refresh().catch(createErrorHandler("Unable to load students list.", setError));
    }, [isAllowed, refresh]);

    async function uploadRoster(e){
        e.preventDefault();

        if (!file) return;
        setBusy(true);
        setError(null);
        setMessage(null);

        try{
            const body = new FormData();
            body.append("file", file);

            const result = await CMTFormFetch("POST", `/team-builder/courses/${course.id}/roster`, body);
            const push = result.teamBuilder;
            const pushNote = !push ? ""
                : push.error ? " Could not add students to Team Builder."
                : ` ${push.added} added to Team Builder.` + (push.failed ? ` ${push.failed} could not be added.` : "");
            setMessage(`Roster uploaded successfully. ${result.count} students enrolled.` +
                (result.skipped ? ` ${result.skipped} non-student row${result.skipped === 1 ? "" : "s"} skipped.` : "") + pushNote);
            setFile(null);
            if (fileInput.current){
                fileInput.current.value = "";
            }
            await refresh();
        } catch(error){
            // The roster endpoint returns {error: "<message>"}; CMTFetch keeps that string as the
            // error's cause, which the generic handler would otherwise replace with a vague message.
            const detail = typeof error?.cause === "string" ? error.cause.trim() : "";
            if (detail) {
                console.error("Roster upload failed:", detail);
                setError(`Unable to upload roster. ${detail}`);
            } else createErrorHandler("Unable to upload roster.", setError)(error);
        } finally{
            setBusy(false);
        }
    }

    if (!isAllowed) return null;

    return(
        <div id="students" className="border rounded p-3 my-3">
            <button type="button" className="flex items-center gap-2 w-full bg-transparent border-0 p-0 text-left" aria-expanded={isOpen} 
                onClick={() => setOpen(value => !value)}>
                {isOpen ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                <span className="text-2xl font-bold">Students</span>
                <Badge bg="secondary">Enrolled: {students.length}</Badge>
            </button>

            <Collapse in={isOpen}>
                <div>
                    <div className="pt-3">
                        <CMTDangerAlert error={error} />
                        {message && <Alert variant="success" dismissible onClose={() => setMessage(null)}>
                            {message}
                        </Alert>}

                        <Form onSubmit={uploadRoster} className="flex items-center gap-2">
                            <Form.Control ref={fileInput} type="file" accept=".csv" disabled={busy} onChange={e => setFile(e.target.files?.[0] || null)}/>
                            <Button type="submit" disabled={!file || busy}>{busy ? "Uploading..." : "Upload Roster"}</Button>
                        </Form>

                        <p className="text-sm text-gray-600 mt-2">
                            Upload the MyCourses classlist export (CSV), or a CSV with email, firstName, and lastName columns. Only rows with the Student role are enrolled.
                        </p>

                        {students.length > 0 ? (
                            <Table responsive size="sm" className="mt-3">
                                <thead>
                                    <tr><th>Name</th><th>Email</th></tr>
                                </thead>

                                <tbody>
                                    {students.map(student => (
                                        <tr key={student.id}>
                                            <td>{[student.firstName, student.lastName].filter(item => Boolean(item)).join(" ") || "-"}</td>
                                            <td>{student.email}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        ) : <p className="text-gray-600 mt-3 mb-0">No students enrolled yet</p>}
                    </div>
                </div>
            </Collapse>
        </div>
    );
}
