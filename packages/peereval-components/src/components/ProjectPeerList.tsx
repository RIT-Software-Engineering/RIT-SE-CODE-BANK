"use client";

import { Close, PersonAddAlt1 } from "@mui/icons-material";
import {
  Avatar,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import type { UserProfile } from "../types/userProfile";

export type ProjectPeerListProps = {
  peers: UserProfile[];
  onRemovePeer?: (peer: UserProfile) => void;
  onAddPeer?: () => void;
  variant?: "management" | "compact";
  loading?: boolean;
  title?: string;
  showTitle?: boolean;
  emptyMessage?: string;
};

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");

export default function ProjectPeerList({
  peers,
  onRemovePeer,
  onAddPeer,
  variant = "management",
  loading = false,
  title = "Project peers",
  showTitle = true,
  emptyMessage = "No peers have been added to this project yet.",
}: ProjectPeerListProps) {
  const sortedPeers = [...peers].sort((a, b) => a.name.localeCompare(b.name));

  if (loading) {
    return <Typography color="text.secondary" variant="body2" role="status">Loading project peers…</Typography>;
  }

  if (variant === "compact") {
    if (sortedPeers.length === 0) {
      return <Typography color="text.secondary" variant="body2">{emptyMessage}</Typography>;
    }
    return (
      <Stack spacing={1.25}>
        {sortedPeers.map((peer) => (
          <Stack key={peer.id} direction="row" spacing={1.25} alignItems="center" minWidth={0}>
            <Avatar sx={{ width: 30, height: 30, fontSize: 12 }}>{initials(peer.name)}</Avatar>
            <Stack minWidth={0}>
              <Typography variant="body2" fontWeight={600} noWrap>{peer.name}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap>{peer.email}</Typography>
            </Stack>
          </Stack>
        ))}
      </Stack>
    );
  }

  return (
    <section>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
        {showTitle && <Typography variant="h6" component="h2">{title}</Typography>}
        {onAddPeer && (
          <Button size="small" variant="outlined" startIcon={<PersonAddAlt1 />} onClick={onAddPeer}>
            Add peer
          </Button>
        )}
      </Stack>

      {sortedPeers.length === 0 ? (
        <Typography color="text.secondary" variant="body2" sx={{ py: 3 }}>{emptyMessage}</Typography>
      ) : (
        <List disablePadding sx={{ mt: 1 }}>
          {sortedPeers.map((peer) => (
            <ListItem
              key={peer.id}
              divider
              disableGutters
              secondaryAction={onRemovePeer ? (
                <IconButton
                  edge="end"
                  aria-label={`Remove ${peer.name} from project`}
                  title={`Remove ${peer.name}`}
                  color="error"
                  onClick={() => onRemovePeer(peer)}
                >
                  <Close />
                </IconButton>
              ) : undefined}
            >
              <ListItemAvatar>
                <Avatar>{initials(peer.name)}</Avatar>
              </ListItemAvatar>
              <ListItemText
                primary={<Typography fontWeight={600}>{peer.name}</Typography>}
                secondary={peer.email}
              />
            </ListItem>
          ))}
        </List>
      )}
    </section>
  );
}
