import * as THREE from 'three';

// The shell is one surface of fixed material. Material runs from the board,
// up the outside, over the crest, and back down the inside. The column only
// moves the crest along that material, so nothing is added or removed.
//
// The surface has no holes. The silhouette comes from hairs: thin pieces of
// the same material, each fixed at its lower end to the sheet. A hair lies on
// the wall while the wall is straight under it. When the crest reaches it, the
// top of the hair is past the crest and cannot follow the roll, so the hair
// leans out. When its base goes over the crest, the hair is inside.

function cr(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * ((2 * p1) + (-p0 + p2) * u +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

export function profileRadius(shell, y) {
  const k = shell.profile;
  const n = k.length;
  if (y <= k[0][0]) return k[0][1];
  if (y >= k[n - 1][0]) return k[n - 1][1];
  for (let i = 0; i < n - 1; i++) {
    if (y >= k[i][0] && y <= k[i + 1][0]) {
      const u = (y - k[i][0]) / (k[i + 1][0] - k[i][0] || 1);
      return Math.max(1, cr(
        k[Math.max(0, i - 1)][1], k[i][1], k[i + 1][1], k[Math.min(n - 1, i + 2)][1], u
      ));
    }
  }
  return k[n - 1][1];
}

const RAD = Math.PI / 180;

// Each group becomes a row of hairs across its span. A 'peak' row is longest
// in the middle, which makes a nose or a point.
export function buildHairs(groups) {
  const out = [];
  for (const g of groups) {
    const n = Math.max(1, g.n || Math.max(2, Math.round(g.span / 6)));
    for (let k = 0; k < n; k++) {
      const f = n === 1 ? 0.5 : k / (n - 1);
      const a = (g.th - g.span / 2 + g.span * f) * RAD;
      const shape = g.shape === 'peak' ? Math.sin(Math.PI * (0.12 + 0.76 * f))
        : g.shape === 'tri' ? 0.12 + 0.88 * (1 - Math.abs(2 * f - 1))
        : 1;
      out.push({
        s: g.s,
        a,
        len: g.len * shape,
        splay: g.splay * RAD,
        thick: g.thick ?? 1.1,
        piece: g.piece,
      });
    }
  }
  return out;
}

export function createShell(shell, {
  roll = 4.5, hairs = null, opacity = 1,
} = {}) {
  const H = shell.height;
  const rf = Math.max(1.2, Math.min(roll, shell.baseR * 0.3));
  const crestLen = Math.PI * rf;        // material used by the roll
  const tail = shell.innerTail ?? 8;    // sheet left inside at full height
  const M = H + crestLen + tail;        // total material length
  const NT = 96;
  const NS = 240

  const rAt = (y) => Math.max(0.8, profileRadius(shell, Math.min(Math.max(y, 0), H)));
  const rIn = (y) => Math.max(1.2, rAt(y) - 2 * rf);

  // The sheet is gathered when the column is short and pulled thin when it is
  // tall. The base keeps its size, so the bulge grows with height above it.
  let bend = 0;   // set on each update, from the column height
  const rad = (y, base) => {
    const t = Math.max(0, Math.min(1, (y - base) / 10));
    return rAt(y) * (1 + bend * t);
  };

  const h = { now: H };
  let rTop = rAt(h.now);

  // The bottom ring holds the bottom edge of the sheet. It has two places:
  // 6 mm below the board and 6 mm above it. It moves between them only from
  // empty to pawn, then it locks until the column comes back down to empty.
  // The ring moves 26 mm from empty to pawn, at the same rate as the plunger.
  // After that it locks.
  const pawnH = shell.pawnH ?? 34;
  // The ring starts 20 mm below the board and locks at the board, so the tube
  // never floats above the square.
  const RING_LIFT = 20;
  const RING_LOW = -20;
  const ringY = () => RING_LOW + RING_LIFT * Math.max(0, Math.min(1, h.now / pawnH));



  const list = hairs || buildHairs(shell.hairGroups);

  const cosT = new Float32Array(NT + 1);
  const sinT = new Float32Array(NT + 1);
  for (let j = 0; j <= NT; j++) {
    const t = (Math.PI * 2 * j) / NT;
    cosT[j] = Math.cos(t);
    sinT[j] = Math.sin(t);
  }

  // The sheet can stretch a little. The strain grows with the column, so the
  // material is a few percent longer when the piece is tall.
  const strain = () => 1 + 0.08 * Math.min(1, h.now / H);

  // One point of the material surface: s in mm from the board, th around.
  function point(s0, th, out, v) {
    const s = s0 * strain();
    const base = ringY();
    const top = h.now;                 // the crest is the top of the column
    const sCrest = top - rf - base;    // length of the outer wall
    const c = Math.cos(th), sn = Math.sin(th);
    if (s <= sCrest) {
      const y = base + s;
      const r = rad(y, base) + (out || 0);
      v.set(c * r, y, sn * r);
    } else if (s <= sCrest + crestLen) {
      const phi = (s - sCrest) / rf;
      const r = rad(top, base) - rf + rf * Math.cos(phi) + (out || 0);
      v.set(c * r, top - rf + rf * Math.sin(phi), sn * r);
    } else {
      const y = top - rf - (s - sCrest - crestLen);
      const r = rad(Math.max(0, y), base) - 2 * rf - (out || 0);
      v.set(c * r, y, sn * r);
    }
    return v;
  }

  // --- the tube: one smooth surface, no holes ------------------------------
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((NS + 1) * (NT + 1) * 3);
  const idx = [];
  for (let i = 0; i < NS; i++) {
    for (let j = 0; j < NT; j++) {
      const a = i * (NT + 1) + j, b = a + 1, c = a + NT + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);

  const mat = new THREE.MeshPhysicalMaterial({
    color: shell.colour, roughness: 0.42, metalness: 0,
    clearcoat: 0.35, clearcoatRoughness: 0.5, side: THREE.DoubleSide,
  });
  const setOpacity = (v) => {
    mat.opacity = v;
    mat.transparent = v < 0.999;
    mat.depthWrite = v > 0.9;
    mat.needsUpdate = true;
  };
  setOpacity(opacity);

  const tube = new THREE.Mesh(geo, mat);
  tube.frustumCulled = false;
  const group = new THREE.Group();
  group.add(tube);

  // --- the hairs: one thin prism each, drawn as instances ------------------
  const hpos = new Float32Array(list.length * 2 * 3);   // for the readout
  const hmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.02 });
  const hairMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1), hmat, list.length
  );
  hairMesh.frustumCulled = false;
  hairMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(hairMesh);
  const dummy = new THREE.Object3D();
  const UP = new THREE.Vector3(0, 1, 0);
  const dirV = new THREE.Vector3();

  // A colour per piece, so a row of hairs can be traced back to its piece.
  const HAIR_PIECE = {
    knight: 0x4f8cff, rook: 0xffa23e, bishop: 0xa06bff,
    king: 0x35d07f, queen: 0xff5d8f, pawn: 0xffffff,
  };
  const HAIR_PLAIN = 0xe0d2b6;
  const colV = new THREE.Color();
  function setHairColours(on) {
    for (let i = 0; i < list.length; i++) {
      colV.set(on ? (HAIR_PIECE[list[i].piece] ?? HAIR_PLAIN) : HAIR_PLAIN);
      hairMesh.setColorAt(i, colV);
    }
    if (hairMesh.instanceColor) hairMesh.instanceColor.needsUpdate = true;
  }
  setHairColours(false);

  // --- the two ends of the sheet -------------------------------------------
  // The outer end (s = 0) is clamped to the board at the edge of the hole.
  // That clamp does not move.
  // The inner end (s = M) is free and hangs in the well. The rod holds that
  // end, so it is the only part a person can pull. Pulling it up everts the
  // tube: the free end moves twice as far as the crest.
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9c2d0, roughness: 0.35, metalness: 0.7 });


  // The plunger is one part of fixed length. It sits on the crest and moves up
  // with it. Its length never changes; only its height changes.
  const ROD = 20;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, ROD, 20), metal);
  const grip = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 24, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x3f74f5, roughness: 0.22, clearcoat: 1 })
  );

  // The guide ring. It has two places: just below the board and just above it.
  // It moves between them only while the column goes from empty to pawn, and
  // it stays put for every taller piece. The sheet slides through it.
  const guide = new THREE.Mesh(new THREE.TorusGeometry(1, 0.13, 8, 44).rotateX(-Math.PI / 2), metal);
  group.add(rod, grip, guide);

  // the angle of each hair, for the readout
  const angles = new Float64Array(list.length);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();

  // --- update --------------------------------------------------------------
  function update(hh, dt) {
    h.now = Math.max(1, hh);
    rTop = rAt(h.now);

    const c0 = crestLen, hh0 = h.now, top = rTop;
    const Me = M * strain();
    const base = ringY();
    bend = 0.28 * (1 - Math.min(1, hh0 / H));
    const sCrest = hh0 - rf - base;
    for (let i = 0; i <= NS; i++) {
      const s = (Me * i) / NS;
      let y, r;
      if (s <= sCrest) {
        y = base + s; r = rad(y, base);
      } else if (s <= sCrest + c0) {
        const phi = (s - sCrest) / rf;
        y = hh0 - rf + rf * Math.sin(phi);
        r = rad(hh0, base) - rf + rf * Math.cos(phi);
      } else {
        // the rest of the sheet hangs in the well below the board
        y = hh0 - rf - (s - sCrest - c0);
        r = rad(Math.max(0, y), base) - 2 * rf;
      }
      for (let j = 0; j <= NT; j++) {
        const o = (i * (NT + 1) + j) * 3;
        pos[o] = cosT[j] * r;
        pos[o + 1] = y;
        pos[o + 2] = sinT[j] * r;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();

    // The hairs. Each one is fixed to the sheet at its base and never leaves
    // it, so it is always drawn. It lies along the wall while the wall is
    // straight. When the crest comes near, the top of the hair is past the
    // crest and cannot follow the roll, so it leans out. Once the base itself
    // goes over the crest, the hair rides over the top and stays out.
    for (let i = 0; i < list.length; i++) {
      const hh2 = list[i];
      const o = i * 6;
      const sa = hh2.a;

      point(hh2.s, sa, 0, vA);
      point(Math.min(M, hh2.s + 0.5), sa, 0, vB);
      point(Math.max(0, hh2.s - 0.5), sa, 0, vC);
      const r0 = Math.hypot(vA.x, vA.z), y0 = vA.y;

      // The hair turns about its base. Above the crest it points up the wall
      // and leans out. Once the base goes over the crest, weight takes it and
      // it swings down, so it ends up base up and tip down on the inside.
      // The hair lies on the sheet in the direction of the material, so it
      // points up the inside wall, round the roll, and down the outside wall.
      // It is either flat on the sheet, or out at its full splay. There is no
      // in-between: the crest either holds it off, or it does not.
      let ur = -(Math.hypot(vB.x, vB.z) - Math.hypot(vC.x, vC.z));
      let uy = -(vB.y - vC.y);
      const un = Math.hypot(ur, uy) || 1;
      ur /= un; uy /= un;

      // the crest reaches the hair when h = s + rf + base
      const hs = hh2.s + rf + base;
      const ease = (t) => t * t * (3 - 2 * t);
      // A 2 mm ramp inside a 6 mm window. The hair is fully out at its own
      // height, and it turns over a few frames even on a fast move.
      const ramp = 2;
      const a = Math.min(1, Math.max(0, (h.now - (hs - 4)) / ramp));
      const b = Math.min(1, Math.max(0, (hs + 2 - h.now) / ramp));
      const sigma = hh2.splay * ease(Math.min(a, b));
      angles[i] = Math.atan2(ur * Math.cos(sigma) - uy * Math.sin(sigma),
        uy * Math.cos(sigma) + ur * Math.sin(sigma));

      const sr = Math.sin(sigma), cs = Math.cos(sigma);
      const dr = ur * cs - uy * sr;
      const dy = uy * cs + ur * sr;
      const r1 = r0 + hh2.len * dr;
      const y1 = y0 + hh2.len * dy;

      hpos[o] = Math.cos(sa) * r0;
      hpos[o + 1] = y0;
      hpos[o + 2] = Math.sin(sa) * r0;
      hpos[o + 3] = Math.cos(sa) * r1;
      hpos[o + 4] = y1;
      hpos[o + 5] = Math.sin(sa) * r1;

      // place one prism along the hair
      dirV.set(dr * Math.cos(sa), dy, dr * Math.sin(sa)).normalize();
      dummy.position.set(
        (hpos[o] + hpos[o + 3]) / 2, (y0 + y1) / 2, (hpos[o + 2] + hpos[o + 5]) / 2
      );
      dummy.quaternion.setFromUnitVectors(UP, dirV);
      dummy.scale.set(hh2.thick, hh2.len, hh2.thick);
      dummy.updateMatrix();
      hairMesh.setMatrixAt(i, dummy.matrix);
    }
    hairMesh.instanceMatrix.needsUpdate = true;

    // The plunger keeps its length. At empty it is level with the board. At the
    // queen a little of the rod shows above the crest, with the grip on top.
    const endY = 2 * (h.now - rf) - base + crestLen - Me;
    const gripY = h.now + (8 + 5.2) * Math.min(1, h.now / H);
    rod.position.y = gripY - ROD / 2;
    grip.position.y = gripY;

    // the ring holds the bottom edge of the sheet
    const gy = base;
    const gr = rAt(Math.max(0, gy)) + 1.4;
    guide.scale.set(gr, gr, gr);
    guide.position.y = gy;
  }

  function reset() {}

  return {
    group, update, reset, setOpacity, setHairColours,
    hairs: () => list,
    angles: () => angles,
    positions: () => hpos,
  };
}
