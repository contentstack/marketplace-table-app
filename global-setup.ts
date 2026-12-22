import { chromium } from "@playwright/test";
import { AppLogin } from "./tests/e2e/pages/login";
import { getAuthToken } from "./tests/e2e/utils/pre-installation-setup";
import { validateEnvironment } from "./tests/e2e/utils/env";
import { cleanupRun, provisionRun } from "./tests/e2e/utils/provision";
import { clearState, readState, writeState } from "./tests/e2e/utils/state";

// The base step of every run. It needs only the organization uid and a login
// (CONTENTSTACK_ORGANIZATION_UID, CONTENTSTACK_LOGIN, CONTENTSTACK_PASSWORD): it logs in, then
// creates the stack, the app, its installation, the content type and the entry the specs use.
// Global teardown (tests/e2e/global-teardown.ts) deletes all of it again.
const globalSetup = async () => {
  validateEnvironment();

  const stackEmail = process.env.CONTENTSTACK_LOGIN;
  const stackPassword = process.env.CONTENTSTACK_PASSWORD;

  // Browser login: saves storageState.json for the specs.
  const browser = await chromium.launch();
  const stagLogin = await browser.newPage({
    httpCredentials: {
      username: process.env.BASIC_AUTH_USERNAME || "",
      password: process.env.BASIC_AUTH_PASSWORD || "",
    },
  });
  const loginSetup = new AppLogin(stagLogin);
  await loginSetup.getLoginPage();
  await loginSetup.contentstackLogin(stackEmail, stackPassword);
  await browser.close();

  // API login: the token every setup and teardown call uses.
  const authToken = await getAuthToken();

  // A run that was killed before its teardown leaves its state file behind. Delete what that
  // run created before starting a new one, so stacks and apps do not pile up in the organization.
  const previous = readState();
  if (previous.stackApiKey || previous.appUID || previous.installationId) {
    console.log("Found resources of an unfinished earlier run; deleting them first.");
    const problems = await cleanupRun(previous, authToken);
    problems.forEach((problem) => console.warn(`⚠️ Not deleted from the earlier run: ${problem}`));
  }
  clearState();
  writeState({ authToken });

  try {
    await provisionRun(authToken);
  } catch (error) {
    // Playwright does not run globalTeardown when globalSetup throws, so delete here whatever
    // was created before the failure.
    const problems = await cleanupRun(readState(), authToken);
    problems.forEach((problem) => console.warn(`⚠️ Not deleted after the failed setup: ${problem}`));
    if (problems.length === 0) {
      clearState();
    }
    throw error;
  }
};

export default globalSetup;
