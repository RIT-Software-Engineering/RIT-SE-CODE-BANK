"use client";

import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Typography,
} from "@mui/material";
import type { UserProfile } from "../types/userProfile";

export type PeerSelectModalProps = {
  isOpen: boolean;
  onClose: () => void;
  peers: UserProfile[];
  selected: UserProfile[];
  setSelected: (peers: UserProfile[]) => void;
  splitPeers: boolean;
  setSplitPeers: (split: boolean) => void;
  responders: UserProfile[];
  setResponders: (peers: UserProfile[]) => void;
  receivers: UserProfile[];
  setReceivers: (peers: UserProfile[]) => void;
  onConfirm?: () => void;
  confirmLabel?: string;
};

const includesId = (list: UserProfile[], id: string) => list.some((peer) => peer.id === id);
const uniqueById = (list: UserProfile[]) => Array.from(new Map(list.map((peer) => [peer.id, peer])).values());

export default function PeerSelectModal({
  isOpen,
  onClose,
  peers,
  selected,
  setSelected,
  splitPeers,
  setSplitPeers,
  responders,
  setResponders,
  receivers,
  setReceivers,
  onConfirm,
  confirmLabel = "Use selected peers",
}: PeerSelectModalProps) {
  const handleModeChange = (nextSplit: boolean) => {
    if (nextSplit && !splitPeers) {
      setResponders(uniqueById([...responders, ...selected]));
      setReceivers(uniqueById([...receivers, ...selected]));
    } else if (!nextSplit && splitPeers) {
      setSelected(uniqueById([...selected, ...responders, ...receivers]));
    }
    setSplitPeers(nextSplit);
  };

  const toggle = (
    person: UserProfile,
    group: "all" | "responders" | "receivers",
  ) => {
    const current = group === "all" ? selected : group === "responders" ? responders : receivers;
    const next = includesId(current, person.id)
      ? current.filter((peer) => peer.id !== person.id)
      : [...current, person];

    if (group === "all") setSelected(next);
    if (group === "responders") setResponders(next);
    if (group === "receivers") setReceivers(next);
  };

  const selectAll = () => {
    if (splitPeers) {
      setResponders([...peers]);
      setReceivers([...peers]);
    } else {
      setSelected([...peers]);
    }
  };

  const clearAll = () => {
    if (splitPeers) {
      setResponders([]);
      setReceivers([]);
    } else {
      setSelected([]);
    }
  };

  const responderCount = splitPeers ? responders.length : selected.length;
  const receiverCount = splitPeers ? receivers.length : selected.length;

  return (
    <Dialog open={isOpen} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Select assessment participants</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography color="text.secondary" variant="body2">
            Choose who will complete evaluations and who will receive feedback. A person will not be assigned to evaluate themselves.
          </Typography>
          <FormControlLabel
            control={<Checkbox checked={splitPeers} onChange={(event) => handleModeChange(event.target.checked)} />}
            label="Choose responders and receivers separately"
          />
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" onClick={selectAll} disabled={peers.length === 0}>Select all</Button>
            <Button size="small" variant="text" onClick={clearAll} disabled={peers.length === 0}>Clear selection</Button>
          </Stack>

          {peers.length === 0 ? (
            <Typography color="text.secondary">Add at least two peers to the project before assigning an assessment.</Typography>
          ) : splitPeers ? (
            <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr" }} gap={3}>
              <SelectionColumn
                title="Responders"
                description="People who will write evaluations."
                people={peers}
                selected={responders}
                onToggle={(person) => toggle(person, "responders")}
              />
              <SelectionColumn
                title="Receivers"
                description="People who will receive evaluations."
                people={peers}
                selected={receivers}
                onToggle={(person) => toggle(person, "receivers")}
              />
            </Box>
          ) : (
            <SelectionColumn
              title="Participants"
              description="Each selected participant will evaluate the other selected participants."
              people={peers}
              selected={selected}
              onToggle={(person) => toggle(person, "all")}
            />
          )}
          <Typography variant="caption" color="text.secondary">
            {responderCount} responder{responderCount === 1 ? "" : "s"} · {receiverCount} receiver{receiverCount === 1 ? "" : "s"}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit">Cancel</Button>
        <Button
          variant="contained"
          onClick={onConfirm ?? onClose}
          disabled={peers.length < 2 || responderCount === 0 || receiverCount === 0}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function SelectionColumn({
  title,
  description,
  people,
  selected,
  onToggle,
}: {
  title: string;
  description: string;
  people: UserProfile[];
  selected: UserProfile[];
  onToggle: (person: UserProfile) => void;
}) {
  return (
    <Box border={1} borderColor="divider" borderRadius={2} p={2}>
      <Typography fontWeight={700}>{title}</Typography>
      <Typography variant="caption" color="text.secondary">{description}</Typography>
      <Stack mt={1}>
        {people.map((person) => (
          <FormControlLabel
            key={person.id}
            control={<Checkbox checked={includesId(selected, person.id)} onChange={() => onToggle(person)} />}
            label={<Box><Typography variant="body2">{person.name}</Typography><Typography variant="caption" color="text.secondary">{person.email}</Typography></Box>}
          />
        ))}
      </Stack>
    </Box>
  );
}
