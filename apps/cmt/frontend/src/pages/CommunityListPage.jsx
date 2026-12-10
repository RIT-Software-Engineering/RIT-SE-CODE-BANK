import { CommunityListWrapper } from "@rit/teambuilding-components";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CMTJsonFetch } from "../utils/api.js";
import { extractUserFacingError } from "@se-code-bank/cmt-shared-utilities";

export default function CommunityListPage() {
  const {id} = useParams();
  const [status, setStatus] = useState("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");

    CMTJsonFetch("POST", "/teambuilding/sync")
      .then((account) => {
        if (cancelled) return;
        
        try {
          localStorage.setItem("username", account.username); // the component reads this key when it mounts, so it must be set before it renders.
        } catch {}

        setStatus("ready");
      })
      .catch((error) => {
        if (cancelled) return;
        
        try {
          localStorage.removeItem("username");
        } catch {}

        setErrorMessage(extractUserFacingError(error));
        setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function linkCommunity(community){
    try{
      await CMTJsonFetch("PUT", `/teambuilding/course/${id}/community`, {communityId: community.id});
      setLinkError("");
    } catch(error){
      setLinkError(extractUserFacingError(error));
    }
  }

  if (status === "loading"){
    return <div className="p-4">Setting up your Team Builder account...</div>;
  }
  if (status === "error"){
    return <div className="p-4 text-red-600">{errorMessage}</div>;
  }

  return (
    <div className="p-4">
      <Link to={`/courses/${id}`}>Back to course</Link>
      {linkError && <div className="p-4 text-red-600">{linkError}</div>}
      <h2>Team Builder</h2>
      <CommunityListWrapper onCommunityCreated={linkCommunity} />
    </div>
  );
}