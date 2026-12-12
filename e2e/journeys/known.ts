/**
 * Findings we've looked at and accepted, so they don't come back as new GitHub issues on every run.
 * Match by fingerprint (shown in the report and in the issue) or by kind + a pattern on the message/selector.
 * Always give a reason a newcomer would understand. Remove the entry when the thing is fixed.
 */
export type Known = { fingerprint?: string; kind?: string; match?: RegExp; reason: string };

export const KNOWN: Known[] = [
  // Example:
  // { kind: "small-tap-target", match: /Remove photo/, reason: "28px close button on a thumbnail; the photo itself is the main target." },
];
