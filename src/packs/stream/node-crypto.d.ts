// The one piece of Node's crypto module that trace.test.ts uses to cross-check ChaCha20. The project has no
// Node type definitions (the site runs in the browser), so this declares just that function for the tests.

declare module 'node:crypto' {
  interface StreamCipher {
    update(data: Uint8Array): Uint8Array;
    final(): Uint8Array;
  }
  export function createCipheriv(algorithm: string, key: Uint8Array, iv: Uint8Array): StreamCipher;
}
