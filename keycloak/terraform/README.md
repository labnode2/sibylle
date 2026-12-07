# Sibylle's realm (OpenTofu)

The realm `sibylle` and the app's client `sibylle`, in production's Keycloak, which runs in the VM's
k3s (labnode2/infra, `k3s/dev-external/apps/keycloak/`). The realm's settings are those of
`../dev-realm.json`, the local Keycloak's ("What the realm sets" in `../README.md`): change both
together.

- `main.tf`: the realm (French, the `sibylle` theme, sign-up by e-mail, forgotten password, no
  blocking address check, `length(8)`, the brute-force lock of research.md R4, Brevo's SMTP)
  and the confidential client `sibylle` (authorization code with PKCE, back-channel logout to
  `http://sibylle:8443`, inside the cluster), whose service account may manage the realm's users and
  nothing else. Its default scopes include `kc-admin-api`: without it, Keycloak 26.8 answers 401 to
  the service account's admin calls (specs/002-keycloak-auth, research.md K5).
- `variables.tf`: production's values by default; the SMTP login and key come from the
  environment.
- `outputs.tf`: the issuer, the client's id and its secret, for the app's settings.
- `tofu.sh`: OpenTofu in Docker, nothing to install.

## Where it runs

On dev-external only, in the VM's copy of the repository (`/opt/sibylle`), as `sibylle`: the
state and the secrets live there, whatever PC starts it. `tofu.sh` refuses to run anywhere else,
where it would start a second state knowing nothing of the first (`TOFU_ELSEWHERE=1` lets a
trial run against another Keycloak). On the VM, it reads:

- the `terraform` client's secret in `keycloak/terraform/.env` (mode 600, out of Git);
- Brevo's SMTP login and key in the app's `deploy/.env` (`SMTP_USER`, `SMTP_PASSWORD`).

It looks for Keycloak on the VM's `127.0.0.1:8180`, which k3s does not open. This command does, for
as long as it runs: on the VM, in a terminal of its own, from an account whose `~/.kube/config`
leads to the cluster.

```bash
kubectl -n keycloak port-forward deploy/keycloak 8180:8080
```

The code it applies is the VM's copy, which no deployment moves: push a change to `main`, bring
`/opt/sibylle` there (`deploy/README.md`, "On the VM"), then plan and apply. Without that, OpenTofu
would apply the old settings.

Started on a PC, `tofu.sh` runs itself there over SSH, to `PROD_SSH` from the PC's `deploy/.env`
(`user@address`, or an alias of `~/.ssh/config`), which `make keycloak-prod` also uses for the
admin console's tunnel: this repository is public, and the VM's address stays out of it.

## The `terraform` client

OpenTofu signs in to Keycloak as the master realm's `terraform` client. In the admin console, realm
`master` (with the `port-forward` above open on the VM, `make keycloak-prod` from a PC, then
http://localhost:8180/admin/):

1. Clients, Create client: Client ID `terraform`. Then Client authentication on, Service account
   roles on, Standard flow and Direct access grants off.
2. Its Service account roles tab: assign the realm role `admin`.
3. Its Client scopes tab: add `kc-admin-api` as a Default scope. Keycloak 26.8 only lets a token
   into the admin API with that scope's audience; without it, OpenTofu gets 401 on
   `/admin/serverinfo`.
4. Its Credentials tab: copy the client secret, then write it on the VM, once:

```bash
sudo -u sibylle -H bash -c 'umask 077; read -rsp "terraform client secret: " s; echo; printf "KEYCLOAK_CLIENT_SECRET=%s\n" "$s" > /opt/sibylle/keycloak/terraform/.env'
```

## Running it

With the `port-forward` above open on the VM, from the repository's root on a PC with `PROD_SSH`; on
the VM, as `sibylle`, `/opt/sibylle/keycloak/terraform/tofu.sh` does the same:

```bash
keycloak/terraform/tofu.sh init
keycloak/terraform/tofu.sh plan
keycloak/terraform/tofu.sh apply
```

`init` is needed once, and again after a change of provider. The sign-in page is then at
https://auth.sibylle.cc/realms/sibylle/account.

A local trial applied these files to the same Keycloak (26.8.2), and a second `plan` found no
changes. On 7 November 2026, another applied the first version, production's that day, then the
one of `specs/002-keycloak-auth`: its plan changed only the client's back-channel address and
its redirect addresses, and added its default scopes; the service account then reached the admin
API, and a second `plan` found no changes.

## The state

`terraform.tfstate`, in `/opt/sibylle/keycloak/terraform/` on the VM, out of Git (`.gitignore`):
it holds the client's secret and the SMTP key, so `tofu.sh` keeps the folder to `sibylle` alone
(mode 700). It is the only record of what OpenTofu made; the VM's nightly Proxmox backup covers
it. Without it, OpenTofu would try to create the realm again; `tofu.sh import` can rebuild it
from Keycloak.

- `tofu.sh state list`: what it manages.
- `tofu.sh plan -refresh-only`: what changed in Keycloak behind its back.
- `tofu.sh output -raw client_secret`: the app's client secret, for `deploy/.env`.
