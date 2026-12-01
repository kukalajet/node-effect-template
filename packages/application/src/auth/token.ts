import { Effect } from "effect";

const tokenBytes = 32;

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

// A secret that names a session or a login link: 256 random bits, as hex. Its
// holder is whoever it was given to, so it is stored only as its hash.
const generateToken = Effect.sync(() =>
  toHex(crypto.getRandomValues(new Uint8Array(tokenBytes))),
);

// SHA-256, as hex. Unsalted and fast on purpose: a token is random, not a
// password, so there is nothing to guess.
const hashToken = (token: string) =>
  Effect.promise(() =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
  ).pipe(Effect.map((digest) => toHex(new Uint8Array(digest))));

export { generateToken, hashToken };
