import * as fs from "fs";
import * as path from "path";

// What global setup created for this run. Global setup writes each id as soon as the resource
// exists, the specs read it, and global teardown deletes whatever is listed here.
export interface RunState {
  authToken?: string;
  stackApiKey?: string;
  stackName?: string;
  // A Developer Hub app the run created itself; teardown deletes it.
  appUID?: string;
  // A listed Marketplace app the run installed (TABLE_APP_UID); teardown only uninstalls it.
  listedAppUID?: string;
  installationId?: string;
  contentTypeUID?: string;
  entryUID?: string;
  // A second entry for a test that must start from a field no earlier test has touched.
  freshEntryUID?: string;
}

export const STATE_PATH = path.resolve(process.cwd(), "tests/e2e/.state.json");

export const readState = (): RunState => {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf-8")) as RunState;
  } catch {
    return {};
  }
};

// Merges into the file synchronously, so an id is on disk before the next API call is made.
export const writeState = (partial: RunState): RunState => {
  const next = { ...readState(), ...partial };
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(next, null, 2), "utf-8");
  return next;
};

export const clearState = (): void => {
  fs.rmSync(STATE_PATH, { force: true });
};
