# CivicConnect production deployment

Use the existing Supabase project, Mumbai S3 bucket and CloudFront distribution. This release needs no disk, schema reset, media migration, seed run or new AWS resources. No provider changes happen when you run the local tests below.

## 1. Decide the two origins

Replace `<project>` and `<service>` below with the hosts actually assigned by Vercel and Render. Use the canonical HTTPS frontend origin, including a custom domain if applicable. These hosts cannot be inferred from the repository. Reserve the names in the provider dashboards before the first build, or update the settings and redeploy once the names are assigned.

- Browser → Vercel at `https://<project>.vercel.app/api/…` → Render at `https://<service>.onrender.com/api/…`.
- Browser → S3 directly for presigned PUTs. FastAPI verifies uploads and generates public thumbnails in memory.
- Browser → CloudFront for public images. Chat reads go through an authorised API route and a short-lived S3 redirect.

**Existing accounts need attention before cutover.** Reuse the strong, private `IDENTITY_HASH_SECRET` that hashed the existing records (legacy name `SECRET_KEY`). The development fallback is unsafe for production. A different secret breaks existing synthetic ID lookup, duplicate ID checks and recovery codes. Username/password authentication uses Supabase and remains independent. If records were created using the development fallback, plan verified re-enrolment of synthetic IDs and reissue recovery codes before opening registration. Existing hashes cannot be converted without the original inputs. Never reset the database. For a new dataset only, generate a stable random secret once with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and store it in a secret manager. Keep the same value across restarts and instances.

## 2. Render web service

Use the [Render FastAPI settings](https://render.com/docs/deploy-fastapi) below or review [render.yaml](../render.yaml) before using a Blueprint. It specifies a free instance. Check availability and expected startup latency before launch. Do not enable a paid plan automatically.

| Setting | Value |
| --- | --- |
| Service | Web Service, Python 3 |
| Suggested name | `civicconnect-api` |
| Branch | `main` |
| Root Directory | `backend` |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/health` |
| Persistent disk | None |

Render [provides PORT](https://render.com/docs/web-services). Leave it unset. The health endpoint checks the process without touching AWS or Supabase. The separate `/api/db/health` route checks Supabase database connectivity.

Set these on **Render only**. Replace every angle-bracket field. Set `CORS_ORIGINS` to the exact frontend origin without a trailing slash. For an additional verified origin, append a comma and the origin. Never use a wildcard or a blanket preview-domain allowlist.

```dotenv
PYTHON_VERSION=3.13.7
APP_ENV=production
CIVIC_HTTPS=1
CORS_ORIGINS=https://<project>.vercel.app
IDENTITY_HASH_SECRET=<stable-private-value-at-least-32-characters>
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<public-anon-or-publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<existing-server-only-service-role-key>
AWS_REGION=ap-south-1
AWS_S3_BUCKET_NAME=civicconnect-media-2027
AWS_CLOUDFRONT_DOMAIN=d14n64fgxx95i2.cloudfront.net
AWS_ACCESS_KEY_ID=<server-side-iam-access-key-id>
AWS_SECRET_ACCESS_KEY=<server-side-iam-secret>
AWS_PRESIGN_EXPIRES_SECONDS=300
AWS_PRIVATE_URL_EXPIRES_SECONDS=120
```

The last two settings are optional defaults. Only supply `AWS_SESSION_TOKEN` with temporary AWS credentials and arrange renewal before expiry. S3-only mode is enforced in code. No storage toggle, Supabase Storage bucket settings, direct database URL or AI keys are needed. Render production mode fails startup on missing critical config. A successful start does not prove external credentials or bucket policies are valid.

## 3. Vercel frontend

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root Directory | `frontend` |
| Framework Preset | Vite |
| Node.js | `22.x` |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Set these **Production** environment variables in Vercel and redeploy after any change.

```dotenv
VITE_API_BASE_URL=/api
RENDER_API_ORIGIN=https://<service>.onrender.com
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<public-anon-or-publishable-key>
```

[frontend/vercel.ts](../frontend/vercel.ts) uses [Vercel build-time configuration](https://vercel.com/docs/project-configuration/vercel-ts) to create an [external rewrite](https://vercel.com/docs/rewrites) for API traffic before the SPA fallback. Keep `/api` out of `RENDER_API_ORIGIN`. The browser uses `VITE_API_BASE_URL=/api` for both JSON requests and private attachment routes. Vercel serves static assets and routes browser page refreshes to `/index.html`. The Vite dev proxy does not run in production.

The same origin keeps `civic_at` and `civic_rt` first-party. Cookies are host-only, Secure in production, HttpOnly, SameSite=Lax, path /, with a 30-day lifetime when Remember Me is selected at login. A direct browser request from vercel.app to onrender.com is cross-site and can lose those cookies. API calls include credentials. POST requires `X-Civic: 1` and rejects any supplied origin outside the [credentialed CORS allowlist](https://fastapi.tiangolo.com/tutorial/cors/). Keep API responses uncached and preserve Set-Cookie, Cookie, Origin and X-Civic through the proxy. See [cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) and [OWASP guidance on custom headers](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#employing-custom-request-headers-for-ajaxapi).

[Vite browser variables](https://vite.dev/guide/env-and-mode) become public build output. Never put AWS credentials, Supabase privileged keys, identity secrets or AI keys on Vercel. Use only public Supabase values for existing database update notifications. Avoid attaching production credentials to untrusted preview branches.

## 4. AWS console checks

1. In S3 → `civicconnect-media-2027` → Permissions → [CORS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ManageCorsUsing.html), merge [s3-cors.json](../infrastructure/aws/s3-cors.json) with the existing rules. Replace `https://YOUR-PROJECT.vercel.app` with the actual browser origin. Retain both local origins for development if needed. Remove unnecessary wildcard grants. Render and CloudFront are not browser origins for direct uploads.
2. Allow PUT, GET and HEAD. Include the signed `Content-Type` and `Cache-Control` request headers and expose ETag. The browser sends the exact values returned by the presign API to `https://civicconnect-media-2027.s3.ap-south-1.amazonaws.com/…`. S3 handles OPTIONS automatically.
3. Keep all S3 Block Public Access settings enabled. Give the existing Render IAM identity scoped GetObject and PutObject permissions for the five application prefixes. Review the [IAM template](../infrastructure/aws/iam-policy-s3.json) with the existing bucket name. The runtime needs no delete or policy administration permissions.
4. Verify the existing distribution `d14n64fgxx95i2.cloudfront.net` uses the private S3 origin with [Origin Access Control](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html). In the bucket policy restrict the CloudFront service principal's GetObject grant to this distribution's exact SourceArn and only `complaints/*`, `resolutions/*`, `profiles/*` and `thumbnails/*`. Review all grants for bucket-wide access. CloudFront must have no read access to `chat-attachments/*`. If private files were previously cacheable, block future reads and review existing cached copies before launch.
5. Private chat requires a valid participant and matching complaint scope. The API issues a 307 to a signed S3 GET with private, no-store caching and a default 120-second lifetime. Treat signed URLs as temporary credentials. Avoid logging or sharing them.

A non-writing browser preflight check is available after saving the rule. Expect HTTP 200 and the exact origin and requested headers in the response.

```sh
curl -i -X OPTIONS 'https://civicconnect-media-2027.s3.ap-south-1.amazonaws.com/complaints/preflight' \
  -H 'Origin: https://<project>.vercel.app' \
  -H 'Access-Control-Request-Method: PUT' \
  -H 'Access-Control-Request-Headers: content-type,cache-control'
```

## 5. Supabase dashboard

Under Authentication → [URL Configuration](https://supabase.com/docs/guides/auth/redirect-urls), set Site URL to `https://<project>.vercel.app`. Allow the following exact URLs for the environments you use.

```text
https://<project>.vercel.app/
https://<project>.vercel.app/login
http://localhost:5173/
http://localhost:5173/login
http://127.0.0.1:5173/
http://127.0.0.1:5173/login
```

Use the canonical custom domain if applicable. The current password login and recovery-code flow runs through FastAPI and needs no OAuth callback or Render redirect. Keep existing Auth users, roles and RLS. Verify the database already has the required communication and S3 metadata schema (010 and 011) and that legacy storage access is disabled (012). Review migration history first. Do not rerun bootstrap, seed, cleanup or migration scripts as a deploy command.

## 6. Local development and verification

Use [backend/.env.example](../backend/.env.example) and [frontend/.env.example](../frontend/.env.example) for separate local files. Process variables win. Existing root .env remains a development fallback for backend values and public Supabase settings. The Vite proxy defaults to `DEV_API_ORIGIN=http://127.0.0.1:8000`. The backend defaults to both local origins on port 5173. To allow local browser requests on a shared test backend, add `,http://localhost:5173,http://127.0.0.1:5173` to its CORS_ORIGINS. Prefer local Vite and FastAPI together so cookies stay first-party.

```sh
# From backend/ in the activated Python environment
pip install -r requirements.txt
python -m pip check
python -m unittest discover -s tests -v

# From frontend/ with Chrome installed
npm ci
npm run build
npm run test:deployment
npm run test:feed
npm run test:profile
npm run test:authority
```

The deployment test simulates the Vercel rewrites locally with built assets, a disposable API process and dummy credentials. It expects backend/.venv/bin/python or an absolute PYTHON override. The old test_civic.py and test:authority fixtures still depend on the removed SQLite API. Do not reinstate SQLite or seed a production database to run them. The separate live Supabase integration script writes data and is excluded from these checks.

## 7. Launch checklist

- [ ] Confirm the identity secret and existing-user recovery plan. Verify Supabase roles, RLS, schema and allowed URLs.
- [ ] Configure Render and check GET /health returns 200 and GET /api/db/health reports connected.
- [ ] Configure Vercel, S3 CORS, IAM and CloudFront restrictions. Redeploy Vercel when either origin changes.
- [ ] On Vercel, refresh /login and /municipal/dashboard. Signed-out /api/state must return JSON null. Verify API failures return JSON and never the SPA HTML.
- [ ] With test accounts, verify login, Remember Me, refresh, sign-out and role boundaries. Inspect both cookies and multiple Set-Cookie headers through the actual proxy. Verify login and logout do not return 403 or 411.
- [ ] With approved test media, verify profile, complaint and resolution uploads use Mumbai S3 PUT and public CloudFront URLs. Confirm a private chat attachment works for participants and fails for another citizen, direct public S3 and CloudFront. Check expiry and no-store headers.
- [ ] Review failures in the legacy suites before sign-off. Check logs for credentials and signed links. Test the first request after idle time, and review shared rate limits before scaling.
