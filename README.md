# Health Management System

A role-based clinic management application for patients, doctors, receptionists, and administrators. The frontend provides the clinic workspace, while the NestJS API provides authentication and persistent CRUD operations through Prisma and PostgreSQL.

## Links

| Resource | Link |
| --- | --- |
| Frontend (live app) | https://health-management-system-3l1w.onrender.com |
| Backend (REST API) | https://health-management-api-iluu.onrender.com |
| Presentation | https://drive.google.com/file/d/1bSqy9M6WrsT9zQhS7XHJLLdC94qPQEk1/view?usp=sharing |

> The backend is an API only, so opening its URL in a browser does not show a page. See [API Overview](#api-overview) for the routes.
>
> Both services run on Render's free plan and spin down after 15 minutes without traffic. **The first request can take up to a minute**, so please wait for the login page and the first login to respond.

## Demo Accounts

Use these accounts to sign in at the frontend link above and test each role.

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Patient | Hannah Clarke | `hannah@example.com` | `demo123` |
| Doctor | Dr. Elena Hart | `elena@example.com` | `demo123` |
| Receptionist | Maya Bennett | `maya@example.com` | `demo123` |
| Administrator | Jordan Ellis | `jordan@example.com` | `demo123` |

Suggested checks per role:

- **Patient:** view your own appointments and visit notes.
- **Doctor:** view assigned appointments and create or update visit notes.
- **Receptionist:** schedule, update and cancel appointments.
- **Administrator:** manage users and view audit logs.

## Features

- Secure login and JWT bearer authentication
- Role-based access for patients, doctors, receptionists, and administrators
- User and account management
- Appointment scheduling, updating, status changes, and cancellation
- Separate patient and doctor appointment views
- Visit note creation, updating, and patient history access
- Audit logging for important clinic activity
- Mock data mode for frontend development without a running API
- Responsive UI built with reusable components

## Tech Stack

### Frontend

- React 19
- TanStack Start and Router
- Vite
- TypeScript
- Tailwind CSS
- Radix UI and Lucide icons
- Vitest

### Backend

- NestJS 12
- TypeScript
- Prisma ORM 7
- PostgreSQL
- JSON Web Tokens
- bcrypt-compatible password tooling
- Vitest

## Project Structure

```text
src/     Frontend application, services, routes, components, and domain types
api/     NestJS API, Prisma schema, migrations, and generated Prisma client
public/  Static public assets
```

## Prerequisites

Install the following:

- Node.js 22 or newer
- npm
- A PostgreSQL database

## Frontend Setup

1. Clone the repository and open the root folder.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Create a local environment file:

   ```sh
   cp env.example .env
   ```

4. Start the frontend:

   ```sh
   npm run dev
   ```

The application uses mock data when `VITE_USE_MOCK_DATA=true` or when `VITE_API_BASE_URL` is not configured.

To connect the frontend to the API, set:

```dotenv
VITE_API_BASE_URL=http://localhost:3000
VITE_USE_MOCK_DATA=false
```

## Backend Setup

1. Change to the API directory:

   ```sh
   cd api
   ```

2. Install dependencies:

   ```sh
   npm install
   ```

3. Create `api/.env` and configure it:

   ```dotenv
   DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
   JWT_SECRET=replace-with-a-long-random-secret
   DEMO_USER_PASSWORD=demo123
   FRONTEND_URL=http://localhost:5173
   PORT=3000
   ```

4. Generate the Prisma client:

   ```sh
   npx prisma generate
   ```

5. Apply the migrations:

   ```sh
   npx prisma migrate deploy
   ```

6. Start the API in development mode:

   ```sh
   npm run start:dev
   ```

The API will be available at `http://localhost:3000` by default.

## Available Scripts

### Frontend

| Command | Description |
| --- | --- |
| `npm run dev` | Start the frontend development server |
| `npm run build` | Create a production frontend build |
| `npm run lint` | Run ESLint |
| `npm test` | Run frontend tests |

### Backend

| Command | Description |
| --- | --- |
| `npm run start:dev` | Start the NestJS API in watch mode |
| `npm run build` | Compile the API |
| `npm test` | Run API unit tests |
| `npm run test:e2e` | Run API end-to-end tests |

## API Overview

| Resource | Main routes |
| --- | --- |
| Authentication | `POST /auth/login` |
| Users | `GET /users`, `POST /users`, `PATCH /users/:id`, `DELETE /users/:id` |
| Appointments | `GET /appointments`, `GET /appointments/me`, `GET /appointments/assigned`, `POST /appointments`, `PATCH /appointments/:id`, `PATCH /appointments/:id/cancel` |
| Visit notes | `GET /visit-notes/me`, `GET /visit-notes/patient/:patientId`, `POST /visit-notes`, `PATCH /visit-notes/:id` |
| Audit logs | `GET /audit-logs` |

All routes except `POST /auth/login` require a JWT bearer token.

## Screenshots

### Dashboard

![Application dashboard](./docs/screenshots/dashboard.png)

### Appointment Management

![Appointment management](./docs/screenshots/appointments.png)

### Patient Records

![Patient records](./docs/screenshots/patient-records.png)

## Lovable

This project is connected to Lovable. Continue development in the [Lovable project](https://lovable.dev/projects/c0bdc3d2-4c21-41de-9a31-d6e4c920e3c7).

Lovable-managed database schemas and generated configuration must be changed through Lovable rather than edited directly in this repository.