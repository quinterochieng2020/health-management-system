# Deployment Guide (Vercel)

This repository is a monorepo with two deployable apps:

| App | Location | Stack | Vercel project |
| --- | --- | --- | --- |
| Frontend | repo root (`/`) | React 19, TanStack Start, Vite | `health-management-web` |
| Backend | `api/` | NestJS, Prisma 7, PostgreSQL | `health-management-api` |

Because it is a monorepo, we create **two separate Vercel projects from the same Git repository**, each with a different **Root Directory**. The database is hosted outside Vercel (Neon, Supabase, Railway, or any managed PostgreSQL).

> Deploy order: **Database → Backend → Frontend → update CORS on Backend.**
> The frontend needs the backend URL at build time, and the backend needs the frontend URL for CORS.

---

## 1. Prerequisites

- Vercel account with access to the Git repository (GitHub/GitLab/Bitbucket)
- A managed PostgreSQL database reachable from the public internet
- Node.js 22+ locally (matches the project requirement)
- Optional: Vercel CLI (`npm i -g vercel`)

---

## 2. Database Setup

1. Create a PostgreSQL database with a provider of your choice.
2. Collect **two** connection strings if your provider offers them:
   - **Pooled** connection (e.g. PgBouncer / pooler URL), used by the running API.
   - **Direct** connection, used to run migrations.
3. Make sure SSL is enabled (most providers need `?sslmode=require` on the URL).
4. Apply migrations from your local machine, pointing at the production database:

   ```sh
   cd api
   npm install
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require" npx prisma migrate deploy
   ```

> Serverless functions open many short-lived connections. Use a pooled connection string for the deployed API to avoid `too many connections` errors.

---

## 3. Backend Deployment (`api/`)

### 3.1 Create the project

1. In Vercel: **Add New → Project** and import the repository.
2. Set **Project Name**: `health-management-api`.
3. Set **Root Directory** to `api`.
4. Framework Preset: **NestJS** (Vercel detects it automatically). If it is not detected, choose **Other**.
5. Under **Settings → General → Node.js Version**, select **22.x**.

### 3.2 Build settings

| Setting | Value |
| --- | --- |
| Install Command | `npm install` |
| Build Command | `npx prisma generate && npm run build` |
| Output Directory | leave default |

`prisma generate` must run during the build so the generated Prisma client exists inside the serverless bundle.

### 3.3 Environment variables

Add these under **Settings → Environment Variables** (Production, and Preview if needed):

| Variable | Example / Notes |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL URL (`...?sslmode=require`) |
| `JWT_SECRET` | Long random string, e.g. `openssl rand -base64 48` |
| `DEMO_USER_PASSWORD` | Only if you seed demo users. Do **not** use `demo123` in production |
| `FRONTEND_URL` | The deployed frontend URL, e.g. `https://health-management-web.vercel.app` (no trailing slash) |
| `PORT` | Not required on Vercel; Vercel handles the port |

### 3.4 Serverless entry point

Vercel runs NestJS as a serverless function. Two approaches work:

**Option A: zero-config (recommended).** Vercel detects a standard Nest app whose entry file (`src/main.ts`) calls `NestFactory.create(...)` and `app.listen(...)`. No extra files are needed. Make sure CORS is enabled in `main.ts` (see 3.5).

**Option B: manual serverless handler.** If zero-config does not work for your Nest version, add an explicit handler.

Create `api/server/index.ts` (use a folder name other than `api`, to avoid clashing with Vercel's own `/api` convention):

```ts
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express from 'express';
import { AppModule } from '../src/app.module';

const server = express();
let ready: Promise<void> | null = null;

async function bootstrap() {
  const app = await NestFactory.create(AppModule, new ExpressAdapter(server));
  app.enableCors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  });
  await app.init();
}

export default async function handler(req: any, res: any) {
  ready ??= bootstrap();
  await ready;
  return server(req, res);
}
```

Then add `api/vercel.json`:

```json
{
  "version": 2,
  "builds": [{ "src": "server/index.ts", "use": "@vercel/node" }],
  "routes": [{ "src": "/(.*)", "dest": "server/index.ts" }]
}
```

> The exact file paths, such as `../src/app.module`, depend on your Nest project. Adjust them to match the repo.

### 3.5 CORS

In `api/src/main.ts`, restrict CORS to the frontend origin:

```ts
app.enableCors({
  origin: process.env.FRONTEND_URL,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});
```

### 3.6 Deploy and verify

1. Click **Deploy**.
2. Note the production URL, e.g. `https://health-management-api.vercel.app`.
3. Verify with a login request (replace credentials with a seeded user):

   ```sh
   curl -X POST https://health-management-api.vercel.app/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"user@example.com","password":"your-password"}'
   ```

   A `401` for bad credentials is still a good sign: the app is running and reaching the database. A `500` means check the logs (see Troubleshooting).

---

## 4. Frontend Deployment (repo root)

### 4.1 Create the project

1. In Vercel: **Add New → Project** and import the **same** repository again.
2. Set **Project Name**: `health-management-web`.
3. Set **Root Directory** to `./` (repo root).
4. Framework Preset: **Vite** (or **TanStack Start** if shown). 
5. Set **Node.js Version** to **22.x**.

### 4.2 TanStack Start on Vercel

TanStack Start is a full-stack (SSR) framework, so it needs a server build target Vercel understands. The standard way is the **Nitro** Vite plugin with the Vercel preset. Check the current TanStack Start hosting documentation for the exact package and syntax for your installed version. The shape is typically:

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';

export default defineConfig({
  plugins: [
    tanstackStart(),
    nitro({ preset: 'vercel' }),
    viteReact(),
  ],
});
```

> **Lovable note:** Lovable-generated projects often ship a Vite config targeting a different host (for example Cloudflare). If `vite.config.ts` is managed by a Lovable wrapper/config package, you may need to adjust or override that target for Vercel. Remember that Lovable-managed generated configuration is meant to be changed through Lovable (see the README), so confirm this with the team before editing.

### 4.3 Build settings

| Setting | Value |
| --- | --- |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | leave default (Nitro writes `.vercel/output`) |

### 4.4 Environment variables

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://health-management-api.vercel.app` (no trailing slash) |
| `VITE_USE_MOCK_DATA` | `false` |

> `VITE_*` variables are **inlined at build time**. After changing them you must **redeploy** the frontend; restarting is not enough. Never put secrets in `VITE_*` variables, as they are public in the browser bundle.

### 4.5 Deploy and verify

1. Click **Deploy**.
2. Open the production URL and log in.
3. In the browser DevTools **Network** tab, confirm requests go to the API URL (not `localhost`) and return `200`/`201`.

---

## 5. Final Wiring

1. Copy the frontend production URL.
2. In the **backend** project, set `FRONTEND_URL` to that exact URL (scheme included, no trailing slash).
3. **Redeploy** the backend so the new value takes effect.
4. If you use a custom domain, update both `FRONTEND_URL` (backend) and `VITE_API_BASE_URL` (frontend), then redeploy both.

### Preview deployments

Preview URLs change on every push. Either use a separate preview database and allow `*.vercel.app` origins carefully in CORS for Preview only, or test against Production URLs only. Never point Preview deployments at the production database.

---

## 6. Continuous Deployment & Monorepo Tips

- Each push to the production branch redeploys **both** projects by default.
- To skip unnecessary builds, set **Settings → Git → Ignored Build Step** per project:
  - Backend: `git diff --quiet HEAD^ HEAD -- ./` (runs from `api/`, so it only compares that folder)
  - Frontend: `git diff --quiet HEAD^ HEAD -- . ':!api'`
- Run database migrations as a **deliberate step** (locally or in CI) before deploying code that depends on a new migration:

  ```sh
  cd api && npx prisma migrate deploy
  ```

- Prefer not to run `migrate deploy` inside the Vercel build for production, since concurrent builds could race on migrations.

---

## 7. Troubleshooting

### Backend

| Problem | Likely cause | Fix |
| --- | --- | --- |
| `Cannot find module '.prisma/client'` or `@prisma/client did not initialize yet` | Prisma client was not generated during build | Set Build Command to `npx prisma generate && npm run build`. Add `"postinstall": "prisma generate"` to `api/package.json` as a safeguard |
| `PrismaClientInitializationError: Can't reach database server` | Wrong `DATABASE_URL`, DB not publicly accessible, or IP allow-list | Check the URL and allow all IPs (Vercel uses dynamic IPs) or use a provider designed for serverless |
| `Too many connections` / `remaining connection slots are reserved` | Serverless opens many connections | Use the pooled connection string; add `?pgbouncer=true&connection_limit=1` if the provider recommends it |
| `SSL connection is required` / `self-signed certificate` | SSL not configured | Append `?sslmode=require` to `DATABASE_URL` |
| `The table ... does not exist` | Migrations not applied to production DB | Run `npx prisma migrate deploy` against the production `DATABASE_URL` |
| Prisma 7 error about missing driver adapter or datasource URL | Prisma 7 requires a driver adapter and config-based URL | Make sure `prisma.config.ts` and the PostgreSQL adapter (e.g. `@prisma/adapter-pg`) are configured and committed, and `DATABASE_URL` is available at runtime |
| `404 NOT_FOUND` on every route | Entry point or routing not recognised | Use zero-config with a standard `src/main.ts`, or Option B with the `vercel.json` rewrite shown above. Confirm Root Directory is `api` |
| `FUNCTION_INVOCATION_FAILED` / `500` | Runtime crash (missing env var, DB error, bad import path) | Open **Deployments → (deployment) → Logs / Runtime Logs** and read the stack trace |
| `FUNCTION_INVOCATION_TIMEOUT` | Cold start plus slow DB query | Use a DB in the same region as the function; raise the function region/duration in project settings; use pooled connection |
| Login always returns 401 | Users not seeded, or password mismatch | Seed demo users or create an admin user directly; check `DEMO_USER_PASSWORD` was set when seeding |
| JWT errors after redeploy (`invalid signature`) | `JWT_SECRET` changed | Keep the secret stable; users must log in again after it changes |
| Build fails with TypeScript errors that pass locally | Different Node/TypeScript version or stale lockfile | Set Node 22.x, commit `package-lock.json`, run `npm ci && npm run build` locally to reproduce |

### Frontend

| Problem | Likely cause | Fix |
| --- | --- | --- |
| App still shows mock data | `VITE_USE_MOCK_DATA` is `true`, or `VITE_API_BASE_URL` is missing at build time | Set both variables and **redeploy** |
| Requests go to `localhost:3000` | Variable not set for the right environment (Production vs Preview) or not redeployed | Set it for all needed environments and trigger a new build |
| CORS error in the browser console (`blocked by CORS policy`) | Backend `FRONTEND_URL` doesn't match the frontend origin exactly | Update `FRONTEND_URL` (no trailing slash, `https://`), enable CORS in `main.ts`, redeploy the backend |
| Preflight (`OPTIONS`) request fails | `Authorization` header not allowed | Add `allowedHeaders: ['Content-Type', 'Authorization']` and `OPTIONS` in methods |
| `404` on page refresh or direct URL visit | App built as static output without SSR/rewrites | Use the Nitro Vercel preset (section 4.2) so the server handles routes; don't deploy as a plain static SPA unless configured with a rewrite to `index.html` |
| `Error: No Output Directory named "dist" found` | Preset/output mismatch | Ensure the Nitro Vercel preset is configured, or set the Output Directory to match your build output |
| Build uses Cloudflare/other host target and fails | Host-specific Vite plugin from the Lovable template | Swap to the Vercel/Nitro target (see Lovable note in 4.2) after confirming with the team |
| `Module not found` or dependency errors in build | Lockfile out of sync, or monorepo dependencies not installed | Run `npm install` locally, commit the updated `package-lock.json`, and ensure each project's Root Directory contains its own `package.json` |
| Blank page after deploy | Runtime error from a missing env var | Check browser console and Vercel runtime logs |
| Mixed content error | API URL uses `http://` | Use the `https://` API URL |
| Changes to env vars not showing up | Old build still deployed | Environment variable changes only apply to **new** deployments; redeploy |

### Monorepo-specific

| Problem | Likely cause | Fix |
| --- | --- | --- |
| Vercel builds the wrong app | Wrong Root Directory | Frontend: `./`, Backend: `api` |
| Frontend project picks up `api/` folder as serverless functions | Vercel treats a root-level `/api` directory as functions | Add an `.vercelignore` at the repo root containing `api/`, or move the frontend to its own directory/root setting |
| Files outside the Root Directory missing at build | Source files outside Root Directory aren't included | Enable **Settings → General → Include source files outside of the Root Directory** if sharing code |
| Every push rebuilds both apps | No ignore rule | Configure **Ignored Build Step** (section 6) |

---

## 8. Rollback

1. Open the project in Vercel → **Deployments**.
2. Find the last known good deployment → **⋯ → Promote to Production** (instant rollback).
3. If a database migration caused the issue, roll the application back **and** fix the schema with a new forward migration. `prisma migrate deploy` does not reverse migrations.

---

## 9. Pre-Launch Checklist

- [ ] Production database created and migrations applied
- [ ] Strong `JWT_SECRET` set; demo password changed or demo users removed
- [ ] Backend deployed, `/auth/login` responds
- [ ] `VITE_API_BASE_URL` set; `VITE_USE_MOCK_DATA=false`
- [ ] Frontend deployed and loads without console errors
- [ ] `FRONTEND_URL` on backend matches the frontend origin exactly
- [ ] Login, appointment creation, and visit note flows tested for each role (patient, doctor, receptionist, admin)
- [ ] Preview deployments do **not** use the production database
- [ ] Custom domains configured (if any) and env vars updated to match
