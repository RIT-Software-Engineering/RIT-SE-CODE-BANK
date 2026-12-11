"use client";
import { useState, useEffect } from "react";
import {
  Box,
  Button,
  Typography,
  CircularProgress,
  Card,
  CardContent,
  Alert,
} from "@mui/material";
import { useRouter } from "next/navigation";
import { useUser } from "../utils/user-context/page";

export default function AuthPage() {
  const { setUser } = useUser();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // Check SAML auth session
        const authRes = await fetch(
          // `${process.env.NEXT_PUBLIC_AUTH_URL}/me`,
          `https://apps-staging.se.rit.edu/auth/me`,
          {
            credentials: "include",
          }
        );

        if (!authRes.ok) {
          setLoading(false);
          return;
        }

        const authData = await authRes.json();
        
       //temporary implementation to mimic the json data at the /auth/me endpoint
        /*const jsonData = `{
          "ok":true,
          "user":{
            "id":"fan127",
            "email":"fan127@rit.edu",
            "givenName":"Fake",
            "sn":"Name",
            "affiliations":["ugaff","ugaffstd","stdaffil","student"]
          }
        }`
        const authData = JSON.parse(jsonData);*/
        const authId = authData.user?.id;

        if (!authId) {
          setError("No user ID received from authentication service");
          setLoading(false);
          return;
        }

        // Check if user exists in DB by ID
        const dbRes = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/users/${encodeURIComponent(
            authId
          )}`
        );

        // if (dbRes.status === 404) {
        //   setError(
        //     "Your account is authenticated, but you don't have access to this application. " +
        //       "Please contact your administrator."
        //   );
        //   setLoading(false);
        //   return;
        // }

        if (dbRes.status === 404) {
          console.log("dbRes.status === 404");
          /* Creates a new user
          */
          try {
            const user_id = authData.user?.id;
            const response = await fetch(
              process.env.NEXT_PUBLIC_API_URL + "/api/users",
                {
                  method: "POST",
                  body: JSON.stringify({
                    id: user_id,
                    fname: authData.user?.givenName,
                    lname: authData.user?.sn,
                    email: authData.user?.email,
                    type: "prospect",
                    semester_group: "",
                    project: "",
                    active: "pending",
                    last_login: "",
                    prev_login: "",
                  }),
                  headers: { "Content-Type": "application/json" },
                }
            );
            if (!response.ok) {throw new Error("Failed to create user")}
            else {
              console.log("created new user");
              const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/journal`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  date: new Date().toISOString(),
                  sender_id: user_id,
                  notes: `${authData.user?.givenName} ${authData.user?.sn} created an account.`,
                  recipient_ids: [],
                  topic_id: user_id,
                  semester_GroupId: null,
                  previous_entryid: null,
                  entry_type: "AUTOMATED",
                  visibility_level: 1,
                  privacy_level: "PUBLIC",
                }),
              });
            }
            // return response.json();
          } catch (error) {
            console.error("Error creating prospect user:", error);
            throw error;
          }
        }

        // if (!dbRes.ok) {
        //   setError("Unable to fetch user data from database");
        //   setLoading(false);
        //   return;
        // }

        console.log("got past creating a user")
        const newdbRes = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/users/${encodeURIComponent(
            authId
          )}`
        );
        console.log("got new user");
        const dbUser = await newdbRes.json();

        // Set user + redirect
        setUser(dbUser);
        router.push("/dashboard");
      } catch (err) {
        console.error("Auth check error:", err);
        setError("An error occurred during authentication");
        setLoading(false);
      }
    };

    checkAuth();
    // handleLogin();
  }, [setUser, router]);
  // }, []);

  const handleLogin = () => {
    setLoginLoading(true);
    window.location.href = `${
      // process.env.NEXT_PUBLIC_AUTH_URL
      "https://apps-staging.se.rit.edu/auth"
    }/login?returnTo=${encodeURIComponent(
      "https://apps-staging.se.rit.edu/scoop-portal/dashboard"
      // "http://localhost:3020/scoop-portal/dashboard"
      // "https://apps.se.rit.edu/auth/me"
      // `${process.env.NEXT_PUBLIC_API_URL}/dashboard` 
      // "https://apps-staging.se.rit.edu/scoop-portal/dashboard"
    )}`;
    
  //  router.push("dashboard");
  };

  if (loading) {
    return (
      <Box
        display="flex"
        flexDirection="column"
        justifyContent="center"
        alignItems="center"
        minHeight="100vh"
        sx={{ backgroundColor: "#f5f5f5" }}
      >
        <CircularProgress size={40} />
        <Typography variant="body1" sx={{ mt: 2, color: "#000" }}>
          Checking authentication...
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="100vh"
      sx={{ backgroundColor: "#f5f5f5", padding: 2 }}
    >
      <Card sx={{ maxWidth: 400, width: "100%" }}>
        <CardContent sx={{ textAlign: "center", padding: 4 }}>
          <Typography variant="h5" gutterBottom>
            Scoop Portal Login
          </Typography>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Please sign in using your institutional credentials.
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mt: 2, textAlign: "left" }}>
              {error}
            </Alert>
          )}

          <Box sx={{ mt: 3 }}>
            <Button
              variant="contained"
              color="primary"
              onClick={handleLogin}
              disabled={loginLoading}
              sx={{ minWidth: 150 }}
            >
              {loginLoading ? (
                <CircularProgress size={20} color="inherit" />
              ) : (
                "Login"
              )}
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}