# ssvdp-rogers-api

Shared backend API for the Society of Saint Vincent de Paul — Mother Theresa Conference (Rogers) web platform, built on Cloudflare Workers with Hono, Drizzle ORM, Cloudflare D1 (SQLite), and Better Auth. It provides invite-only conference authentication via Google OAuth and Email OTP backed by a `members` allowlist with role-based access control, 7-day rolling sessions, and a Resend email helper.

## Install Dependencies

```bash
npm install
```

## Local Setup

1. **Create `.dev.vars` from the example template** and fill in your local values (`BETTER_AUTH_SECRET` from `openssl rand -base64 32`, Google OAuth credentials; keep `LOCAL_TEST=true` locally so emails log to the terminal instead of calling Resend):

```bash
cp .dev.vars.example .dev.vars
```

2. **Initialize the local D1 tables** (always pass `--local` so commands only touch `.cloudflare/state/`):

```bash
cf d1 raw 9e59cb0d-900c-4cc6-b56c-af79a013b2d6 --local --sql "$(cat <<'EOF'
CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at INTEGER,
  refresh_token_expires_at INTEGER,
  scope TEXT,
  password TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY DEFAULT ('mem_' || lower(hex(randomblob(6)))),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  phone TEXT,
  roles TEXT NOT NULL DEFAULT '["member"]' CHECK (json_valid(roles) AND json_type(roles) = 'array'),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS quick_links (
  id TEXT PRIMARY KEY DEFAULT ('ql_' || lower(hex(randomblob(6)))),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  title_es TEXT CHECK (title_es IS NULL OR length(trim(title_es)) > 0),
  url TEXT NOT NULL CHECK (length(trim(url)) > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
EOF
)"
```

3. **Seed a local test member** (using a heredoc avoids bash escaping quotes in `roles`):

```bash
cf d1 raw 9e59cb0d-900c-4cc6-b56c-af79a013b2d6 --local --sql "$(cat <<'EOF'
INSERT INTO members (email, display_name, phone, roles, active)
VALUES ('your-email@gmail.com', 'Your Name', NULL, '["member","portal-admin"]', 1);
EOF
)"
```

4. *(Optional)* **Seed starter Home quick links**:

```bash
cf d1 raw 9e59cb0d-900c-4cc6-b56c-af79a013b2d6 --local --sql "$(cat <<'EOF'
INSERT INTO quick_links (title, title_es, url, sort_order) VALUES
  ('ServWare Case Management', 'ServWare Gestión de Casos', 'https://servware.org', 1),
  ('SVdP Rogers Public Website', 'Sitio Web Público SVdP Rogers', 'https://society-svdp-rogers.org', 2),
  ('Rogers Community Resource Directory', 'Directorio de Recursos Comunitarios de Rogers', 'https://resources.society-svdp-rogers.org', 3),
  ('National SVdP USA', 'SVdP Nacional USA', 'https://ssvpusa.org', 4),
  ('Schedule & Shift Signups', 'Horarios e Inscripciones de Turnos', '/schedule', 5);
EOF
)"
```

## Run Locally

```bash
npm run dev
```

- API runs at `http://localhost:8787` (configured in `vite.config.ts`).
- Local D1 & trace explorer: `http://localhost:8787/cdn-cgi/local/explorer`.
- Quality checks & tests: `npm run check` and `npm test`.

## Endpoints

|Method|Path|Description|
|---|---|---|
|`GET`|`/`|Returns a generic JSON service descriptor.|
|`GET`|`/api/health`|Health check returning `{ "status": "ok" }`.|
|`GET`|`/api/me`|Returns the authenticated member's profile and conference roles (`401` if unauthenticated or inactive).|
|`GET`|`/api/quicklinks`|Lists Home quick links ordered by `sortOrder` (authenticated active members; `401` otherwise).|
|`POST`|`/api/quicklinks`|Creates a quick link (`portal-admin` only; `401`/`403` otherwise).|
|`PUT`|`/api/quicklinks/:id`|Updates a quick link's title, URL, and optional `sortOrder` (`portal-admin` only; `404` if missing).|
|`DELETE`|`/api/quicklinks/:id`|Deletes a quick link (`portal-admin` only; `404` if missing).|
|`ALL`|`/api/auth/*`|Handled by Better Auth (Google OAuth sign-in/callback, Email OTP send/sign-in, session, and sign-out).|
