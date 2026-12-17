This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Position form design

Employers and admins use the same [position logistics step](src/components/positions/EmployerAndAdmin/form-steps/FormStepTwo.js) for creation, copying and editing. **Instruction Mode** (`locationType`) comes before **Room** (`location`). New positions default to In-Person.

- In-Person and Hybrid allow an optional room such as GOL-1400. An empty string means no room has been assigned.
- Selecting Remote clears and disables Room. Switching back enables the empty field. Returning to this step preserves the current form values.
- Editing or copying a Remote position starts with an empty room even if older data contains a room. Both the form and API clear the room when saving Remote position details. Employer-only assignment changes preserve the stored details.

### Weekly schedule

The shared [schedule editor](src/components/positions/EmployerAndAdmin/form-components/ScheduleEditor.js) appears in the last creation step and in the edit dialog for employers and admins.

- Select any combination of Monday through Sunday, choose a start and end time, then select **Add Schedule**. Each day becomes a separate row. Repeat for other times, including additional classes on the same day.
- Use the pencil to change one row's day or times. Use the trash icon to remove a row.
- Check rows and choose **Edit Selected** to replace them with one row per chosen day. Matching times are prefilled. For different times, choose both shared times explicitly. Select at most one row per day so distinct classes cannot be merged accidentally.
- **Apply Changes** validates all replacements against one another and the retained rows before updating the form. **Cancel** discards the draft. Apply or cancel a pending range before saving or moving back a step.
- Each position needs at least one class. Times must increase within a single day. Adjacent ranges are allowed. Duplicates and same-day overlaps are rejected by both the editor and the API. The existing position date checks still apply.

The searchable, non-looping dropdowns display AM/PM times every five minutes. When editing or copying, the form rounds existing UTC clock times to the nearest five minutes, with ties rounded up. A time that would roll into tomorrow is left blank for correction. Review the rounding notice and fix flagged rows individually before saving.

React Hook Form holds the applied rows in weekday and start-time order. Drafts, selections and rounding notices stay in the UI. The normal position save sends one UTC time pair per day and range in the existing jobSchedules array. Opening or cancelling the editor and changing only the employer leave stored times untouched.

## Card interaction design

Application, position and course lists use [useCardInteraction](src/hooks/useCardInteraction.js). Each card puts its stable application ID, position ID or course code on the outer element as `data-portal-card`. Use the same value for its React key. Each page has one active card list.

### Loading and saving

1. Pass a memoized async reader to the hook. The reader fetches the datasets required by the page and returns a function that applies them together. The hook ignores stale results when a newer search or refresh starts.
2. Use `load(...criteria)` for initial loads, tab changes and submitted searches. It records the arguments that produced the current view. Keep the reader stable across profile updates by depending on the username and other relevant primitive values.
3. Run the mutation in its existing handler. On failure, report the error there and leave the list mounted. For recoverable API errors, use the inline response handling in `services/db-apis.js` so the user stays on the page.
4. After success, show one notification through `useNotification`, close the dialog and call `refreshCard(id, options)`. The hook reuses the last submitted criteria and leaves the current cards and accordions mounted. A refresh failure produces a warning that the action succeeded.

```jsx
const read = useCallback(async (search, filters) => {
  const positions = await getAllPositions(search, filters, { inline: true });
  return () => setPositions(positions);
}, []);
const { load, loading, error, refreshCard } = useCardInteraction(read);

// Initial load and subsequent searches use the same argument order.
useEffect(() => { load('', {}); }, [load]);

// In the successful create handler, use the ID from the server response.
await refreshCard(created.id, { created: true });
```

### What each action refreshes

| Workflow | Data and feedback |
| --- | --- |
| Applying, withdrawing or responding to an offer | Refresh the current list and pass `{ profile: refreshUserProfile }` to update the authenticated user's application history. |
| Admin hiring and status changes | Read all matching applications and hireable applications together. Update the displayed position groups and hiring list in one commit. |
| Position changes and direct offers | Reload the current position view. Employers read owned and open positions together. |
| New or copied position | Use `{ created: true }` to center the new card only if the current tab and filters show it. |
| Favorites and private notes | Use `{ local: true }` before updating local state. The operation already provides the required information. |
| Course edits | Refresh course data and keep the current client-side search. |

### Scroll and feedback

The hook records the card's viewport offset immediately before refreshing. A layout effect schedules one animation frame after React commits the new data. The hook restores the offset within the nearest scrollable ancestor or the window. If the card disappears, it uses a surviving visible neighbor or the previous scroll offset, subject to the browser's scroll limits. It never switches tabs or expands collapsed groups to find a card.

The orange outline lasts 2.5 seconds. Reduced-motion settings disable smooth scrolling and fading. Further user input cancels pending automatic movement. Application pages can pass a deep-linked application ID as the second hook argument to focus and center it once, independently of subsequent actions.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
