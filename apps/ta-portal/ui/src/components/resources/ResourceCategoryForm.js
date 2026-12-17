import { useForm } from 'react-hook-form';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import InputField from '@/components/common/fields/InputField';

export default function ResourceCategoryForm({ category, categories, busy, error, onCancel, onSave }) {
  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: { name: category?.name || '' },
  });
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={busy ? undefined : onCancel}>
      <form noValidate onSubmit={handleSubmit(({ name }) => onSave(name.trim()))}>
        <DialogTitle>{category ? 'Rename category' : 'Add category'}</DialogTitle>
        <DialogContent>
          <InputField id="name" label="Category name" required maxLength={100} sx={{ mt: 1 }}
            error={errors.name} registerProps={register('name', {
              validate: value => {
                const name = value.trim().toLowerCase();
                if (!name) return 'Enter a category name.';
                return !categories.some(group => group.id !== category?.id &&
                  group.name.toLowerCase() === name) || 'That category already exists.';
              },
            })} />
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button disabled={busy} variant="contained" type="submit">Save draft</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
