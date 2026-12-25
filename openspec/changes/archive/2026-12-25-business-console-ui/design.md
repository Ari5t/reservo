# Design

## Context

See proposal.md for why. `apps/business` renders pages as server components and reaches the kit through `src/components/solune.tsx`. Its root layout holds one header and one `<main>` for every page, the forbidden and error pages included. Forms go through `useForm` or `useActionState` around server actions that take `FormData` or plain objects with `HH:mm` and `YYYY-MM-DD` strings. The e2e suite (94 tests, stub gateway, axe on most pages) is the safety net.

## Goals / Non-Goals

**Goals:**

- Server actions, their inputs and the gateway requests stay byte for byte the same; the existing request assertions in e2e prove it.
- Pages are composed from kit parts; Tailwind is left with layout only.

**Non-Goals:**

- Sharing screen components with `apps/admin`. Its own change decides that once there are two real users.
- New kit components.

## Decisions

### 1. Two frames

`(console)/layout.tsx` checks the role as today and then renders `ConsoleShell`, a small client component that passes `usePathname()` to `AppShell` as `isCurrent`. "Sign out" stays a server-rendered form passed in as `actions`.

The root layout loses its header and `<main>`, because `AppShell` brings its own. Sign-in, sign-up, forbidden and the root error page use `PlainPage`: brand bar and centered content. `(console)` gets its own `not-found.tsx` and `error.tsx`, so an owner keeps the navigation there. No `loading.tsx` is added: streaming would send status `200` before a `404` or `403` is known.

### 2. Kit links go through the Next router

`LocaleProvider` also mounts React Aria's `RouterProvider` with `useRouter().push`, passing the options through. That gives kit links client navigation. They do not prefetch as `next/link` does; for a console behind a sign-in this is acceptable. `routerOptions` on the kit's `Link` exists for "Load more", which must keep the scroll position.

### 3. Times stay strings, fields speak `Time`

`src/lib/hours.ts` gets `toTime(text)` and `timeText(time)` between `HH:mm` and React Aria's `Time`; an unfinished field is the empty string, as with the native input, so the existing "enter both times" refusal still works. The app's `TimeInput` wraps the kit's `TimeField` with these, the 24-hour clock and, for forms that post `FormData`, a hidden input that holds `HH:mm`. The kit's own `name` is not used because it posts seconds. The rule that `00:00` as an end means midnight does not change.

The exception form's date uses the kit's `DatePicker` and keeps its state as a `YYYY-MM-DD` string the same way.

### 4. The week is one form of rows

`Intervals` keeps its `fieldset` and legend per day, since that is what names the fields; CSS grid puts legend, intervals and buttons in one row and wraps on a phone. "Remove" becomes an `IconButton` with the same accessible name. The midnight hint moves to the top of the form and is linked from each "Until" field's group. Rejected: a `Switch` per day. A day without intervals already is closed, and two controls for one fact can disagree.

"Copy Monday to all days" replaces days 2 to 7 in the form's state. It copies only from Monday; a per-day copy menu is more interface than the task needs.

### 5. One dialog pattern for adding

`AddDialog` in the app holds the kit's `Dialog` with a `Button` trigger and hands `close` to the form inside, as `EditCourt` does today. The form lives inside the dialog, so closing drops its state. After a success the form closes the dialog and adds a toast through `toastQueue`; the root layout mounts `ToastRegion`, as `apps/web` does. The list is fresh because the actions already revalidate the page. Editing a court confirms the same way.

New service and new venue stay pages: they are longer and already have addresses.

Page forms that stay on screen (venue details, service, hours, websites) keep the inline "Saved." next to the button, in a live region that is always mounted. Refusals there and in dialogs become a `danger` `Alert` with the same text.

### 6. Bookings date

`DateControl` keeps the picked value in local state and replaces the address only for a complete date from the year 2000 on. A typed year passes through 0002, 0020 and 0202, and each is a complete date to the field.

The cancellation result above the list keeps its focusable status element, because the row's button that had the focus is gone.

### 7. Totals are computed from the answer the page has

A pure `totals(venues)` in `src/lib/stats.ts` sums the counts and groups revenue by currency. No gateway change.

### 8. Tests follow roles and names

Accessible names stay the same wherever the control stays, so most e2e selectors hold. Two things change for tests: time and date fields are segments, so `fill()` no longer works and `e2e/helpers.ts` gets `typeTime` and `typeDate`; and adding needs the dialog opened first. Assertions on requests, refusals and focus are not weakened.

## Risks / Trade-offs

- [The base branch is not merged] → This branch starts from `solune-ui-components`. The pull request opens after PR 34 merges; if review changes the kit there, this branch is rebased first.
- [Segmented fields change how owners type a time] → They accept typed digits and arrow keys, and show 24 hours like the rest of the app. The keyboard scenario of the spec stays an e2e test.
- [A visual redesign can pass every test and still look wrong] → The last task checks each page by eye at 1280 and 375 px in both themes with seeded data.
- [The phase 2 gate needs the whole local stack] → It is updated and run once at the end; if the stack is not available, that is reported, not skipped silently.
