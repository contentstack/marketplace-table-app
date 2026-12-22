import { validateEnvironment } from "./env";
import { RunState, readState } from "./state";

export class TestHelpers {
  static validateEnvironment(): void {
    validateEnvironment();
  }

  static getStateData(): RunState {
    return readState();
  }

  static logTestResult(testName: string, success: boolean, details?: string): void {
    const status = success ? "✅ PASSED" : "❌ FAILED";
    const message = `${status} [${testName}]${details ? ` - ${details}` : ""}`;
    if (success) console.log(message);
    else console.error(message);
  }
}
