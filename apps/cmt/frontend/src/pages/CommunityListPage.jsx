import { CommunityListWrapper } from "@rit/teambuilding-components";
import { useEffect, useState } from "react";
import { CMTJsonFetch } from "../utils/api.js";
import { extractUserFacingError } from "@se-code-bank/cmt-shared-utilities";

export default function CommunityListPage() {
  const [status, setStatus] = useState("loading");
  const [errorMessage, setErrorMessage] = useState("");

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

  if (status === "loading"){
    return <div className="p-4">Setting up your Team Builder account...</div>;
  }
  if (status === "error"){
    return <div className="p-4 text-red-600">{errorMessage}</div>;
  }

  return (
    <div className="p-4">
      <h2>Team Builder</h2>
      <CommunityListWrapper />
    </div>
  );
}