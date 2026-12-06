# Courtyard

Courtyard is a responsive PG management application. Visitors can browse published, fully empty rooms by property, floor, sharing capacity and monthly budget. Approved customers use one email-and-password login to open their assigned dashboards.

## Customer onboarding

1. The platform owner activates the first account with their private one-time setup link. Choose a password and keep the recovery code.
2. The platform owner can add a customer’s property from the workspace switcher. In **Members**, add the customer as a property owner, choose **Invite**, and privately deliver the link to that person. The link is valid for 72 hours. Generating another link replaces it. When inviting someone who already has an account, they use their existing password to accept the additional membership.
3. The customer’s owner configures blocks and bed capacity, then adds rooms with a floor, number, bed count and monthly rent per bed. Tick **Show this room publicly when empty** for a public listing. Assigning a resident removes an occupied room from the public listing.
4. Add wardens and residents to the directory, assign the appropriate block and room, and issue their invitations. Each person chooses their own password. Staff deliver links directly through their existing contact channel.
5. For properties created in the earlier version, the platform owner can review **Previous properties** in the workspace switcher and restore a selected property. Verify its existing roster and invite authorized members. Existing assignments and service records carry forward.

Users can switch between properties in which they hold an activated membership. Removing a membership ends access to that property on the next server request. A signed-in member can change their password in **Account & access**. Recovery requires the personal code issued during setup. A password change or recovery rotates that code and invalidates previous sessions.

## Roles and workflows

| Role           | Access                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform Owner | Onboard PG customers and restore previous properties. Manage a property through an owner membership.                                                |
| PG Owner       | Configure the PG, rename roles, manage rooms and members across all blocks, issue invitations and operate all staff workflows.                      |
| Warden         | Manage residents, room listings, service requests, weekly menus, visitor approvals and rent records in the assigned block.                          |
| Student        | View their room and weekly menu, submit service or room-change requests, request visits, track charges and download receipts for recorded payments. |
| Visitor        | Browse public empty-room listings with floor, capacity and rent filters.                                                                            |

Rent records track money received by the PG. Staff confirm receipt and students can download a receipt. Visitor requests progress from pending to approved or declined, followed by check-in and check-out for approved visits. Changes appear immediately after saving and other open views refresh every 15 seconds.

## Daily operations

The **Work Queue** brings pending room transfers, visitor approvals, outstanding rent and service requests into one view. Select a task to open its record. The student dashboard shows personal follow-ups.

In **Room Transfers**, a student selects a room with an available bed. Wardens can approve moves within their block. The PG Owner reviews cross-block moves. Approval checks current capacity and commits the new assignment and transfer decision together. Available-room listings are calculated from the same assignments.

Visitors can shortlist up to three currently available rooms and compare the floor, sharing capacity and rent per bed. The comparison refreshes with live inventory.

## Source layout

- `app/api/account/` handles activation, login, logout, password changes and recovery.
- `server/access.ts` handles database access, salted scrypt password verification, expiring sessions and login attempt limits.
- `app/api/workspace/` verifies memberships and authorizes mutations.
- `app/api/vacancies/` exposes the public empty-room projection.
- `features/portal/` contains visitor search and account forms.
- `features/workspace/` contains property models, role filters and inventory rules.
- `features/dashboard/` contains member dashboards, room management, visitors, menus and rent records.
- `drizzle/` contains ordered Cloudflare D1 migrations.
- `public/` contains the icon and illustrative building and room photographs from Unsplash.
- `tests/` contains business-rule and data-visibility tests.

## Local development

Use Node 24 and npm. From this directory, run `npm run install:ci` and `npm run build`. For a fresh local database run `npm run db:init`, followed by `npm run db:access`. For a database from the first release run only `npm run db:access` once. Start the app with `npm run dev -- --port 5487`.

Set `OWNER_EMAIL` and `OWNER_SETUP_DIGEST` in untracked `.dev.vars` for local initial setup. Generate a private random 32-byte base64url code and store its SHA-256 hex digest in `OWNER_SETUP_DIGEST`. Open the local site with the fragment `#bootstrap=YOUR_PRIVATE_CODE&email=YOUR_ENCODED_EMAIL` to activate the first owner. The unique operator constraint makes this a one-time operation. Production uses its own secrets and D1 database. Keep setup links, recovery codes, database state and real credentials outside source control.

Run `npm run typecheck`, `npm test`, and `npm run build` to validate changes. The public Site audience permits vacancy browsing. Account and workspace APIs enforce application authentication and property permissions independently.
