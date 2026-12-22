import * as path from "path";
import * as fs from "fs";
import { getAuthToken, logout } from "./utils/pre-installation-setup";
import { cleanupRun } from "./utils/provision";
import { clearState, readState } from "./utils/state";

// Deletes everything global setup created for this run: the app installation, the app and the
// stack (with its content type and entry). Runs after every run, whether the specs passed or not.
async function globalTeardown() {
  const state = readState();
  const dataJsonPath = path.resolve(process.cwd(), "data.json");

  // Prefer a fresh login: the token from setup may be hours old by now. Fall back to it if the
  // login fails, so a hiccup here does not leave the stack behind.
  let authToken = state.authToken;
  let freshToken: string | undefined;
  try {
    freshToken = await getAuthToken();
    authToken = freshToken;
  } catch (e) {
    console.warn(`Teardown login failed, using the token from setup: ${(e as Error).message}`);
  }

  let problems: string[] = [];
  if (state.stackApiKey || state.appUID || state.installationId) {
    if (authToken) {
      problems = await cleanupRun(state, authToken);
    } else {
      problems = ["no auth token available, nothing was deleted"];
    }
  }

  // End the API sessions this run opened.
  for (const token of new Set([state.authToken, freshToken])) {
    if (token) {
      await logout(token).catch(() => undefined);
    }
  }

  fs.rmSync(dataJsonPath, { force: true });

  if (problems.length > 0) {
    // Keep the state file: the next run's setup reads it and tries the deletion again.
    throw new Error(
      `Global teardown could not delete everything this run created:\n  - ${problems.join("\n  - ")}\n` +
        `Stack: "${state.stackName}", app uid: ${state.appUID ?? state.listedAppUID}. Delete them by hand if the next run does not.`,
    );
  }

  clearState();
  console.log("✅ Global teardown complete.");
}

export default globalTeardown;
