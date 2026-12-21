# Secure access: Cloudflare Tunnel and Access

The deployed app has two layers of protection:

1. **Cloudflare Access** stands in front of the URL. Only people whose email is on the allow list get a one-time login code. Everyone else is stopped at Cloudflare and never reaches the server.
2. **The app's own login** then decides which boards each person can see.

The server itself has no public web ports. The `cloudflared` container makes an outbound connection to Cloudflare, and all traffic arrives through that tunnel.

## Set up the tunnel

1. Add your domain to a free Cloudflare account (Cloudflare walks you through changing the domain's nameservers).
2. Open **Zero Trust** in the Cloudflare dashboard and choose the Free plan.
3. Go to **Networks → Tunnels → Create a tunnel**, choose **Cloudflared**, and name it `taskboard`.
4. Copy the tunnel token from the install command shown (the long string after `--token`). Put it in the server's `.env` as `CLOUDFLARE_TUNNEL_TOKEN`, and add the line `COMPOSE_PROFILES=tunnel` so the `cloudflared` container starts. Don't commit either.
5. Add a **public hostname**: subdomain `board`, your domain, service type `HTTP`, URL `web:80`. (`web` is the container name inside Docker Compose.)
6. Deploy (push to `main`, or run `deploy.sh` on the server). The tunnel shows as **Healthy** in the dashboard.

## Put Access in front of it

1. In Zero Trust, go to **Access → Applications → Add an application → Self-hosted**.
2. Application domain: `board.<your-domain>`.
3. Add a policy named `Allowed people`, action **Allow**, rule **Emails** with the addresses allowed in (for example yours and the interviewers'). Or use **Emails ending in** for a whole company domain.
4. Login method: **One-time PIN** (emailed code, no extra setup).
5. Save.

## Managing access

| To | Do this |
| --- | --- |
| Let someone in | Add their email to the Access policy |
| Remove someone | Remove their email; their session ends when it expires (24 hours by default, adjustable) |
| Stop new app sign-ups | Set `ALLOW_REGISTRATION=false` in `.env` and redeploy |
| See who logged in | Zero Trust → Logs → Access |

## Proving unauthorised users can't get in

1. **Not on the allow list:** open `https://board.<your-domain>` in a private window and enter an email that isn't allowed. Cloudflare doesn't send a code, and the app never loads.
2. **No direct route to the server:** `curl http://<server-ip>` times out, because no web port is open.
3. **Allowed through Cloudflare but not signed in to the app:** the API refuses data.

   ```bash
   curl -i https://board.<your-domain>/api/boards   # from an allowed session without the app cookie → 401
   ```

4. **Signed in but not a board member:** opening another person's board URL shows "you don't have access", and the API returns 403. An automated test checks this on every push (`api/test/boards.test.ts`).

## Free alternative without a domain: Tailscale

If you don't want to buy a domain, [Tailscale](https://tailscale.com) (free personal plan) gives the same "not publicly reachable" result. Install Tailscale on the server and on each allowed device, and the app is reachable only from devices in your tailnet. To give an interviewer access, share the server with their Tailscale account.
