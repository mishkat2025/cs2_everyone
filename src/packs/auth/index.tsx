// The authentication pack: one-time codes, JSON Web Tokens, a timing attack
// on a token check, and replay attacks with their defences.

import type { PackTopic } from '../../topic';
import { JwtPage } from './JwtPage';
import { ReplayPage } from './ReplayPage';
import { TimingPage } from './TimingPage';
import { TotpPage } from './TotpPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'totp',
    name: 'One-time codes (TOTP)',
    group: 'Authentication',
    summary: 'The six digits of an authenticator app: a shared secret and the clock go through HMAC-SHA1 and are cut down to a code that changes every 30 seconds.',
    keywords: 'totp hotp two-factor 2fa mfa authenticator app one-time password rfc 6238 rfc 4226 hmac-sha1 dynamic truncation',
    render: () => <TotpPage />,
  },
  {
    id: 'jwt',
    name: 'JSON Web Tokens',
    group: 'Authentication',
    summary: 'A login token in three parts: header, payload and an HMAC signature. Edit the payload and the signature stops matching; see the classic mistakes that let forgeries in.',
    keywords: 'jwt json web token bearer token hs256 hmac-sha256 base64url alg none weak key exp expiry claims rfc 7519 rfc 7515',
    render: () => <JwtPage />,
  },
  {
    id: 'timing-attack',
    name: 'Timing attack',
    group: 'Authentication',
    summary: 'A token check that stops at the first wrong byte answers a little later when more of the guess is right. Time it and the secret falls one byte at a time.',
    keywords: 'timing attack side channel constant time comparison compare_digest early exit token password check leak',
    render: () => <TimingPage />,
  },
  {
    id: 'replay-attack',
    name: 'Replay attacks and nonces',
    group: 'Authentication',
    summary: 'An eavesdropper records a valid message and sends it again. A fresh random challenge, a timestamp or a counter makes each message usable only once.',
    keywords: 'replay attack playback nonce challenge response timestamp counter freshness mac hmac key fob eavesdropper',
    render: () => <ReplayPage />,
  },
];
