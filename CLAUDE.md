Contentstack developers: follow the team's internal workflow before starting new features.

## This repo

Table: a Marketplace custom field (UI-only) built on `react-table`. It saves `{ tableState: { columns, data, ... } }` via `location.CustomField.field.setData` and reads it back with `getData`; the manifest path is `/field-extension` (json). Contentstack stores only 10 KB of JSON per custom field and this app does not check the size.

| Task             | Command (Node 24, `.nvmrc`; on Node 22 the test tools need 22.22.2 or later)                             |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| Install          | `npm ci`                                                                                                 |
| Run locally      | `npm start` (http://localhost:3000; the field only renders inside Contentstack, at `/#/field-extension`) |
| Lint / typecheck | `npm run lint` · `npm run typecheck`                                                                     |
| Unit tests       | `npm test` · `npm run test:coverage` (gate: lines 97, statements 97, functions 96, branches 92)                                                   |
| Build            | `npm run build` (output `build/`, git-ignored)                                                           |

- Routing is hybrid: `HashRouter` when the URL starts with `#/`, else `BrowserRouter` (decided once at load in `src/routes/App`); both serve `/field-extension`.
- Tests are Vitest specs next to the code (`*.spec.ts(x)`). Expected values come from the spec, not from running the code. Known bugs are `it.fails` tests with a `KNOWN BUG` or `BUG:` comment: they pass while the bug exists; turn them into `it()` when it is fixed.
- The in-repo Playwright suite (`tests/e2e/`) needs the `.env.sample` variables and a Contentstack account; it is not part of CI.
- Conventional commits (commitlint), PRs into `main`.
