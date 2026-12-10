// MV Lyubov Orlova ghost ship (2013): Antarctic cruise ship, seized, tow lost,
// cut loose in Atlantic, beacon, cannibal-rat tabloid rumour debunked. No captions.
// Bridge look values unchanged (day az75/el48, golden az6/el7).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 128 - 128, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {}; // locked look: day az75/el48, golden az6/el7 from lights.ts
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private ship = new THREE.Group(); private tug = new THREE.Group(); private port = new THREE.Group();
  private ice = new THREE.Group(); private rig = new THREE.Group(); private coast = new THREE.Group();
  private trolleyG = new THREE.Group(); private paper = new THREE.Group(); private beacon = new THREE.Group();
  private cableA = new THREE.Group(); private cableB = new THREE.Group(); private birds: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream=M("cream","#f0d9a8"), white=M("white","#f7f2e4"), stone=M("stone","#b8ab94");
    const wood=lam("woodBeam",()=>({map:beam()})), planks=lam("planksHD",()=>({map:planksHD()}));
    const glass=M("glass","#7fb6c9"), red=M("red","#c0353a"), terra=M("terra","#b85c38");
    const grass=M("grass","#6f9a48"), grassD=M("grassD","#527a38"), sand=M("sand","#d9bd8a");
    const lakeM=M("lake","#3a86b8"), hillM=M("hill","#5d8a4a"), thatch=M("thatch","#c9a45a");
    const dark=M("dark","#3a2f28"), blackboard=M("board","#2e6a4a"), blue=M("blue","#2f5f8f");
    const yellow=M("yellow","#e8b93a"), green=M("green","#2f7a3e"), steel=M("steel","#8d949c");

    const navy=M("navy","#23405e"), hullRed=M("hullRed","#a83a32"), orange=M("orange","#e8762c");
    const oceanM=M("ocean","#2e7ab8"), oceanD=M("oceanD","#25689e"), iceM=M("ice","#eaf6fc"), iceB=M("iceB","#bfe0f2");
    // ---------- ocean + foreground deck strip ----------
    {
      const G=new THREE.Group();
      G.add(bx(oceanM,-70,-0.35,-60,70,0,18));
      for(let i=0;i<26;i++){const w=sph(white,1,-34+(i*2.9)%68,0.03,-16-(i%5)*4.5,1.5,0.09,0.42);w.castShadow=false;G.add(w);}
      for(let i=0;i<14;i++){const w=sph(oceanD,1,-30+i*4.6,0.02,-9-(i%3)*5,2.0,0.12,0.6);w.castShadow=false;G.add(w);}
      for(let i=0;i<12;i++){const w=sph(iceB,1,-16+i*3.1,0.04,5.5+(i%3)*2.2,1.05,0.08,0.32);w.castShadow=false;G.add(w);}
      R.add(G);
    }
    // ---------- the ship: navy hull, white decks, funnel, lifeboats ----------
    {
      const S=this.ship; S.position.set(0,0,-3.2);
      S.add(bx(navy,-8.6,0.35,-1.7,7.4,2.5,1.7));                       // hull
      const bow=mesh(new THREE.CylinderGeometry(0.15,1.72,3.4,4),navy,8.9,1.42,0);
      bow.rotation.set(0,Math.PI/4,Math.PI/2); bow.scale.set(1,1,0.62); S.add(bow);
      const stern=mesh(new THREE.CylinderGeometry(1.55,0.5,2.2,4),navy,-9.4,1.42,0);
      stern.rotation.set(0,Math.PI/4,-Math.PI/2); stern.scale.set(1,1,0.62); S.add(stern);
      S.add(bx(hullRed,-8.65,0.35,-1.74,7.45,0.95,1.74));               // red boot-top
      S.add(bx(white,-8.2,2.5,-1.55,7.8,3.15,1.55));                    // main deckhouse
      S.add(bx(white,-6.4,3.15,-1.4,5.6,4.15,1.4));
      S.add(bx(white,-4.6,4.15,-1.25,4.2,5.1,1.25));
      S.add(bx(white,-3.2,5.1,-1.15,3.4,6.0,1.15));                     // bridge deck
      S.add(bx(glass,-3.25,5.45,1.12,3.45,5.95,1.22));                  // bridge windows
      for(const [y,x0,x1] of [[2.72,-7.6,7.2],[3.45,-5.8,5.0],[4.42,-4.0,3.6]] as const)
        for(let x=x0;x<x1;x+=1.05) S.add(bx(glass,x,y,1.38,x+0.55,y+0.42,1.5));
      for(let x=-7.8;x<7.0;x+=1.3) S.add(sph(yellow,0.17,x,1.75,1.72,1,1,0.35)); // portholes
      const funnel=cyl(cream,0.85,1.0,2.6,-1.6,7.1,-0.2,18); S.add(funnel);
      S.add(cyl(hullRed,0.88,0.9,0.55,-1.6,8.25,-0.2,18));
      S.add(cyl(dark,0.09,0.12,4.6,5.9,6.2,0,8));                       // fore mast
      S.add(bx(dark,4.9,7.6,-0.06,6.9,7.72,0.06));
      S.add(cyl(dark,0.09,0.12,3.8,-6.8,5.6,0,8));                      // aft mast
      for(const x of [-4.4,-1.8,0.8,3.4]){const lb=sph(orange,0.58,x,6.28,1.35,1.5,0.55,0.5);S.add(lb);S.add(bx(white,x-0.7,6.48,1.58,x+0.7,6.6,1.68));} // lifeboats
      S.add(bx(wood,-8.2,3.15,1.45,7.8,3.32,2.05));                     // side deck where cast stands
      for(let x=-8;x<7.8;x+=0.9) S.add(bx(steel,x,3.32,2.0,x+0.08,3.72,2.06));
      S.add(bx(steel,-8.2,3.68,2.0,7.8,3.76,2.06));
      R.add(S);
    }
    // ---------- tug / rescue vessel ----------
    {
      const G=this.tug; G.position.set(2.3,0,5.4); G.rotation.y=-0.25; G.scale.setScalar(0.66);
      G.add(bx(hullRed,-2.6,0.3,-1.1,2.2,1.5,1.1));
      const bow=mesh(new THREE.CylinderGeometry(0.1,1.1,1.8,4),hullRed,3.0,0.9,0);
      bow.rotation.set(0,Math.PI/4,Math.PI/2); bow.scale.set(1,1,0.6); G.add(bow);
      G.add(bx(white,-1.4,1.5,-0.9,1.2,2.9,0.9));
      G.add(bx(glass,-1.45,2.35,0.88,1.25,2.8,0.97));
      G.add(cyl(dark,0.42,0.5,1.5,-1.9,2.6,0,14));
      G.add(cyl(dark,0.06,0.08,2.8,1.7,3.2,0,8));
      R.add(G);
      const mkCable=(pts:[number,number,number][])=>{const g=new THREE.Group();
        for(let i=0;i<pts.length-1;i++) g.add(cableBetween(dark,V(...pts[i]),V(...pts[i+1]),0.055)); return g;};
      this.cableA=mkCable([[2.2,1.5,4.4],[5.2,1.0,1.2],[9.3,1.9,-1.7]]); R.add(this.cableA); // taut tow
      this.cableB=mkCable([[2.2,1.5,4.4],[5.4,0.2,1.6],[9.1,0.15,-1.2]]); R.add(this.cableB); // parted, in sea
    }
    // ---------- St John's port: dock, warehouses, crane, hills ----------
    {
      const G=this.port;
      G.add(bx(stone,-30,0,3.4,30,0.55,11));                             // dock foreground
      for(let i=0;i<6;i++){const h=sph(hillM,8,-36+i*14,0,-26-(i%2)*5,1.5,0.5,0.8);h.castShadow=false;G.add(h);}
      for(const [x,w,h,c] of [[-11,7,5,"#b85c38"],[11,8,5.6,"#2f5f8f"],[-16,6,4,"#f0d9a8"],[16,6,4.4,"#b85c38"]] as const){
        G.add(bx(M("wh"+x,c),x-w/2,0.4,-13,x+w/2,h,-9));
        const rf=mesh(new THREE.ConeGeometry(w*0.72,2.2,4),lam("whRoof"+x,()=>({map:roofHD("#7a4a3a",false)})),x,h+1.0,-11);
        rf.rotation.y=Math.PI/4; rf.scale.set(1,1,0.55); G.add(rf);
      }
      const crane=new THREE.Group(); crane.position.set(8.6,0.55,-6);
      crane.add(bx(yellow,-0.35,0,-0.35,0.35,9.5,0.35));
      const jib=bx(yellow,-6.5,9.2,-0.22,1.2,9.6,0.22); crane.add(jib);
      crane.add(cableBetween(dark,V(-5.8,9.2,0),V(-5.8,5.6,0),0.04));
      crane.add(bx(terra,-6.5,4.7,-0.7,-5.1,5.6,0.7));
      G.add(crane);
      for(const [cx,cm] of [[-7.2,red],[-5.4,blue],[6.2,green],[8.0,orange]] as const) G.add(bx(cm,cx-0.85,0.55,4.4,cx+0.85,1.55,5.7));
      R.add(G);
    }
    // ---------- icebergs ----------
    {
      const G=this.ice;
      for(const [x,z,s] of [[-5.9,3.4,2.1],[6.1,3.0,2.4],[-9,-6,3.2],[9.5,-7,3.6],[-5,-19,2.6],[5.5,-20,3.0]] as const){
        const b=mesh(new THREE.ConeGeometry(s,s*1.9,7),iceM,x,s*0.62,z); b.rotation.y=x; G.add(b);
        const b2=mesh(new THREE.ConeGeometry(s*0.55,s*1.2,6),iceB,x+s*0.7,s*0.4,z+0.8); G.add(b2);
        const base=sph(iceB,s,x,0.02,z,1.35,0.12,0.8); base.castShadow=false; G.add(base);
      }
      R.add(G);
    }
    // ---------- offshore oil rig ----------
    {
      const G=this.rig; G.position.set(9.5,0,-13);
      for(const [x,z] of [[-2.4,-1.6],[2.4,-1.6],[-2.4,1.6],[2.4,1.6]] as const) G.add(cyl(steel,0.32,0.4,6.4,x,3.2,z,10));
      G.add(bx(terra,-3.6,6.4,-2.6,3.6,7.3,2.6));
      G.add(bx(white,-3.2,7.3,-1.8,0.4,9.0,1.8));
      for(let x=-2.8;x<0;x+=0.9) G.add(bx(glass,x,8.0,1.78,x+0.5,8.5,1.86));
      const derrick=mesh(new THREE.ConeGeometry(1.5,5.6,4),yellow,2.2,10.1,0); derrick.rotation.y=Math.PI/4; G.add(derrick);
      G.add(sph(red,0.34,2.2,13.1,0));
      R.add(G);
    }
    // ---------- Irish coast + lighthouse + small boats ----------
    {
      const G=this.coast;
      for(let i=0;i<5;i++){const h=sph(grassD,9,-30+i*15,0,-24-(i%2)*4,1.6,0.45,0.8);h.castShadow=false;G.add(h);}
      const lh=new THREE.Group(); lh.position.set(-7.8,0,-12);
      lh.add(cyl(white,1.15,1.5,7.5,0,3.75,0,16));
      lh.add(cyl(red,1.28,1.38,1.7,0,4.6,0,16)); lh.add(cyl(red,1.42,1.5,1.5,0,1.6,0,16));
      lh.add(cyl(dark,0.85,0.85,1.1,0,8.0,0,14)); lh.add(sph(yellow,0.55,0,8.0,0));
      lh.add(mesh(new THREE.ConeGeometry(1.25,1.2,14),dark,0,9.1,0));
      G.add(lh);
      for(const [x,z,c] of [[8.5,-9,"#2f5f8f"],[12,-12,"#e8762c"],[-12,-7,"#2f7a3e"]] as const){
        const bt=new THREE.Group(); bt.position.set(x,0,z); bt.rotation.y=0.4;
        bt.add(bx(M("boat"+x,c),-1.7,0.2,-0.6,1.4,0.95,0.6)); bt.add(bx(white,-0.7,0.95,-0.5,0.7,1.8,0.5));
        bt.add(cyl(dark,0.05,0.06,2.4,1.0,1.9,0,8)); G.add(bt);
      }
      R.add(G);
    }
    // ---------- shopping trolley (analogy) on the side deck ----------
    {
      const G=this.trolleyG; G.position.set(0.4,3.32,-0.9); G.scale.setScalar(1.22);
      for(const [x,z] of [[-0.85,-0.45],[0.85,-0.45],[-0.85,0.45],[0.85,0.45]] as const){
        G.add(cyl(dark,0.21,0.21,0.12,x,0.21,z,14));
        G.add(cableBetween(steel,V(x,0.3,z),V(x*0.82,1.05,z*0.82),0.045));
      }
      for(let i=0;i<5;i++){const y=1.05+i*0.24,s=1-i*0.045;
        G.add(bx(steel,-1.05*s,y,-0.55*s,1.05*s,y+0.05,-0.48*s)); G.add(bx(steel,-1.05*s,y,0.48*s,1.05*s,y+0.05,0.55*s));
        G.add(bx(steel,-1.05*s,y,-0.55*s,-0.98*s,y+0.05,0.55*s)); G.add(bx(steel,0.98*s,y,-0.55*s,1.05*s,y+0.05,0.55*s));}
      for(let x=-0.9;x<=0.91;x+=0.3) G.add(bx(steel,x,1.05,0.5,x+0.045,2.05,0.55));
      G.add(bx(red,-1.25,2.15,-0.5,-1.12,2.3,0.5));                     // handle
      G.add(sph(orange,0.42,0.2,1.75,0)); G.add(sph(green,0.36,-0.45,1.68,0.1)); // shopping
      R.add(G);
    }
    // ---------- blank tabloid sheets (no text) + beacon buoy ----------
    {
      const G=this.paper;
      for(const [x,y,rz] of [[-6.2,5.6,0.18],[6.0,6.0,-0.14],[0,8.6,0.05]] as const){
        const pg=new THREE.Group(); pg.position.set(x,y,-8.5); pg.rotation.z=rz;
        pg.add(bx(white,-2.1,-2.7,-0.06,2.1,2.7,0.06));
        pg.add(bx(dark,-1.7,1.85,0.06,1.7,2.35,0.12));                   // headline bar, no words
        pg.add(bx(steel,-1.7,-0.2,0.06,0.1,1.5,0.12));                   // photo box
        for(let i=0;i<5;i++) pg.add(bx(steel,0.35,1.25-i*0.42,0.06,1.7,1.45-i*0.42,0.12));
        for(let i=0;i<3;i++) pg.add(bx(steel,-1.7,-0.7-i*0.5,0.06,1.7,-0.45-i*0.5,0.12));
        G.add(pg);
      }
      R.add(G);
      const B=this.beacon; B.position.set(0.4,0,4.2); B.scale.setScalar(1.05);
      B.add(sph(orange,0.62,0,0.45,0,1,0.85,1)); B.add(cyl(white,0.2,0.26,0.7,0,1.15,0,12));
      B.add(sph(red,0.3,0,1.72,0));
      R.add(B);
    }
    for(let i=0;i<5;i++){
      const bd=mesh(new THREE.ConeGeometry(0.22,0.85,6),dark,0,0,0);
      bd.castShadow=false; this.birds.push(bd); R.add(bd);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = true;
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    this.port.visible=[3,4].includes(id);
    this.ice.visible=id===2;
    this.rig.visible=id===6;
    this.coast.visible=id===9;
    this.trolleyG.visible=id===11;
    this.paper.visible=id===12;
    this.beacon.visible=id===10;
    this.tug.visible=[4,5,7].includes(id);
    // ship motion: gentle bob; storm roll shot 5; sinking shot 10; drifting away 8/13/14
    const storm=id===5?1:0;
    let sx=0, sy=Math.sin(t*0.9)*(0.10+storm*0.22), roll=Math.sin(t*0.7)*(0.012+storm*0.05), pitch=0;
    if(id===4) sx=1.2*smooth((tau-18.5)/4.5);
    if(id===5) sx=1.2+2.6*smooth((tau-24.27)/4.4);
    if(id===7) sx=tau<33.79?-1.4*smooth((tau-31.73)/1.6):-1.4+3.4*smooth((tau-33.79)/2.8);
    if(id===8) sx=-3+6*smooth((tau-36.78)/4.8);
    if(id===10){const u=smooth((tau-47.46)/2.8); sy-=1.55*u; pitch=-0.10*u; roll+=0.06*u;}
    if(id===13) sx=2.5*smooth((tau-60.07)/1.8);
    if(id===14) sx=1+3.2*smooth((tau-61.88)/4.6);
    this.ship.position.set(sx,sy,-3.2); this.ship.rotation.set(0,id===14?-0.06*smooth((tau-61.88)/4.6):0,roll+pitch);
    this.tug.position.set(id===7?4.0-1.7*smooth((tau-31.73)/1.8):2.3,Math.sin(t*1.3+2)*(0.12+storm*0.3),5.4);
    this.tug.rotation.z=Math.sin(t*1.1)*(0.02+storm*0.07);
    this.cableA.visible=(id===4)||(id===7&&tau<33.79);
    this.cableB.visible=id===5&&tau>=24.27;
    this.beacon.position.y=Math.sin(t*2.2)*0.22;
    this.beacon.rotation.z=Math.sin(t*1.8)*0.25;
    this.trolleyG.position.x=0.4+Math.sin(t*0.8)*1.5;
    this.trolleyG.rotation.y=Math.sin(t*0.8)*0.35;
    this.paper.children.forEach((pg,i)=>{pg.rotation.z=[0.18,-0.14,0.05][i]+Math.sin(t*1.4+i*2)*0.05;});
    this.birds.forEach((bd,i)=>{
      bd.visible=false;
      if(!bd.visible) return;
      const cyc=((t*0.07)+i/5)%1;
      bd.position.set(-14+cyc*28,8.6+Math.sin(t*2+i*2)*0.35+(i%3)*0.6,-13-i*1.4);
      bd.rotation.set(0,0,-Math.PI/2+Math.sin(t*7+i)*0.25);
    });

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
