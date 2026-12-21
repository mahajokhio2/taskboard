# Deployment

The app runs on a single Linux server with Docker Compose: the same `web`, `api` and `db` containers as local development, plus `cloudflared` for the secure tunnel. GitHub Actions tests every change and deploys `main` automatically.

## Infrastructure

| Part | Service | Cost |
| --- | --- | --- |
| Server | Google Cloud Compute Engine **e2-micro** (2 shared vCPUs, 1 GB RAM, amd64), Ubuntu 24.04, 30 GB *standard* persistent disk, in `us-central1`, `us-west1` or `us-east1` | Free tier ([Google Cloud free features](https://docs.cloud.google.com/free/docs/free-cloud-features)) |
| Public IPv4 address for the VM | Ephemeral external IP | About US$3.65 a month (US$0.005 an hour, [VPC pricing](https://cloud.google.com/vpc/network-pricing)), covered by the US$300 new-customer credit for its first 90 days |
| Container images | GitHub Container Registry (`ghcr.io`), private | Free |
| CI/CD | GitHub Actions | Free at this size |
| Tunnel + login wall | Cloudflare Tunnel + Cloudflare Access (Zero Trust free plan, up to 50 users) | Free |
| Domain | Any registrar, added to Cloudflare | About $10 a year |

**Why Google Cloud and not Oracle:** Oracle's Always Free Arm VMs were the first choice (up to 4 cores and 24 GB), but there was no free Arm capacity in the Australian region, which has a single availability domain, so the VM could not be created. Google's e2-micro is much smaller but is reliably available, so the stack is tuned to fit 1 GB (below).

**Free-tier traps to avoid** (each one silently adds a charge):
- Pick one of the three US regions. An e2-micro anywhere else (including Sydney or Melbourne) is billed at the normal price.
- Change the boot disk type to **Standard persistent disk**. The free 30 GB covers standard disk only, not "Balanced".
- Keep only one e2-micro running. The free allowance is one VM's worth of hours a month.
- Free outbound traffic is 1 GB a month. Fine for a demo: the app is small and Cloudflare serves visitors from its own network.

## Fitting in 1 GB of memory

| Measure | Where | Why |
| --- | --- | --- |
| 2 GB swap file, `swappiness=10` | `infra/setup-server.sh` | Room for brief spikes (e.g. a migration) instead of the kernel killing a container |
| Memory ceilings: db 256 MB, api 320 MB, web 64 MB, cloudflared 128 MB | `docker-compose.prod.yml` | One container can't starve the others; 768 MB total leaves room for Ubuntu and Docker |
| Postgres `shared_buffers=32MB`, `work_mem=2MB`, `max_connections=20` | `docker-compose.prod.yml` | Postgres defaults assume a bigger machine |
| Node `--max-old-space-size=192` | `docker-compose.prod.yml` | Node garbage-collects before hitting the container limit |
| Docker log rotation (10 MB × 3 per container) | `infra/setup-server.sh` | Logs can't fill the disk |
| Images built by CI, only pulled on the server | pipeline | Building images needs far more memory than running them |

Measured idle use with these settings: api about 32 MB, db about 16 MB, web about 5 MB.

## Pipeline (`.github/workflows/ci-cd.yml`)

```
push / pull request ──> test job: type-check, API tests (real Postgres), web tests, web build
                                 │ fails → stop, nothing deployed
push to main only ────> build-and-deploy job:
                          1. build web + api images for linux/amd64 (the e2-micro's architecture)
                          2. push to ghcr.io as :<commit-sha> and :latest
                          3. SSH to the server, copy compose files, run infra/deploy.sh <sha>
                          4. deploy.sh pulls the images, restarts, waits for /api/health
```

Every image is tagged with its commit, so any version can be redeployed.

## One-time server setup

1. **Create a Google Cloud account and project.** Sign up at cloud.google.com (a card is needed for identity checks; new accounts get US$300 of credit for 90 days). Create a project, e.g. `taskboard`. Set a **budget alert** (Billing → Budgets & alerts, e.g. US$5) so any unexpected charge emails you.

2. **Create the VM.** Compute Engine → VM instances → Create instance (enable the Compute Engine API if asked):
   - Name `taskboard`, region `us-central1` (or `us-west1` / `us-east1`), any zone.
   - Machine: series **E2**, type **e2-micro**.
   - Boot disk → Change: **Ubuntu 24.04 LTS (x86/64)**, disk type **Standard persistent disk**, size **30 GB**.
   - Firewall: leave HTTP and HTTPS **unticked**. Only SSH (port 22, open by default) is needed, because the Cloudflare tunnel connects outward.
   - Create. Note the **External IP**.

   Or with the `gcloud` CLI:

   ```bash
   gcloud compute instances create taskboard \
     --zone=us-central1-a --machine-type=e2-micro \
     --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud \
     --boot-disk-type=pd-standard --boot-disk-size=30GB
   ```

3. **Set up the server.** Click **SSH** next to the VM in the console (opens a terminal in the browser), then:

   ```bash
   nano setup-server.sh      # paste in the contents of infra/setup-server.sh from GitHub, save (Ctrl+O, Enter, Ctrl+X)
   bash setup-server.sh
   ```

   The repo is private, so the server can't download the file directly; copying it in is simplest. Log out and back in afterwards.

4. **Create `~/taskboard/.env`:**

   ```bash
   cd ~/taskboard && nano .env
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

5. **Create a deploy key** so GitHub Actions can log in. On your own computer:

   ```bash
   ssh-keygen -t ed25519 -f taskboard_deploy -N "" -C deploy
   cat taskboard_deploy.pub         # copy this line
   ```

   On the VM, add that line to `~/.ssh/authorized_keys` (`nano ~/.ssh/authorized_keys`, paste on a new line). Note your VM username with `whoami`. Then, on your computer:

   ```bash
   ssh-keyscan <external-ip>        # copy the output for DEPLOY_KNOWN_HOSTS
   ssh -i taskboard_deploy <vm-user>@<external-ip> 'echo ok'   # should print ok
   ```

   (Adding the key in the VM's file rather than in the console's "SSH keys" field keeps it safe from Google's guest agent, which manages console keys.)

6. **Add GitHub secrets.** In the repo: Settings → Environments → New environment `production`, then add:

   | Secret | Value |
   | --- | --- |
   | `DEPLOY_HOST` | VM's external IP |
   | `DEPLOY_USER` | Your VM username (from `whoami`) |
   | `DEPLOY_SSH_KEY` | Contents of `taskboard_deploy` (the private key) |
   | `DEPLOY_KNOWN_HOSTS` | Output of `ssh-keyscan` |

7. **Turn on deploys.** Settings → Secrets and variables → Actions → Variables → New repository variable `DEPLOY_ENABLED` = `true`. (Until then, the pipeline only runs the tests, so it stays green before the server exists.)

8. **Push to `main`** (or re-run the latest workflow). The pipeline builds and deploys. Watch it under the repo's Actions tab, then set up the tunnel and login wall in [SECURE-ACCESS.md](SECURE-ACCESS.md).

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
free -h               # memory and swap use
docker stats --no-stream   # memory per container
$C exec db pg_dump -U taskboard taskboard > backup.sql   # database backup
```
