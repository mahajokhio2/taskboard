# Secure access: Cloudflare Tunnel and sign-in

## How it works

```
Browser ──HTTPS──> Cloudflare edge ──(tunnel, opened outward by cloudflared)──> Nginx (web) ──> API ──> Postgres
                   https://<words>.trycloudflare.com                            all inside Docker on the VM
```

1. **The tunnel.** The `cloudflared` container on the server makes an **outbound** connection to Cloudflare. Visitors reach the app only through Cloudflare, over HTTPS. The server has **no open web port**: the `web` container listens only on the server's own `127.0.0.1`, and the cloud firewall allows only SSH.
2. **Authentication.** Every page and API route except sign-in needs an account. Public sign-up is **switched off** in production (`ALLOW_REGISTRATION=false`), so only accounts the owner creates on the server can sign in. Passwords are hashed with bcrypt, the login cookie is httpOnly and Secure, and sign-in attempts are rate-limited per visitor IP.
3. **Board access.** A signed-in user sees only boards they own or were invited to (anything else returns 403).

### Which tunnel, and why

| Option | What you get | Cost |
| --- | --- | --- |
| **Quick tunnel (used here)** | A random `https://<words>.trycloudflare.com` address. No Cloudflare account or domain. | Free |
| Named tunnel + Cloudflare Access (production upgrade) | Your own domain, a fixed address, and a login wall **at Cloudflare** (only allow-listed emails get a one-time code), so strangers never reach the app at all | Free plan for up to 50 users, plus a domain (about $10 a year) |

The quick tunnel meets the brief (a tunnel, plus authentication so the app isn't open to the public) at no cost. Its limits, stated honestly: the address is random and **changes whenever the `cloudflared` container is recreated** (a normal deploy doesn't recreate it), Cloudflare offers it for testing with no uptime guarantee, and anyone with the address can see the sign-in page, though they can't get past it. For a real team I'd use the named tunnel with Cloudflare Access (below).

## Set it up (quick tunnel)

The `cloudflared` service is in `docker-compose.prod.yml` and starts with every deploy. On the server:

1. In `~/taskboard/.env`, set `ALLOW_REGISTRATION=false` (production also defaults to `false` if the line is missing).
2. Restart: `cd ~/taskboard && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`.
3. Read the address:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml logs cloudflared | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com'
   ```

## Managing access

Accounts are created from the server's command line (the password is typed at a hidden prompt, so it never lands in shell history or chat):

```bash
cd ~/taskboard
C="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

# Create an account
$C exec api node dist/src/cli/set-user.js person@example.com "Their Name"

# Change any account's password (for example the demo account's)
$C exec api node dist/src/cli/set-user.js demo@taskboard.dev
```

| To | Do this |
| --- | --- |
| Let someone in | Create an account for them with `set-user.js`, then invite them to a board from the board's members panel |
| Remove someone | Delete their account (they can do it from Account settings), or change their password with `set-user.js` |
| Reopen public sign-up | `ALLOW_REGISTRATION=true` in `.env`, then restart |
| Get a new tunnel address | `$C up -d --force-recreate cloudflared`, then read the log again |

## Proving unauthorised users can't get in

1. **No direct route to the server:** `curl -m 5 http://<server-ip>` times out, because no web port is open. Only the tunnel reaches the app.
2. **A stranger can't sign up:** open the tunnel address in a private window and go to `/register`. The page says sign-up is closed, and submitting the form returns *"Sign-up is disabled"* (HTTP 403).
3. **A wrong password is refused:** sign in with a real email and a wrong password: *"Incorrect email or password"*. After 20 attempts in 15 minutes, that visitor's IP is blocked for the rest of the window.
4. **No data without signing in:** `curl -i https://<tunnel-address>/api/boards` returns `401`.
5. **Signed in, but not a member:** opening someone else's board returns 403. An automated test checks this on every push (`api/test/boards.test.ts`).

## Production upgrade: named tunnel + Cloudflare Access

1. Add a domain to Cloudflare and open **Zero Trust** (Free plan).
2. **Networks → Tunnels → Create a tunnel** (Cloudflared), name it `taskboard`, copy the token.
3. In the server's `.env`:

   ```env
   CLOUDFLARED_COMMAND=tunnel --no-autoupdate run
   CLOUDFLARE_TUNNEL_TOKEN=<token>
   ```

4. Add a **public hostname**, for example `board.<your-domain>`, with service `HTTP` and URL `web:80`.
5. **Access → Applications → Add → Self-hosted** for that hostname, with an **Allow** policy listing the permitted emails and the **One-time PIN** login method.
6. Restart with `$C up -d`. Now strangers are stopped at Cloudflare before reaching the server, and the app's own sign-in is a second layer.
