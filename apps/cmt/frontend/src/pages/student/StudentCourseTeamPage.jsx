import { useEffect, useState } from "react";
import { Alert } from "react-bootstrap";
import { Link, useParams } from "react-router-dom";
import { UserPageComp } from "@rit/teambuilding-components";
import { extractUserFacingError } from "@se-code-bank/cmt-shared-utilities";
import StudentPageLayout from "../../components/student/StudentPageLayout.jsx";
import { CMTJsonFetch } from "../../utils/api.js";

export default function StudentCourseTeamPage() {
    const {id} = useParams();
    const [state, setState] = useState({status: "loading", message: ""});
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setState({status: "loading", message: ""});

        CMTJsonFetch("POST", "/teambuilding/sync")
            .then(account => {
                if (cancelled) return;

                localStorage.setItem("username", account.username);
                setState({status: "ready", message: ""});
            })
            .catch(error => {
                if (cancelled) return;

                localStorage.removeItem("username");
                setState({status: "error", message: extractUserFacingError(error)});
            });

        return () => { cancelled = true; };
    }, [attempt]);

    return <StudentPageLayout title="My Team" loading={state.status === "loading"} refresh={() => setAttempt(count => count + 1)}>
        <Link to={`/student/courses/${id}`} className="btn btn-outline-secondary mb-3">Back to Schedule</Link>
        
        {state.status === "error" ? <Alert variant="danger">{state.message}</Alert> : <UserPageComp />}
    </StudentPageLayout>;
}