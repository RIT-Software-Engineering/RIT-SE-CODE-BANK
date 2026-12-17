"use client";
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import useNotifications, { useEventPreferences } from '@/hooks/useNotifications';
import { Box, Container, Paper, Stack, Typography, FormControlLabel, Switch, Divider, Alert, Link, Button } from '@mui/material';

export default function SettingsPage() {
  const { currentUser } = useAuth();
  const identifier = currentUser?.username;

  const hookResult = useNotifications({
    appId: 'ta-portal',
    identifier: identifier || '__skip__' // Special value to prevent API calls
  });

  const { prefs, preferenceErrorMessage, loadPreferences, updatePreferences, loadingPrefs } = hookResult;
  const [slackStatus, setSlackStatus] = useState({ inWorkspace: false, loading: true });
  const [showSlackUrl, setShowSlackUrl] = useState(true);
  const SLACK_WORKSPACE_URL = process.env.NEXT_PUBLIC_SLACK_WORKSPACE_URL || 'https://join.slack.com/t/seappdevelopm-rbk8535/shared_invite/zt-3kidmp7af-47tG2jUHffAJA7bp4W_4nA';
  const BASE_API_URL = process.env.NEXT_PUBLIC_BACKEND_URL + process.env.NEXT_PUBLIC_API_EXTENSION;
  const DATABASE_API_EXTENSION = process.env.NEXT_PUBLIC_DATABASE_API_EXTENSION;

  useEffect(() => {
    if (!identifier) {
      return;
    }
    // Note: loadPreferences() is already called by the useNotifications hook when identifier changes

    // Fetch feature flag for showing Slack URL
    async function fetchSlackUrlFeature() {
      try {
        const res = await fetch(`${BASE_API_URL}${DATABASE_API_EXTENSION}/feature-flags`);
        const flags = await res.json();
        setShowSlackUrl(flags.SLACK_WORKSPACE_URL !== false);
      } catch (error) {
        console.error('Failed to fetch feature flags:', error);
        setShowSlackUrl(true); // Default to showing URL on error
      }
    }

    fetchSlackUrlFeature();
  }, [BASE_API_URL, DATABASE_API_EXTENSION, identifier]);

  useEffect(() => {
    if (!currentUser?.email) return;

    // Check if user is in Slack workspace
    async function checkSlackStatus() {
      try {
        const url = `${BASE_API_URL}/notifications/preferences/ta-portal/${encodeURIComponent(identifier)}/slack-status?email=${encodeURIComponent(currentUser.email)}`;
        console.log('[Settings] Checking Slack status:', { url, email: currentUser.email, identifier });
        const res = await fetch(url);
        const data = await res.json();
        console.log('[Settings] Slack status response:', data);
        setSlackStatus({ inWorkspace: data.inWorkspace, loading: false, reason: data.reason });
      } catch (error) {
        console.error('Failed to check Slack workspace status:', error);
        setSlackStatus({ inWorkspace: false, loading: false, reason: 'error' });
      }
    }

    checkSlackStatus();
  }, [BASE_API_URL, currentUser?.email, identifier]);

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Typography variant="h4" sx={{ mb: 3 }}>Settings</Typography>

      <Paper elevation={2} sx={{ p: { xs: 2, md: 3 } }}>
        <Stack spacing={2}>
          <Typography variant="h6">Notifications</Typography>
          <Typography variant="body2" color="text.secondary">
            Choose how you want to receive notifications. Email destinations are predetermined by your account.
          </Typography>
          {preferenceErrorMessage && (
            <Alert severity="error" action={<Button color="inherit" onClick={loadPreferences}>Retry</Button>}>
              {preferenceErrorMessage}
            </Alert>
          )}
          <Divider />
          <Box sx={{ display: 'flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
            <FormControlLabel
              sx={{ m: 0 }}
              control={
                <Switch
                  checked={!!prefs.notifyEmail}
                  onChange={() => updatePreferences({ notifyEmail: !prefs.notifyEmail })}
                  disabled={!identifier || loadingPrefs || !!preferenceErrorMessage}
                />
              }
              label="Email"
            />
            <FormControlLabel
              sx={{ m: 0 }}
              control={
                <Switch
                  checked={
                    (prefs.notifySlack ?? false) &&
                    (slackStatus.inWorkspace ?? false)
                  }
                  onChange={() => updatePreferences({ notifySlack: !prefs.notifySlack })}
                  disabled={!identifier || loadingPrefs || !!preferenceErrorMessage || slackStatus.loading || !slackStatus.inWorkspace}
                />
              }
              label="Slack"
            />
          </Box>
          {!slackStatus.loading && !slackStatus.inWorkspace && (
            <Alert severity="info" sx={{ mt: 1 }}>
              You need to join the SE-Apps Slack workspace before you can enable Slack notifications.
              {showSlackUrl ? (
                <>
                  {' '}Visit{' '}
                  <Link href={SLACK_WORKSPACE_URL} target="_blank" rel="noopener">
                    {SLACK_WORKSPACE_URL.replace('https://', '')}
                  </Link>
                  {' '}to join.
                </>
              ) : (
                ' Contact the Software Engineering department to request access to the workspace.'
              )}
            </Alert>
          )}
          {identifier && currentUser.role !== 'GUEST' && (
            <EventPreferences key={identifier} identifier={identifier} role={currentUser.role} />
          )}
          <Typography variant="caption" color="text.secondary">
            Changes save automatically.
          </Typography>
        </Stack>
      </Paper>
    </Container>
  );
}

function EventPreferences({ identifier, role }) {
  const { events, busy, error, updateEvent } = useEventPreferences(identifier);
  const owner = role === 'EMPLOYER' || role === 'ADMIN';
  const groups = {
    Applications: {
      APPLICATION_SUBMITTED: owner ? 'New application received' : 'Application submitted',
      APPLICATION_INTERVIEW: 'Interview updates',
      APPLICATION_ON_HOLD: 'Application placed on hold',
      APPLICATION_REJECTED: 'Application rejected',
      APPLICATION_INACTIVE: 'Application marked inactive',
    },
    'Offers and hiring': {
      OFFER_EXTENDED: owner ? 'Job offer sent' : 'Job offer received',
      OFFER_ACCEPTED: 'Job offer accepted',
      OFFER_DECLINED: 'Job offer declined',
      APPLICATION_HIRED: 'Hiring confirmation',
    },
    Positions: {
      POSITION_EDITED: 'Position details updated',
      POSITION_APPROVED: 'Position approved',
      POSITION_EMPLOYER_ASSIGNED: 'Assigned to a position',
      POSITION_EMPLOYER_REMOVED: 'Removed from a position',
    },
  };

  return (
    <>
      <Divider />
      <Typography variant="h6">Notification events</Typography>
      <Typography variant="body2" color="text.secondary">
        Turning off an event stops both email and Slack notifications for it.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {busy && !events && <Typography role="status">Loading notification events?</Typography>}
      {Object.entries(groups).map(([title, labels]) => {
        const keys = Object.keys(labels).filter(key => typeof events?.[key] === 'boolean');
        if (!keys.length) return null;
        return (
          <Stack key={title} role="group" aria-label={title}>
            <Typography variant="subtitle2" color="text.secondary">{title}</Typography>
            {keys.map(key => (
              <FormControlLabel
                key={key}
                sx={{ m: 0, justifyContent: 'space-between' }}
                labelPlacement="start"
                label={labels[key]}
                control={<Switch checked={events[key]} disabled={busy}
                  onChange={(_, checked) => updateEvent(key, checked)} />}
              />
            ))}
          </Stack>
        );
      })}
    </>
  );
}
