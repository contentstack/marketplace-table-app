import {
  Stack,
  createApp,
  createContentType,
  createEntry,
  createStack,
  deleteApp,
  deleteStack,
  getExtensionFieldUid,
  getInstalledApp,
  getStack,
  installApp,
  uninstallApp,
  updateApp,
} from "./pre-installation-setup";
import { RunState, readState, writeState } from "./state";

// Every stack this suite creates starts with this, and teardown deletes no stack without it.
export const STACK_NAME_PREFIX = "table-e2e-";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const firstLine = (error: unknown): string => String((error as Error)?.message ?? error).split("\n")[0];

// e.g. 20261207-143015-4821
const newRunId = (): string => {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  return `${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
};

// Contentstack limits how many stacks an organization can create per minute. Runs that follow
// each other closely (Chrome, Firefox and Safari in the pipeline) can hit it, so wait it out.
const createStackWhenAllowed = async (authToken: string, name: string): Promise<Stack> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await createStack(authToken, name);
    } catch (error) {
      if ((error as { status?: number }).status !== 429 || attempt === 3) {
        throw error;
      }
      console.log(`Stack creation is rate limited; trying again in 65 seconds (attempt ${attempt} of 3).`);
      await sleep(65000);
    }
  }
};

// The app's field shows up in the stack a moment after the install call returns.
// With no locationName (a listed app), the stack's only field extension is used.
const waitForFieldExtension = async (
  authToken: string,
  stackApiKey: string,
  locationName?: string,
): Promise<string> => {
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const uid = await getExtensionFieldUid(authToken, stackApiKey, locationName);
    if (uid) {
      return uid;
    }
    await sleep(3000);
  }
  throw new Error(
    `The installed app's custom field "${locationName ?? "Table"}" did not appear in the stack within 30 seconds`,
  );
};

// The base step of the run: a new stack, a Developer Hub app that points at the Table app
// (APP_BASE_URL), its installation on the stack, and a content type with one entry that has a
// Table field. Each id is saved as soon as its resource exists, so cleanupRun can delete what
// was created even when a later step fails.
export const provisionRun = async (authToken: string): Promise<RunState> => {
  const runId = newRunId();
  const stackName = `${STACK_NAME_PREFIX}${runId}`;
  // Developer Hub allows at most 20 characters in an app name, so the app gets a short unique suffix.
  const appName = `Table E2E ${Date.now().toString(36)}`;

  const stack = await createStackWhenAllowed(authToken, stackName);
  writeState({ stackApiKey: stack.api_key, stackName });
  console.log(`✅ Created stack: ${stackName}`);

  // With TABLE_APP_UID set, install that listed Marketplace app as it is; otherwise create a
  // Developer Hub app that points at APP_BASE_URL.
  const listedAppUID = process.env.TABLE_APP_UID;
  let locationName: string | undefined;
  if (listedAppUID) {
    const installationId = await installApp(authToken, listedAppUID, stack.api_key);
    writeState({ listedAppUID, installationId });
    console.log(`✅ Installed the Marketplace Table app (${listedAppUID}) on the stack`);
  } else {
    const appUID = await createApp(authToken, appName);
    writeState({ appUID });
    await updateApp(authToken, appUID, appName);
    console.log(`✅ Created app: ${appName} -> ${process.env.APP_BASE_URL}`);

    const installationId = await installApp(authToken, appUID, stack.api_key);
    writeState({ installationId });
    console.log(`✅ Installed the app on the stack`);
    locationName = appName;
  }

  const extensionUid = await waitForFieldExtension(authToken, stack.api_key, locationName);
  const contentType = await createContentType(authToken, extensionUid, stack.api_key);
  writeState({ contentTypeUID: contentType.uid });
  const entry = await createEntry(authToken, contentType.uid, stack.api_key);
  writeState({ entryUID: entry.uid });
  // The Table field keeps its header-row setting after its table is deleted, so a test that
  // needs an untouched field gets its own entry.
  const freshEntry = await createEntry(authToken, contentType.uid, stack.api_key, "Drag Test Entry");
  writeState({ freshEntryUID: freshEntry.uid });
  console.log(`✅ Created content type and entries`);

  return readState();
};

// Deletes what provisionRun created: the installation, the app, then the stack (which takes the
// content type and the entry with it). Every step is attempted even when an earlier one fails.
// Returns one line per resource that could not be deleted; empty when everything is gone.
export const cleanupRun = async (state: RunState, authToken: string): Promise<string[]> => {
  const problems: string[] = [];
  const { appUID, listedAppUID, stackApiKey, stackName } = state;
  const installedAppUID = appUID ?? listedAppUID;

  if (installedAppUID) {
    try {
      // Only ever the installation on this run's stack: a listed app has other installations.
      let installationId = state.installationId;
      if (!installationId && stackApiKey) {
        const installations = await getInstalledApp(authToken, installedAppUID);
        const list = (installations?.data ?? []) as Array<{ uid?: string; target?: { uid?: string } }>;
        installationId = list.find((i) => i?.target?.uid === stackApiKey)?.uid;
      }
      if (installationId) {
        await uninstallApp(authToken, installationId);
        console.log(`✅ Uninstalled app installation: ${installationId}`);
      }
    } catch (error) {
      problems.push(`installation of app ${installedAppUID}: ${firstLine(error)}`);
    }
  }

  // Only an app this run created is deleted; a listed Marketplace app is never touched.
  if (appUID) {
    // The app cannot be deleted while its uninstall is still being processed, so allow a few tries.
    let deleteError: unknown;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      try {
        await deleteApp(authToken, appUID);
        deleteError = undefined;
        console.log(`✅ Deleted app: ${appUID}`);
        break;
      } catch (error) {
        deleteError = error;
        await sleep(3000);
      }
    }
    if (deleteError) {
      problems.push(`app ${appUID}: ${firstLine(deleteError)}`);
    }
  }

  if (stackApiKey) {
    try {
      // Ask the server what this api key is before deleting: only a stack this suite created,
      // in the configured organization, is ever deleted.
      const stack = await getStack(authToken, stackApiKey);
      const isOurs =
        !!stackName &&
        stackName.startsWith(STACK_NAME_PREFIX) &&
        stack?.name === stackName &&
        stack?.org_uid === process.env.CONTENTSTACK_ORGANIZATION_UID;
      if (!isOurs) {
        problems.push(`stack "${stack?.name}": not deleted, it is not the stack this run created ("${stackName}")`);
      } else {
        await deleteStack(authToken, stackApiKey);
        console.log(`✅ Deleted stack: ${stackName}`);
      }
    } catch (error) {
      problems.push(`stack "${stackName}": ${firstLine(error)}`);
    }
  }

  return problems;
};
