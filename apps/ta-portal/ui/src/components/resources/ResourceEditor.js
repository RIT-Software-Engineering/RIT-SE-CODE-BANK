import { useState } from 'react';
import { Alert, Box, Button, Divider, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Add, ArrowDownward, ArrowUpward, DeleteOutline, Edit } from '@mui/icons-material';
import { useNotification } from '@/contexts/NotificationContext';
import ConfirmationModal from '@/components/common/models/ConfirmationModal';
import { getResourceDraft, saveResourceDraft, discardResourceDraft, publishResourceDraft } from '@/services/db-apis';
import ResourceForm from './ResourceForm';
import ResourceCategoryForm from './ResourceCategoryForm';

function Action({ label, disabled, onClick, children }) {
  return (
    <Tooltip title={label}>
      <span><IconButton aria-label={label} disabled={disabled} onClick={onClick}>{children}</IconButton></span>
    </Tooltip>
  );
}

export default function ResourceEditor({ initialDraft, onDone }) {
  const [draft, setDraft] = useState(initialDraft);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const { showNotification } = useNotification();
  const { content, changes, revision, hasDraft } = draft;
  const { categories } = content;
  const blocked = busy || conflict;
  const open = value => { setError(''); setDialog(value); };

  async function run(request, success) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await request();
      setDraft(result);
      setDialog(null);
      setConflict(false);
      if (success) showNotification(success, 'success');
      if (dialog?.kind === 'publish') onDone(result.content);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) {
        setDialog(null);
        setConflict(true);
      }
    } finally {
      setBusy(false);
    }
  }

  function save(next, confirmedIds = []) {
    return run(() => saveResourceDraft(revision, { categories: next }, confirmedIds));
  }

  function saveCategory(name) {
    const group = dialog.category;
    return save(group ? categories.map(c => c.id === group.id ? { ...c, name } : c)
      : [...categories, { name, resources: [] }]);
  }

  function saveResource({ categoryId, title, description, link }) {
    const id = dialog.item?.id;
    const resource = { id, title: title.trim(), description: description.trim(), link: link.trim() };
    return save(categories.map(group => {
      const items = group.resources;
      if (group.id !== categoryId) return { ...group, resources: items.filter(r => r.id !== id) };
      const resources = items.some(r => r.id === id)
        ? items.map(r => r.id === id ? resource : r)
        : [...items, resource];
      return { ...group, resources };
    }));
  }

  function move(group, index, offset) {
    const resources = [...group.resources];
    const [item] = resources.splice(index, 1);
    resources.splice(index + offset, 0, item);
    return save(categories.map(c => c.id === group.id ? { ...c, resources } : c));
  }

  const removals = [...changes.removed, ...changes.removedCategories];
  function confirm() {
    const { kind, category, item } = dialog;
    if (kind === 'discard') return run(() => discardResourceDraft(revision), 'Draft discarded.');
    if (kind === 'publish') {
      return run(() => publishResourceDraft(revision, removals.map(r => r.id)), 'Resources published.');
    }
    if (item) {
      return save(categories.map(c => c.id === category.id
        ? { ...c, resources: c.resources.filter(r => r.id !== item.id) } : c), [item.id]);
    }
    return save(categories.filter(c => c.id !== category.id), [category.id]);
  }

  const formProps = { categories, category: dialog?.category, busy, error, onCancel: () => open(null) };
  return (
    <Stack spacing={3}>
      <Alert severity="info" role="status">
        {busy ? 'Updating resources...' : hasDraft ? 'Shared draft saved.' : 'Editing the published version.'}
        {' '}Changes stay private until you publish. Done closes the editor and keeps the draft.
      </Alert>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button startIcon={<Add />} disabled={blocked} onClick={() => open({ kind: 'category' })}>Add category</Button>
        <Box sx={{ flexGrow: 1 }} />
        <Button color="error" disabled={blocked || !hasDraft} onClick={() => open({ kind: 'discard' })}>Discard draft</Button>
        <Button variant="outlined" disabled={busy} onClick={() => onDone()}>Done</Button>
        <Button variant="contained" disabled={blocked || !hasDraft} onClick={() => open({ kind: 'publish' })}>Publish</Button>
      </Stack>
      {!dialog && error && <Alert severity="error" action={conflict &&
        <Button color="inherit" disabled={busy} onClick={() => run(getResourceDraft)}>Reload draft</Button>}>{error}</Alert>}
      {!categories.length && <Typography>Add a category to start adding resources.</Typography>}
      {categories.map(category => (
        <Stack key={category.id} spacing={1.5}>
          <Stack direction="row" alignItems="center" flexWrap="wrap">
            <Typography variant="h2" sx={{ flex: 1, overflowWrap: 'anywhere' }}>{category.name}</Typography>
            <Button disabled={blocked} onClick={() => open({ kind: 'category', category })}>Rename</Button>
            <Tooltip title={category.resources.length ? 'Move or remove all resources before deleting this category.' : ''}>
              <span><Button color="error" disabled={blocked || !!category.resources.length}
                onClick={() => open({ kind: 'remove', category })}>Delete category</Button></span>
            </Tooltip>
          </Stack>
          <Divider />
          {category.resources.map((item, index) => (
            <Stack key={item.id} direction={{ xs: 'column', sm: 'row' }} gap={1}>
              <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography color="var(--color-rit-orange)" fontWeight="bold">{item.title}</Typography>
                <Typography variant="body2">{item.description}</Typography>
                <Typography variant="body2" color="text.secondary">{item.link}</Typography>
              </Box>
              <Stack direction="row">
                <Action label={'Move up ' + item.title} disabled={blocked || index === 0}
                  onClick={() => move(category, index, -1)}><ArrowUpward /></Action>
                <Action label={'Move down ' + item.title} disabled={blocked || index === category.resources.length - 1}
                  onClick={() => move(category, index, 1)}><ArrowDownward /></Action>
                <Action label={'Edit ' + item.title} disabled={blocked}
                  onClick={() => open({ kind: 'resource', category, item })}><Edit /></Action>
                <Action label={'Remove ' + item.title} disabled={blocked}
                  onClick={() => open({ kind: 'remove', category, item })}><DeleteOutline /></Action>
              </Stack>
            </Stack>
          ))}
          <Button startIcon={<Add />} sx={{ alignSelf: 'flex-start' }} disabled={blocked}
            onClick={() => open({ kind: 'resource', category })}>Add resource</Button>
        </Stack>
      ))}
      {dialog?.kind === 'resource' && <ResourceForm {...formProps} item={dialog.item} onSave={saveResource} />}
      {dialog?.kind === 'category' && <ResourceCategoryForm {...formProps} onSave={saveCategory} />}
      {['discard', 'publish', 'remove'].includes(dialog?.kind) && (
        <ConfirmationModal isOpen isConfirming={busy} onClose={() => !busy && open(null)} onConfirm={confirm}
          title={{ discard: 'Discard shared draft?', publish: 'Publish resources?', remove: 'Remove from draft?' }[dialog.kind]}>
          {dialog.kind === 'discard' && 'All unpublished changes from all administrators will be lost.'}
          {dialog.kind === 'remove' && (
            <Typography>Remove <strong>{dialog.item?.title ?? dialog.category.name}</strong> from the draft?
              The published page will stay unchanged until you publish.</Typography>
          )}
          {dialog.kind === 'publish' && (
            <>
              <Typography>All users will see the shared draft, including changes by other administrators.</Typography>
              <Typography sx={{ mt: 1 }}>{changes.added} added, {changes.updated} edited or moved.</Typography>
              {!!changes.changedCategories.length && (
                <Typography>New or renamed categories include {changes.changedCategories.join(', ')}.</Typography>
              )}
              {!!removals.length && <>
                <Typography sx={{ mt: 1 }} color="error">Publishing permanently removes these items.</Typography>
                <ul>{removals.map(r => <li key={r.id}>{r.title || 'Category: ' + r.name}</li>)}</ul>
              </>}
            </>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </ConfirmationModal>
      )}
    </Stack>
  );
}
