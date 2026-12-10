import { useEffect, useMemo, useRef, type PointerEvent as RPointerEvent } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { LandingData } from "@/lib/landing";
import { binColor } from "./colors";

/* ─────────────────────────────────────────────────────────────────────────────
   ONE object for the whole page: a ribbon of particles with a half twist
   (a Möbius band — it looks two-sided and has one side).
   Every particle keeps its own coordinates on the ribbon (u along, s across),
   and scrolling only changes a handful of continuous parameters:

     hello   → the ribbon is pulled tight into a knot        (one tangled field)
     story   → it loosens into a figure-eight                 (two lobes, one strand)
     idea    → it opens into a wide Möbius band               (two sides are one)
     today   → particles gather into the 11 research bins     (the atlas)
     coming  → real cross-bin links arc across the band       (the graph)
     join    → the band settles, bridges stay lit

   Bridges are not decorative: they are the 16 strongest primary↔secondary
   bin co-occurrences in the atlas, weighted by paper count.
   Bin counts and bridges come from data/landing.json (scripts/build_site.py).
   The number of bins follows the data; colours cycle if there are more than colors.ts has.
   ──────────────────────────────────────────────────────────────────────────── */

const TAU = Math.PI * 2;
const SPINE = 720;

// Per-section parameter keyframes (index = section)
const K = {
  knot:    [1, 0, 0, 0, 0, 0],
  eight:   [0, 1, 0, 0, 0, 0],
  width:   [0.1, 0.3, 0.8, 0.74, 0.64, 0.8],
  tube:    [0.17, 0.08, 0.03, 0.03, 0.03, 0.03],
  cluster: [0, 0, 0, 1, 0.85, 0.65],
  bridge:  [0, 0, 0, 0, 1, 0.9],
  tiltX:   [0.35, 0.3, 0.62, 0.8, 0.6, 0.45],
  turnY:   [0, 0.12, 0.9, 1.4, 1.9, 2.3],
  opacity: [1, 1, 1, 1, 0.6, 0.65],
};
type Key = keyof typeof K;
const at = (k: Key, p: number) => {
  const a = K[k], i = Math.min(Math.floor(p), a.length - 2), f = p - i;
  return a[i] + (a[i + 1] - a[i]) * f;
};

// Centre-line curves, all parameterised by the same u ∈ [0, 2π)
function curve(u: number, wKnot: number, wEight: number, out: THREE.Vector3) {
  const wCircle = 1 - wKnot - wEight;
  const kx = (Math.sin(u) + 2 * Math.sin(2 * u)) * 0.7;
  const ky = (Math.cos(u) - 2 * Math.cos(2 * u)) * 0.7;
  const kz = -Math.sin(3 * u) * 0.7;
  const ex = 2.05 * Math.cos(u), ey = 1.15 * Math.sin(2 * u), ez = 0.45 * Math.sin(u);
  const cx = 1.85 * Math.cos(u), cy = 1.85 * Math.sin(u);
  return out.set(kx * wKnot + ex * wEight + cx * wCircle, ky * wKnot + ey * wEight + cy * wCircle, kz * wKnot + ez * wEight);
}

/* ── interaction state shared with the DOM handlers ─────────────────────────
   One instance per mounted Field; the window listeners that feed it are
   registered in Field's effect and removed on unmount. */
interface Interaction {
  pointer: { x: number; y: number; active: boolean; strength: number };
  spin: { down: boolean; lx: number; ly: number; rx: number; ry: number; vx: number; vy: number; moved: number };
  flash: Float32Array;
}
const makeInteraction = (nb: number): Interaction => ({
  pointer: { x: 0, y: 0, active: false, strength: 0 },
  spin: { down: false, lx: 0, ly: 0, rx: 0, ry: 0, vx: 0, vy: 0, moved: 0 },
  flash: new Float32Array(nb),
});

// Cursor push: small on purpose — particles part, they don't scatter
const RADIUS = 0.6, PUSH = 0.014, SPRING = 0.09, DAMP = 0.78;

function buildParticles(N: number, data: LandingData) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const gauss = () => { let a = 0, b = 0; while (!a) a = rnd(); while (!b) b = rnd(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(TAU * b); };

  // Degrade gracefully: no bins → one band; bad bridge rows are dropped.
  const NB = Math.max(1, data.bins.length);
  const counts = data.bins.length ? data.bins.map((b) => Math.max(0, Number(b.count) || 0)) : [1];
  const maxC = Math.max(1, ...counts);
  const centre = (b: number) => ((b + 0.5) / NB) * TAU;
  const bridges = data.bridges.filter(
    (e) => Array.isArray(e) && e.length >= 3 && Number.isInteger(e[0]) && Number.isInteger(e[1]) &&
      e[0] >= 0 && e[1] >= 0 && e[0] < NB && e[1] < NB && e[0] !== e[1] && e[2] > 0,
  );
  const wsum = bridges.reduce((s, e) => s + e[2], 0), maxW = Math.max(1, ...bridges.map((e) => e[2]));

  const u0 = new Float32Array(N), uc = new Float32Array(N), s = new Float32Array(N);
  const tubeA = new Float32Array(N), tubeR = new Float32Array(N), bin = new Uint16Array(N);
  const edge = new Int16Array(N).fill(-1), et = new Float32Array(N), ej = new Float32Array(N * 3);
  const size = new Float32Array(N), tone = new Float32Array(N);

  for (let k = 0; k < N; k++) {
    u0[k] = rnd() * TAU;
    const b = Math.min(NB - 1, Math.floor((u0[k] / TAU) * NB));
    bin[k] = b;
    const spread = 0.045 + 0.085 * Math.sqrt(counts[b] / maxC);   // bigger bins hold a wider cluster
    uc[k] = centre(b) + gauss() * spread;
    s[k] = (rnd() * 2 - 1) * (0.55 + 0.45 * rnd());
    tubeA[k] = rnd() * TAU; tubeR[k] = Math.sqrt(rnd());
    size[k] = rnd() < 0.02 ? 2.8 + rnd() * 1.4 : 0.75 + rnd() * 0.6;
    tone[k] = rnd();
    if (bridges.length && rnd() < 0.17) {                           // bridge particle
      let r = rnd() * wsum, e = 0;
      while (e < bridges.length - 1 && (r -= bridges[e][2]) > 0) e++;
      edge[k] = e; et[k] = rnd();
      const j = 0.02 + 0.03 * (bridges[e][2] / maxW);
      ej[k * 3] = gauss() * j; ej[k * 3 + 1] = gauss() * j; ej[k * 3 + 2] = gauss() * j;
    }
  }
  const lift = bridges.map((e, i) => (i % 2 ? 1 : -1) * (0.55 + 0.55 * (e[2] / maxW)));
  return { NB, u0, uc, s, tubeA, tubeR, bin, edge, et, ej, size, tone, bridges, lift, centre };
}

const VERT = /* glsl */ `
  attribute float aSize; attribute vec3 aColor;
  uniform float uScale; uniform float uOpacity;
  varying vec3 vColor; varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    float near = smoothstep(10.0, 4.5, -mv.z);
    vColor = aColor;
    vAlpha = uOpacity * (0.3 + 0.7 * near);
  }`;
const FRAG = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = pow(1.0 - d * 2.0, 1.7);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

function scrollProgress(): number {
  const secs = Array.from(document.querySelectorAll<HTMLElement>("section[data-shape]"));
  const y = window.scrollY + window.innerHeight * 0.5;
  for (let i = 0; i < secs.length; i++) {
    const top = secs[i].offsetTop, h = secs[i].offsetHeight;
    if (y < top + h || i === secs.length - 1) {
      if (i === secs.length - 1) return i;
      const frac = Math.min(Math.max((y - top) / h, 0), 1);
      const m = Math.min(Math.max((frac - 0.3) / 0.7, 0), 1);   // short hold, long glide
      return i + m * m * (3 - 2 * m);
    }
  }
  return 0;
}

function Ribbon({ N, reduce, data, io }: { N: number; reduce: boolean; data: LandingData; io: Interaction }) {
  const P = useMemo(() => buildParticles(N, data), [N, data]);
  const NB = P.NB;
  const { pointer: POINTER, spin: SPIN, flash: FLASH } = io;
  const cen = useMemo(() => new Float32Array(NB * 3), [NB]);
  const pos = useMemo(() => new Float32Array(N * 3), [N]);
  const col = useMemo(() => new Float32Array(N * 3), [N]);
  const disp = useMemo(() => new Float32Array(N * 3), [N]);
  const vel = useMemo(() => new Float32Array(N * 3), [N]);
  const spine = useMemo(() => ({ p: new Float32Array(SPINE * 3), n: new Float32Array(SPINE * 3), b: new Float32Array(SPINE * 3) }), []);

  const outer = useRef<THREE.Group>(null), user = useRef<THREE.Group>(null), scroll = useRef<THREE.Group>(null);
  const pts = useRef<THREE.Points>(null), geo = useRef<THREE.BufferGeometry>(null);
  const prog = useRef(0);
  const { size, camera, gl } = useThree();
  // Visible width at the object's depth: 2·7·tan(25°)·aspect ≈ 6.53·aspect world units.
  const aspect = size.width / size.height, visW = 6.53 * aspect;
  const side = size.width >= 560;                         // right-hand placement (desktop, tablets, narrow windows)
  const sideScale = Math.min(1.06, (visW * 0.6) / 4.4);   // band ≈ 4.4 units across; may bleed under the text a little
  const sideX = Math.min(1.9, visW / 2 - 2.2 * sideScale + 0.15);
  const phoneScale = Math.min(1, visW / 4.4), phoneY = 0.95;

  const uniforms = useMemo(() => ({ uScale: { value: 15 * gl.getPixelRatio() }, uOpacity: { value: 1 } }), [gl]);
  const binCol = useMemo(() => Array.from({ length: NB }, (_, i) => new THREE.Color(binColor(i))), [NB]);
  const T = useMemo(() => ({
    v: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), t: new THREE.Vector3(),
    n: new THREE.Vector3(), up: new THREE.Vector3(0, 0, 1),
    ray: new THREE.Raycaster(), inv: new THREE.Matrix4(), ndc: new THREE.Vector2(), o: new THREE.Vector3(), d: new THREE.Vector3(),
    warm: new THREE.Color(0xfff1dc), cool: new THREE.Color(0xa9bcff), c: new THREE.Color(), accent: new THREE.Color(0xffc27a),
  }), []);

  // sample the ribbon at fractional u → writes point + across-direction into out arrays
  const sample = (u: number, sp: number, outP: THREE.Vector3, outD: THREE.Vector3) => {
    let x = (u / TAU) * SPINE; x = ((x % SPINE) + SPINE) % SPINE;
    const i0 = Math.floor(x), i1 = (i0 + 1) % SPINE, f = x - i0, a = i0 * 3, b = i1 * 3;
    outP.set(spine.p[a] + (spine.p[b] - spine.p[a]) * f, spine.p[a + 1] + (spine.p[b + 1] - spine.p[a + 1]) * f, spine.p[a + 2] + (spine.p[b + 2] - spine.p[a + 2]) * f);
    const th = u / 2 + sp;                                   // half twist → Möbius
    const c = Math.cos(th), s = Math.sin(th);
    outD.set(
      (spine.n[a] + (spine.n[b] - spine.n[a]) * f) * c + (spine.b[a] + (spine.b[b] - spine.b[a]) * f) * s,
      (spine.n[a + 1] + (spine.n[b + 1] - spine.n[a + 1]) * f) * c + (spine.b[a + 1] + (spine.b[b + 1] - spine.b[a + 1]) * f) * s,
      (spine.n[a + 2] + (spine.n[b + 2] - spine.n[a + 2]) * f) * c + (spine.b[a + 2] + (spine.b[b + 2] - spine.b[a + 2]) * f) * s,
    );
  };

  useFrame(({ clock }, dt) => {
    const time = clock.getElapsedTime();
    const target = scrollProgress();
    prog.current += (target - prog.current) * (reduce ? 1 : Math.min(1, dt * 3.2));
    const p = Math.min(Math.max(prog.current, 0), 5);

    const wK = at("knot", p), wE = at("eight", p), W = at("width", p), tube = at("tube", p);
    const cl = at("cluster", p), br = at("bridge", p), slowSpin = reduce ? 0 : time * 0.06;   // gentle idle rotation

    // 1 · centre line + frame
    for (let i = 0; i < SPINE; i++) curve((i / SPINE) * TAU, wK, wE, T.v), spine.p.set([T.v.x, T.v.y, T.v.z], i * 3);
    for (let i = 0; i < SPINE; i++) {
      const a = ((i + SPINE - 1) % SPINE) * 3, b = ((i + 1) % SPINE) * 3;
      T.t.set(spine.p[b] - spine.p[a], spine.p[b + 1] - spine.p[a + 1], spine.p[b + 2] - spine.p[a + 2]).normalize();
      T.n.crossVectors(T.t, T.up);
      if (T.n.lengthSq() < 1e-6) T.n.set(1, 0, 0);
      T.n.normalize();
      T.b.crossVectors(T.t, T.n).normalize();
      spine.n.set([T.n.x, T.n.y, T.n.z], i * 3); spine.b.set([T.b.x, T.b.y, T.b.z], i * 3);
    }

    // 2 · cursor ray in the particles' local space (they spin and tilt)
    if (!POINTER.active || SPIN.down || reduce) POINTER.strength *= 0.9;
    else POINTER.strength += (1 - POINTER.strength) * 0.08;
    const interact = POINTER.strength > 0.02;
    if (interact) {
      T.ndc.set(POINTER.x, POINTER.y);
      T.ray.setFromCamera(T.ndc, camera);
      pts.current!.updateWorldMatrix(true, false);
      T.inv.copy(pts.current!.matrixWorld).invert();
      T.o.copy(T.ray.ray.origin).applyMatrix4(T.inv);
      T.d.copy(T.ray.ray.direction).transformDirection(T.inv);
    }
    const sc = outer.current ? 1 / outer.current.scale.x : 1, rad = RADIUS * sc, r2 = rad * rad, push = PUSH * POINTER.strength;

    for (let b = 0; b < NB; b++) FLASH[b] *= 0.975;

    // 3 · particles
    const bridges = P.bridges;
    for (let b = 0; b < NB; b++) { sample(P.centre(b), 0, T.v, T.n); cen[b * 3] = T.v.x; cen[b * 3 + 1] = T.v.y; cen[b * 3 + 2] = T.v.z; }
    for (let k = 0; k < N; k++) {
      const j = k * 3;
      const u = P.u0[k] + (P.uc[k] - P.u0[k]) * cl;
      sample(u, 0, T.a, T.b);
      const ta = P.tubeA[k], tr = P.tubeR[k] * tube;
      // tube thickness uses the spine frame directly
      let x = (u / TAU) * SPINE; x = ((x % SPINE) + SPINE) % SPINE; const si = Math.floor(x) * 3;
      let px = T.a.x + T.b.x * P.s[k] * W + (spine.n[si] * Math.cos(ta) + spine.b[si] * Math.sin(ta)) * tr;
      let py = T.a.y + T.b.y * P.s[k] * W + (spine.n[si + 1] * Math.cos(ta) + spine.b[si + 1] * Math.sin(ta)) * tr;
      let pz = T.a.z + T.b.z * P.s[k] * W + (spine.n[si + 2] * Math.cos(ta) + spine.b[si + 2] * Math.sin(ta)) * tr;

      const e = P.edge[k];
      if (e >= 0 && br > 0.001) {
        const [ba, bb] = bridges[e];
        const ax = cen[ba * 3], ay = cen[ba * 3 + 1], az = cen[ba * 3 + 2];
        const bx = cen[bb * 3], by = cen[bb * 3 + 1], bz = cen[bb * 3 + 2];
        const t = P.et[k], m = 1 - t, lift = P.lift[e];
        const cx = (ax + bx) * 0.18, cy = (ay + by) * 0.18, cz = (az + bz) * 0.5 + lift;
        const qx = m * m * ax + 2 * m * t * cx + t * t * bx + P.ej[j];
        const qy = m * m * ay + 2 * m * t * cy + t * t * by + P.ej[j + 1];
        const qz = m * m * az + 2 * m * t * cz + t * t * bz + P.ej[j + 2];
        px += (qx - px) * br; py += (qy - py) * br; pz += (qz - pz) * br;
      }

      let vx = vel[j], vy = vel[j + 1], vz = vel[j + 2];
      if (interact) {
        const qx = px + disp[j] - T.o.x, qy = py + disp[j + 1] - T.o.y, qz = pz + disp[j + 2] - T.o.z;
        const t = qx * T.d.x + qy * T.d.y + qz * T.d.z;
        const rx = qx - T.d.x * t, ry = qy - T.d.y * t, rz = qz - T.d.z * t;
        const dd = rx * rx + ry * ry + rz * rz;
        if (dd < r2 && dd > 1e-7) {
          const dist = Math.sqrt(dd), fall = 1 - dist / rad, f = (fall * fall * push) / dist;
          vx += rx * f; vy += ry * f; vz += rz * f;
        }
      }
      vx = (vx - disp[j] * SPRING) * DAMP; vy = (vy - disp[j + 1] * SPRING) * DAMP; vz = (vz - disp[j + 2] * SPRING) * DAMP;
      vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
      disp[j] += vx; disp[j + 1] += vy; disp[j + 2] += vz;
      pos[j] = px + disp[j]; pos[j + 1] = py + disp[j + 1]; pos[j + 2] = pz + disp[j + 2];

      // colour: neutral starlight → its bin's hue as the atlas forms; bridges glow amber
      T.c.copy(T.warm).lerp(T.cool, P.tone[k] * 0.7).lerp(binCol[P.bin[k]], cl * 0.75);
      if (e >= 0) T.c.lerp(T.accent, br * 0.8);
      const glow = 1 + FLASH[P.bin[k]] * 2.2 * Math.max(cl, 0.35);
      col[j] = T.c.r * glow; col[j + 1] = T.c.g * glow; col[j + 2] = T.c.b * glow;
    }
    geo.current!.attributes.position.needsUpdate = true;
    geo.current!.attributes.aColor.needsUpdate = true;
    uniforms.uOpacity.value = at("opacity", p);

    // 5 · orientation: scroll turns it, you can grab and spin it
    scroll.current!.rotation.set(at("tiltX", p), at("turnY", p) + slowSpin, 0);
    if (!SPIN.down) {
      SPIN.ry += SPIN.vy; SPIN.rx += SPIN.vx;
      SPIN.vy *= 0.95; SPIN.vx *= 0.95;
    }
    SPIN.rx = Math.max(-1.3, Math.min(1.3, SPIN.rx));
    // drag-to-spin adds on top of the slow idle rotation
    user.current!.rotation.set(SPIN.rx, SPIN.ry, 0);
  });

  const posAttr = useMemo(() => new THREE.BufferAttribute(pos, 3), [pos]);
  const colAttr = useMemo(() => new THREE.BufferAttribute(col, 3), [col]);
  const sizeAttr = useMemo(() => new THREE.BufferAttribute(P.size, 1), [P]);

  return (
    <group ref={outer} position={[side ? sideX : 0, side ? 0 : phoneY, 0]} scale={side ? sideScale : phoneScale}>
      <group ref={user}>
        <group ref={scroll}>
          <points ref={pts} frustumCulled={false}>
            <bufferGeometry ref={geo}>
              <primitive object={posAttr} attach="attributes-position" />
              <primitive object={colAttr} attach="attributes-aColor" />
              <primitive object={sizeAttr} attach="attributes-aSize" />
            </bufferGeometry>
            <shaderMaterial vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms}
              transparent depthWrite={false} blending={THREE.AdditiveBlending} />
          </points>
        </group>
      </group>
    </group>
  );
}

export default function Field({ data }: { data: LandingData }) {
  const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 559px)").matches;
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = useRef<HTMLDivElement>(null);
  const nb = Math.max(1, data.bins.length);
  const io = useMemo(() => makeInteraction(nb), [nb]);
  const { pointer: POINTER, spin: SPIN, flash: FLASH } = io;
  const spun = useRef(false);

  // Window listeners live only while the landing page is mounted.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      POINTER.x = (e.clientX / window.innerWidth) * 2 - 1;
      POINTER.y = -(e.clientY / window.innerHeight) * 2 + 1;
      POINTER.active = true;
    };
    const off = () => { POINTER.active = false; };
    const onKeep = (e: Event) => {
      const b = (e as CustomEvent<{ bin: number }>).detail?.bin;
      if (typeof b === "number" && Number.isInteger(b) && b >= 0 && b < FLASH.length) FLASH[b] = 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", off);
    window.addEventListener("blur", off);
    window.addEventListener("touchend", off);
    window.addEventListener("fieldnote:keep", onKeep);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", off);
      window.removeEventListener("blur", off);
      window.removeEventListener("touchend", off);
      window.removeEventListener("fieldnote:keep", onKeep);
      SPIN.down = false;
      POINTER.active = false;
    };
  }, [POINTER, SPIN, FLASH]);

  // grab-and-spin; vertical touch drags still scroll the page (touch-action: pan-y)
  const down = (e: RPointerEvent) => {
    SPIN.down = true; SPIN.lx = e.clientX; SPIN.ly = e.clientY; SPIN.vx = SPIN.vy = 0; SPIN.moved = 0;
    host.current?.setPointerCapture(e.pointerId);
    host.current?.style.setProperty("cursor", "grabbing");
  };
  const move = (e: RPointerEvent) => {
    if (!SPIN.down) return;
    const dx = e.clientX - SPIN.lx, dy = e.clientY - SPIN.ly;
    SPIN.lx = e.clientX; SPIN.ly = e.clientY; SPIN.moved += Math.abs(dx) + Math.abs(dy);
    SPIN.vy = dx * 0.006; SPIN.vx = dy * 0.006;
    SPIN.ry += SPIN.vy; SPIN.rx += SPIN.vx;
    if (SPIN.moved > 8 && !spun.current) {
      spun.current = true;
      window.dispatchEvent(new Event("fieldnote:spun"));
    }
  };
  const up = (e: RPointerEvent) => {
    SPIN.down = false;
    host.current?.releasePointerCapture?.(e.pointerId);
    host.current?.style.setProperty("cursor", "grab");
  };

  return (
    <div ref={host} className="fixed inset-0 z-0 cursor-grab" style={{ touchAction: "pan-y" }} aria-hidden
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <Canvas camera={{ position: [0, 0, 7], fov: 50 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <Ribbon N={mobile ? 8000 : 16000} reduce={reduce} data={data} io={io} />
      </Canvas>
    </div>
  );
}
