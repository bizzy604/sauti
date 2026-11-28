/** Mock TOTP enrolment material (the api generates a per-user secret; 02 §7.3). */
export const TOTP_SECRET = "JBSWY3DPEHPK3PXPSAUTIKE2";
export const RECOVERY_CODES = ["k7qp-2mxa", "r4tz-9bwe", "h2ny-6cfd", "p8ve-3jgu", "w5ls-7dkq", "x9ma-4rhn", "c3fu-8tpz", "m6dk-1yvb"];

/** "JBSW Y3DP EHPK …": groups of four for typing into an authenticator. */
export const formatSecret = (s: string) => s.replace(/(.{4})/g, "$1 ").trim();
