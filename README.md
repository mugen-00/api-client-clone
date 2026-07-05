# Dispatch — API client

A single-page API client (Postman-style): build a request with method, URL,
headers, and body; send it server-side (no CORS pain); inspect the response
with a status badge, timing, size, headers, and syntax-colored JSON. Every
request lands in a history sidebar that persists across reloads (local JSON
file) and restores into the builder on click.

Ships with a built-in mock API so the demo needs no internet:

| Endpoint | Behavior |
|---|---|
| `GET /mock/users` | list of users |
| `GET /mock/users/:id` | one user (404 if unknown) |
| `POST /mock/echo` | echoes the request body |
| `GET /mock/slow` | responds after ~800 ms |
| `GET /mock/missing` | always 404 |

## Run

```bash
npm start
```

Then open http://localhost:3000

## Test

```bash
npm install        # first time only (Playwright)
npx playwright test
```

`tests/smoke.spec.js` clicks through the core flow; `tests/demo.spec.js` is a
paced showcase run for video recording.
