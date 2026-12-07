# Deployment

Signal runs on a private Ubuntu server, self-hosted, at **https://signal.labjag.com**.

It is not on shared hosting. There is no control panel, no cPanel Git integration, no FTP step,
and no auto-deploy webhook. If you find a document describing any of those, it predates this file
and describes the old Hostinger/breveasy.com arrangement, which is gone.

---

## 1. The stack

Request path, outside in:

```
Cloudflare (DNS + TLS for labjag.com)
  → cloudflared tunnel, a systemd service on the host
    → 127.0.0.1:80 — nginx-proxy container, routes by Host header
      → apache-proxy container (~/docker/apache-proxy) — serves static files and .htaccess
        from this repo (mounted read-only), passes .php requests to PHP-FPM
        → signal-app container — php:8.5-fpm, this repo at /var/www/html
          → signal-db container — MariaDB 11, on a private docker network
```

Notes that matter:

- **Nothing is exposed to the internet directly.** The proxy binds `127.0.0.1:80` only; the tunnel
  is the sole public entrance. There is no open port to firewall.
- **TLS terminates at Cloudflare.** apache-proxy and nginx both speak plain HTTP internally, and the
  proxy sets `X-Forwarded-Proto: https` so the app builds correct absolute URLs and sets `Secure`
  cookies. `sb_set_guest_cookie()` in `incs/sb_access.php` reads that header for exactly this
  reason.
- **The database is not reachable from outside the docker network.** It publishes no host port.
- The compose project lives one directory up from this repo, alongside the `.env` that supplies
  every credential and the app URL. Neither is tracked in git.

---

## 2. Deploying a change

The app directory is **bind-mounted** into the container as `/var/www/html`. The container does not
copy the code — it reads it off the host filesystem.

So a deploy is:

```bash
cd /home/alex/docker/signal/app
git pull
```

That is the whole procedure. No build, no asset pipeline, no `docker compose up`, no container
restart — PHP reads each file per request, and the browser picks up front-end changes on reload.
This is also why an edit made on the server is live the moment it is saved, which is convenient
and worth being careful about.

Restarting or rebuilding is only needed when something outside the code changes:

| What changed | What to do |
| --- | --- |
| PHP, JS, CSS, templates | nothing — `git pull` is enough |
| `.env` | `docker compose up -d` (recreates the container with the new environment) |
| `composer.json` | `docker compose exec signal-app composer install` — `vendor/` is gitignored and does not arrive with a pull |
| `Dockerfile` | `docker compose up -d --build` |
| Database schema | apply the SQL in `sql/` by hand; there are no migrations |

### Cache busting

Front-end files are versioned by query string — `uix/storyboards.js?v=8.8.1`. Browsers cache
aggressively, so **bump the `?v=` when you change a JS or CSS file**, in `index.php` and in
`sb/index.php` for anything the guest shell also loads. The convention is a patch suffix within a
release: `8.8` → `8.8.1` → `8.8.2`.

---

## 3. Apache configuration

`.htaccess` at the repo root is live configuration, not a leftover — the apache-proxy container enables
`mod_rewrite` and `mod_headers` for it. It rewrites `^api/` to the gateway and sets the baseline
security headers. Anything it does not rewrite is served straight off the filesystem.

**Everything in this repository is web-readable, except dotfiles.** `/storage/docs/`,
`/incs/meta/`, `/sql/` and `/storage/codeaids/` are all reachable by URL — they are ordinary files
under the document root and no rule denies them. Treat every file you add here as published:

- never commit credentials, tokens or private keys to this repo, even in a document;
- assume any note describing a weakness is readable by whoever finds its path;
- an added `.php` file is not inert — it *executes* on request.

**Dotfiles and `.git` are blocked** by a rewrite rule at the top of `.htaccess` (403, with
`.well-known/` carved out for ACME). That rule exists because they were *not* blocked: `/.git/HEAD`
and `/.git/index` were both serving, which is enough to reconstruct the repository and its history,
and an `.env` file placed in this directory was serving an API key in plaintext.

**Secrets never go in this directory.** The application reads them from the environment, which
comes from the `.env` next to `docker-compose.yml` — one level *above* the document root, where the
web server cannot reach it. A `.env` inside `app/` is not read by anything and is a liability even
with the deny rule in place.

---

## 4. Working on the server

PHP is not installed on the host. Use the containers — `docker compose` commands run from the
compose directory one level above this repo, not from inside it:

```bash
# Syntax check
docker compose exec signal-app php -l /var/www/html/api/storyboards.php

# Logs
docker compose logs -f signal-app

# Database shell
docker compose exec signal-db mariadb -u<user> -p <database>
```

For anything that needs to exercise real behaviour against real tables — access control, payload
shapes, migrations — create a **scratch database** from `sql/`, run a CLI script against it, and
drop it afterwards. The live database is the production database; there is no staging copy.

Test scripts must not be left anywhere under this repo (see §3 — they would be publicly
executable). Keep them in `/tmp` and copy them in with `docker cp`.

---

## 5. Known issue: uploads over 1 MB fail

The app accepts 5 MB attachments and 5 MB storyboard reference images
(`MAX_FILE_SIZE_BYTES`, `SB_MAX_IMAGE_BYTES`). The nginx proxy in front of it does not raise
`client_max_body_size` for this host, so nginx's 1 MB default applies and rejects the request
before PHP ever sees it.

Confirmed: a 2 MB POST returns **413**, a 500 KB POST returns 200.

The fix is one line in the proxy's `signal.labjag.com` server block, which is outside this repo:

```nginx
client_max_body_size 6m;
```

followed by an nginx reload. Until then, keep uploads under 1 MB.
