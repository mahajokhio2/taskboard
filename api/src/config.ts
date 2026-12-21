import type { SignOptions } from "jsonwebtoken";

// All settings come from environment variables, so no secret lives in the code.
const env = process.env;
const nodeEnv = env.NODE_ENV ?? "development";

function required(name: string, devFallback?: string): string {
  const value = env[name] ?? (nodeEnv === "production" ? undefined : devFallback);
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export const config = {
  nodeEnv,
  port: Number(env.PORT ?? 4000),
  databaseUrl: required("DATABASE_URL"),
  // The dev fallback keeps local setup easy; production refuses to start without a real secret.
  jwtSecret: required("JWT_SECRET", "dev-only-insecure-secret"),
  jwtExpiresIn: (env.JWT_EXPIRES_IN ?? "7d") as SignOptions["expiresIn"],
  // Origin allowed to call the API cross-site (the Vite dev server). In Docker, Nginx serves both on one origin.
  corsOrigin: env.CORS_ORIGIN ?? "http://localhost:5173",
  // Only send the login cookie over HTTPS. Turn on in production (behind Cloudflare).
  cookieSecure: env.COOKIE_SECURE === "true",
  // Set to "false" to stop public sign-ups once your team has accounts.
  allowRegistration: env.ALLOW_REGISTRATION !== "false",
  // Show the demo account's email and password on the sign-in page. Turn off on a public URL.
  showDemoLogin: env.SHOW_DEMO_LOGIN !== "false",
  // How many proxies sit in front of the API (Nginx = 1; Cloudflare tunnel + Nginx = 2), so the
  // rate limiter sees each visitor's real IP address instead of the proxy's.
  trustProxyHops: Number(env.TRUST_PROXY_HOPS ?? 1),
  // Sign-in / sign-up attempts allowed per IP address per 15 minutes.
  authRateLimit: Number(env.AUTH_RATE_LIMIT ?? 20),
};
