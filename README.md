# Northwind Job Broker

A responsive Vue 3 console for submitting and monitoring GPU workloads, managing compute nodes, replaying workload traces, and reviewing cost attribution.

The application communicates with a REST API at `VITE_API_URL` or falls back to `http://localhost:8000/api`. It includes authenticated Jobs and Nodes views, shared Pinia state, Axios bearer-token injection, and automatic job/queue refreshes.

## Features

### Authentication

- Register or sign in with email and password.
- Persist the access token and user profile in browser cookies and local storage.
- Attach the bearer token to protected API requests.
- Guard Jobs and Nodes routes with Vue Router.
- Return users to their originally requested route after login.
- Show the current username, email, and team in desktop and mobile headers.
- Clear the session and redirect to Login during logout.

### Job Management

- Submit jobs with team, GPU count, priority, duration estimate, and idempotency key.
- Support optional simulation fields for actual duration and outcome.
- Filter jobs by All, Scheduler Queue, Running, or History.
- Search workloads by team or job ID.
- Inspect detailed job telemetry, including wait time, execution time, GPU-hours, and attributed cost.
- Cancel queued or running jobs and delete completed jobs.
- Refresh job and queue data every 30 seconds while the page is visible.

### Cost Reports

- Generate reports from a start/end datetime range.
- View total cluster cost and total idle cost.
- Review team-level GPU-hours, direct job cost, idle allocation cost, total cost, and job outcomes.
- Compare P50, P95, and P99 wait times by team.

### Trace Replay

- Upload a CSV workload trace through a drag-and-drop or file-picker modal.
- Validate that the selected file is CSV before upload.
- Review submitted, failed, team, and unique-team replay results.
- Refresh Jobs and Scheduler Queue state after replay submission.

### Node Management

- View active, ready, launching, draining, failed, and terminated nodes.
- Launch `gpu-s`, `gpu-m`, or `gpu-l` nodes as on-demand or interruptible instances.
- Enforce the 10-active-node cluster capacity limit.
- Monitor free GPUs, GPU utilization, hourly burn, and cumulative spend.
- Inspect node details and terminate nodes.

## Tech Stack

- Vue 3 Composition API with `<script setup>`
- TypeScript
- Vite 8
- Vue Router 5
- Pinia 4
- Tailwind CSS 4
- Axios
- js-cookie
- vue-toastification

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Platform overview |
| `/login` | Public | Sign in |
| `/register` | Public | Create an account |
| `/jobs` | Authenticated | Job queue, cost reports, and trace replay |
| `/nodes` | Authenticated | Compute node management |
| `/:catchAll` | Public | 404 page |

## API Integration

Create a `.env.local` file to override the API base URL:

```dotenv
VITE_API_URL=http://localhost:8000/api
```

The Axios client reads this value and attaches `Authorization: Bearer <token>` when `accessToken` is stored locally.

| Store | Endpoint |
| --- | --- |
| Auth | `POST auth/login`, `POST auth/register`, `GET profile` |
| Jobs | `GET jobs`, `GET jobs/queue`, `GET jobs/:id`, `POST jobs`, `POST jobs/:id/cancel`, `DELETE jobs/:id` |
| Cost Report | `GET jobs/cost-report?start_time=<datetime>&end_time=<datetime>` |
| Trace Replay | `POST jobs/replay/trace` with multipart CSV form data |
| Nodes | `GET nodes`, `GET nodes/:id`, `POST nodes`, `DELETE nodes/:id` |

## Getting Started

### Requirements

- Node.js 20 or newer
- npm
- A running Job Broker API

### Install

```bash
npm install
```

### Development

```bash
npm run dev
```

Vite will print the local development URL, normally `http://localhost:5173`.

### Production Build

```bash
npm run build
```

### Preview a Production Build

```bash
npm run preview
```

## Project Structure

```text
src/
├── App.vue                 # Application shell and page transitions
├── main.ts                 # Vue, Pinia, router, and toast initialization
├── style.css               # Tailwind theme and global styles
├── components/
│   ├── Header.vue          # Desktop/mobile navigation and authentication controls
│   ├── Footer.vue
│   ├── JobModal.vue        # Job submission form
│   ├── CostReportModal.vue # Cost report date range and results
│   ├── ReplayTraceModal.vue# CSV trace upload and replay results
│   ├── NodeModal.vue       # Compute node launch form
│   └── Loader.vue          # Inline and block loading states
├── plugins/
│   └── interceptor.ts      # Axios client and bearer-token interceptor
├── routes/
│   └── index.ts            # Application routes and authentication guard
├── stores/
│   ├── auth.ts             # Authentication and session state
│   ├── jobs.ts             # Job, queue, report, and replay state
│   └── cloud.ts            # Cluster and node state
└── views/
    ├── Home.vue
    ├── Login.vue
    ├── Register.vue
    ├── Jobs.vue
    ├── Nodes.vue
    └── 404.vue
```

## State and Loading Behavior

- `authStore` owns session and user-profile state.
- `jobsStore` owns jobs, queue entries, selected job, cost reports, replay results, and errors.
- `cloudStore` owns nodes, cluster metrics, and node actions.
- Most actions expose `loading` or `actionLoading` for page, modal, and button states.
- Store actions convert Axios failures into user-facing error messages.

## Development Notes

- API access assumes `/api` is included in `VITE_API_URL` or the default base URL.
- Jobs and Nodes are protected by a route guard that checks `accessToken` in local storage.
- Route protection does not replace server-side authorization; API endpoints must still validate the bearer token.
- CSV replay must use multipart form data with the `file` field.
- Job polling is disabled for hidden browser tabs and resumes on visibility changes.

## License

No license has been specified for this repository.
