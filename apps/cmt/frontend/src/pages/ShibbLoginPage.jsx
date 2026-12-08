import { useState, useEffect } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Alert, Button, Container, Spinner } from "react-bootstrap";
import { API_BASE, AUTH_BASE } from "../utils/api.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import { homeForUser } from "../utils/roles.js";

export function institutionalLoginUrl() {
  const base = new URL(`${AUTH_BASE.replace(/\/$/, "")}/login`, window.location.origin);
  const callback = new URL("/cmt/login?shibb=callback", window.location.origin);
  base.searchParams.set("returnTo", callback.href);
  return base.href;
}

export default function ShibbLoginPage() {
  const {user, status, refresh, signOut} = useAuth();
  const [params] = useSearchParams();
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const loggedOut = params.has("loggedOut");
  const callback = params.get("shibb") === "callback";

  useEffect(() => {
    if (status !== "anonymous" || loggedOut) return;
    const controller = new AbortController();
    const checkAuth = async () => {
      setError(null);
      try {
        const response = await fetch(`${API_BASE.replace(/\/$/, "")}/auth/shibb/session`, {
          method: "POST", credentials: "include", cache: "no-store", signal: controller.signal
        });
        if (controller.signal.aborted) return;
        if (response.status === 401 && !callback) {
          window.location.assign(institutionalLoginUrl());
          return;
        }
        if (!response.ok) {
          const messages = {
            401: "Your institutional session could not be verified. Please sign in again.",
            403: "Your account does not have access to CMT. Please contact your instructor or administrator.",
            409: "Your CMT account needs administrative review.",
            503: "Institutional login has not been configured for this deployment."
          };
          setError(messages[response.status] || "Unable to verify your institutional session. Please try again.");
          return;
        }
        // Reuse AuthProvider; only its verified CMT response selects the homepage.
        void refresh();
      } catch {
        if (!controller.signal.aborted) setError("Unable to verify your institutional session. Please try again.");
      }
    };
    void checkAuth();
    return () => controller.abort();
  }, [status, loggedOut, callback, refresh, retry]);

  if (status === "authenticated" && homeForUser(user)) return <Navigate to={homeForUser(user)} replace />;
  const message = error || (status === "forbidden" ? "Your account does not have access to CMT." :
    status === "error" ? "Unable to verify your CMT session." : null);
  return (
    <Container className="py-5">
      <h1>Sign in to CMT</h1>
      {message ? <Alert variant="warning">{message}</Alert> : loggedOut ?
        <p>You have signed out of CMT.</p> : <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />Checking institutional session...
        </div>}
      {(message || loggedOut) && <div className="d-flex gap-2 flex-wrap">
        <Button onClick={() => window.location.assign(institutionalLoginUrl())}>Sign in with RIT</Button>
        {message && <Button variant="outline-secondary" onClick={() => {
          if (status === "error" || status === "forbidden") void refresh();
          else setRetry(value => value + 1);
        }}>Retry</Button>}
        {status !== "anonymous" && <Button variant="outline-secondary" onClick={signOut}>Log out</Button>}
      </div>}
    </Container>
  );
}
