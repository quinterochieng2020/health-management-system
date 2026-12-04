# Deployment Guide (Render)

This repository is a monorepo with two deployable apps:

| App | Location | Stack | Render service |
| --- | --- | --- | --- |
| Frontend | repo root (`/`) | React 19, TanStack Start, Vite | `health-management-web` (Web Service) |
| Backend | `api/` | NestJS, Prisma 7, PostgreSQL | `health-management-api` (Web Service) |
| Database | Supabase | PostgreSQL | existing Supabase project (**stays on Supabase**, not hosted on Render) |

Because it is a monorepo, we create **two separate Render services from the same Git repository**, each with a different **Root Directory**. The PostgreSQL database already lives on **Supabase** and is **not** moved to Render; the Render services just connect to it over the network.

> Deploy order: **Database → Backend → Frontend → update CORS on Backend.**
> The frontend needs the backend URL at build time, and the backend needs the frontend URL for CORS.

---

## 1. Prerequisites

- Render account connected to the Git repository (GitHub/GitLab/Bitbucket)
- Node.js 22+ locally (matches the project requirement)
- The existing Supabase project (and access to its **Connect** page for connection strings)
- Optional: a `render.yaml` Blueprint (see section 10) to create everything in one go

### Free plan limitations to know about

- **Free web services spin down after 15 minutes without traffic.** The first request afterwards is slow (cold start). Fine for demos, not for production.
- Database limits (pausing, storage, backups) are governed by your **Supabase** plan, not Render.
- **The Pre-Deploy Command only runs on paid web services**, so on the Free plan migrations must be run manually (section 2).
- Free services have an ephemeral filesystem; never store uploads on local disk.

---

## 2. Database Setup (Supabase)

The database already exists on Supabase, so there is nothing to create on Render. What you need is the right **connection string** and to apply migrations.

1. In the Supabase dashboard, open your project and click **Connect** to see the connection strings. Supabase offers three:
   - **Direct connection** (port `5432`): best for migrations, but historically IPv6-only unless the IPv4 add-on is enabled, so it may not be reachable from some hosts.
   - **Session pooler** (port `5432` on the pooler host): works over IPv4, supports everything Prisma needs. **Recommended for the API on Render.**
   - **Transaction pooler** (port `6543`): for serverless/short-lived connections. It does not support prepared statements and breaks `prisma migrate`; avoid it for this deployment unless you know you need it.
2. Use the **Session pooler** string as `DATABASE_URL` on Render. Supabase will show the exact format with your project reference; copy it from the dashboard rather than typing it, and replace `[YOUR-PASSWORD]` with the database password.
3. Apply migrations from your local machine, pointing at the production database (Direct or Session pooler string):

   ```sh
   cd api
   npm install
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/postgres" npx prisma migrate deploy
   ```

4. If your `prisma.config.ts` reads a separate URL for migrations (for example `DIRECT_URL`), set that as well wherever migrations run.

> The API is a long-running server, so it keeps its own connection pool. Keep the pool size modest so the API plus the Supabase pooler stay under your plan's connection limits.
> Free Supabase projects can pause after a period of inactivity. If the API suddenly can't reach the database, check the project hasn't been paused.

---

## 3. Backend Deployment (`api/`)

### 3.1 Create the service

1. In Render: **New → Web Service** and select the repository.
2. Set **Name**: `health-management-api`.
3. Set **Root Directory** to `api`.
4. **Language/Runtime**: Node.
5. Pick the **Region** closest to your Supabase project's region (lower latency per query), and choose an instance type.
6. Set the Node version by adding the environment variable `NODE_VERSION=22` (or commit an `api/.node-version` file containing `22`).

### 3.2 Build settings

| Setting | Value |
| --- | --- |
| Build Command | `npm install --production=false && npx prisma generate && npm run build` |
| Start Command | `npm run start:prod`, which runs `node dist/src/main` (see the note below and section 7.1) |
| Pre-Deploy Command | `npx prisma migrate deploy` (**paid plans only**; leave empty on Free) |
| Health Check Path | `/` or a dedicated endpoint such as `/health` (optional but recommended) |

Notes:

- **Where `main.js` ends up (confirmed on this project):** the Prisma client is generated to `./generated/prisma`, outside `src/`, and imported from `src/`, so TypeScript widens its root directory and Nest emits `dist/src/main.js` plus `dist/generated/...` instead of `dist/main.js`. The `start:prod` script in `api/package.json` therefore has to be:

  ```json
  "start:prod": "node dist/src/main"
  ```

  If you ever need to re-check where the entry file lands, append `&& ls -R dist | head -30` to the Build Command temporarily.
- `--production=false` makes sure dev dependencies (the Nest CLI, TypeScript, Prisma CLI) are installed for the build, even though Render builds with `NODE_ENV=production`.
- **Prisma version:** Render does not install Prisma for you; whatever is in `api/package.json` and `package-lock.json` is what runs. Keep `prisma` and `@prisma/client` pinned to your 7.x version (see Troubleshooting), and commit the lockfile.
- `prisma generate` must run during the build so the generated Prisma client exists in the deployed bundle.
- On a paid plan, the Pre-Deploy Command runs migrations once per deploy before the new version starts, which replaces the manual step in section 2.

### 3.3 Environment variables

Add these under **Environment** on the service:

| Variable | Example / Notes |
| --- | --- |
| `NODE_VERSION` | `22` |
| `DATABASE_URL` | The Supabase **Session pooler** connection string from section 2 |
| `JWT_SECRET` | Long random string, e.g. `openssl rand -base64 48` (Render can also generate one in a Blueprint) |
| `DEMO_USER_PASSWORD` | Only if you seed demo users. Do **not** use `demo123` in production |
| `FRONTEND_URL` | The deployed frontend URL, e.g. `https://health-management-web.onrender.com` (no trailing slash) |
| `PORT` | Not required. Render sets it (default `10000`); the app must read it (see 3.4) |

### 3.4 Listen on Render's port

Unlike serverless hosting, Render runs your app as a normal long-running server. It must listen on the `PORT` Render provides, on all interfaces. In `api/src/main.ts`:

```ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: process.env.FRONTEND_URL,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
bootstrap();
```

No serverless handler, `vercel.json`, or `api/server/index.ts` is needed any more. Delete them if they exist.

### 3.5 CORS

CORS is configured in the snippet above. `FRONTEND_URL` must match the frontend origin exactly (scheme included, no trailing slash).

### 3.6 Deploy and verify

1. Click **Create Web Service**. Render builds and deploys automatically.
2. Note the service URL. Render added a random suffix to our service name, so the real URL is `https://health-management-api-iluu.onrender.com`. Always copy the exact URL from the dashboard.
3. Verify with a login request (replace credentials with a seeded user):

   ```sh
   curl -X POST https://health-management-api-iluu.onrender.com/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"user@example.com","password":"your-password"}'
   ```

   A `401` for bad credentials is still a good sign: the app is running and reaching the database. A `500` means check the logs (see Troubleshooting). On the Free plan the first request after idle may take around a minute.

---

## 4. Frontend Deployment (repo root)

### 4.1 Create the service

1. In Render: **New → Web Service** and select the **same** repository again.
2. Set **Name**: `health-management-web`.
3. Leave **Root Directory** empty (repo root).
4. **Language/Runtime**: Node, same region as the backend.
5. Add `NODE_VERSION=22`.

### 4.2 TanStack Start on Render

TanStack Start is a full-stack (SSR) framework, so it is deployed as a **Web Service** running a Node server, not as a Static Site. The server bundle is produced by the **Nitro** Vite plugin, and Nitro's **preset** decides which platform the build targets.

This project's `vite.config.ts` uses a shared Vite config wrapper (`@lovable.dev/vite-tanstack-config`). By default the wrapper builds for **Cloudflare Workers**, which cannot be started with `node`. For Render the preset must be set to `node-server`:

```ts
// vite.config.ts
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  nitro: { preset: "node-server" },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    server: { entry: "server" },
  },
});
```

Notes:

- The wrapper's `nitro` option is documented in `node_modules/@lovable.dev/vite-tanstack-config/dist/index.d.ts`. There is no `cloudflare: false` option.
- Setting `NITRO_PRESET=node-server` as an environment variable on Render also works as a backup.
- `vitest.config.ts` only affects tests and needs no change for deployment.

Verify locally before pushing:

```sh
rm -rf .output .wrangler
npm run build
node .output/server/index.mjs
```

The build log must **not** contain `Generated .output/server/wrangler.json`, and the server should keep running instead of exiting. See section 7.4 for how this was diagnosed.

> **Alternative:** if the app is configured as a pure client-side SPA (no SSR), you can deploy it as a free **Static Site** instead: Build Command `npm install && npm run build`, Publish Directory set to your build output, and a **Rewrite** rule `/*` → `/index.html` so deep links work. A Web Service has no Publish Directory field. This guide assumes SSR.

### 4.3 Build settings

| Setting | Value |
| --- | --- |
| Build Command | `npm install --production=false && npm run build` |
| Start Command | `node .output/server/index.mjs` |
| Ignored Paths (Build Filters) | `api/**` so backend-only changes don't rebuild the frontend |

### 4.4 Environment variables

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `22` |
| `NITRO_PRESET` | `node-server` (optional backup; the preset is already set in `vite.config.ts`) |
| `VITE_API_BASE_URL` | `https://health-management-api-iluu.onrender.com` (no trailing slash) |
| `VITE_USE_MOCK_DATA` | `false` |

> `VITE_*` variables are **inlined at build time**. After changing them you must **rebuild and redeploy** the frontend; restarting is not enough. Never put secrets in `VITE_*` variables, as they are public in the browser bundle.
>
> The variables can be typed in one by one or uploaded with **Add from .env** on Render. Keep the `.env` file in `.gitignore`.

### 4.5 Deploy and verify

1. Click **Create Web Service**.
2. Open the service URL and log in.
3. In the browser DevTools **Network** tab, confirm requests go to the API URL (not `localhost`) and return `200`/`201`.
4. In the Render **Logs** tab, confirm the service stays running (no `Application exited early`).

---

## 5. Final Wiring

1. Copy the frontend service URL.
2. In the **backend** service, set `FRONTEND_URL` to that exact URL (scheme included, no trailing slash).
3. Save. Render redeploys the backend so the new value takes effect.
4. If you use a custom domain (**Settings → Custom Domains**), update both `FRONTEND_URL` (backend) and `VITE_API_BASE_URL` (frontend), then redeploy both.

### Preview environments

If you enable pull request previews, their URLs differ from production. Never point previews at the production database. The simplest option is to leave previews off and test against the production URLs only, or give previews their own database and a separate `FRONTEND_URL`.

---

## 6. Continuous Deployment & Monorepo Tips

- Each push to the linked branch auto-deploys both services by default (**Settings → Build & Deploy → Auto-Deploy**).
- To skip unnecessary builds, use **Build Filters** per service:
  - Backend: Root Directory `api` already scopes the service; add Included Path `api/**`.
  - Frontend: Ignored Path `api/**`.
- Run database migrations as a **deliberate step** before deploying code that depends on a new migration:
  - Paid plans: use the Pre-Deploy Command `npx prisma migrate deploy` (it needs a connection string that supports migrations, i.e. Direct or Session pooler).
  - Free plan: run it locally against the Supabase database:

    ```sh
    cd api && DATABASE_URL="<supabase direct or session-pooler url>" npx prisma migrate deploy
    ```

- Don't run `migrate deploy` inside the Build Command, since a failed build or concurrent deploys could race on migrations.

---

## 7. Challenges Faced During Deployment

This section records the real problems hit while deploying this project to Render, how each one was diagnosed, and what fixed it.

| # | Area | Challenge | Root cause | Resolution |
| --- | --- | --- | --- | --- |
| 7.1 | Backend | Service crashed on start with `Cannot find module '.../api/dist/main'` even though the build succeeded | Prisma client is generated outside `src/`, so Nest emits `dist/src/main.js`, not `dist/main.js` | Changed `start:prod` to `node dist/src/main` |
| 7.2 | Frontend | Render asked for a **Publish Directory** | Form belonged to a Static Site; the frontend is SSR and has no static output folder | Created a **Web Service** with Build and Start commands |
| 7.3 | Frontend | Environment variables and the backend URL | `VITE_*` values are inlined at build time, and the backend URL had a random suffix | Set the variables from `.env` before building and used the exact URL from the dashboard |
| 7.4 | Frontend | `Application exited early` after a successful build | The Vite config wrapper built for **Cloudflare Workers** by default, which has no Node server to start | Set `nitro: { preset: "node-server" }` in `vite.config.ts` |

### 7.1 Backend: `Cannot find module '/opt/render/project/src/api/dist/main'`

- **Symptom:** The build log ended with `Build successful`, then the instance crashed with `MODULE_NOT_FOUND` for `dist/main` and kept restarting.
- **Diagnosis:** Because the build itself passed, the problem had to be where the compiled files were written. We temporarily added `&& ls -R dist | head -30` to the end of the Build Command. The output showed `dist/generated`, `dist/src` and `tsconfig.build.tsbuildinfo`, and no `dist/main.js`.
- **Root cause:** The Prisma 7 client is generated to `./generated/prisma`, which is outside `src/`, and `src/` imports from it. TypeScript therefore widened its root directory one level up, and Nest emitted everything under `dist/src/`.
- **Fix:** In `api/package.json`:

  ```json
  "start:prod": "node dist/src/main"
  ```

  After this the backend started and is live at `https://health-management-api-iluu.onrender.com`. (An alternative was to generate the client inside `src/generated/prisma`, but changing one script was the smaller and safer change.)
- **Lesson:** A green build does not prove the output is where the start command expects it. Print the build output in the build log when debugging.

### 7.2 Frontend: choosing the right Render service type

- **Symptom:** The Render form asked for a **Publish Directory** (for example `dist` or `build`).
- **Root cause:** That field only exists on **Static Sites**. The frontend is TanStack Start with a server entry (`server: { entry: "server" }`), so the build produces a Node server in `.output/`, not a folder of static files.
- **Fix:** Cancelled the form and created a **Web Service** instead (section 4.1), with Build Command `npm install --production=false && npm run build` and Start Command `node .output/server/index.mjs`.
- **Lesson:** Decide between Static Site and Web Service by whether the framework renders on the server, not by the framework's name.

### 7.3 Frontend: environment variables and the backend URL

- **Challenge:** The frontend reads `VITE_API_BASE_URL` and `VITE_USE_MOCK_DATA`. Vite inlines `VITE_*` variables at build time, so setting them after a build, or only restarting the service, has no effect.
- **What we did:**
  - Uploaded the frontend `.env` values into Render's Environment settings before the first build, using the exact variable names the code reads.
  - Used the real backend URL from the Render dashboard, `https://health-management-api-iluu.onrender.com`, because Render added a random suffix to the service name. It must include `https://` and have no trailing slash.
  - Kept `.env` out of Git (`.gitignore`) and put no secrets in `VITE_*` variables, since they are public in the browser bundle.
  - Planned for changes to use **Manual Deploy → Clear build cache & deploy**.
- **Lesson:** Build-time variables must exist before the build, and a rebuild is required for any change.

### 7.4 Frontend: `Application exited early` after a successful build

- **Symptom:** The build finished with `Build successful`, but the service immediately logged `Application exited early` after running `node .output/server/index.mjs`.
- **Diagnosis:** The build log contained lines that pointed at the real cause:

  ```
  [info] [nitro] Using auto generated worker name: `tanstack-start-ts`
  [info] Generated .output/server/wrangler.json
  [info] Generated .wrangler/deploy/config.json
  [success] [nitro] You can deploy this build using `npx nitro deploy --prebuilt`
  ```

  `wrangler.json` and `nitro deploy` belong to **Cloudflare Workers**. A Workers build exports a request handler and never opens a port, so `node` runs the file, finds nothing to listen on and exits.
- **First attempt (failed):** We tried `cloudflare: false` in `vite.config.ts`. TypeScript rejected it with error `2769`: `'cloudflare' does not exist in type 'LovableViteTanstackOptions'`. The option name had been a guess.
- **Finding the real option:** Instead of guessing again, we read the wrapper's type definitions in `node_modules/@lovable.dev/vite-tanstack-config/dist/index.d.ts`. They show a `nitro` option that is forwarded to Nitro and accepts a `preset`, and that the default is the Cloudflare preset when `nitro` is not set.
- **Fix:** In `vite.config.ts`:

  ```ts
  export default defineConfig({
    nitro: { preset: "node-server" },
    tanstackStart: {
      server: { entry: "server" },
    },
  });
  ```

  Then committed, pushed, and redeployed with **Clear build cache & deploy**. The `wrangler.json` lines no longer appear in the build log and the Node server stays running. (`NITRO_PRESET=node-server` can also be set on Render as a backup.)
- **Lesson:** Read the build log for the target platform, check the library's type definitions instead of guessing option names, and test the production start locally (`node .output/server/index.mjs`) before pushing.

### Key lessons

1. A successful build is not a successful deploy: always check where the output is and what the start command runs.
2. Match the Render service type (Web Service vs Static Site) to how the app renders.
3. `VITE_*` variables are build-time values; set them before building and rebuild after changes.
4. Check what deployment target a framework or wrapper defaults to (here, Cloudflare Workers) before deploying elsewhere.
5. Reproduce production commands locally (`npm run build` then the start command) to catch problems before pushing.

---

## 8. Troubleshooting

### Backend

| Problem | Likely cause | Fix |
| --- | --- | --- |
| `Cannot find module '.prisma/client'` or `@prisma/client did not initialize yet` | Prisma client was not generated during build | Use Build Command `npm install --production=false && npx prisma generate && npm run build`. Add `"postinstall": "prisma generate"` to `api/package.json` as a safeguard |
| Build fails with `nest: not found` or missing types | Dev dependencies skipped because `NODE_ENV=production` | Use `npm install --production=false` in the Build Command |
| `Cannot find module '/opt/render/project/src/api/dist/main'` (build succeeded) | Build output is at a different path (`dist/src/main.js`), or a stale `tsconfig.build.tsbuildinfo` made `nest build` skip emitting | Check `ls dist`; set Start Command to `node dist/src/main`. If `dist` is empty, delete the committed `*.tsbuildinfo` file (and gitignore it) or prefix the build with `rm -rf dist *.tsbuildinfo &&` |
| `Port scan timeout` / `No open ports detected` | App listens on a hard-coded port or on `localhost` | Use `app.listen(process.env.PORT ?? 3000, '0.0.0.0')` |
| `PrismaClientInitializationError: Can't reach database server` | Wrong `DATABASE_URL`, Direct (IPv6) connection from a host without IPv6, or Supabase project paused | Use the Session pooler string, check the password, and confirm the Supabase project is active |
| `SSL connection is required` / `self-signed certificate` | SSL settings not matching Supabase | Append `?sslmode=require` if needed and check the `pg` adapter's `ssl` option in your Prisma setup |
| `Too many connections` / `remaining connection slots are reserved` | Pool too large, or several instances | Lower the pool size, use the Session pooler, or upgrade the Supabase plan |
| `prepared statement ... already exists` / `migrate` hangs | Using the Transaction pooler (port `6543`) | Use the Session pooler or Direct connection instead |
| Render build installs a different Prisma major (e.g. 8) than your code expects | `prisma` missing from `package.json`/lockfile, so `npx prisma` downloads the latest | Add `prisma` and `@prisma/client` at the same 7.x version to `api/package.json` (exact version, no `^` if you want a hard pin), commit `package-lock.json`, and use `npm install --production=false` so the local CLI is used |
| `The table ... does not exist` | Migrations not applied to the production DB | Run `npx prisma migrate deploy` against the production database |
| Prisma 7 error about missing driver adapter or datasource URL | Prisma 7 requires a driver adapter and config-based URL | Make sure `prisma.config.ts` and the PostgreSQL adapter (e.g. `@prisma/adapter-pg`) are configured and committed, and `DATABASE_URL` is available at runtime |
| `404` on every route | Wrong Root Directory or wrong Start Command | Confirm Root Directory is `api` and the Start Command runs `dist/src/main` |
| `500` / service keeps restarting | Runtime crash (missing env var, DB error, bad import path) | Open the service's **Logs** tab and read the stack trace |
| First request very slow or times out | Free web service was spun down | Expected on Free; upgrade to a paid instance, or add an external uptime ping if you accept the trade-off |
| Login always returns 401 | Users not seeded, or password mismatch | Seed demo users or create an admin user directly; check `DEMO_USER_PASSWORD` was set when seeding |
| JWT errors after redeploy (`invalid signature`) | `JWT_SECRET` changed | Keep the secret stable; users must log in again after it changes |
| Build fails with TypeScript errors that pass locally | Different Node/TypeScript version or stale lockfile | Set `NODE_VERSION=22`, commit `package-lock.json`, run `npm ci && npm run build` locally to reproduce |

### Frontend

| Problem | Likely cause | Fix |
| --- | --- | --- |
| App still shows mock data | `VITE_USE_MOCK_DATA` is `true`, or `VITE_API_BASE_URL` is missing at build time | Set both variables and **redeploy** (rebuild) |
| Requests go to `localhost:3000` | Variable not set before the build, or not rebuilt | Set it and trigger a new deploy |
| CORS error in the browser console (`blocked by CORS policy`) | Backend `FRONTEND_URL` doesn't match the frontend origin exactly | Update `FRONTEND_URL` (no trailing slash, `https://`), enable CORS in `main.ts`, redeploy the backend |
| Preflight (`OPTIONS`) request fails | `Authorization` header not allowed | Add `allowedHeaders: ['Content-Type', 'Authorization']` and `OPTIONS` in methods |
| `Cannot find module .output/server/index.mjs` | Nitro preset not configured, or different output path | Run `npm run build` locally and check where the server entry is written; update the Start Command |
| `404` on page refresh or direct URL (Static Site) | No SPA rewrite | Add a Rewrite rule `/*` → `/index.html`, or deploy as a Web Service with SSR |
| `Application exited early` right after a successful build; build log shows `Generated .output/server/wrangler.json` | The Vite config wrapper defaulted to the Cloudflare Workers preset, so there is no Node server to start | Set `nitro: { preset: "node-server" }` in `vite.config.ts` (section 4.2), then clear the build cache and redeploy |
| TypeScript error `'cloudflare' does not exist in type 'LovableViteTanstackOptions'` | The wrapper has no `cloudflare` option | Use the `nitro` option instead; check the wrapper's `dist/index.d.ts` for supported options |
| Render form asks for a **Publish Directory** | Service was created as a Static Site | Create a **Web Service** instead (section 4.1) |
| `Module not found` or dependency errors in build | Lockfile out of sync | Run `npm install` locally and commit the updated `package-lock.json` |
| Blank page after deploy | Runtime error from a missing env var | Check browser console and the Render **Logs** tab |
| Mixed content error | API URL uses `http://` | Use the `https://` API URL |
| Changes to env vars not showing up | Old build still deployed | `VITE_*` changes only apply after a **new build**; trigger a deploy |

### Monorepo-specific

| Problem | Likely cause | Fix |
| --- | --- | --- |
| Render builds the wrong app | Wrong Root Directory | Frontend: empty (repo root), Backend: `api` |
| Every push rebuilds both apps | No build filters | Configure Included/Ignored Paths (section 6) |
| Files outside the Root Directory missing at build | Backend can only see files inside `api/` | Keep shared code inside `api/`, or don't set a Root Directory and use `cd api &&` in the commands |

---

## 9. Rollback

1. Open the service in Render → **Events** (or **Deploys**).
2. Find the last known good deploy and choose **Rollback**. (On the Free plan, rollback is only available to the two most recent previous deploys.)
3. If a database migration caused the issue, roll the application back **and** fix the schema with a new forward migration. `prisma migrate deploy` does not reverse migrations.
4. Rolling back a frontend service does not undo changes to `VITE_*` variables: those are baked into the build you roll back to.

---

## 10. Optional: Blueprint (`render.yaml`)

A Blueprint lets you create both services in one step (**New → Blueprint**). Adjust the region, plan, and the Prisma-related commands to match the repo:

```yaml
services:
  - type: web
    name: health-management-api
    runtime: node
    region: oregon      # pick the region closest to your Supabase project
    plan: free
    rootDir: api
    buildCommand: npm install --production=false && npx prisma generate && npm run build
    startCommand: npm run start:prod
    healthCheckPath: /
    envVars:
      - key: NODE_VERSION
        value: "22"
      - key: DATABASE_URL
        sync: false     # paste the Supabase Session pooler string
      - key: JWT_SECRET
        generateValue: true
      - key: FRONTEND_URL
        sync: false     # set manually after the frontend URL is known

  - type: web
    name: health-management-web
    runtime: node
    region: oregon
    plan: free
    buildCommand: npm install --production=false && npm run build
    startCommand: node .output/server/index.mjs
    buildFilter:
      ignoredPaths:
        - api/**
    envVars:
      - key: NODE_VERSION
        value: "22"
      - key: VITE_API_BASE_URL
        sync: false     # set manually to the backend URL
      - key: VITE_USE_MOCK_DATA
        value: "false"
```

On a paid plan, add `preDeployCommand: npx prisma migrate deploy` to the backend service.

---

## 11. Pre-Launch Checklist

- [ ] Supabase database has all migrations applied (`prisma migrate deploy`)
- [ ] API uses the Supabase Session pooler string; Supabase project is active (not paused)
- [ ] `prisma` and `@prisma/client` pinned to 7.x and `package-lock.json` committed
- [ ] `api/package.json` has `"start:prod": "node dist/src/main"`
- [ ] Strong `JWT_SECRET` set; demo password changed or demo users removed
- [ ] Backend deployed, listens on `PORT`, and `/auth/login` responds
- [ ] `VITE_API_BASE_URL` set; `VITE_USE_MOCK_DATA=false`
- [ ] `vite.config.ts` sets `nitro: { preset: "node-server" }` and the frontend build log has no `wrangler.json` lines
- [ ] Frontend deployed and loads without console errors
- [ ] `FRONTEND_URL` on backend matches the frontend origin exactly
- [ ] Login, appointment creation, and visit note flows tested for each role (patient, doctor, receptionist, admin)
- [ ] Previews (if enabled) do **not** use the production database
- [ ] Custom domains configured (if any) and env vars updated to match
- [ ] Free-plan trade-offs accepted (cold starts) or paid Render plans selected
