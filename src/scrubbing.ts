type ChecklyProcess = NodeJS.Process & {
  checklySecrets?: Record<string, string>;
};

export function internalScrubberTest() {
  if ((process as ChecklyProcess).checklySecrets != null) {
    const dynamicKey = "dynamic";
    (process as ChecklyProcess).checklySecrets.CHECKLY_SECRET_SCRUBBER =
      "scrubber-test-value";
    (process as ChecklyProcess).checklySecrets[
      `CHECKLY_SECRET_${dynamicKey.toUpperCase()}`
    ] = "dynamic-scrubber-test-value";
  }
}
