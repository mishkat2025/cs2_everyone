import { describe, expect, it } from 'vitest';
import { base64, fromBase64, fromHex, hmacSha1, hmacSha256, sha1, sha256, toHex, utf8 } from './hash';

describe('hash helpers', () => {
  it('SHA-256 matches the official test vectors', () => {
    expect(toHex(sha256(utf8('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(toHex(sha256(utf8('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(toHex(sha256(utf8('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('SHA-1 matches the official test vectors', () => {
    expect(toHex(sha1(utf8('')))).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(toHex(sha1(utf8('abc')))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(toHex(sha1(utf8('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '84983e441c3bd26ebaae4aa1f95129e5e54670f1',
    );
  });

  it('HMAC matches RFC 4231 and RFC 2202', () => {
    const key = fromHex('0b'.repeat(20));
    expect(toHex(hmacSha256(key, utf8('Hi There')))).toBe('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7');
    expect(toHex(hmacSha256(utf8('Jefe'), utf8('what do ya want for nothing?')))).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
    expect(toHex(hmacSha1(key, utf8('Hi There')))).toBe('b617318655057264e28bc0b6fb378c8ef146be00');
    // A key longer than one block is hashed first.
    expect(toHex(hmacSha256(fromHex('aa'.repeat(131)), utf8('Test Using Larger Than Block-Size Key - Hash Key First')))).toBe(
      '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
    );
  });

  it('Base64 matches RFC 4648 and round-trips', () => {
    expect(base64(utf8('foobar'))).toBe('Zm9vYmFy');
    expect(base64(utf8('foob'))).toBe('Zm9vYg==');
    expect(base64(utf8('fo'))).toBe('Zm8=');
    expect(base64(new Uint8Array([251, 255]), true)).toBe('-_8');
    for (const text of ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar']) {
      expect(new TextDecoder().decode(fromBase64(base64(utf8(text))))).toBe(text);
      expect(new TextDecoder().decode(fromBase64(base64(utf8(text), true)))).toBe(text);
    }
  });
});
