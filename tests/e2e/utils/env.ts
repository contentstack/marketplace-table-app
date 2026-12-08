// Environment for the E2E run. Every value comes from .env (or the shell / CI variables);
// nothing environment-specific is kept in the code.
//
// Global setup creates everything else the suite needs (stack, app installation, content type,
// entries) and global teardown deletes it again.
export const REQUIRED_ENV = [
  // Organization the run works in, and a user who can create stacks and install apps in it.
  "CONTENTSTACK_ORGANIZATION_UID",
  "CONTENTSTACK_LOGIN",
  "CONTENTSTACK_PASSWORD",
  // The Contentstack web app the browser logs in to (with https://).
  "APP_HOST_URL",
  // Content Management API host, without https://.
  "BASE_API_URL",
  // Developer Hub API host, without https://.
  "DEVELOPER_HUB_API",
] as const;

// One of these says which Table app to install:
// TABLE_APP_UID installs that listed Marketplace app as it is (teardown only uninstalls it);
// APP_BASE_URL creates a Developer Hub app that points at that Table app build.
export const APP_SOURCE_ENV = ["TABLE_APP_UID", "APP_BASE_URL"] as const;

export const validateEnvironment = (): void => {
  const missing: string[] = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (APP_SOURCE_ENV.every((name) => !process.env[name])) {
    missing.push(APP_SOURCE_ENV.join(" or "));
  }
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables (set them in .env): ${missing.join(", ")}`);
  }
};
