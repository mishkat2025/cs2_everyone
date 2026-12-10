// The graphs both spanning-tree pages offer, so Prim and Kruskal can be
// compared on exactly the same input.

import type { Preset } from './graph';

export const SPANNING_PRESETS: Preset[] = [
  {
    // The example graph of CLRS, figure 23.1, with a to i written as A to I.
    label: 'Textbook example',
    edges: 'A-B:4, A-H:8, B-C:8, B-H:11, C-D:7, C-F:4, C-I:2, D-E:9, D-F:14, E-F:10, F-G:2, G-H:1, G-I:6, H-I:7',
    start: 'A',
    positions: {
      A: [70, 205],
      B: [220, 75],
      C: [400, 75],
      D: [570, 75],
      E: [700, 205],
      F: [570, 335],
      G: [400, 335],
      H: [220, 335],
      I: [310, 205],
    },
  },
  {
    label: 'Negative weights',
    edges: 'A-B:3, A-C:-2, B-C:4, B-D:-1, C-D:5, C-E:2, D-E:-3, D-F:6, E-F:1',
    start: 'A',
    positions: { A: [80, 205], B: [270, 75], C: [270, 335], D: [480, 75], E: [480, 335], F: [690, 205] },
  },
  {
    label: 'Two islands',
    edges: 'A-B:3, B-C:1, A-C:2, C-D:4, D-E:4, E-F:2, D-F:5, G-H:3, H-I:1, G-I:2',
    start: 'A',
    positions: {
      A: [80, 90],
      B: [80, 320],
      C: [230, 205],
      D: [380, 90],
      E: [380, 320],
      F: [500, 205],
      G: [600, 70],
      H: [700, 205],
      I: [600, 340],
    },
  },
  {
    label: 'Wheel',
    edges: 'A-B:5, A-C:4, A-D:6, A-E:3, A-F:7, B-C:2, C-D:8, D-E:1, E-F:9, F-B:6',
    start: 'A',
    positions: { A: [380, 205], B: [380, 55], C: [620, 135], D: [560, 345], E: [200, 345], F: [140, 135] },
  },
];
