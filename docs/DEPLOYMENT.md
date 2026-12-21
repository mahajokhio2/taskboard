# Deployment

The app runs on a single Linux server with Docker Compose: the same `web`, `api` and `db` containers as local development, plus `cloudflared` for the secure tunnel. GitHub Actions tests every change and deploys `main` automatically.

## Infrastructure

| Part | Service | Cost |
| --- | --- | --- |
| Server | Oracle Cloud Always Free, Ampere A1 (Arm) VM, Ubuntu | Free |
| Container images | GitHub Container Registry (`ghcr.io`), private | Free |
| CI/CD | GitHub Actions | Free at this size |
| Tunnel + login wall | Cloudflare Tunnel + Cloudflare Access (Zero Trust free plan, up to 50 users) | Free |
| Domain | Any registrar, added to Cloudflare | About $10 a year |

## Pipeline (`.github/workflows/ci-cd.yml`)

```
push / pull request ──> test job: type-check, API tests (real Postgres), web tests, web build
                                 │ fails → stop, nothing deployed
push to main only ────> build-and-deploy job:
                          1. build web + api images for amd64 and arm64
                          2. push to ghcr.io as :<commit-sha> and :latest
                          3. SSH to the server, copy compose files, run infra/deploy.sh <sha>
                          4. deploy.sh pulls the images, restarts, waits for /api/health
```

Every image is tagged with its commit, so any version can be redeployed.

## One-time server setup

1. **Create the VM.** In Oracle Cloud: Compute → Instances → Create. Pick Ubuntu, shape `VM.Standard.A1.Flex` (Ampere, Always Free eligible), and add your SSH public key. Leave the default firewall: only SSH (port 22) needs to be open, because the tunnel connects outward.

2. **Install Docker** on the VM:

   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker $USER   # then log out and back in
   ```

3. **Create the app folder and `.env`:**

   ```bash
   mkdir -p ~/taskboard && cd ~/taskboard
   nano .env
   ```

   ```env
   POSTGRES_USER=taskboard
   POSTGRES_PASSWORD=<long random password>
   POSTGRES_DB=taskboard
   JWT_SECRET=<output of: openssl rand -hex 32>
   COOKIE_SECURE=true
   ALLOW_REGISTRATION=true
   SEED_DEMO_DATA=true
   API_IMAGE=ghcr.io/<github-username>/taskboard-api:latest
   WEB_IMAGE=ghcr.io/<github-username>/taskboard-web:latest
   CLOUDFLARE_TUNNEL_TOKEN=<from docs/SECURE-ACCESS.md>
   ```

4. **Create a deploy key** so GitHub Actions can log in. On your own computer:

   ```bash
   ssh-keygen -t ed25519 -f taskboard_deploy -N ""
   ssh-copy-id -i taskboard_deploy.pub ubuntu@<server-ip>
   ssh-keyscan <server-ip>          # copy the output for DEPLOY_KNOWN_HOSTS
   ```

5. **Add GitHub secrets.** In the repo: Settings → Environments → New environment `production`, then add:

   | Secret | Value |
   | --- | --- |
   | `DEPLOY_HOST` | Server's public IP |
   | `DEPLOY_USER` | `ubuntu` (or your VM user) |
   | `DEPLOY_SSH_KEY` | Contents of `taskboard_deploy` (the private key) |
   | `DEPLOY_KNOWN_HOSTS` | Output of `ssh-keyscan` |

6. **Turn on deploys.** Settings → Secrets and variables → Actions → Variables → New repository variable `DEPLOY_ENABLED` = `true`. (Until then, the pipeline only runs the tests, so it stays green before the server exists.)

7. **Push to `main`.** The pipeline builds and deploys. Watch it under the repo's Actions tab.

## Showing a change go through the pipeline

1. Make a visible change on a branch, for example the heading text in `web/src/pages/BoardsPage.tsx`.
2. Open a pull request: the test job runs and must pass.
3. Merge it: the deploy job builds, pushes and deploys.
4. Refresh the live URL: the change is there. The deploy log ends with `Deployed ghcr.io/...:<sha>`.

## Rolling back

On the server, redeploy any earlier commit's images:

```bash
cd ~/taskboard
bash deploy.sh ghcr.io/<user>/taskboard-api:<old-sha> ghcr.io/<user>/taskboard-web:<old-sha>
```

Or re-run an older successful workflow from the Actions tab.

## Useful server commands

```bash
cd ~/taskboard
C="docker compose -f docker-compose.yml -f docker-compose.prod.yml"
$C ps                 # status of all containers
$C logs -f api        # API logs
$C exec db pg_dump -U taskboard taskboard > backup.sql   # database backup
```
