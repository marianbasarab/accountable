# Signing in and the people

Part of the Accountable spec. The summary and the index of every area are in [docs/spec.md](../spec.md). Requirement and decision numbers are shared across the whole spec. The menu under your initials is G9 in [shell.md](shell.md), and how the token is checked is in [architecture.md](architecture.md).

## Decisions

- **13. Everyone can do everything.** There are no roles or permissions. Everyone signed in sees, adds, changes and deletes every organization, contact, deal and activity.
- **14. Accountable keeps its own copy of each person's name.** Supabase holds the accounts. The backend keeps each person's id, email and name in its `users` table and updates it from the token whenever they change, so records can show who added them without asking Supabase. A person removed from Supabase can no longer sign in, but the records they added still show their name.
- **15. Local mode is for development and tests only.** Without the Supabase settings, the backend runs in local mode: the data is in a SQLite file and two stand-in people sign in with a password written in the repo, `local-only`. Sam Rivera (`sam@accountable.test`) and Jo Chen (`jo@accountable.test`) are made up, so no real password is ever used. Local mode runs only through `npm run dev` without the settings, `npm run dev:local`, and the tests. `npm start` and Render never use it: without the settings they stop with a message that names the ones missing.
- **16. Changes from teammates show on the next load, and the last save wins.** There are no live updates. A teammate's change shows when a page is opened or refreshed, or when the browser window comes back into focus. When two people edit the same record, the one who saves last overwrites the other's changes to the same fields.
- **17. Renumbering the board isn't a change to the other deals.** When a deal is moved or added, the other deals in its column are renumbered (R7, R8), but their "Last changed by" stays as it was. Only the moved or added deal records the person.

## Requirements

### Signing in

- **AU1** Signed out, every route shows the sign-in screen in place of the page, and the address stays as it was. After signing in, the page at that address opens.
- **AU2** The sign-in screen asks for an email and a password, with a "Sign in" button. While it waits, the button reads "Signing in" and can't be pressed again. An empty field shows "Email is required" or "Password is required" under it. A wrong email or password shows "That email and password don't match an account." If Supabase can't be reached, it shows "Couldn't reach the sign-in service. Check your connection and try again." There's no sign-up, no password reset and no other way to sign in. A line under the form reads "No account yet? Ask whoever runs Accountable for your team to add you." In local mode, a note on the screen names the two stand-in people and their password (decision 15).
- **AU3** Once signed in, you stay signed in after a refresh, after closing the browser and after the app restarts, until you sign out or Supabase ends the session. The app renews the session in the background before it runs out, so normal use is never interrupted.
- **AU4** If the session ends while you're using the app (the API answers that you're signed out), the sign-in screen appears with "Your session has ended. Sign in again." After signing in, the same page opens. Anything typed and not yet saved is lost.
- **AU5** "Sign out" in the menu ends the session on this browser and tells Supabase. It clears every record the browser has loaded, so the next person to sign in on it sees nothing from before, and it shows the sign-in screen.
- **AU6** Every API route except `GET /api/health` and `GET /api/config` refuses a request that has no valid, unexpired token, with a 401 and "Sign in to continue." The backend takes the person from the token on every request and never from anything else in the request. No request body or query has a field for the person.

### People

- **AU7** People are added to and removed from Supabase in its dashboard, never in the app. A person's name is the display name set on them in Supabase's dashboard, or their email if no name is set. Their initials are the first letters of the first and last words of their name, in capitals ("Sam Rivera" is SR, "Cher" is C), or the first letter of their email when they have no name.
- **AU8** Each organization, contact, deal and activity records who added it and when, and who last changed it and when. A record's page shows "Added by" with the name and date (G5), and "Last changed by" with the name and date once it has been changed since it was added. Each timeline entry shows who added it, on record pages and in the dashboard's recent activity. Records from the sample data show "Sample data" where a name would be.
- **AU9** These count as a change by the person signed in: saving a form, moving a deal on the board, ticking a follow-up, and what the app changes on linked records because of it, such as a contact becoming a customer (R3), a contact losing its organization (D1) and a deal losing its main contact (D2). The other deals renumbered in a column don't count (decision 17). A system entry (A5) is added by the person whose change wrote it.
