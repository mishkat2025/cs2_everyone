// The web attack and memory safety topics: SQL injection, cross-site
// scripting, cross-site request forgery and the buffer overflow.

import type { PackTopic } from '../../topic';
import { CsrfPage } from './CsrfPage';
import { OverflowPage } from './OverflowPage';
import { SqlInjectionPage } from './SqlInjectionPage';
import { XssPage } from './XssPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'sql-injection',
    name: 'SQL injection',
    group: 'Web attacks',
    summary:
      'A login form that glues your input into a database query lets you rewrite the query. Watch a quote mark log in without a password, then watch placeholders stop it.',
    keywords: 'sqli injection database query login bypass prepared statement parameterised placeholder owasp',
    render: () => <SqlInjectionPage />,
  },
  {
    id: 'xss',
    name: 'Cross-site scripting',
    group: 'Web attacks',
    summary:
      "A comment pasted into a page as it was typed can carry a script that runs in every reader's browser. Watch it steal a session, then watch escaping turn it into text.",
    keywords: 'xss cross site scripting script injection html escape escaping content security policy csp cookie session owasp',
    render: () => <XssPage />,
  },
  {
    id: 'csrf',
    name: 'Cross-site request forgery',
    group: 'Web attacks',
    summary:
      'Another site can make your browser send a request to your bank, and the browser attaches your bank cookie. Watch a forged transfer, then stop it with a token or SameSite.',
    keywords: 'csrf xsrf cross site request forgery session riding cookie samesite lax strict token origin forged bank transfer owasp',
    render: () => <CsrfPage />,
  },
  {
    id: 'buffer-overflow',
    name: 'Buffer overflow',
    group: 'Memory safety',
    summary:
      'A copy into an 8-byte buffer that never checks the end runs on into the return address. Watch it send a program somewhere else, then stop it with a bounds check or a canary.',
    keywords: 'buffer overflow overrun stack smashing return address canary stack protector strcpy gets bounds check memory safety c',
    render: () => <OverflowPage />,
  },
];
