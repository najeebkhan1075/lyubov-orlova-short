// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so townsfolk in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, INK, bodyFront, bodySide, swingKid, soldier, townsfolk, OFFICER, KID, PARENT, fxNote, fxBurst, fxPuff, fxStars, fxCreak, fxRing, fxBlob, fxShadow, fxContact, fxPlank, fxDrum, fxSplash,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, POND_AT, SHOTS, smooth, clamp01, EXPLODE,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const SOLDIER = [0, 1, 2, 3].map((v) => soldier(v));
const BARE = [0, 1, 2, 3].map((v) => soldier(v, { hat: null }));
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = { 7: [33.79], 12: [58.345] };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };


// Lyubov Orlova cast: captain, crew, Antarctic passengers, port officials,
// reporters — and the (imagined) rats, drawn as cute cartoon cards, never gore.
const SKINS2=["#f5c9a0","#c99067","#ffe2c2","#8a5a3b"];
const CAPTAIN=(v=0):Outfit=>({jacket:"#23405e",pants:"#2b3242",boots:"#241a14",hat:"cap",cap:"#f7f2e4",skin:SKINS2[v%4],buttons:"#e8c45a"});
const CREW=(v=0):Outfit=>({jacket:["#c25a3a","#2f7a7a","#e8b93a","#7b5ac9"][v%4],pants:"#3b3f52",boots:"#241a14",hat:"cap",cap:["#c0353a","#23405e","#2f7a3e","#e8762c"][v%4],skin:SKINS2[(v+1)%4]});
const PASS=(v=0):Outfit=>({jacket:["#e8762c","#c0353a","#2f5f8f","#5d7a3a"][v%4],pants:["#3b3f52","#5a3b2a","#2b3242","#4a3a5a"][v%4],boots:"#241a14",hat:"cap",cap:["#f7f2e4","#e8b93a","#c0353a","#7fb6c9"][v%4],skin:SKINS2[(v+2)%4]});
const OFFICIAL=(v=0):Outfit=>({jacket:["#3b3f52","#5a3b4a"][v%2],pants:"#2b3242",boots:"#241a14",hat:"hair",hair:["#241a14","#6e5a44"][v%2],skin:SKINS2[v%4]});
const DECK=3.32, DZ=-0.95;
const put=(t:number,cam:CamInfo,out:Stage,i:number,o:Outfit,okey:string,x:number,y:number,z:number,expr:any,mode:any="stand",scaleIn=1.0,wave?:number,roll=0,phaseOff=0)=>{ const scale=scaleIn*1.28;
  out.places.push({...person(cam,{i,o,okey},x,y,z,{side:false,mirror:false},
    {mode,expr,blink:lidAt(t,i),look:0,phase:((t*1.15+phaseOff)%1+1)%1,...(wave!==undefined?{wave}:{})},{},scale),roll});
};
const crew=(t:number,cam:CamInfo,out:Stage,list:[number,number,number][],exprs:any[],scale=0.92)=>{
  list.forEach(([x,y,z],i)=>put(t,cam,out,100+i,i===0?CAPTAIN(i):CREW(i),i===0?"captain":`crew${i%4}`,x,y,z,exprs[i%exprs.length],"stand",scale,undefined,0,i*0.13));
};
const pass=(t:number,cam:CamInfo,out:Stage,list:[number,number,number][],exprs:any[],scale=0.92)=>{
  list.forEach(([x,y,z],i)=>put(t,cam,out,300+i,PASS(i),`pass${i%4}`,x,y,z,exprs[i%exprs.length],"stand",scale,undefined,0,i*0.17));
};
/** cartoon rat on a 440x240 canvas, facing right; flip via negative width is not
 *  supported, so mirrored variant draws facing left */
const ratDraw=(flip:boolean)=>(p:Pen)=>{
  const m=(x:number)=>flip?440-x:x;
  p.line([[m(70),170],[m(18),150],[m(8),105]],"#d99a9a",13);            // tail
  p.ell(m(215),150,135,72,"#8d8d99",11);                                  // body
  p.ell(m(345),128,62,50,"#9a9aa6",11);                                   // head
  p.poly([[m(392),112],[m(438),140],[m(390),158]],"#9a9aa6",10);         // snout
  p.ell(m(318),72,30,34,"#8d8d99",10); p.ell(m(318),74,17,20,"#e8a8b0",0); // ear
  p.dot(m(362),118,10); p.dot(m(434),138,8,"#c25a6a");                    // eye + nose
  p.stroke([[m(405),150],[m(448),162]],5); p.stroke([[m(402),140],[m(448),132]],5); // whiskers
  p.ell(m(150),214,42,15,"#7a7a86",8); p.ell(m(300),214,42,15,"#7a7a86",8); // feet
  p.ell(m(250),178,34,20,"#7a7a86",0);                                    // haunch shade
};
const rat=(out:Stage,x:number,y:number,z:number,s=1,flip=false)=>{
  out.fx.push({key:`rat${flip?"L":"R"}`,cw:440,ch:240,draw:ratDraw(flip),x,y,z,w:1.45*s,h:0.79*s});
};
const redX=(out:Stage,x:number,y:number,z:number,s=1)=>{
  out.fx.push({key:"redX",cw:300,ch:300,draw:(p:Pen)=>{p.line([[45,45],[255,255]],"#c0353a",34);p.line([[255,45],[45,255]],"#c0353a",34);},x,y,z,w:2.2*s,h:2.2*s});
};
export const stage=(id:number,t:number,cam:CamInfo,_x:number):Stage=>{
  const out:Stage={places:[],fx:[]};const s=SHOTS[id-1],tau=s.tau(t);LNAME=s.light;findSun(cam,SUN);
  if(id===1){ // hook: empty ghost ship, rats on deck, two stunned sailors at edges
    rat(out,-2.9,DECK+0.55,DZ,1.5); rat(out,-0.2,DECK+0.55,DZ+0.15,1.75,true);
    rat(out,2.6,DECK+0.55,DZ,1.45);
    crew(t,cam,out,[[-4.9,DECK,DZ],[5.0,DECK,DZ]],["shock","nervous"],0.95);
    const u=(t*0.5)%1; out.fx.push({key:`stars${q(u,24)}`,cw:420,ch:210,draw:(p)=>fxStars(p,q(u,24)),x:0,y:6.9,z:-1,w:2.4,h:1.2});
  } else if(id===2){ // setting: Antarctic cruise, happy passengers, penguin-free ice
    pass(t,cam,out,[[-3.6,DECK,DZ],[-1.8,DECK,DZ+0.1],[0,DECK,DZ],[1.8,DECK,DZ+0.1],[3.6,DECK,DZ]],["smile","grin","smile_closed","smile","grin"],1.0);
  } else if(id===3){ // seized in St John's: officials + unpaid crew on the dock
    put(t,cam,out,401,OFFICIAL(0),"off0",-1.9,0.55,4.4,"stern","stand",1.08,Math.sin(t*4)*0.4+0.5);
    put(t,cam,out,402,OFFICIAL(1),"off1",0.2,0.55,4.7,"neutral","stand",1.06);
    crew(t,cam,out,[[-4.2,0.55,4.0],[2.6,0.55,4.2],[4.6,0.55,3.8]],["nervous","dazed","nervous"],1.0);
  } else if(id===4){ // sold for scrap: tow begins, crew wave her off from dock
    crew(t,cam,out,[[-3.6,0.55,4.4],[-0.8,0.55,4.8],[2.2,0.55,4.4]],["neutral","relief","neutral"],1.02);
    put(t,cam,out,401,OFFICIAL(0),"off0",4.4,0.55,4.0,"smile","stand",1.0,Math.sin(t*5)*0.5+0.5);
  } else if(id===5){ // towline parts in storm: tug crew + ship empty, splash
    crew(t,cam,out,[[-4.6,DECK,DZ],[4.6,DECK,DZ]],["shock","shock"],0.95);
    const u=tau<24.27?0:Math.min(1,(tau-24.27)/0.9);
    if(u>0) out.fx.push({key:`splash${q(u,24)}`,cw:800,ch:800,draw:(p)=>fxSplash(p,q(u,24)),x:6.4,y:1.2,z:0.8,w:4.6,h:4.6});
    const u2=(t*0.7)%1; out.fx.push({key:`creak${q(u2,24)}`,cw:300,ch:300,draw:(p)=>fxCreak(p,q(u2,24)),x:5.6,y:3.0,z:1.2,w:1.8,h:1.8});
  } else if(id===6){ // drifting toward oil operations
    crew(t,cam,out,[[-3.2,DECK,DZ],[0,DECK,DZ+0.1],[3.2,DECK,DZ]],["nervous","shock","nervous"],0.94);
  } else if(id===7){ // luckily regained / unluckily cut loose
    const unlucky=tau>=33.79;
    crew(t,cam,out,[[-3.4,DECK,DZ],[0,DECK,DZ+0.1],[3.4,DECK,DZ]],unlucky?["shock","nervous","dazed"]:["relief","grin","relief"],0.96);
  } else if(id===8){ // alone in the Atlantic, nobody steering
    rat(out,0.4,DECK+0.55,DZ,1.5);
    for(let k=0;k<2;k++){const u=((t*0.3)+k/2)%1;
      out.fx.push({key:`ring${q(u,24)}`,cw:600,ch:600,draw:(p)=>fxRing(p,q(u,24)),x:0,y:0.08,z:2.6,w:3+u*5.5,h:3+u*5.5,flat:true});}
  } else if(id===9){ // spotted near Ireland, small vessels warned
    crew(t,cam,out,[[-2.8,DECK,DZ],[2.8,DECK,DZ]],["shock","nervous"],0.94);
    rat(out,0,DECK+0.42,DZ+0.1,1.2,true);
  } else if(id===10){ // beacon signals, ship sinking
    for(let k=0;k<3;k++){const u=((t*0.45)+k/3)%1;
      out.fx.push({key:`ring${q(u,24)}`,cw:600,ch:600,draw:(p)=>fxRing(p,q(u,24)),x:0.4,y:0.08,z:4.2,w:1.6+u*4,h:1.6+u*4,flat:true});}
    const u=(t*0.6)%1; out.fx.push({key:`burst${q(u,24)}`,cw:500,ch:500,draw:(p)=>fxBurst(p,q(u,24),"#ffb0a0",8,30,200),x:0.4,y:2.5,z:4.2,w:1.7,h:1.7});
  } else if(id===11){ // shopping-trolley analogy: crew watch it roll
    crew(t,cam,out,[[-4.4,DECK,DZ],[4.6,DECK,DZ]],["neutral","smile"],0.94);
    pass(t,cam,out,[[-2.2,DECK,DZ+0.1],[2.6,DECK,DZ+0.1]],["smile","neutral"],0.9);
  } else if(id===12){ // tabloid cannibal rats, then debunked
    const debunked=tau>=58.35;
    if(!debunked){ rat(out,-3.6,DECK+0.42,DZ,1.3); rat(out,-0.4,DECK+0.42,DZ+0.15,1.5,true); rat(out,3.0,DECK+0.42,DZ,1.25); }
    else { rat(out,-1.2,DECK+0.42,DZ,0.95); redX(out,1.6,DECK+1.5,DZ+0.3,1.0);
      const u=(t*0.5)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:-3.4,y:DECK+1.1+u,z:DZ,w:1.8,h:1.8,soft:true}); }
    put(t,cam,out,401,OFFICIAL(0),"off0",-4.9,DECK,DZ,debunked?"relief":"shock","stand",0.92);
    put(t,cam,out,402,OFFICIAL(1),"off1",4.9,DECK,DZ,debunked?"smile":"nervous","stand",0.92);
  } else if(id===13){ // wreck never found: empty golden ocean
    for(let k=0;k<2;k++){const u=((t*0.3)+k/2)%1;
      out.fx.push({key:`ring${q(u,24)}`,cw:600,ch:600,draw:(p)=>fxRing(p,q(u,24)),x:1,y:0.08,z:2.4,w:2.6+u*5,h:2.6+u*5,flat:true});}
  } else if(id===14){ // callback golden: ship drifts away, one last rat waves off
    rat(out,-0.8,DECK+0.42,DZ,1.15);
    crew(t,cam,out,[[-4.6,DECK,DZ],[3.8,DECK,DZ]],["relief","smile"],0.92);
    const u=(t*0.4)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:2.2,y:6.4+u*1.4,z:-1.6,w:1.7+u,h:1.7+u,soft:true});
  }
  return out;
};
export const splashFx=(_tau:number,_out:Stage)=>{};
export const sparkFx=(_tau:number,_out:Stage,_bx:number)=>{};
export { FPS };
