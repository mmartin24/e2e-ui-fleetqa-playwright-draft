// Ported from the Cypress helper `isRancherVersionAtLeast` in
// repos/fleet-e2e/tests/cypress/support/commands.ts

/** Throws when the given environment variable is unset or empty. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing env var: ${name}`);
  }
  return value;
}

/** Returns the RANCHER_VERSION env var, or empty string when unset. */
export function rancherVersion(): string {
  return process.env.RANCHER_VERSION ?? '';
}

/**
 * Returns true when the Rancher minor version is >= `minor`.
 *
 * Parses a `/2.<minor>` token from the version string. Examples that
 * match: `head/2.16`, `prime/2.15.3`. Non-matching: `v2.16-head`,
 * `2.16`.
 * An empty or unparsable version returns false.
 *
 * Ported from the Cypress helper `isRancherVersionAtLeast`.
 */
export function rancherAtLeast(minor: number): boolean {
  const version = rancherVersion();
  if (!version) return false;

  const match = version.match(/\/2\.(\d+)/);
  if (!match) return false;

  return parseInt(match[1], 10) >= minor;
}

/**
 * Returns true when the Rancher version is 2.12 or above.
 *
 * Matches the same patterns as the Cypress helper
 * `supported_versions_212_and_above`: `prime/2.15.3`, `head/2.16`, etc.
 * An empty version returns false.
 *
 * Ported from the Cypress helper `supported_versions_212_and_above`.
 */
export function supportsAppBundles(): boolean {
  const version = rancherVersion();
  if (!version) return false;

  const regexes = [
    /^(prime|prime-optimus|prime-optimus-alpha|prime-alpha|prime-rc|alpha)\/2\.(1[2-9]|[2-9]\d+)(\..*)?$/,
    /^head\/2\.(1[2-9])$/,
  ];

  return regexes.some((r) => r.test(version));
}
