import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./auth-schema.ts";
import { roleFor } from "./members.ts";

export interface Env {
  CATALOG_MEDIA?: R2Bucket;
  DB: D1Database;
  APP_ORIGIN: string;
  PAGES_ORIGIN?: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  BETTER_AUTH_SECRET: string;
  ADMIN_EMAILS: string;
}

export function configured(env: Env) {
  return !!(
    env.APP_ORIGIN &&
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.BETTER_AUTH_SECRET?.length >= 32 &&
    env.ADMIN_EMAILS?.trim()
  );
}

export function createAuth(env: Env) {
  return betterAuth({
    appName: "Szegedkerítés Admin",
    baseURL: env.APP_ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.APP_ORIGIN],
    database: drizzleAdapter(drizzle(env.DB, { schema }), {
      schema,
      provider: "sqlite",
      transaction: false,
    }),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: "select_account",
      },
    },
    user: {
      async validateUserInfo({ source }) {
        const profile = source.method==="oauth" && source.oauth?.providerId==="google" ? source.oauth.profile as Record<string,unknown> | undefined : undefined;
        if(typeof profile?.email!=="string" || !await roleFor(env,{email:profile.email,emailVerified:profile.email_verified===true})) {
          return {
            error: "access_denied",
            errorDescription: "Nincs hozzáférés.",
          };
        }
      },
    },
    account: {
      encryptOAuthTokens: true,
      updateAccountOnSignIn: false,
      storeStateStrategy: "database",
      accountLinking: { enabled: false, disableImplicitLinking: true },
    },
    session: {
      expiresIn: 28800,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: true, storage: "database" },
    advanced: {
      useSecureCookies: env.APP_ORIGIN.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    onAPIError: { errorURL: env.APP_ORIGIN + "/" },
    logger: { disabled: true },
    telemetry: { enabled: false },
  });
}
