"use client";
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { API_BASE, AUTH_BASE } from "../utils/api.js";
import { getUserFromCookie } from "../utils/auth.js";
import {
  Box,
  Typography,
  CircularProgress,
  Alert,
} from "@mui/material";
import { homeForUser } from "../utils/roles.js";

export default function ShibbLoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const location = useLocation();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        var cookieUser = getUserFromCookie();

        if (!cookieUser?.id) {
          const authRes = await fetch(
            `${AUTH_BASE}/me`,
            {
              credentials: "include"
            }
          );

          if (!authRes.ok) {
            window.location.assign(`${AUTH_BASE}?returnTo=${encodeURIComponent(location.pathname)}`)
            return;
          }

          const authData = await authRes.json();
          cookieUser = authData.user;
        }

        const dbRes = await fetch(
          `${API_BASE}/users/${encodeURIComponent(cookieUser.id)}`
        );

        if (dbRes.status === 404) {
          setError(
            "Your account is authenticated, but you don't have access to this application. " +
              "Please contact your administrator."
          );
          return;
        }

        if (!dbRes.ok) {
          setError("Unable to fetch user data from database");
          return;
        }

        navigate(homeForUser(cookieUser.id));
      } catch (err) {
        console.error("Auth check error:", err);
        setError("An error occurred during authentication");
      }
    };

    checkAuth();
  }, [navigate]);

  if (error) {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="100vh"
        sx={{ backgroundColor: "#f5f5f5", padding: 2 }}
      >
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }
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
        Redirecting to login...
      </Typography>
    </Box>
  );
}