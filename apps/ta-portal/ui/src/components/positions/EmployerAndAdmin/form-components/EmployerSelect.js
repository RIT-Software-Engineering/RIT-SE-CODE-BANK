import { useEffect, useState } from 'react';
import { Autocomplete, TextField } from '@mui/material';
import { getAssignableEmployers } from '@/services/db-apis';

const unassigned = { username: null };
function label({ username, user }) {
  if (!username) return 'Unassigned';
  return user ? user.fname + ' ' + user.lname + ' (' + username + ') - ' + user.email : username;
}

export default function EmployerSelect({ job, username, onChange }) {
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getAssignableEmployers()
      .then(rows => { if (active) setOptions([unassigned, ...rows]); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const current = username ? job.employer : unassigned;
  return (
    <Autocomplete
      sx={{ my: 2 }}
      disableClearable
      disabled={!options}
      options={options ?? []}
      value={options?.find(row => row.username === username) ?? current}
      getOptionLabel={label}
      isOptionEqualToValue={(a, b) => a.username === b.username}
      onChange={(_, row) => onChange(row.username)}
      renderInput={params => (
        <TextField {...params} label="Assigned employer" error={failed}
          helperText={failed ? 'Unable to load employers. Reopen the editor to retry.' :
            username ? 'Search by name, username, or email.' :
              'Unassigned positions are hidden from candidates.'} />
      )}
    />
  );
}
