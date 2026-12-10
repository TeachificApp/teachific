# Leaving Manus: one-time cutover

After this change the app has no runtime dependency on Manus. Each Manus service was replaced like this:

| Was (Manus) | Now |
|---|---|
| Forge LLM (Gemini) | OpenAI chat completions (`OPENAI_API_KEY`, `OPENAI_MODEL`) |
| Forge image service | OpenAI Images API (`OPENAI_IMAGE_MODEL`) |
| Forge speech-to-text | OpenAI audio transcriptions (`OPENAI_TRANSCRIBE_MODEL`, default `whisper-1`) |
| Forge storage + `/manus-storage/*` proxy | Your S3-compatible bucket (R2 or S3). `/storage/*` and the old `/manus-storage/*` links are both served from it. |
| Manus CDN (`d2xsxph8kpxj0f.cloudfront.net`) | Copied into the bucket under `legacy-cdn/…` |
| Heartbeat cron service | In-app scheduler (every minute) for scheduled campaigns and workflow emails |
| Owner notification service | Email via SendGrid to `OWNER_NOTIFICATION_EMAIL` |
| Forge Google Maps proxy | Google Maps JavaScript API (`VITE_GOOGLE_MAPS_API_KEY`) |
| Manus OAuth owner callback | Removed. Everyone, including the owner, signs in with Course360 email/password. |
| Forge data API | Removed (unused) |
| `vite-plugin-manus-runtime`, debug collector | Removed (dev tooling only) |

## Steps, in order

1. **Check the owner can sign in with email/password** at `/login` (use "forgot password" if the owner account was only ever used through Manus login).
2. **Stop Manus writing to this repo and the database.** Turn off Manus's GitHub sync for this project, and make sure no old sync job (the removed `teachific-sync.service`, or a cron running `scripts/migrate-to-railway.mjs`) is still copying the Manus database into Railway. That script drops and recreates tables.
3. **Create the bucket** (Cloudflare R2 recommended, since the SCORM files already live there). Add a CORS rule allowing `GET` and `PUT` from your app domains.
4. **Set Railway variables** (see DEPLOYMENT.md, Step 4): `OPENAI_API_KEY`, the storage variables, `OWNER_NOTIFICATION_EMAIL`, and optionally `VITE_GOOGLE_MAPS_API_KEY`. Keep `VITE_APP_ID` and `JWT_SECRET` exactly as they are, or everyone is signed out.
5. **Copy the files out of Manus** while you still have the Manus storage key (`BUILT_IN_FORGE_API_URL` / `BUILT_IN_FORGE_API_KEY` stay in Railway until this is done).
   - **No terminal:** after this PR is deployed, add the Railway variable `MANUS_STORAGE_MIGRATION=dry-run` and redeploy; the deploy logs show what will be copied. Change it to `copy` and redeploy to copy the files (lines start with `[ManusStorageMigration]`). Optionally, after a database backup, use `copy-and-rewrite` to also rewrite old Manus CDN links. Delete the variable when the log says it finished.
   - **From a terminal:** `node scripts/migrate-manus-storage.mjs` (dry run), then `--copy`, then optionally `--copy --rewrite-db`, with the production variables loaded (for example via `railway run`).
   Re-running is safe: files already in the bucket are skipped.
   **Copy the database and switch the domain.** course360.app is served by the Cloudflare Worker `course360-org-proxy`, which forwards every request to `COURSE360_ORIGIN`. Until that points at Railway, users stay on the Manus app and the Manus database.
   - Add the Railway variable `MANUS_DATABASE_URL` (the Manus database's `mysql://user:pass@host:port/db`) and `MANUS_DB_COPY=dry-run`, and redeploy. Lines starting with `[ManusDbCopy]` list each table's row count in Manus and in Railway.
   - At a quiet time, change it to `MANUS_DB_COPY=copy` and redeploy. Every table that exists in Manus is replaced in Railway with Manus's copy (tables only Railway has are left alone). The log ends with "All tables match" or a list of problems.
   - Straight away, generate a Railway domain for the Course360 service (Settings → Networking, port 3000), set `COURSE360_ORIGIN` in the Worker to it, and deploy the Worker. Then remove `MANUS_DB_COPY` and `MANUS_DATABASE_URL`.
   - From a terminal instead: `node scripts/copy-manus-database.mjs` (dry run), then `--copy`.
6. **Deploy**, then spot-check: the logo and banner load, an old course image loads, an upload works, AI course generation works, and a campaign scheduled two minutes ahead sends.
7. **Remove the old variables** from Railway: `BUILT_IN_FORGE_API_URL`, `BUILT_IN_FORGE_API_KEY`, `FORGE_API_URL`, `FORGE_API_KEY`, `OAUTH_SERVER_URL`, `VITE_OAUTH_PORTAL_URL`, `VITE_FRONTEND_FORGE_API_KEY`, `VITE_FRONTEND_FORGE_API_URL`, `COURSE360_SCORM_EXTRACT_TASK_UID`, `COURSE360_SCORM_HEALTH_CHECK_TASK_UID`.
8. Only then close the Manus project.
