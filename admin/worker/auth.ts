import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./auth-schema.ts";
import { googleAllowed } from "./access.ts";

export interface Env {
  DB: D1Database;
  APP_ORIGIN: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  BETTER_AUTH_SECRET: string;
  ADMIN_EMAILS: string;
  DATO_READ_TOKEN: string;
  DATO_WRITE_TOKEN: string;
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
      validateUserInfo({ source }) {
        if (
          source.method !== "oauth" ||
          !googleAllowed(
            env.ADMIN_EMAILS,
            source.oauth?.providerId,
            source.oauth?.profile,
          )
        ) {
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
