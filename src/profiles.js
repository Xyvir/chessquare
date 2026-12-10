// The whole design lives here.
//
// ONE shell. It is a single tube, turned inside-out. The material comes up the
// outside, rolls over the crest at the top, and goes back down the inside. The
// column pushes the crest up and down.
//
// A cutout is a closed slot cut in the wall, with a lid in it. The lid is
// always there, so the slot is always part of the wall. The lid is held flat
// by the straight wall, and it lifts only in the bend at the crest. That is the
// whole trick: a lid stands out only while the crest is on its slot.
//
// A lid at arc h starts to show when the column reaches h, is fully out at
// h + len, and lies back down over `travel` mm after that. So the piece reads
// best when the column is about h + 0.75 * len. Nothing is cumulative.
//
// profile: [height mm, outer radius mm]. One smooth curve. This is the wall.
// flaps:   [arc mm, span deg, length mm, splay deg, angle round deg]
//          arc     where the hinged edge of the slot sits, measured up the
//                  outside from the board. It starts to show at that height.
//          span    width of the window
//          length  length of the lid along the wall. A short lid gives a
//                  narrow band of heights. A long lid gives a wide band.
//          splay   how far it stands out when it is in the crest, degrees
//          round   where it sits around the tube

export const TILE = 58;      // mm, one board square
export const SHELL_H = 70;   // mm, the longest piece sets the tube

// Sheet left inside the tube when the piece is at full height. A small number
// puts the free end near the top, so the rod does not stick out far. A large
// number makes the well deeper and the rod longer.
export const INNER_TAIL = 8;

export const DETENTS = [
  { label: 'Empty', h: 0 },
  { label: 'Pawn', h: 26 },
  { label: 'Knight', h: 38 },
  { label: 'Rook', h: 48 },
  { label: 'Bishop', h: 56 },
  { label: 'King', h: 63 },
  { label: 'Queen', h: 70 },
];

export const shell = {
  baseR: 20,
  pawnH: 26,          // the ring finishes its move at this height
  height: SHELL_H,
  innerTail: INNER_TAIL,
  colour: 0xe6ddcc,

  // One gentle taper from the foot to the top. No ribs, no hills, no valleys:
  // the wall is only there to carry the hairs.
  profile: [
    [0, 20.0], [10, 17.2], [20, 15.6], [30, 14.6],
    [40, 13.9], [50, 13.3], [60, 12.8], [70, 12.4],
  ],

  // Each group makes a row of hairs. The row sits at s, spreads over `span`
  // degrees around `th`, and has `n` hairs of length `len` at splay `splay`.
  // shape 'peak' makes the hairs longest in the middle of the row.
  hairGroups: [
    // --- pawn at 34mm: no hairs. The pawn is a plain round top. -----------

    // --- knight: the nose, on one side only, long and pointed -------------
    { piece: 'knight', s: 33.5, th: 0, span: 70, n: 15, len: 15, splay: 82, shape: 'peak', thick: 1.3 },

    // --- rook: four square blocks, set in a plus --------------------------
    { piece: 'rook', s: 43.5, th: 0, span: 34, n: 9, len: 14, splay: 8, thick: 1.9 },
    { piece: 'rook', s: 43.5, th: 90, span: 34, n: 9, len: 14, splay: 8, thick: 1.9 },
    { piece: 'rook', s: 43.5, th: 180, span: 34, n: 9, len: 14, splay: 8, thick: 1.9 },
    { piece: 'rook', s: 43.5, th: 270, span: 34, n: 9, len: 14, splay: 8, thick: 1.9 },

    // --- bishop: two triangles face to face, like a mitre or a fish mouth --
    { piece: 'bishop', s: 51.5, th: 45, span: 130, n: 15, len: 17, splay: 58, shape: 'tri', thick: 1.4 },
    { piece: 'bishop', s: 51.5, th: 225, span: 130, n: 15, len: 17, splay: 58, shape: 'tri', thick: 1.4 },

    // --- king: a cross, two tall arms and a ring --------------------------
    { piece: 'king', s: 58.5, th: 0, span: 26, n: 8, len: 15, splay: 20, thick: 1.6 },
    { piece: 'king', s: 58.5, th: 180, span: 26, n: 8, len: 15, splay: 20, thick: 1.6 },
    { piece: 'king', s: 58.5, th: 90, span: 20, n: 5, len: 8, splay: 30 },
    { piece: 'king', s: 58.5, th: 270, span: 20, n: 5, len: 8, splay: 30 },

    // --- queen: a tall crown of points, all round -------------------------
    { piece: 'queen', s: 65.5, th: 0, span: 360, n: 20, len: 12, splay: 44 },
    { piece: 'queen', s: 65.5, th: 9, span: 360, n: 10, len: 17, splay: 40, thick: 1.4 },
    { piece: 'queen', s: 69, th: 0, span: 360, n: 14, len: 5, splay: 26 },
  ],
};
