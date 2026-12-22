/* eslint-disable prettier/prettier */
import { chromium, test } from "@playwright/test";
import { MarketplaceTable } from "../pages/marketplace-table";
import { readState } from "../utils/state";

let MP;
let stackKey: string | undefined;

let appDetails = {
  entryUID: "",
  freshEntryUID: "",
  contentTypeUID: "",
};

// Global setup (global-setup.ts) has already created the stack, installed the app and created
// the content type and the entry; this only opens the page the tests share.
test.beforeAll(async () => {
  const state = readState();
  if (!state.stackApiKey || !state.contentTypeUID || !state.entryUID) {
    throw new Error("Global setup did not finish: no stack, content type or entry in tests/e2e/.state.json");
  }
  stackKey = state.stackApiKey;
  appDetails.contentTypeUID = state.contentTypeUID;
  appDetails.entryUID = state.entryUID;
  appDetails.freshEntryUID = state.freshEntryUID || state.entryUID;

  const browser = await chromium.launch();
  const context = await browser.newContext({
    storageState: "storageState.json",
    httpCredentials: {
      username: process.env.BASIC_AUTH_USERNAME || "",
      password: process.env.BASIC_AUTH_PASSWORD || "",
    },
  });
  const page = await context.newPage();
  MP = new MarketplaceTable(page);
});

test.describe("Table app operations", () => {
  // These tests share one table: "Basic table operations" opens the entry and sets the iframe,
  // and each later test builds on the previous table state. Run them serially so a failure
  // skips the rest instead of crashing them in a fresh worker with no iframe.
  test.describe.configure({ mode: "serial" });

  test("Basic table operations", async () => {
    await MP.openEntry(appDetails.entryUID, stackKey, appDetails.contentTypeUID); // Navigate to entry page
    await MP.createTable(); // Create a new table
    await MP.addTableContent(); // Add content to the table
    await MP.saveContent(); // Saves table content
    await MP.checkTableContent(); // Check table is properly saved
  });

  test("row operations", async () => {
    await MP.addRowAbove(0); // Add new row above operation
    await MP.checkTableData(["j", "k", "l", "a", "b", "c", "d", "e", "f", "g", "h", "i"]); // check table content after adding new row

    // Add new row below operation
    await MP.addRowBelow(0);
    await MP.checkTableData(["j", "k", "l", "m", "n", "o", "a", "b", "c", "d", "e", "f", "g", "h", "i"]); // check table content add adding new row
  });

  test("column operations", async () => {
    // Add new column to right operation
    await MP.addColumnToRight(0, false);
    await MP.checkTableData([
      "j",
      "p",
      "k",
      "l",
      "m",
      "q",
      "n",
      "o",
      "a",
      "r",
      "b",
      "c",
      "d",
      "s",
      "e",
      "f",
      "g",
      "t",
      "h",
      "i",
    ]); // check table content after adding new column
    await MP.addColumnToLeft(2, false); // Add new column to left operation
    await MP.checkTableData([
      "j",
      "p",
      "u",
      "k",
      "l",
      "m",
      "q",
      "v",
      "n",
      "o",
      "a",
      "r",
      "w",
      "b",
      "c",
      "d",
      "s",
      "x",
      "e",
      "f",
      "g",
      "t",
      "y",
      "h",
      "i",
    ]); // check table content after adding new column
  });

  test("table search operation", async () => {
    await MP.searchValue(); // Search particular keyword
    await MP.checkTableData(["d", "s", "x", "e", "f"]); // check search results
    await MP.clearSearch(); // Clear search filed
    await MP.saveContent(); // Save table content
  });

  test("row column delete operation", async () => {
    await MP.deleteCol(0); // Delete column operation
    await MP.deleteRow(0); // Delete row operation
  });

  test("Add Table header operation", async () => {
    await MP.enableTableHeader(0); // Create new a header for table
  });

  test.skip("ascending and descending operation", async () => {
    await MP.sortAscending(); // Sort ascending operation
    await MP.checkTableData(["a", "q", "b", "c", "d", "s", "e", "f", "g", "t", "h", "i", "m", "r", "n", "o"]);
    await MP.sortDescending(); // Sort descending operation
    await MP.checkTableData(["m", "r", "n", "o", "g", "t", "h", "i", "d", "s", "e", "f", "a", "q", "b", "c"]);
  });

  test("import export table operations", async () => {
    await MP.checkTableExport(); // check table export functionality
    await MP.checkTableImport(); // Check import operation
    await MP.checkTableData(["a", "b", "c", "d", "e", "f", "g", "h", "i"]); // check table content after importing csv file
  });

  test("fullscreen operations", async () => {
    await MP.checkFullscreen(); // Check fullscreen functionality
    await MP.checkTableData(["z", "A", "B", "a", "b", "c", "d", "e", "f", "g", "h", "i"]); // Check table after minimizing the table modal
    await MP.saveContent(); // Save table content
  });

  test("Delete table operations", async () => {
    await MP.deleteTable(); // Delete table from entry
    await MP.saveContent(); // Save table content
  });
});

test.describe("Header Row Edit functionality", () => {
  test("Edit header row cells", async () => {
    await MP.openEntry(appDetails.entryUID, stackKey, appDetails.contentTypeUID);
    await MP.createTable();
    await MP.addTableContent();
    // Click on first cell to make #table-actions visible
    await MP.clickFirstCell();
    await MP.testHeaderRowEdit();
  });

  test("Edit header row with long text and special characters", async () => {
    // Table and header row are already created/enabled from previous test
    // Just open the entry and edit the existing header row
    await MP.openEntry(appDetails.entryUID, stackKey, appDetails.contentTypeUID);
    await MP.initializeIframe();
    await MP.testHeaderRowEditWithLongText();
    await MP.deleteTable(); // Delete table from entry
    await MP.saveContent(); // Save table content
  });
});

test.describe("Column drag-and-drop", () => {
  // MKT-19622: works in full screen but was cancelled in the regular-size field.
  test("Drag a header column in the regular-size field", async () => {
    // The suite sets actionTimeout: 0, so a stuck click or wait would hang forever.
    // Bound every action in this test so it fails with a clear error instead.
    test.setTimeout(3 * 60 * 1000);
    MP.page.setDefaultTimeout(20000);
    try {
      // Its own entry: the header-row tests above leave the shared entry's header row switched on.
      await MP.openEntry(appDetails.freshEntryUID, stackKey, appDetails.contentTypeUID);
      await MP.testColumnDragInRegularField();
    } finally {
      // Always try to remove the table so the next group starts from an empty field.
      try {
        await MP.page.mouse.up().catch(() => undefined);
        await MP.deleteTable();
        await MP.saveContent();
      } catch (e) {
        console.warn("[column-drag] cleanup failed:", (e as Error).message);
      }
      MP.page.setDefaultTimeout(0); // restore the suite default for later tests
    }
  });
});

test.describe("Cell Vertical Scroll functionality", () => {
  test("Cell vertical scroll with long content", async () => {
    await MP.openEntry(appDetails.entryUID, stackKey, appDetails.contentTypeUID);
    await MP.testCellVerticalScroll();
    await MP.deleteTable(); // Delete table from entry
    await MP.saveContent(); // Save table content
  });

  test("Multiple cells with vertical scroll", async () => {
    await MP.openEntry(appDetails.entryUID, stackKey, appDetails.contentTypeUID);
    await MP.testMultipleCellsWithVerticalScroll();
    await MP.deleteTable(); // Delete table from entry
    await MP.saveContent(); // Save table content
  });
});
