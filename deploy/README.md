# Production

Sibylle runs on dev-external, the labnode VM, in its k3s cluster: five Deployments in the namespace
`sibylle`, which Argo CD keeps as `deploy/k8s/` describes them on `main`. The cluster, what the VM's
applications share (Argo CD, Traefik, the certificates, Keycloak), and Sibylle's namespace and
volumes are in the labnode2/infra repository, whose `CLAUDE.md` gives the VM's rules.

> **Never run `deploy/update.sh`, `deploy/backup/restore.sh` or `docker compose` on the VM.** They
> belong to the Docker deployment that k3s replaced on 6 December 2026 (“What is left of Docker”).
> They would start a second PostgreSQL on `/mnt/data/sibylle/db`, the `db` pod's folder: two servers
> on one folder damage the database.

It answers at three addresses:

- `https://www.sibylle.cc`: the site, one page that presents Sibylle (`site/`);
- `https://app.sibylle.cc`: the app, on computers and phones;
- `https://sibylle.cc`, where the app was before: its links lead to the same page of the app, and
  its front page leads to the site, or to the app for whoever has played there
  (`deploy/site/nginx.conf`).

Visitors reach them through Cloudflare's proxy, which connects to the box's port 443; the box
forwards it to the VM, where Traefik terminates TLS and passes the request to one nginx or the other,
in plain HTTP (`ingress.yaml`). The Deployments, and what `networkpolicies.yaml` lets each one reach:

- `site` (`site.yaml`): nginx, which serves the site and redirects `sibylle.cc` (`deploy/site/`). It
  reaches nothing.
- `sibylle` (`web.yaml`): nginx, which serves the interface and relays `/api/`, its WebSocket
  included, to the API (`deploy/nginx/`). It reaches the API alone.
- `api` (`api.yaml`): the server, which migrates the database when it starts. It reaches the
  database, Keycloak and the Internet (Brevo's SMTP, push notifications).
- `worker` (`worker.yaml`): the scheduled jobs. It reaches the database and the Internet (the same,
  and Wordle's word file, fetched each night from GitHub).
- `db` (`db.yaml`): PostgreSQL. It reaches nothing.

The `kubectl` commands of this file run on the VM, from an account whose `~/.kube/config` leads to
the cluster.

## How an update arrives

1. A push to `main` starts the “Backend” workflow when the server changed (ruff, mypy, pytest, then
   the image `registry.labnode.ovh/sibylle/backend`), the “Frontend” workflow when the interface or
   `deploy/nginx/` changed (Prettier, ESLint, TypeScript, Vitest, then the image
   `registry.labnode.ovh/sibylle/web`: the interface served by nginx), the “Site” workflow when the
   site, `deploy/site/` or the app's colours changed (Prettier, then the image
   `registry.labnode.ovh/sibylle/site`), or several of them. Each image is tagged `main` and
   `sha-<commit>`.
2. Each workflow that pushed an image runs the “Deploy” job (`.github/workflows/deploy.yml`), which
   writes the image's new tag into `deploy/k8s/kustomization.yaml` and pushes that to `main`, in a
   commit of its own: “deploy: registry.labnode.ovh/sibylle/web:sha-…”.
3. Argo CD reads `main` every 3 minutes and applies `deploy/k8s/`. What changed restarts: the old
   pod stops, then the new one starts (`Recreate`), and the app or its API is away for about half a
   minute. The browsers reconnect by themselves. The site alone is never away: its new pod starts
   before the old one stops.

Nothing reaches the VM from GitHub: Argo CD pulls. A change to `deploy/k8s/` alone builds no image
and arrives the same way. A change made by hand in the cluster is undone: every change goes through
Git.

PostgreSQL's version is in `db.yaml`. Renovate opens a pull request for each new minor version
(`renovate.json`), and merging it deploys it; a new major version needs a data migration first.

### Going back

Nothing rolls back by itself: a version that does not start leaves the app or its API down until
the next one. Reverting the Deploy job's commit, one per image, brings the previous image back:

```bash
git pull
git log --oneline -5 -- deploy/k8s/kustomization.yaml
git revert --no-edit <the “deploy: …” commit>
git push
```

The next push that builds this image deploys `main` again: the code needs its own fix, or its own
revert.

A server older than the database does not start: Alembic does not know the database's revision. When
the version to undo brought a migration (`backend/src/sibylle/db/migrations/versions/`), the backup
from before it has to come back along with the older image. An update makes no backup: start one
before pushing a migration (“Backups and restore”).

## Looking at what runs

`https://app.sibylle.cc/api/health` answers `{"status":"ok","db":"ok"}`. The interface gives its
version and its commit at the bottom of the sign-in page and of the settings.

```bash
kubectl -n argocd get application sibylle         # Synced, Healthy
kubectl -n sibylle get pods                       # api, db, sibylle, site and worker: Running, 1/1
kubectl -n sibylle logs deploy/api --tail 50      # one JSON line per request
kubectl -n sibylle logs deploy/api --previous     # what it said before it crashed
kubectl -n sibylle describe pod -l app=api        # why it does not start
```

Argo CD reads `main` at once, without waiting for its 3 minutes, with:

```bash
kubectl -n argocd annotate application sibylle argocd.argoproj.io/refresh=hard --overwrite
```

## Settings

They are in `/opt/sibylle/deploy/.env` on the VM, in clear (mode 600, owned by `sibylle`). The pods
get them from `deploy/k8s/sealedsecret-env.yaml`: the same settings, encrypted with the cluster's
public key, which the cluster alone decrypts. That key is in labnode2/infra, cloned on the VM in
`~/workdir/docker`. So a change to `.env` does nothing until it is sealed again and on `main`.

The settings that count, with the values in angle brackets to fill in:

```ini
ENVIRONMENT=production
POSTGRES_PASSWORD=<printed by gen-secrets>
VAPID_PUBLIC_KEY=<printed by gen-secrets>
VAPID_PRIVATE_KEY=<printed by gen-secrets>
VAPID_SUBJECT=mailto:<a contact address>
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=<the SMTP login shown by Brevo>
SMTP_PASSWORD=<an SMTP key created at Brevo>
MAIL_FROM=Sibylle <ne-pas-repondre@sibylle.cc>
OIDC_ISSUER=https://auth.sibylle.cc/realms/sibylle
OIDC_CLIENT_ID=sibylle
OIDC_CLIENT_SECRET=<keycloak/terraform/tofu.sh output -raw client_secret>
```

- `gen-secrets` is the server's: `uv run sibylle gen-secrets`, in `backend/` on a PC. The VAPID pair
  is made once and kept: with another one, the devices already subscribed get no more notifications.
- The server refuses to start in production without `OIDC_CLIENT_SECRET`, with an issuer in plain
  `http`, or with `SIBYLLE_CLOCK=fake`.
- `MAIL_FROM` must be on a domain validated at Brevo, as `sibylle.cc` is.
- `POSTGRES_PASSWORD` took effect when the database was created: change it in PostgreSQL first.
- No comment at the end of a line: it would end up in the value.
- The manifests set the rest themselves: `PUBLIC_ORIGIN`, the app's address (`kustomization.yaml`,
  “The addresses”; one left in `.env` no longer counts), `DATABASE_URL`, `UPLOAD_DIR`,
  `KEYCLOAK_INTERNAL_URL`, the database's user and name, and nginx's own settings (`web.yaml`).

To change one, on the VM: edit `.env`, then seal it. The last command must print the same number
twice, the number of settings: an incomplete secret would stop the API at its next start.

```bash
sudo -u sibylle -e /opt/sibylle/deploy/.env
sudo cat /opt/sibylle/deploy/.env | kubectl create secret generic sibylle-env --namespace sibylle --from-env-file=/dev/stdin --dry-run=client -o yaml | kubeseal --cert ~/workdir/docker/k3s/dev-external/sealed-secrets.pem --format yaml > ~/sealedsecret-env.yaml
sudo grep -cE '^[A-Z_]+=' /opt/sibylle/deploy/.env; grep -c ': Ag' ~/sealedsecret-env.yaml
```

Then, at the root of this repository on a PC whose `deploy/.env` has `PROD_SSH`, copy the sealed
file, commit it and push. Every line of it changes, even for the settings that did not.

```bash
scp "$(sed -n 's/^PROD_SSH=//p' deploy/.env):sealedsecret-env.yaml" deploy/k8s/
```

Once Argo CD has applied that commit, restart the pods, which read their settings only when they
start:

```bash
kubectl -n sibylle rollout restart deploy/api deploy/worker
```

`sealedsecret-registry.yaml` is the account that the cluster pulls the images with, apart from the
CI's: one can be removed without touching the other.

## Features

A feature still in the works can be on `main` and stay hidden in production:
`deploy/k8s/features.env` says which ones production shows (`FEATURE_WHEEL=true` shows la roue de
la fortune). A hidden feature's routes answer 404, and the interface leaves it out: it asks the API
which ones are shown (`GET /api/features`). Unlike the settings, the file is in clear in Git, and
needs no sealing: change it, commit and push. Kustomize makes it the ConfigMap `sibylle-features`
under a new name at each change, so once Argo CD has applied the commit, the api and the worker
restart with it by themselves (the API is away for about half a minute). To check:

```bash
curl -s https://app.sibylle.cc/api/features
```

A new feature takes a `feature_<name>` setting in `backend/src/sibylle/config.py` (hidden by
default), its field in `Features` (`backend/src/sibylle/api/schemas.py`), a line in
`deploy/k8s/features.env`, and one in `deploy/features.env.example` for the development PCs, each
of which has its own `deploy/features.env` (`make env` creates it).

## The addresses

The app's address is written in several places, since the page, the cluster and Keycloak each need
it. They change together:

- `PUBLIC_ORIGIN`, in `deploy/k8s/kustomization.yaml`: the only address the server accepts sign-ins,
  requests and WebSockets from, and the one in its e-mails and invitations. A change restarts the
  pods by itself;
- `deploy/k8s/ingress.yaml`: which address leads to which nginx, and their certificates;
- `deploy/site/nginx.conf`: where `sibylle.cc` leads, and what the page may ask the app for;
- `site/vite.config.ts`: the page's links;
- `keycloak/terraform/variables.tf`: where Keycloak may send people back. It takes OpenTofu, on the
  VM (“Keycloak”), and comes right before the rest: until it is applied, nobody can sign in at a new
  address; once it is, the links of Keycloak's own pages lead there. `former_app_origins` keeps the
  former address accepted.

An address is an origin for the browsers: whoever used the app at another one signs in again,
installs it again and turns the notifications on again. The service worker of the former address
keeps opening the old app from its cache until it is replaced, which `deploy/site/sw.js` does.

## Cloudflare and the certificates

In Cloudflare's dashboard, for `sibylle.cc`:

- *DNS*: `A` records for `sibylle.cc`, `www`, `app` and `auth` (Keycloak), or a wildcard `*` for the
  last three, to the box's public address, **proxied**; no `AAAA` record (IPv6 has no NAT: the box's
  forwarding would not apply). If that address changes, the records have to follow it; nothing here
  does it.
- *DNS*, for the e-mails: the records Brevo asks for, which are its code (`TXT`), two `_domainkey`
  (`CNAME`, DKIM) and `_dmarc` (`TXT`).
- *SSL/TLS → Overview*: **Full (strict)**.

The certificates, one for each address, are Let's Encrypt's. cert-manager asks for them and renews
them by itself, proving the domain through Cloudflare's DNS (`ingress.yaml`, and `letsencrypt-dns` in
labnode2/infra); `kubectl -n sibylle get certificate` says whether they are ready.

There is neither an origin certificate nor Authenticated Origin Pulls: Traefik only lets in
Cloudflare's addresses and the local network's (labnode2/infra), so nobody goes around Cloudflare,
even with the box's public address. From outside the local network, on a phone's connection for
instance, this prints 403 with that address; 200 would mean that anyone can:

```bash
curl -s -o /dev/null -w '%{http_code}\n' --resolve 'app.sibylle.cc:443:<address>' https://app.sibylle.cc/api/health
```

The API limits public cards and joining by the visitor's address. nginx takes it from
`CF-Connecting-IP`, which Cloudflare sets and refuses from visitors, and believes that header only
from the pods' network, where Traefik is (`SIBYLLE_REAL_IP_FROM`, `web.yaml`).

## Keycloak

Sign-up, sign-in and passwords are Keycloak's, at `https://auth.sibylle.cc`. It runs in the same
cluster, from labnode2/infra: the API calls it at `http://keycloak:8080`, and Keycloak calls
`http://sibylle:8443` when a session ends.

The theme (`keycloak/theme/`) needs no deployment: Keycloak's pod follows `main`, and a change shows
within a minute, before the CI has checked it. Check it first (`keycloak/README.md`).

The realm and the server's client come from OpenTofu (`keycloak/terraform/README.md`), which runs on
the VM, in `/opt/sibylle`. It looks for Keycloak on the VM's port 8180, which nothing opens under
k3s but this command, in a terminal of its own:

```bash
kubectl -n keycloak port-forward deploy/keycloak 8180:8080
```

In another one, with `/opt/sibylle` brought to `main` first (“On the VM”), or OpenTofu would apply
the old settings:

```bash
sudo -u sibylle -H /opt/sibylle/keycloak/terraform/tofu.sh plan
sudo -u sibylle -H /opt/sibylle/keycloak/terraform/tofu.sh apply
```

The admin console is at https://kc.labnode.ovh/admin/, from the local network only (labnode2/infra).
On `auth.sibylle.cc`, `/admin` and the `master` realm answer 403.

Keycloak sends its own e-mails, with the SMTP login and key that OpenTofu reads in
`/opt/sibylle/deploy/.env`. A new key goes to both: sealed for the server, applied for Keycloak.

## GitHub

The CI's secrets live in environments that only `main` may use: a repository secret would reach the
workflows of every branch and pull request, whatever they say. In *Settings → Environments*:

- `registry`: *Deployment branches and tags → Selected branches and tags*, one rule for the branch
  `main`, and the secrets `REGISTRY_USERNAME` and `REGISTRY_PASSWORD`, the CI's account on the
  registry. The image jobs use it on `main` without recording a deployment.
- `production`: the same rule, and no secret. The Deploy job uses it: it keeps the deployment
  history, and can require an approval (each update then waits for it).
- `build-only`: no rule and no secret; the image jobs of pull requests, which only build.

The repository itself keeps no secret (*Settings → Secrets and variables → Actions*). The Deploy job
pushes to `main` with the workflow's own token: a rule that protects `main` would have to let it
through. *Actions → Backend*, *Frontend* or *Site → Run workflow*, on `main`, builds and deploys
without a push.

## Backups and restore

Every night around 3:30, `sibylle-backup.timer` runs `deploy/backup/backup.sh` on the VM, which goes
through `kubectl exec`. It writes three files to `/opt/sibylle/backups`, kept 14 days:

- `sibylle-<date>-nightly.dump`, the database (`pg_dump`, custom format);
- `sibylle-<date>-nightly.uploads.tar.gz`, the uploaded images;
- `sibylle-<date>-nightly.keycloak.dump`, Keycloak's database, which holds the accounts.

One right away, before a migration for instance:

```bash
sudo systemctl start sibylle-backup && sudo ls -lt /opt/sibylle/backups | head -4
```

It starts through systemd, not as a script: systemd gives it a kubeconfig of its own, which may only
run commands in the pods of `sibylle` and `keycloak` (`/etc/sibylle/kubeconfig`, readable by root
alone). Its log: `sudo journalctl -u sibylle-backup`.

These files stay on the VM: the nightly Proxmox backup of the VM is their only copy elsewhere.
`backup.sh` can also send an encrypted copy to another machine every night; that is not set up. To
do it, install `age` and `rsync`, create the key pair somewhere other than the VM
(`age-keygen`, the private key stays offline), authorize the SSH key of `sibylle` on that machine,
then set `BACKUP_AGE_RECIPIENT` (the public key) and `BACKUP_REMOTE` (the rsync destination) in
`/opt/sibylle/deploy/.env`, where `backup.sh` reads them: no need to seal them.

**To restore**, do not run `deploy/backup/restore.sh`: it still goes through Docker (see the top of
this file). The steps with `kubectl` are in part 9.6 of the tutorial of the move to k3s, which
labnode2/infra's `CLAUDE.md` refers to.

## On the VM

- `/mnt/data/sibylle/db` (UID 2005) and `/mnt/data/sibylle/uploads` (UID 10001), mode 700: the data,
  which the pods mount as the volumes `sibylle-db` and `sibylle-uploads` (labnode2/infra,
  `platform/tenants/sibylle.yaml`). The uploads, which visitors fill, have a logical volume of their
  own, of 10 GB; `sudo lvextend -r -L +10G /dev/ubuntu-vg/sibylle` grows it while the site runs.
- `/opt/sibylle`: a clone of this repository, owned by the system user `sibylle`. The site does not
  run from it: it serves the backups and OpenTofu, and holds what is not in Git, the settings
  (`deploy/.env`), the backups (`backups/`) and OpenTofu's state and secret (`keycloak/terraform/`).
  Nothing moves it: after a change to `deploy/backup/`, `deploy/lib.sh` or `keycloak/terraform/`,
  bring it to `main`:

  ```bash
  sudo -u sibylle -H git -C /opt/sibylle fetch -q origin main && sudo -u sibylle -H git -C /opt/sibylle checkout -q --detach origin/main
  ```

- `/etc/systemd/system/sibylle-backup.service` and `sibylle-backup.timer`: copies of those of
  `deploy/systemd/`, not links, so that they stay owned by root. After a change to them, and once
  `/opt/sibylle` is on `main`:

  ```bash
  sudo cp /opt/sibylle/deploy/systemd/sibylle-backup.service /opt/sibylle/deploy/systemd/sibylle-backup.timer /etc/systemd/system/
  sudo systemctl daemon-reload
  ```

## What is left of Docker

Until 6 December 2026, production ran under Docker Compose, behind Nginx Proxy Manager. Its files
are still here, for reference; nothing runs them:

- `deploy/compose.prod.yml`, `deploy/update.sh` and `deploy/backup/restore.sh`;
- `deploy/webhook/` and `deploy/systemd/sibylle-webhook.service`, the hooks that the CI called to
  deploy, and nginx's `location /hooks/`, which leads nowhere under k3s;
- `deploy/npm/`, Cloudflare's certificate authority for Authenticated Origin Pulls.

On the VM, the service `sibylle-webhook` would run `update.sh`: it must stay off
(`sudo systemctl disable --now sibylle-webhook`). On GitHub, no workflow reads the secret
`DEPLOY_WEBHOOK_SECRET` nor the variable `DEPLOY_HOOKS_URL` any more. Of the settings,
`SIBYLLE_BACKEND_TAG`, `SIBYLLE_WEB_TAG`, `SIBYLLE_DATA_DIR`, `DEPLOY_WAIT_TIMEOUT`,
`DEPLOY_LOG_DIR` and `DISCORD_WEBHOOK_URL` served Docker alone: nothing tells Discord of an update
any more.

Docker itself still has one use on the VM: `keycloak/terraform/tofu.sh` runs OpenTofu in a
container. `deploy/docker-compose.yml` is development's database and mail catcher (`make db`), not
production's. This guide as it was for Docker: `git show 6cece51:deploy/README.md`.

## Still missing

- `restore.sh` with `kubectl`, as `backup.sh` already has it, and a restore rehearsed on a test
  database (`specs/001-sibylle-v1/tasks.md`, T145).
