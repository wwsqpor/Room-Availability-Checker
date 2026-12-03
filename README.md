# CampusRoom Availability Checker

A small web app that lets students check whether a campus study room is free for a chosen time slot. It only reports availability. It does not create, confirm, or store bookings.

## What it does

- **Browse rooms:** A catalog of rooms with filters for search text, minimum capacity, and required equipment. Blocked rooms are hidden from the catalog.
- **Check a slot:** Pick a start and end time for a room. The page shows a clear Available or Unavailable result with the reason.
- **See the day at a glance:** A 24-hour timeline shows existing bookings and the requested slot.
- **See existing bookings:** Each room lists its bookings for the day.
- **Explain a result:** An "Explain availability" button shows a short, plain-English explanation of the outcome. It is display-only and never changes the result itself.

## Booking rules

A requested slot is available only when all of these hold:

1. The start is after the current time, the start is at least 00:00, the end is at most 24:00, and the end is after the start.
2. The slot is no longer than 120 minutes.
3. The room is not blocked.
4. The slot does not overlap an existing booking. A slot that starts exactly when another ends (or ends exactly when another starts) is allowed.

## Current limits

- The app uses fictional data. Rooms and bookings are defined in `src/data/room.ts`.
- The "current time" is fixed at 09:00 in `src/App.tsx` so the demo is repeatable.
- There is no login, no database, and no backend. Changes made in the browser are not saved.

## Project structure

- `src/App.tsx`: page layout and room detail view
- `src/components/`: catalog, booking form, timeline, result card, and bookings list
- `src/data/room.ts`: room and booking fixtures
- `src/lib/time.ts`: time formatting and the availability rules
- `src/lib/explanationAdapter.ts`: mock explainer that turns a checker result into a short explanation
- `src/lib/features.ts`: icons for room equipment
- `tests/run-tests.ts`: rule tests

## Checks

Run these from the project root:

- `npm run test`: runs the availability rule tests
- `npm run typecheck`: checks types
- `npm run lint`: checks code style
- `npm run build`: creates a production build
- `npm run preview`: serves the production build locally
