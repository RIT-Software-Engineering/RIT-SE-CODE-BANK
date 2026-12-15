
"use client";

import { useRef, useState } from "react";
import {
  Button,
  CircularProgress,
  Alert,
  Box,
  Typography,
} from "@mui/material";

// Adjust this import path to wherever you placed the helper functions.
import { importClasslist } from "./utils/files";

export default function ImportClasslistButton({
  communityId,
  onImportComplete,
}) {
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    // Only allow CSV files.
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError(true);
      setMessage("Please select a CSV file.");
      event.target.value = "";
      return;
    }

    if (!communityId) {
      setError(true);
      setMessage("A community must be selected before importing.");
      event.target.value = "";
      return;
    }

    setLoading(true);
    setMessage("");
    setError(false);

    try {
      const result = await importClasslist(file, communityId);

      if (!result.success) {
        throw new Error(result.message || "The import failed.");
      }

      setMessage(
        `Import complete! Created: ${result.created}, ` +
        `Added: ${result.added}, ` +
        `Already members: ${result.alreadyInCommunity}, ` +
        `Skipped: ${result.skipped}.`
      );

      // Allow the parent component to refresh its community data.
      if (onImportComplete) {
        onImportComplete(result);
      }
    } catch (err) {
      console.error("CSV import failed:", err);
      setError(true);
      setMessage(err.message || "An error occurred while importing the CSV.");
    } finally {
      setLoading(false);
      // Allow the same file to be selected again.
      event.target.value = "";
    }
  };

  return (
    <Box>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={handleFileChange}
      />

      <Button
        variant="contained"
        onClick={() => fileInputRef.current?.click()}
        disabled={loading || !communityId}
      >
        {loading ? (
          <>
            <CircularProgress size={18} sx={{ mr: 1, color: "inherit" }} />
            Importing...
          </>
        ) : (
          "Import Classlist CSV"
        )}
      </Button>

      {message && (
        <Alert
          severity={error ? "error" : "success"}
          sx={{ mt: 2 }}
        >
          {message}
        </Alert>
      )}

      <Typography variant="caption" display="block" sx={{ mt: 1 }}>
        Upload a Brightspace classlist CSV to add its students to this community.
      </Typography>
    </Box>
  );
}
