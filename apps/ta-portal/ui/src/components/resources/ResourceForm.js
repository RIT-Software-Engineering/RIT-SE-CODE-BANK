import { useForm } from 'react-hook-form';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import InputField from '@/components/common/fields/InputField';

export default function ResourceForm({ categories, category, item, onSave, onCancel, busy, error }) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { ...item, categoryId: category.id },
  });
  const required = value => !!value?.trim() || 'This field is required.';
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : onCancel}>
      <form noValidate onSubmit={handleSubmit(onSave)}>
        <DialogTitle>{item ? 'Edit resource' : 'Add resource'}</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <InputField id="categoryId" label="Category" select SelectProps={{ native: true }}
              registerProps={register('categoryId')} defaultValue={category.id}>
              {categories.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </InputField>
            <InputField id="title" label="Title" required maxLength={200}
              registerProps={register('title', { validate: required })} error={errors.title} />
            <InputField id="description" label="Description" multiline minRows={3} required maxLength={2000}
              registerProps={register('description', { validate: required })} error={errors.description} />
            <InputField id="link" label="Resource URL" type="url" required maxLength={2048}
              placeholder="https://www.rit.edu/" error={errors.link}
              registerProps={register('link', {
                validate: value => {
                  try {
                    const url = new URL(value.trim());
                    if (/^https?:\/\/[^\s]+$/i.test(value.trim()) && url.hostname) return true;
                  } catch { /* Show validation feedback below. */ }
                  return 'Enter a valid HTTP or HTTPS URL.';
                },
              })} />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button disabled={busy} variant="contained" type="submit">Save draft</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
