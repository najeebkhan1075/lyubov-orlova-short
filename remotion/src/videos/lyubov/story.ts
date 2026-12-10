// MV Lyubov Orlova ghost ship. Timed to words.json (233 words, 66.803 s).
export const FPS = 30; export const TOTAL = 2004; export const D0 = 0.0;
export const PARK: V3 = [150, D0, -150]; export const POND_AT: V3 = [150, D0, -150];
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const EXPLODE = 24.272; export const HIT = 46.638; export const FLAK = 55.687; export const PATCH = 31.725; export const KETTLE = 63.771;
export type Light = "day" | "golden"; export type Crowd = "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 170, light: "day", crowd: "none", tau: (t) => t },
  { id: 2, a: 170, b: 388, light: "day", crowd: "none", tau: (t) => t },
  { id: 3, a: 388, b: 555, light: "day", crowd: "none", tau: (t) => t },
  { id: 4, a: 555, b: 693, light: "day", crowd: "none", tau: (t) => t },
  { id: 5, a: 693, b: 862, light: "day", crowd: "none", tau: (t) => t },
  { id: 6, a: 862, b: 952, light: "day", crowd: "none", tau: (t) => t },
  { id: 7, a: 952, b: 1103, light: "day", crowd: "none", tau: (t) => t },
  { id: 8, a: 1103, b: 1250, light: "day", crowd: "none", tau: (t) => t },
  { id: 9, a: 1250, b: 1371, light: "day", crowd: "none", tau: (t) => t },
  { id: 10, a: 1371, b: 1511, light: "day", crowd: "none", tau: (t) => t },
  { id: 11, a: 1511, b: 1631, light: "day", crowd: "none", tau: (t) => t },
  { id: 12, a: 1631, b: 1802, light: "day", crowd: "none", tau: (t) => t },
  { id: 13, a: 1802, b: 1856, light: "golden", crowd: "none", tau: (t) => t },
  { id: 14, a: 1856, b: 2004, light: "golden", crowd: "none", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 3: 8, 5: 8, 7: 8, 9: 8, 11: 8, 13: 8, 14: 8 };
export const FLASH_AT = 170;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const S1a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,0,0.0017),{fov:48,roll:0});
const S1b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,85,0.0017),{fov:46,roll:0.035});
const S2a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,170,0.0017),{fov:48,roll:0});
const S2b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,279,0.0017),{fov:46,roll:-0.035});
const S3a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,388,0.0017),{fov:48,roll:0});
const S3b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,471,0.0017),{fov:46,roll:0.035});
const S4a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,555,0.0017),{fov:48,roll:0});
const S4b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,624,0.0017),{fov:46,roll:-0.035});
const S5a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,693,0.0017),{fov:48,roll:0});
const S5b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,777,0.0017),{fov:46,roll:0.035});
const S6a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,862,0.0017),{fov:48,roll:0});
const S6b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,907,0.0017),{fov:46,roll:-0.035});
const S7a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,952,0.0017),{fov:48,roll:0});
const S7b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1027,0.0017),{fov:46,roll:0.035});
const S8a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1103,0.0017),{fov:48,roll:0});
const S8b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1176,0.0017),{fov:46,roll:-0.035});
const S9a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1250,0.0017),{fov:48,roll:0});
const S9b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1310,0.0017),{fov:46,roll:0.035});
const S10a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1371,0.0017),{fov:48,roll:0});
const S10b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1441,0.0017),{fov:46,roll:-0.035});
const S11a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1511,0.0017),{fov:48,roll:0});
const S11b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1571,0.0017),{fov:46,roll:0.035});
const S12a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1631,0.0017),{fov:48,roll:0});
const S12b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1716,0.0017),{fov:46,roll:-0.035});
const S13a=(f:number)=>dolly([5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1802,0.0017),{fov:48,roll:0});
const S13b=(f:number)=>dolly([-5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1829,0.0017),{fov:46,roll:0.035});
const S14a=(f:number)=>dolly([-5.8, 5.4, 20.5],[0, 3.95, -1],pushK(f,1856,0.0017),{fov:48,roll:0});
const S14b=(f:number)=>dolly([5.0, 5.0, 19.2],[0, 3.85, -1],pushK(f,1930,0.0017),{fov:46,roll:-0.035});
const CAMS: Record<number, Key[]> = {
 1:[{f:0,s:S1a},{f:85,dur:26,s:S1b}],
 2:[{f:170,s:S2a},{f:279,dur:26,s:S2b}],
 3:[{f:388,s:S3a},{f:471,dur:26,s:S3b}],
 4:[{f:555,s:S4a},{f:624,dur:26,s:S4b}],
 5:[{f:693,s:S5a},{f:777,dur:26,s:S5b}],
 6:[{f:862,s:S6a},{f:907,dur:26,s:S6b}],
 7:[{f:952,s:S7a},{f:1027,dur:26,s:S7b}],
 8:[{f:1103,s:S8a},{f:1176,dur:26,s:S8b}],
 9:[{f:1250,s:S9a},{f:1310,dur:26,s:S9b}],
 10:[{f:1371,s:S10a},{f:1441,dur:26,s:S10b}],
 11:[{f:1511,s:S11a},{f:1571,dur:26,s:S11b}],
 12:[{f:1631,s:S12a},{f:1716,dur:26,s:S12b}],
 13:[{f:1802,s:S13a},{f:1829,dur:26,s:S13b}],
 14:[{f:1856,s:S14a},{f:1930,dur:26,s:S14b}],
};
const KICKS: [number, number][] = [[HIT, 0.45], [EXPLODE, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(SHOTS[id - 1].tau(T(f)));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
{f:0,cInf:7,focus:()=>[0,3.6,0]},
{f:170,cInf:0,focus:()=>[0,3.6,0]},
{f:388,cInf:6,focus:()=>[0,3.6,0]},
{f:555,cInf:5,focus:()=>[0,3.6,0]},
{f:693,cInf:10,focus:()=>[0,3.6,0]},
{f:862,cInf:0,focus:()=>[0,3.6,0]},
{f:952,cInf:6,focus:()=>[0,3.6,0]},
{f:1103,cInf:0,focus:()=>[0,3.6,0]},
{f:1250,cInf:5,focus:()=>[0,3.6,0]},
{f:1371,cInf:9,focus:()=>[0,3.6,0]},
{f:1511,cInf:8,focus:()=>[0,3.6,0]},
{f:1631,cInf:7,focus:()=>[0,3.6,0]},
{f:1802,cInf:0,focus:()=>[0,3.6,0]},
{f:1856,cInf:6,focus:()=>[0,3.6,0]},
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
