import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runChain, verify } from '../../packs/channels/certs';
import { runForward } from '../../packs/channels/forward';
import { runMitm } from '../../packs/channels/mitm';
import { runTls } from '../../packs/channels/tls';
import { MAX_FRAMES } from '../index';
import { CHAIN_INPUT, FORWARD_INPUT, MITM_INPUT, TLS_INPUT, ids, kit, type ChainFrame, type ForwardFrame, type MitmFrame, type TlsFrame } from './channels';

const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the secure-channel previews', () => {
  it('covers the four topics of the pack', () => {
    expect(ids).toEqual(['tls-handshake', 'man-in-the-middle', 'certificate-chain', 'forward-secrecy']);
  });

  it.each(ids)('%s: a short run that draws without an error', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(html).length).toBeLessThanOrEqual(16);
    }
  });

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });
});

describe('the previews come from the topics\' own runs', () => {
  it('tls-handshake: one line per message on the wire, readable ones blue, and the channel ends open', () => {
    const trace = runTls(TLS_INPUT).trace!;
    const frames = kit.frames('tls-handshake') as TlsFrame[];
    const last = frames[frames.length - 1];
    expect(last.rows).toHaveLength(trace.wire.length);
    expect(last.rows.map((row) => row.tone === 'plain')).toEqual(trace.wire.map((record) => record.readable));
    expect(last.rows.map((row) => row.toServer)).toEqual(trace.wire.map((record) => record.from === 'Client'));
    expect(last.at).toBe(trace.wire.length - 1);
    expect(last.open).toBe(trace.outcome === 'open');
    expect(last.open).toBe(true);
    // Nothing is open before the first message, and the messages are sent in order.
    expect(frames[0]).toMatchObject({ at: -1, open: false });
    expect(frames.map((frame) => frame.at)).toEqual(frames.map((_, i) => i - 1));
  });

  it('man-in-the-middle: the last frame shows the four keys of the run, Mallory sharing one with each side', () => {
    const trace = runMitm(MITM_INPUT).trace!;
    const frames = kit.frames('man-in-the-middle') as MitmFrame[];
    const last = frames[frames.length - 1];
    expect(last.keys).toEqual([String(trace.keyAlice), String(trace.malloryKeys!.withAlice), String(trace.malloryKeys!.withBob), String(trace.keyBob)]);
    expect(last.keys[0]).toBe(last.keys[1]);
    expect(last.keys[2]).toBe(last.keys[3]);
    expect(frames[0].keys).toEqual([undefined, undefined, undefined, undefined]);
    // Every message passes through Mallory (party 1), and her own are the red ones.
    const packets = frames.flatMap((frame) => (frame.packet ? [frame.packet] : []));
    expect(packets).toHaveLength(trace.steps.filter((step) => step.row.kind === 'message').length);
    for (const packet of packets) expect(packet.from === 1 || packet.to === 1).toBe(true);
    expect(packets.some((packet) => packet.from === 1 && packet.tone === 'danger')).toBe(true);
  });

  it('certificate-chain: the last frame is the verdict of the check, with every check passed', () => {
    const { chain, site, today, trusted } = CHAIN_INPUT;
    const trace = runChain(CHAIN_INPUT).trace!;
    const frames = kit.frames('certificate-chain') as ChainFrame[];
    const last = frames[frames.length - 1];
    expect(last.verdict).toBe(verify(chain, site, today, trusted));
    expect(last.verdict).toBe('trusted');
    // The chain's certificates and then the root it ended at.
    expect(last.nodes.map((node) => node.id)).toEqual([...chain.map((cert) => cert.id), trace.anchor]);
    expect(last.nodes.every((node) => node.tone === 'done')).toBe(true);
    expect(last.links).toEqual(chain.map(() => 'done'));
    const pips = last.nodes.flatMap((node) => node.pips);
    expect(pips.filter((tone) => tone === 'done')).toHaveLength(trace.steps[trace.steps.length - 1].passed);
    expect(pips.every((tone) => tone === 'done')).toBe(true);
    // Nothing is checked in the first frame.
    expect(frames[0].nodes.flatMap((node) => node.pips).every((tone) => tone === 'faint')).toBe(true);
    expect(frames[0].links.every((tone) => tone === 'idle')).toBe(true);
    // Every frame differs from the one before it, and the checks only ever go up, never past the run's own count.
    const passedIn = (frame: ChainFrame) => frame.nodes.flatMap((node) => node.pips).filter((tone) => tone === 'done').length;
    for (let i = 1; i < frames.length; i++) {
      expect(JSON.stringify(frames[i])).not.toBe(JSON.stringify(frames[i - 1]));
      expect(passedIn(frames[i])).toBeGreaterThanOrEqual(passedIn(frames[i - 1]));
      expect(trace.steps.map((step) => step.passed)).toContain(passedIn(frames[i]));
    }
  });

  it('forward-secrecy: the stolen key opens as many recordings as each run says', () => {
    const rsa = runForward({ ...FORWARD_INPUT, design: 'rsa' }).trace!;
    const dhe = runForward({ ...FORWARD_INPUT, design: 'dhe' }).trace!;
    const frames = kit.frames('forward-secrecy') as ForwardFrame[];
    const last = frames[frames.length - 1];
    expect(last.stolen).toBe(true);
    expect(last.rsa.filter((tone) => tone === 'danger')).toHaveLength(rsa.openedCount);
    expect(last.dhe.filter((tone) => tone === 'danger')).toHaveLength(dhe.openedCount);
    expect(last.rsa).toEqual(['danger', 'danger', 'danger']);
    expect(last.dhe).toEqual(['done', 'done', 'done']);
    // Before anything is sent there is nothing recorded and the key is safe.
    expect(frames[0]).toMatchObject({ rsa: ['faint', 'faint', 'faint'], dhe: ['faint', 'faint', 'faint'], stolen: false });
    // Just before the theft every session is recorded and sealed under both designs.
    const before = frames[FORWARD_INPUT.messages.length];
    expect(before).toMatchObject({ rsa: ['cipher', 'cipher', 'cipher'], dhe: ['cipher', 'cipher', 'cipher'], stolen: false });
  });
});
