"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Container, Link, Stack, Typography } from "@mui/material";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import EditIcon from "@mui/icons-material/Edit";
import { useAuth } from "@/contexts/AuthContext";
import { ROLES } from "@/configuration/dashboard.config";
import ResourceEditor from "@/components/resources/ResourceEditor";
import { getPublishedResources, getResourceDraft } from "@/services/db-apis";

function PublishedResources({ categories }) {
  const visible = categories.filter(category => category.resources.length);
  if (!visible.length) return <Typography>No resources are currently available.</Typography>;
  return (
    <Stack spacing={4} sx={{ overflowWrap: "anywhere" }}>
      {visible.map(category => {
        const showHeading = categories.length !== 1 || category.id !== "general" ||
          category.name !== "General Resources";
        return (
          <Stack key={category.id} spacing={4}>
            {showHeading && <Typography variant="h2">{category.name}</Typography>}
            {category.resources.map(item => (
              <Box key={item.id} sx={{ display: "flex", flexDirection: "column" }}>
                <Typography fontWeight="fontWeightBold" align="left" color="var(--color-rit-orange)"
                  variant="h2" component={showHeading ? "h3" : "h2"}>{item.title}</Typography>
                <Typography variant="body2" align="left">{item.description}</Typography>
                <Link align="left" href={item.link} underline="none" color="text.primary"
                  sx={{
                    gap: "0.25rem",
                    textDecoration: "none",
                    "&:hover": {
                      textDecoration: "underline",
                      textDecorationColor: "var(--color-rit-orange)",
                      textDecorationThickness: "0.125rem",
                      textUnderlineOffset: "0.125rem",
                    },
                  }}>
                  {item.link}
                  <KeyboardArrowRightIcon sx={{ color: "var(--color-rit-orange)" }} />
                </Link>
              </Box>
            ))}
          </Stack>
        );
      })}
    </Stack>
  );
}

export default function ResourcesPage() {
  const { currentUser } = useAuth();
  const admin = currentUser?.role === ROLES.ADMIN;
  const [published, setPublished] = useState(null);
  const [editor, setEditor] = useState(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const editing = admin && editor?.username === currentUser.username;

  useEffect(() => {
    let active = true;
    setError(null);
    getPublishedResources()
      .then(content => { if (active) setPublished(content); })
      .catch(err => { if (active) setError({ message: err.message }); });
    return () => { active = false; };
  }, [refresh]);

  async function edit() {
    setOpening(true);
    setError(null);
    try {
      setEditor({ username: currentUser.username, draft: await getResourceDraft() });
    } catch (err) {
      setError({ message: err.message, draft: true });
    } finally {
      setOpening(false);
    }
  }

  function done(content) {
    setEditor(null);
    if (content) setPublished(content);
    else setRefresh(value => value + 1);
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ position: "relative", textAlign: "center", mb: 4 }}>
        <Typography variant="h1" component="h1" gutterBottom>Resources</Typography>
        {admin && !editing && (
          <Button onClick={edit} variant="outlined" startIcon={<EditIcon />} disabled={opening}
            sx={{ position: { sm: "absolute" }, top: 0, right: 0 }}>
            {opening ? "Opening draft..." : "Edit"}
          </Button>
        )}
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }} action={
        <Button color="inherit" onClick={() => error.draft && admin ? edit() : setRefresh(n => n + 1)}>Retry</Button>
      }>{error.message}</Alert>}
      {editing ? <ResourceEditor initialDraft={editor.draft} onDone={done} /> :
        published ? <PublishedResources categories={published.categories} /> :
          !error && <CircularProgress aria-label="Loading resources" />}
    </Container>
  );
}
