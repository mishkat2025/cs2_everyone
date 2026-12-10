// A quicker SHA-256 for the password pages, which hash tens of thousands of
// short strings (every link of a rainbow table, every round of a slow hash).
//
// It gives exactly the same answers as sha256 in src/lib/hash.ts (the tests
// check this), but it works on one reusable block of memory instead of making
// new arrays for every call. Also here: PBKDF2, the standard way to turn a
// fast hash into a deliberately slow one.

import { hmacSha256, sha256 } from '../../lib/hash';

const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const IV = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);

/** The 64 words of the message schedule. The caller fills the first 16 with one block. */
const W = new Int32Array(64);

/** One round of SHA-256's outer loop: mixes the block sitting in W[0..15] into `state`. */
function compress(state: Int32Array) {
  for (let t = 16; t < 64; t++) {
    const x = W[t - 15];
    const y = W[t - 2];
    const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
    const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
    W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
  }
  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];
  let e = state[4];
  let f = state[5];
  let g = state[6];
  let h = state[7];
  for (let t = 0; t < 64; t++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[t] + W[t]) | 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) | 0;
  }
  state[0] = (state[0] + a) | 0;
  state[1] = (state[1] + b) | 0;
  state[2] = (state[2] + c) | 0;
  state[3] = (state[3] + d) | 0;
  state[4] = (state[4] + e) | 0;
  state[5] = (state[5] + f) | 0;
  state[6] = (state[6] + g) | 0;
  state[7] = (state[7] + h) | 0;
}

/**
 * Puts `bytes` into W as the last block of a message: the bytes, a 1 bit,
 * zeros, then the length of the whole message in bits. `before` is how many
 * bytes were hashed in earlier blocks. Only for up to 55 bytes.
 */
function loadFinalBlock(bytes: ArrayLike<number>, before: number) {
  W.fill(0, 0, 16);
  const n = bytes.length;
  for (let i = 0; i < n; i++) W[i >> 2] |= bytes[i] << (24 - 8 * (i & 3));
  W[n >> 2] |= 0x80 << (24 - 8 * (n & 3));
  W[15] = (before + n) * 8;
}

function stateToBytes(state: Int32Array): Uint8Array {
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    out[4 * i] = state[i] >>> 24;
    out[4 * i + 1] = (state[i] >>> 16) & 255;
    out[4 * i + 2] = (state[i] >>> 8) & 255;
    out[4 * i + 3] = state[i] & 255;
  }
  return out;
}

const scratch = new Int32Array(8);

/** SHA-256 of some bytes. Short messages (up to 55 bytes) take the quick path. */
export function fastSha256(bytes: Uint8Array): Uint8Array {
  if (bytes.length > 55) return sha256(bytes);
  scratch.set(IV);
  loadFinalBlock(bytes, 0);
  compress(scratch);
  return stateToBytes(scratch);
}

/**
 * The first three bytes of SHA-256 of a short piece of plain ASCII text, as
 * one number from 0 to 16,777,215. This is the "short hash" of the rainbow
 * table page: a real hash, cut down so that it fits in a picture.
 */
export function shortHash(text: string): number {
  if (text.length > 55) return shortHashOfBytes(new TextEncoder().encode(text));
  W.fill(0, 0, 16);
  const n = text.length;
  for (let i = 0; i < n; i++) {
    const code = text.charCodeAt(i);
    // Anything outside ASCII takes more than one byte, so it goes the careful way.
    if (code > 127) return shortHashOfBytes(new TextEncoder().encode(text));
    W[i >> 2] |= code << (24 - 8 * (i & 3));
  }
  W[n >> 2] |= 0x80 << (24 - 8 * (n & 3));
  W[15] = n * 8;
  scratch.set(IV);
  compress(scratch);
  return scratch[0] >>> 8;
}

function shortHashOfBytes(bytes: Uint8Array): number {
  const digest = fastSha256(bytes);
  return (digest[0] << 16) | (digest[1] << 8) | digest[2];
}

/**
 * PBKDF2 with HMAC-SHA-256 (RFC 8018), giving 32 bytes. The password is put
 * through `rounds` rounds of keyed hashing, each fed by the one before, and
 * the results are XORed together. More rounds make every guess cost more.
 */
export function pbkdf2(password: Uint8Array, salt: Uint8Array, rounds: number): Uint8Array {
  // The quick path below assumes the salt fits in one block with room for padding.
  if (salt.length > 51) return pbkdf2Plain(password, salt, rounds);

  // HMAC hashes (key ⊕ ipad) then the message, and (key ⊕ opad) then that result.
  // Both key blocks stay the same for every round, so they are mixed in once.
  const key = new Uint8Array(64);
  key.set(password.length > 64 ? sha256(password) : password);
  const inner = new Int32Array(IV);
  const outer = new Int32Array(IV);
  for (let i = 0; i < 16; i++) {
    const word = (key[4 * i] << 24) | (key[4 * i + 1] << 16) | (key[4 * i + 2] << 8) | key[4 * i + 3];
    W[i] = word ^ 0x36363636;
  }
  compress(inner);
  for (let i = 0; i < 16; i++) {
    const word = (key[4 * i] << 24) | (key[4 * i + 1] << 16) | (key[4 * i + 2] << 8) | key[4 * i + 3];
    W[i] = word ^ 0x5c5c5c5c;
  }
  compress(outer);

  const u = new Int32Array(8);
  const total = new Int32Array(8);
  const state = new Int32Array(8);

  /** Loads the 32 bytes held in `u` as the last block after one 64-byte key block. */
  const loadU = () => {
    for (let i = 0; i < 8; i++) W[i] = u[i];
    W[8] = 0x80000000 | 0;
    for (let i = 9; i < 15; i++) W[i] = 0;
    W[15] = (64 + 32) * 8;
  };

  // Round 1: the message is the salt followed by the block number 1 as four bytes.
  const first = new Uint8Array(salt.length + 4);
  first.set(salt);
  first[salt.length + 3] = 1;
  state.set(inner);
  loadFinalBlock(first, 64);
  compress(state);
  u.set(state);
  state.set(outer);
  loadU();
  compress(state);
  u.set(state);
  total.set(u);

  // Every later round: the message is the result of the round before.
  for (let round = 1; round < rounds; round++) {
    state.set(inner);
    loadU();
    compress(state);
    u.set(state);
    state.set(outer);
    loadU();
    compress(state);
    u.set(state);
    for (let i = 0; i < 8; i++) total[i] ^= u[i];
  }
  return stateToBytes(total);
}

/** The same thing written straight from the definition, for salts too long for the quick path. */
function pbkdf2Plain(password: Uint8Array, salt: Uint8Array, rounds: number): Uint8Array {
  const first = new Uint8Array(salt.length + 4);
  first.set(salt);
  first[salt.length + 3] = 1;
  let u = hmacSha256(password, first);
  const total = u.slice();
  for (let round = 1; round < rounds; round++) {
    u = hmacSha256(password, u);
    for (let i = 0; i < 32; i++) total[i] ^= u[i];
  }
  return total;
}
