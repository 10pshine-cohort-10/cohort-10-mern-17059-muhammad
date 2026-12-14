import { hash, verify, type Options } from '@node-rs/argon2';

// `@node-rs/argon2` exposes Algorithm as an ambient const enum, which cannot be
// accessed with verbatimModuleSyntax enabled. 2 is Algorithm.Argon2id.
// OWASP-recommended Argon2id baseline: 19 MiB memory, 2 iterations, 1 lane.
const argon2Options: Options = {
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export async function hashPassword(password: string): Promise<string> {
  return hash(password, argon2Options);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  return verify(passwordHash, password);
}
