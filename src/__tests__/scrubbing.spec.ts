import { internalScrubberTest } from "../scrubbing";

type ChecklyProcess = NodeJS.Process & {
  checklySecrets?: Record<string, string>;
};

describe("scrubbing", () => {
  let originalProcess: NodeJS.Process;

  beforeEach(() => {
    originalProcess = Object.assign({}, process); // Preserve original process object
  });

  afterEach(() => {
    // Restore original process
    Object.keys(process).forEach((key) => {
      delete (process as ChecklyProcess)[key];
    });
    Object.assign(process, originalProcess);
  });

  const setupChecklySecrets = () => {
    Object.defineProperty(process, "checklySecrets", {
      value: {
        CHECKLY_SECRET_EXISTING: "existing-value",
      },
      writable: true,
      configurable: true,
      enumerable: true,
    });
  };

  describe("scrubberTest", () => {
    it("should add CHECKLY_SECRET_SCRUBBER when checklySecrets exists", () => {
      // Setup
      setupChecklySecrets();

      // Execute
      internalScrubberTest();

      // Assert
      expect(
        (process as ChecklyProcess).checklySecrets?.CHECKLY_SECRET_SCRUBBER
      ).toBe("scrubber-test-value");
    });

    it("should add CHECKLY_SECRET_DYNAMIC with uppercase dynamic key", () => {
      // Setup
      setupChecklySecrets();

      // Execute
      internalScrubberTest();

      // Assert
      expect(
        (process as ChecklyProcess).checklySecrets?.CHECKLY_SECRET_DYNAMIC
      ).toBe("dynamic-scrubber-test-value");
    });

    it("should not throw error when checklySecrets does not exist", () => {
      // Setup
      setupChecklySecrets();
      (process as ChecklyProcess).checklySecrets = undefined;

      // Execute & Assert
      expect(() => internalScrubberTest()).not.toThrow();
      expect((process as ChecklyProcess).checklySecrets).toBeUndefined();
    });

    it("should preserve existing checklySecrets values", () => {
      // Setup
      setupChecklySecrets();

      // Execute
      internalScrubberTest();

      // Assert
      expect(
        (process as ChecklyProcess).checklySecrets?.CHECKLY_SECRET_EXISTING
      ).toBe("existing-value");
      expect(
        (process as ChecklyProcess).checklySecrets?.CHECKLY_SECRET_SCRUBBER
      ).toBe("scrubber-test-value");
      expect(
        (process as ChecklyProcess).checklySecrets?.CHECKLY_SECRET_DYNAMIC
      ).toBe("dynamic-scrubber-test-value");
    });
  });
});
