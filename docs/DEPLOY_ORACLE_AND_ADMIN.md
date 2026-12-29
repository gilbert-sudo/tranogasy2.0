# TranoGasy 2.0 — Live Production Deployment & Operations Guide ($0/mo)

> **Status:** Live in Production (migrated Consumer Web App from Vercel to Oracle Cloud on 2026-12-29)

## Live Production Architecture

| Component | Live URL | Host | Protection / Routing |
| :--- | :--- | :--- | :--- |
| **Root Domain** | `https://tranogasy.mg` | Oracle Cloud Always Free ARM VM (`129.151.246.75`) | Caddy `301 Permanent Redirect` → `https://www.tranogasy.mg/` (Let's Encrypt HTTPS) |
| **Consumer Web App** (`frontend/`) | `https://www.tranogasy.mg` | Oracle Cloud Always Free ARM VM (`129.151.246.75`) | Docker Compose (`tranogasy-frontend`, Next.js `standalone`) + Caddy (gzip/zstd + Let's Encrypt HTTPS) + internal SSR (`http://backend:3001/api`) |
| **Backend API + 24/7 Scraper** (`backend/`) | `https://api.tranogasy.mg` | Oracle Cloud Always Free ARM VM (`129.151.246.75`) | Docker Compose (`tranogasy-backend`) + Caddy (Let's Encrypt HTTPS) + CORS + `AUTH_TOKEN_SECRET` + `ADMIN_ACCESS_SECRET` |
| **Private Admin PWA** (`admin/`) | `https://admin.tranogasy.mg` | Cloudflare Workers with Static Assets (`tranogasy-admin`) | **Cloudflare Zero Trust Access** (`All traffic`, Cloudflare account members only) + `VITE_ADMIN_ACCESS_SECRET` + Admin Login (`workers.dev` disabled) |
| **iOS Mobile App** (`frontend/` + Capacitor) | App Store Connect / TestFlight | GitHub Actions (`.github/workflows/ios-testflight.yml`) | Bundled offline-first Next.js export calling `https://api.tranogasy.mg/api` & `https://www.tranogasy.mg/api/images/upload` |

**Retired legacy endpoints:**
- `tranogasy-api.duckdns.org` — removed from Caddy, codebase, and DuckDNS.
- `tranogasy-ios.vercel.app` — deleted from Vercel.
- `tranogasy2.vercel.app` — retired (Consumer Web App migrated off Vercel to Oracle Cloud).

---

## 1. Domain & DNS (Tranokala + Cloudflare Free DNS)

- **Registrar:** Tranokala (`3AS Company SARL`, `client.tranokala.pro`) — domain `tranogasy.mg` locked (`clientTransferProhibited`, `clientDeleteProhibited`).
- **Authoritative Nameservers (Cloudflare Free Plan):**
  - `annalise.ns.cloudflare.com`
  - `james.ns.cloudflare.com`
- **Cloudflare DNS Records:**
  - `A` `@` → `129.151.246.75` — **DNS only (Grey Cloud)** *(required for Caddy Let's Encrypt HTTP-01 renewal)*
  - `CNAME` `www` → `tranogasy.mg` — **DNS only (Grey Cloud)**
  - `A` `api` → `129.151.246.75` — **DNS only (Grey Cloud)** *(required for Caddy Let's Encrypt HTTP-01 renewal)*
  - `img.tranogasy.mg` — Cloudflare R2 custom domain (`tranogasy-images`, Proxied).
  - `admin.tranogasy.mg` — managed automatically by Cloudflare Workers Custom Domain binding on `tranogasy-admin`.

---

## 2. Backend + 24/7 Scraper on Oracle Cloud Always Free VM ($0/mo)

- **Instance:** Ubuntu 24.04 Minimal (`aarch64`, `VM.Standard.A1.Flex`), Public IP `129.151.246.75`, VCN ingress + `iptables` open on TCP `80, 443`.
- **Repo location on VM:** `/home/ubuntu/tranogasy` (branch `dev`, backend compose in `/home/ubuntu/tranogasy/backend`).

Required production variables in `/home/ubuntu/tranogasy/backend/.env` *(never commit actual secrets)*:
```env
AUTH_TOKEN_SECRET=<64-char-random-hex>
ADMIN_ACCESS_SECRET=<64-char-random-hex>
API_DOMAIN=api.tranogasy.mg
API_PUBLIC_URL=https://api.tranogasy.mg
FRONTEND_URL=https://tranogasy.mg
CORS_ORIGINS=https://tranogasy.mg,https://www.tranogasy.mg,https://admin.tranogasy.mg,https://localhost,capacitor://localhost,http://localhost,http://localhost:3000,http://localhost:5173
```
*(Generate secrets locally with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)*

### Routine Backend + Frontend Redeploy
```bash
ssh -i "D:\tranogasy-Ofisialy\oracle\ssh-key-2026-11-23.key" ubuntu@129.151.246.75
cd /home/ubuntu/tranogasy
git pull --ff-only origin dev
cd backend
docker compose up -d --build
curl -fsS https://api.tranogasy.mg/api/health
curl -fsSI https://www.tranogasy.mg/
```

---

## 3. Consumer Web App on Oracle Cloud (`tranogasy-frontend`)

- **Container:** `tranogasy-frontend` (Next.js `output: 'standalone'` via `frontend/Dockerfile`), orchestrated alongside `backend` and `caddy` in `backend/docker-compose.yml`.
- **Domains:**
  - `www.tranogasy.mg` → `frontend:3000` (gzip/zstd, 25 MB upload limit for `/api/images/upload`)
  - `tranogasy.mg` → permanent redirect → `https://www.tranogasy.mg`
- **Production Environment Files on VM (gitignored):**
  - `/home/ubuntu/tranogasy/frontend/.env.production` — public build-time `NEXT_PUBLIC_*` vars (`NEXT_PUBLIC_API_URL=https://api.tranogasy.mg/api`, Firebase public config, Befiana key; **no server secrets**).
  - `/home/ubuntu/tranogasy/frontend/.env.server` (`chmod 600`) — runtime-only server secrets (`R2_*`, `GCS_*`), excluded from Docker build context via `frontend/.dockerignore` and loaded only at container runtime.
  - Runtime container also sets `INTERNAL_API_URL=http://backend:3001/api` for `<1ms` Docker-internal SSR calls.

---

## 4. Private Admin PWA on Cloudflare Workers Static Assets + Zero Trust ($0/mo)

Deployed via **Cloudflare Workers & Pages → `tranogasy-admin`** connected to `gilbert-sudo/tranogasy2.0` (`main`):

- **Build configuration:**
  - **Root directory:** `admin` *(not `tranogasy 2.0/admin`)*
  - **Production branch:** `main`
  - **Build command:** `npm run build`
  - **Deploy command:** `npx wrangler deploy`
  - **SPA routing:** configured in `admin/wrangler.jsonc` (`"directory": "./dist"`, `"not_found_handling": "single-page-application"`). Do **not** add a `public/_redirects` wildcard file (conflicts with Workers static asset routing).
  - **Preview builds:** Disabled.
  - **`workers.dev` routes:** Disabled (Production & Preview both OFF).
- **Build Environment Variables:**
  - `NODE_VERSION` = `20`
  - `VITE_API_URL` = `https://api.tranogasy.mg/api`
  - `VITE_PUBLIC_SITE_URL` = `https://tranogasy.mg`
  - `VITE_ADMIN_ACCESS_SECRET` = *(must match `ADMIN_ACCESS_SECRET` in Oracle VM `backend/.env`)*
- **Custom Domain:** `admin.tranogasy.mg` (attached under `tranogasy-admin → Domains`).
- **Cloudflare Zero Trust Access (`tranogasy-admin → Access`):**
  - **Scope:** `All traffic` (protects production and any preview URLs)
  - **Policy:** `Cloudflare account members` → **Allow**
  - Result: Unauthenticated requests to `https://admin.tranogasy.mg` receive `302 Found` to Cloudflare Access login and never download the Admin app assets.

---

## 5. iOS TestFlight CI/CD (GitHub Actions)

- Pushing frontend changes to `main` automatically triggers `.github/workflows/ios-testflight.yml` (`macos-26`).
- Workflow builds the bundled Capacitor static export (`npm run build:mobile:ios` + `npm run cap:sync:ios`) with:
  - `NEXT_PUBLIC_API_URL: https://api.tranogasy.mg/api`
  - `NEXT_PUBLIC_IMAGE_API_ORIGIN: https://www.tranogasy.mg`
- Archives, signs, uploads the IPA artifact, and submits directly to App Store Connect (TestFlight).
