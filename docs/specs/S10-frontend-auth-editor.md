# S10: Frontend: login and editor form

**Lane:** Frontend · **Wave:** 2 · **Depends on:** S06, S08, S09 · **Requirements:** R-FE-09..14, R-FE-16, R-AUTH-03

## Goal
Readers and editors sign in. Editors create and edit content through an accessible form. The UI only reflects permissions; every rule is enforced again by the server.

## Owns
`frontend/app/login/`, `frontend/app/editor/`, `frontend/components/forms/`, the header user menu component

## Pages

| Route | Who | Content |
|---|---|---|
| `/login` | anyone | Username and password form, `?next=` redirect after login |
| `/editor` (S) | editor | Table of all items, including drafts, with status and access badges and edit links |
| `/editor/new` | editor | Create form |
| `/editor/[id]/edit` | editor | Edit form, prefilled |
| any `/editor/*` | anonymous | Redirect to `/login?next=…` |
| any `/editor/*` | reader | VF-styled 403 page, HTTP 403 |

The header shows "Sign in", or the user's name with "Sign out" and (for editors) "New content".

## Form
Fields follow KnowledgeInput (S08):
- **Body:** a plain `<textarea>` with basic HTML or Markdown help. A rich text editor is a stretch goal, because it is hard to make accessible quickly.
- **Category:** `<select>`.
- **Tags:** a comma-separated input.
- **Access level:** radio buttons.
- **Status:** radio buttons.
- **Published date:** `<input type="date">`.
- **Image:** file input with a preview and an alt text field, which is required once an image is chosen.
- **PDF:** optional file input.

Validation:
- **Client:** the same zod schema as S08. Errors show on blur and on submit. On submit, an error summary at the top receives focus and links to each invalid field. Each field has `aria-invalid` and `aria-describedby` pointing at its error.
- **Server:** 422 `details` are mapped back onto the same field errors. Other errors (401, 403, 413, 415, 503) show as a VF alert in a live region.
- **Success:** redirect to the item's detail page with a "Saved" notice announced through `role="status"`.
- Double submits are prevented: the button is disabled while saving and shows a busy state.

## Acceptance criteria
- **AC-S10-01** A valid login redirects to `next`, or to `/`, and the header shows the user's name. An invalid login shows an error announced to screen readers, and keeps the username.
- **AC-S10-02** Anonymous users on `/editor/new` are redirected to login. Readers get the 403 page with status 403.
- **AC-S10-03** Submitting an empty form shows the error summary, moves focus to it, and makes no network request.
- **AC-S10-04** A server-side 422 (for example, a category deleted meanwhile, simulated with a stale id) shows on the matching field.
- **AC-S10-05** A valid create with an image redirects to the new detail page, which shows the image and its alt text.
- **AC-S10-06** Edit is prefilled. Changing the status to Draft and saving hides the item from anonymous users (E2E-05).
- **AC-S10-07** Choosing an image without alt text blocks submission with an inline error.
- **AC-S10-08** The whole flow is keyboard-operable with visible focus (E2E-07).
- **AC-S10-09** axe reports no serious or critical violations on `/login`, `/editor/new` (empty and with errors) and the 403 page.
- **AC-S10-10** Hiding the editor UI is not what protects writes: a reader sending a direct `fetch` POST from the browser console gets 403 (covered by AC-S08-02, linked here for traceability).

## Tasks
- [x] Login page and header user menu.
- [x] Route protection: middleware redirects anonymous users, and the server components check the role (403 for readers).
- [x] Form components: field, error summary, file input with preview.
- [x] Create and edit pages using the S08 endpoints.
- [x] Editor dashboard (S).
- [x] Tests: component tests for the error summary and the field. E2E-03, 04, 05, 06 and 07. axe checks.
