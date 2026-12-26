/* Plantain Butler landing page: the 3D picture. One phone, one wall and one house, live.
   page.js owns the words, the tabs and the timing, and calls go() here.
   Every moving value is a Glide: it eases towards its target and can be sent somewhere else at any time. */
import * as T from './lib/three.min.js'
import {RoundedBoxGeometry} from './lib/three.min.js'

const $ = (q) => document.querySelector(q), body = document.body, canvas = $('#c'), stage = $('#stage')
const calmQ = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)').matches
const ORDER = ['wallets', 'pots', 'bills', 'home']
const C = {cream: '#eeefe0', ink: '#122623', teal: '#005250', amber: '#ffb200', night: '#0d2f2b'}
const WALL = {wallets: C.teal, pots: C.cream, bills: C.amber, home: C.night}
const cl = (x) => Math.max(0, Math.min(1, x)), mix = (a, b, p) => a + (b - a) * p, smooth = (p) => p * p * (3 - 2 * p), out = (p) => 1 - Math.pow(1 - p, 4)
const back = (p) => 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2)
const seeded = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

/* ---------- motion ---------- */
let now = 0
const glides = []
class Glide {
  constructor(v, w) { this.x = this.y = this.to = v; this.v = this.u = 0; this.w = w; this.next = null; glides.push(this) }
  go(to, delay = 0) { if (calmQ.matches) { this.x = this.y = this.to = to; this.v = this.u = 0; this.next = null } else if (delay) this.next = {to, at: now + delay}; else { this.to = to; this.next = null } }
  // two critically damped springs in a row: a soft start, a soft landing, no overshoot
  step(dt) {
    if (this.next && now >= this.next.at) { this.to = this.next.to; this.next = null }
    const w = this.w, e = Math.exp(-w * dt); let a = this.y - this.to, b = this.u + w * a
    this.y = this.to + (a + b * dt) * e; this.u = (this.u - w * b * dt) * e
    a = this.x - this.y; b = this.v + w * a; this.x = this.y + (a + b * dt) * e; this.v = (this.v - w * b * dt) * e
    if (Math.abs(this.x - this.to) + Math.abs(this.v) + Math.abs(this.y - this.to) < 1e-4) { this.x = this.y = this.to; this.v = this.u = 0 }
  }
}
const pose = [0, -16, 1.2, -.5, .9, .4].map((v) => new Glide(v, 6.6))          // x, y, size, and three turns
const flip = [0, 1, 2, 3].map(() => new Glide(0, 6.4)), lift = [0, 1, 2, 3].map(() => new Glide(0, 6)), peel = [0, 1].map(() => new Glide(0, 6.6))
const rest = [0, 1, 2, 3, 4, 5].map(() => new Glide(0, 7)), fill = [0, 1, 2, 3, 4, 5].map(() => new Glide(0, 6)), bill = [0, 1, 2].map(() => new Glide(0, 6.4))
const scroll = new Glide(0, 6.6), page = new Glide(0, 9), night = new Glide(0, 6), plot = new Glide(0, 5.6), lookX = new Glide(0, 5), lookY = new Glide(0, 5)

/* ---------- renderer ---------- */
export async function start(ui) {
let R
try { R = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'}) } catch (e) { return null }
R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false; R.shadowMap.type = T.BasicShadowMap; R.toneMapping = T.NoToneMapping; R.localClippingEnabled = true
/* area-light shadows: sharp where things touch, soft with distance */
const N1 = touch ? 5 : 6, N2 = touch ? 10 : 11
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', `
float sdz(sampler2D m,vec2 u){return unpackRGBAToDepth(texture2D(m,u));}
float pcss(sampler2D m,vec3 c){vec3 X=dFdx(c),Y=dFdy(c);float D=X.x*Y.y-X.y*Y.x;vec2 gr=abs(D)<1e-12?vec2(0.):clamp(vec2(Y.y*X.z-X.y*Y.z,X.x*Y.z-Y.x*X.z)/D,vec2(-3.),vec2(3.));float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float b=0.,n=0.;for(int i=0;i<${N1};i++){float r=sqrt((float(i)+.5)/${N1}.)*.038,h=a+float(i)*2.39996;vec2 f=r*vec2(cos(h),sin(h));float d=sdz(m,c.xy+f);if(d<c.z+dot(gr,f)-.0006){b+=d;n+=1.;}}if(n<.5)return 1.;float w=clamp((c.z-b/n)*.30,.0009,.040);float s=0.;for(int i=0;i<${N2};i++){float r=sqrt((float(i)+.5)/${N2}.)*w,h=a*1.7+float(i)*2.39996;vec2 f=r*vec2(cos(h),sin(h));s+=step(c.z+dot(gr,f)-.0004,sdz(m,c.xy+f));}return s/${N2}.;}
float getShadow(`).replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', 'shadow = pcss( shadowMap, shadowCoord.xyz );')

const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 2, 120)
const key = new T.DirectionalLight('#fff8ee', 1); key.castShadow = true; key.shadow.mapSize.setScalar(touch ? 1024 : 2048); key.shadow.bias = -.0012; key.shadow.normalBias = .03; key.position.set(-7, 11, 22); scene.add(key, key.target)
{ // the studio that metal and glass reflect
  const e = new T.Scene(); e.background = new T.Color(.17, .175, .17)
  const box = (x, y, z, w, h, i, c = '#fff') => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m) }
  box(-7, 9, 6, 7, 5, 7); box(10, 2, 1, 2.2, 14, 6, '#fff1e0'); box(-11, -1, -2, 1.6, 13, 7, '#e6fffa'); box(3, -9, 4, 10, 3, .9); box(4, 8, -9, 9, 3, 5, '#ffe2c4'); box(2, 3, 14, 3, 9, 1.3)
  scene.environment = new T.PMREMGenerator(R).fromScene(e, .025, .1, 100).texture
}
const cast = (m) => { m.castShadow = m.receiveShadow = true; return m }

/* ---------- the wall: real panels that slide, one after another ---------- */
const WZ = -8, wallU = {gob: {value: null}, sun: {value: 1}, dark: {value: 0}, amb: {value: .3}, size: {value: new T.Vector2(1, 1)}, sway: {value: 0}}
const wallM = new T.MeshLambertMaterial({color: '#fff'})
wallM.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, wallU)
  s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;')
  s.fragmentShader = 'varying vec3 vW;uniform sampler2D gob;uniform float sun,dark,amb,sway;uniform vec2 size;\n' + s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q=vW.xy/size+.5;float sh=1.08-.36*length((q-vec2(.40,.66))*vec2(.75,.9));
      vec2 g=vec2(vW.x,vW.y)/(size.y*1.02);g=mat2(.94,-.34,.34,.94)*(g+vec2(size.x/size.y*.24+sway,-.04))+.5;
      float lit=texture2D(gob,g).r*step(0.,g.x)*step(g.x,1.)*step(0.,g.y)*step(g.y,1.);
      diffuseColor.rgb*=sh*mix(1.,.90+.27*lit,sun);`)
    .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*amb;
      vec2 a=(q-vec2(.30,.93))*vec2(size.x/size.y,1.)*vec2(2.5,1.9),b=(q-vec2(.93,.96))*vec2(size.x/size.y,1.)*vec2(2.7,1.7);
      totalEmissiveRadiance+=dark*(vec3(.010,.074,.060)*exp(-dot(a,a)*2.)+vec3(.062,.056,.022)*exp(-dot(b,b)*2.));`)
}
let panels, cols = 0, colW = 1, colH = 1, lane = [], tint = {0: new T.Color(WALL.wallets)}, mark = 0, dirWas = 1, movedAt = -9
const M4 = new T.Matrix4(), Q0 = new T.Quaternion(), Q1 = new T.Quaternion(), EU = new T.Euler(), V1 = new T.Vector3(), V2 = new T.Vector3()
function buildWall(W, H, D, land) {
  const f = (D - WZ) / D, w = W * f * 1.06, n = Math.max(7, Math.round(w / (land ? 1.5 : 1.12)))
  colW = w / n; colH = H * f * 1.08; wallU.size.value.set(W * f, H * f)
  if (n === cols && panels.size === colW + ',' + colH) return
  if (panels) { scene.remove(panels); panels.geometry.dispose(); panels.dispose() }
  panels = new T.InstancedMesh(new RoundedBoxGeometry(colW, colH, .5, 3, .055), wallM, n * 2); panels.size = colW + ',' + colH; panels.renderOrder = 2; panels.frustumCulled = false; panels.receiveShadow = panels.castShadow = true; scene.add(panels)
  if (n !== cols) { for (const g of lane) glides.splice(glides.indexOf(g), 1); lane = Array.from({length: n}, () => new Glide(mark, 8.4)); cols = n }
}
function slideWall(color, dir) {
  const c = new T.Color(color), busy = now - movedAt < 1.5
  if (busy && !(tint[mark + dir] && tint[mark + dir].equals(c))) dir = dirWas       // never repaint a panel that is still in view
  mark += dir; tint[mark] = c; shown[mark] = at; dirWas = dir; movedAt = now
  lane.forEach((g, k) => g.go(mark, .55 / cols * (dir > 0 ? k : cols - 1 - k)))
}
function drawWall() {
  for (let k = 0; k < cols; k++) {
    const o = lane[k].x, n = Math.floor(o + 1e-6), p = Math.max(0, o - n), z = WZ - .25 + Math.sin(Math.PI * p) * .75, x = (k + .5 - cols / 2) * colW
    Q1.setFromEuler(EU.set(Math.sin(Math.PI * p) * .035, Math.sin(Math.PI * 2 * p) * .05, 0))
    for (let j = 0; j < 2; j++) { M4.compose(V1.set(x, (p - j) * colH, z), Q1, V2.set(1, 1, 1)); panels.setMatrixAt(k * 2 + j, M4); panels.setColorAt(k * 2 + j, tint[n + j] || tint[n] || tint[mark]) }
  }
  panels.instanceMatrix.needsUpdate = panels.instanceColor.needsUpdate = true
}
/* each panel carries its own section's words, so the moving edge wipes one headline into the next */
const shown = {0: 'wallets'}, view = {w: 1, h: 1}; let wiping = false, worded = null
function wipeWords() {
  const {w, h} = view, cut = {}; let mixed = false; const n1 = (v) => v.toFixed(1)
  const add = (i, x, y, X, Y) => { const s = shown[i] ?? at; if (s !== at) mixed = true; if (Y > y) cut[s] = (cut[s] || '') + `M${n1(x)} ${n1(y)}H${n1(X)}V${n1(Y)}H${n1(x)}Z` }
  for (let k = 0; k < cols; k++) {
    const o = lane[k].x, n = Math.floor(o + 1e-6), q = o - n, p = q < .003 ? 0 : q > .997 ? 1 : q
    V1.set((k - cols / 2) * colW, 0, WZ + .1).project(cam); const x0 = k ? (V1.x + 1) / 2 * w : 0; V1.set((k + 1 - cols / 2) * colW, 0, WZ + .1).project(cam); const x1 = k < cols - 1 ? (V1.x + 1) / 2 * w + .8 : w
    if (!p || p === 1) { add(n + p, x0, 0, x1, h); continue }
    V1.set((k + .5 - cols / 2) * colW, (p - .5) * colH, WZ + Math.sin(Math.PI * p) * .75).project(cam); const y = (1 - V1.y) / 2 * h
    add(n, x0, 0, x1, Math.min(h, y)); add(n + 1, x0, Math.max(0, y), x1, h)
  }
  if (mixed) { wiping = true; ui.mask(cut) } else if (wiping || worded !== at) { wiping = false; worded = at; ui.mask(null) }
}

/* ---------- the phone ---------- */
const phone = new T.Group(), PW = 3.93, PH = 8.52, FZ = .2; scene.add(phone)
function rr(w, h, r) { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s }
function flat(w, h, r) { const G = new T.ShapeGeometry(rr(w, h, r), 20), p = G.attributes.position, u = G.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return G }
const metal = new T.MeshStandardMaterial({color: '#5d6865', metalness: 1, roughness: .27})
{
  const G = new T.ExtrudeGeometry(rr(PW + .10, PH + .10, .57), {depth: .22, bevelEnabled: true, bevelThickness: .09, bevelSize: .09, bevelSegments: 6, curveSegments: 20}); G.translate(0, 0, -.11); phone.add(cast(new T.Mesh(G, metal)))
  for (const [x, y, h] of [[-2.16, 2.55, .32], [-2.16, 1.85, .58], [-2.16, 1.12, .58], [2.16, 1.6, .92]]) { const b = cast(new T.Mesh(new RoundedBoxGeometry(.07, h, .13, 3, .03), metal)); b.position.set(x, y, 0); phone.add(b) }
  const rim = new T.Mesh(flat(PW + .12, PH + .12, .58), new T.MeshStandardMaterial({color: '#050807', roughness: .45})); rim.position.z = FZ + .001; rim.receiveShadow = true; phone.add(rim)
}
/* the screen: one long page that scrolls, under a status bar that stays put */
const LIT = .62, GU = {ta: {value: null}, tb: {value: null}, st: {value: null}, sc: {value: 0}, mx: {value: 0}, uemi: {value: 1}, cr: {value: new T.Color(C.cream)}}
const glass = new T.MeshStandardMaterial({color: '#fff', roughness: .14, metalness: 0, envMapIntensity: .09}); glass.defines = {...glass.defines, USE_UV: ''}
glass.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, GU)
  s.fragmentShader = 'uniform sampler2D ta,tb,st;uniform float sc,mx,uemi;uniform vec3 cr;vec3 app;\n' + s.fragmentShader
    .replace('#include <map_fragment>', `{float y=(1.-vUv.y)*852.,py=y-54.+sc;vec3 S=texture2D(st,vec2(vUv.x,1.-y/54.)).rgb,A=texture2D(ta,vec2(vUv.x,1.-py/798.)).rgb,B=texture2D(tb,vec2(vUv.x,1.-py/1360.)).rgb;
      app=mix(A,B,mx);app=mix(app,cr,(1.-smoothstep(54.,74.,y))*clamp(sc/20.,0.,1.));app=y<54.?S:app;diffuseColor.rgb=app*${LIT};}`)
    .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=app*${(1 - LIT).toFixed(2)}*uemi;`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular*=0.;')
}
const face = new T.Mesh(flat(PW, PH, .52), glass); face.position.z = FZ + .004; face.receiveShadow = true; phone.add(face)

/* cards: thin sheets that can bend, cut off at the edges of the screen like the real page */
const clips = [new T.Plane(), new T.Plane()], ATLAS = {pot0: [0, 0, 511.5, 382.5], pot1: [517.5, 0, 511.5, 382.5], pot2: [0, 396, 511.5, 382.5], pot3: [517.5, 396, 511.5, 382.5], pot4: [0, 792, 511.5, 382.5], pot5: [517.5, 792, 511.5, 382.5], wal0: [0, 1188, 511.5, 346.5], wal1: [517.5, 1188, 511.5, 346.5], wal2: [0, 1584, 511.5, 346.5], wal3: [517.5, 1584, 511.5, 346.5], bill0: [1060, 0, 960, 209.5], bill1: [1060, 250, 960, 176.6], bill2: [1060, 500, 960, 176.6]}
const cardTex = {value: null}, sheets = []
function sheet(w, h, front, rear) {
  const G = new T.BoxGeometry(w, h, .01, 14, 6, 1), u = G.attributes.uv, nz = G.attributes.normal, F = ATLAS[front], B = ATLAS[rear] || F
  for (let i = 0; i < u.count; i++) { const n = nz.getZ(i), r = n > .5 ? F : B; if (Math.abs(n) > .5) u.setXY(i, (r[0] + 1 + u.getX(i) * (r[2] - 2)) / 2048, 1 - (r[1] + 1 + (1 - u.getY(i)) * (r[3] - 2)) / 2048); else u.setXY(i, .9, .1) }
  const m = new T.MeshStandardMaterial({roughness: .78, envMapIntensity: .3, color: new T.Color(LIT, LIT, LIT), emissive: '#fff', emissiveIntensity: 1 - LIT, clippingPlanes: clips, clipShadows: true}), bd = {value: new T.Vector2()}
  m.onBeforeCompile = (s) => {
    s.uniforms.bd = bd; s.uniforms.hs = {value: new T.Vector2(w / 2, h / 2)}
    s.vertexShader = 'uniform vec2 bd,hs;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec2 be=position.xy/hs;objectNormal+=vec3(.6*bd.x*be.x/hs.x,.5*bd.y*be.y/hs.y,0.)*objectNormal.z;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z-=.3*bd.x*be.x*be.x+.25*bd.y*be.y*be.y;')
  }
  const o = cast(new T.Mesh(G, m)); o.bend = bd.value; o.receiveShadow = front[0] === 'b'; phone.add(o); sheets.push(o); return o
}
const POT = [[20, 251], [200.5, 251], [20, 388.1875], [200.5, 388.1875], [20, 525.375], [200.5, 525.375]], WAL = [[20, 251], [200.5, 251], [20, 377], [200.5, 377]], BILL = [[288.5625, 78.09375], [368.65625, 66], [436.65625, 66]], DOWN = 561.5625
const px = (x, w) => (x + w / 2) / 100 - PW / 2, py = (y, h) => PH / 2 - (y + h / 2 + 54) / 100
const pots = POT.map((_, i) => sheet(1.725, 1.2919, 'pot' + i, i < 4 ? 'wal' + i : null)), bills = BILL.map((b, i) => sheet(3.53, b[1] / 100, 'bill' + i))
const FULL = [.66, 1, .82, 1, .55, .74], barM = new T.MeshBasicMaterial({color: C.ink, clippingPlanes: clips})
const bars = pots.map((m) => { const b = new T.Mesh(new T.PlaneGeometry(1.445, .04), barM); m.add(b); return b })
const dock = new T.Mesh(new T.PlaneGeometry(3.14, .6), new T.MeshStandardMaterial({transparent: true, depthWrite: false, roughness: .6, envMapIntensity: .3, color: new T.Color(LIT, LIT, LIT), emissive: '#fff', emissiveIntensity: 1 - LIT})); dock.position.set(.005, PH / 2 - 8.02, FZ + .06); dock.renderOrder = 5; phone.add(dock)

function drawPhone(t, idle) {
  const [x, y, s, a, b, c] = pose.map((g) => g.x), lx = lookX.x, ly = lookY.x
  phone.position.set(x, y + Math.sin(t * 1.25) * .06 * idle, 0); phone.scale.setScalar(s); phone.rotation.set(a + Math.sin(t * .8 + 1) * .014 * idle - ly * .07, b + Math.sin(t * .95) * .026 * idle + lx * .13, c)
  phone.visible = y > pose[1].hidden + .2 || pose[1].to > pose[1].hidden + .2; if (!phone.visible) return
  phone.updateMatrixWorld(true)
  clips[0].set(V1.set(0, -1, 0), PH / 2 - .545).applyMatrix4(phone.matrixWorld); clips[1].set(V1.set(0, 1, 0), PH / 2 - .02).applyMatrix4(phone.matrixWorld)
  const sc = scroll.x; GU.sc.value = sc; GU.mx.value = smooth(cl(page.x)); const up = sc / 100
  pots.forEach((m, i) => {
    const j = i < 4 ? i : i - 2, f = flip[j].x, u = lift[j].x, g = i < 4 ? 0 : peel[i - 4].x, A = POT[j], B = WAL[j], sn = Math.sin(Math.PI * cl(f)), fl = u * (1 - cl(f)), k = j % 2 ? 1 : -1
    m.visible = i < 4 || f > .015 && g > -.5; if (!m.visible) return
    const X = mix(px(B[0], 172.5), px(A[0], 172.5), f) + fl * .3 * k, Y = mix(py(B[1], 118), py(A[1], 129.1875), f) + fl * (j < 2 ? .06 : -.13) + Math.sin(t * 1.6 + j) * .03 * fl * idle - g * 1.3719 + up
    const l = (.95 + .13 * j) * u * (1 - cl(f)) + sn * .93 + (i > 3 ? (f < .5 ? -.012 : .012) + Math.sin(Math.PI * cl(g)) * .10 : 0) + rest[i].x * .10 * cl(f)
    m.position.set(X, Y, FZ + .013 + Math.max(.012, l)); m.rotation.set(-fl * .11 + sn * .10 - Math.sin(Math.PI * cl(g)) * .10, Math.PI * (1 + f) + fl * (.1 + .04 * j) * k, -sn * .035 * k)
    m.scale.set(1 + fl * .045, mix(118 / 129.19, 1, f) * (1 + fl * .045), 1); m.bend.set((f < .5 ? -1 : 1) * (sn * .5 + fl * (.16 + .03 * Math.sin(t * 1.3 + j) * idle)), Math.sin(Math.PI * cl(g)) * .22 + fl * .05)
    const w = 1.445 * FULL[i] * fill[i].x, r = bars[i]; r.visible = f > .5 && w > .004; r.scale.x = w / 1.445 || .001; r.position.set(-.8625 + .14 + w / 2, 1.2919 / 2 - 1.132, .008)
  })
  bills.forEach((m, i) => { const u = bill[i].x, k = i % 2 ? 1 : -1, [y0, h] = BILL[i]; m.position.set(k * .17 * u, py(y0, h) + up - DOWN / 100 + (1 - i) * .05 * u + Math.sin(t * 1.4 + i * 1.3) * .025 * u * idle, FZ + .02 + .004 * i + u * (.55 + .16 * i)); m.rotation.set(-.05 * u, k * .07 * u, k * -.012 * u); m.scale.setScalar(1 + .03 * u); m.bend.set((.14 + .03 * Math.sin(t * 1.2 + i) * idle) * u, .05 * u) })
}

/* ---------- the house ---------- */
const home = new T.Group(), spin = new T.Group(), Z = .44, BASE = -5.5 * Z, TOP = BASE - .5 * Z, PR = 4.444; scene.add(home); home.add(spin); home.visible = false
const PLAN = ['.................', '........#........', '.......###.......', '......#####......', '.....#######.....', '....#########....', '...###########...', '....##oo#oo##....', '....##oo#oo##....', '....#########....', '....####.####....', '....####.####....', '.................']
const cells = []
{
  const D = 8, has = (y, x) => PLAN[y] && PLAN[y][x] && PLAN[y][x] !== '.', r0 = seeded(11)
  for (let r = 0; r < 13; r++) for (let c = 0; c < 17; c++) { const ch = PLAN[r][c]; if (ch === '.') continue; const inner = has(r - 1, c) && has(r, c - 1) && has(r, c + 1); for (let d = 0; d < D; d++) { if (d === 0 && ch === 'o' || d > 1 && d < D - 1 && inner) continue; cells.push([c, r, d]) } }
  for (const r of [10, 11]) cells.push([8, r, 2], [8, r, D - 1])
  cells.forEach((q) => { q.x = (q[0] - 8) * Z; q.y = (6 - q[1]) * Z; q.z = (3.5 - q[2]) * Z; q.at = (11 - q[1]) * .058 + r0() * .10; q.roof = q[1] < 7 && (q[1] < 6 || q[0] < 5 || q[0] > 11); q.tone = r0() })
}
const blocks = cast(new T.InstancedMesh(new RoundedBoxGeometry(Z * .985, Z * .985, Z * .985, touch ? 1 : 2, Z * .07), new T.MeshStandardMaterial({color: '#fff', roughness: .46, envMapIntensity: .8}), cells.length)); blocks.frustumCulled = false; spin.add(blocks)
const probe = new T.InstancedMesh(new T.BoxGeometry(Z, Z, Z), blocks.material, cells.length); probe.instanceMatrix = blocks.instanceMatrix; probe.visible = false; spin.add(probe) // plain boxes, quicker to tap-test
{ const wallC = new T.Color('#f5a300'), roofC = new T.Color('#e8630c'), c = new T.Color(); cells.forEach((q, i) => blocks.setColorAt(i, c.copy(q.roof ? roofC : wallC).multiplyScalar(.90 + q.tone * (q.roof ? .18 : .12)))) }

const solid = (color, o = {}) => new T.MeshStandardMaterial({color, roughness: .5, envMapIntensity: .7, ...o}), boxAt = (g, w, h, d, x, y, z, m) => { const b = cast(new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * .16), m)); b.position.set(x, y, z); g.add(b); return b }
const paneT = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'), G = g.createLinearGradient(0, 128, 0, 0); G.addColorStop(0, '#ff9a2a'); G.addColorStop(.85, '#ffe0a0'); g.fillStyle = G; g.fillRect(0, 0, 128, 128); g.globalAlpha = .10; g.fillStyle = '#c45a00'; for (let i = 0; i < 15; i++) g.fillRect(i * 8.6 + 2, 0, 3.4, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t })()
const glowT = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), G = g.createRadialGradient(64, 64, 0, 64, 64, 64); G.addColorStop(0, 'rgba(255,150,50,.75)'); G.addColorStop(.35, 'rgba(255,120,30,.22)'); G.addColorStop(1, 'rgba(255,110,20,0)'); g.fillStyle = G; g.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t })()
const frameM = solid('#5a2a08', {roughness: .45})
const windows = [-1.5, 1.5].map((cx) => {
  const g = new T.Group(); g.position.set(cx * Z, -1.5 * Z, 4 * Z - .06); spin.add(g); const m = new T.MeshStandardMaterial({color: '#1d0f07', roughness: .08, emissive: '#fff', emissiveMap: paneT, emissiveIntensity: 0}), p = new T.Mesh(new T.PlaneGeometry(2 * Z, 2 * Z), m); g.add(p); const t = .045
  boxAt(g, t, 2 * Z, .06, 0, 0, .03, frameM); boxAt(g, 2 * Z, t, .06, 0, 0, .03, frameM); for (const k of [-1, 1]) { boxAt(g, t * 1.5, 2.08 * Z, .07, k * Z, 0, .035, frameM); boxAt(g, 2.08 * Z, t * 1.5, .07, 0, k * Z, .035, frameM) } boxAt(g, 2.35 * Z, .06, .18, 0, -Z - .05, .08, frameM)
  const glow = new T.Mesh(new T.PlaneGeometry(4.6 * Z, 4.6 * Z), new T.MeshBasicMaterial({map: glowT, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0})); glow.position.z = .14; g.add(glow)
  return {g, m, p, glow, on: false, k: 0, at: 0}
})
const door = new T.Group(); door.position.set(0, -4.5 * Z, 3 * Z + .02); spin.add(door); boxAt(door, .94 * Z, 1.96 * Z, .08, 0, 0, 0, solid(C.teal, {roughness: .4})); { const k = cast(new T.Mesh(new T.SphereGeometry(.04, 16, 12), solid('#d9a441', {metalness: .6, roughness: .3}))); k.position.set(.3 * Z, -.1, .07); door.add(k) }

const people = [[-2.82, '#f0cfc0'], [2.93, '#e2470a']].map(([x, top], n) => {
  const g = new T.Group(), u = Z * .84, M = [solid('#1b2724', {roughness: .7}), solid(top, {roughness: .75}), solid('#5a321d'), solid('#0e0807', {roughness: .8})]; g.position.set(x, TOP, 5 * Z); spin.add(g)
  for (const [a, b, s, sy, m] of [[-.52, .5, 1, 1, 0], [.52, .5, 1, 1, 0], [-.52, 1.5, 1, 1, 1], [.52, 1.5, 1, 1, 1], [-.52, 2.5, 1, 1, 1], [.52, 2.5, 1, 1, 1], [0, 3.86, 1.7, 1, 2], [0, 4.86, 1.8, .36, 3]]) boxAt(g, u * s, u * s * sy, u * s, a * u, b * u, 0, M[m])
  return {g, x, hop: -9, turn: 0, n}
})
{ // the plot: a dish, soil, grass, stepping stones and plantain trees
  const lathe = (pts, m, seg = 96) => { const o = cast(new T.Mesh(new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg), m)); o.position.y = TOP; spin.add(o); return o }
  lathe([[0, -.62], [PR - .05, -.62], [PR, -.58], [PR + .03, -.5], [PR + .03, -.10], [PR, -.03], [PR - .05, 0], [PR - .16, 0], [PR - .2, -.03], [PR - .2, -.12]], solid('#d9d3bd', {roughness: .75, side: T.DoubleSide}))
  lathe([[PR - .19, -.05], [PR - .2, -.012], [0, -.012]], solid('#22321a', {roughness: .95, side: T.DoubleSide}))
  const r = seeded(4), stones = Array.from({length: 7}, (_, i) => [0, 4.4 + i * 1.05, .42 - .02 * i]), onStone = (x, z) => stones.some(([a, b, s], i) => ((x - (a * Z + .1 * Math.sin(i * 2.1))) / (s * .9)) ** 2 + ((z - b * Z) / (s * .62)) ** 2 < 1.1), stoneM = solid('#d8d2bf', {roughness: .8})
  stones.forEach(([a, b, s], i) => { if (b * Z > PR - .42) return; const o = cast(new T.Mesh(new T.CylinderGeometry(s * .94, s, .1, 28), stoneM)); o.scale.set(.95, 1, .66); o.position.set(a * Z + .1 * Math.sin(i * 2.1), TOP + .01, b * Z); spin.add(o) })
  const n = touch ? 9000 : 16000, P = new Float32Array(n * 9), Nn = new Float32Array(n * 9), K = new Float32Array(n * 9), c1 = new T.Color('#2c5a22'), c2 = new T.Color('#86aa3e'), c = new T.Color(); let i = 0
  while (i < n) {
    const d = (PR - .24) * Math.sqrt(r()), a = r() * 6.283, x = d * Math.cos(a), z = d * Math.sin(a); if (Math.abs(x) < 4.5 * Z && Math.abs(z) < 4 * Z || onStone(x, z)) continue
    const h = (.07 + r() * .09) * (1 + .35 * Math.sin(x * 2.3) * Math.sin(z * 1.9)), q = r() * 6.283, w = .013 + r() * .010, lx = (r() - .5) * .13, lz = (r() - .5) * .13, o = i * 9; c.copy(c1).lerp(c2, r())
    P.set([x - Math.cos(q) * w, TOP - .01, z - Math.sin(q) * w, x + Math.cos(q) * w, TOP - .01, z + Math.sin(q) * w, x + lx, TOP + h, z + lz], o)
    for (let k = 0; k < 3; k++) { const s = k === 2 ? 1.12 : .42; K.set([c.r * s, c.g * s, c.b * s], o + k * 3); Nn.set([lx * 3, 1, lz * 3 + .25], o + k * 3) } i++
  }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(P, 3)); G.setAttribute('normal', new T.BufferAttribute(Nn, 3)); G.setAttribute('color', new T.BufferAttribute(K, 3))
  const gm = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide}); gm.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')) }
  const grass = new T.Mesh(G, gm); grass.receiveShadow = true; grass.frustumCulled = false; spin.add(grass)
}
const leafM = new T.MeshStandardMaterial({vertexColors: true, side: T.DoubleSide, roughness: .4, envMapIntensity: .9})
const trees = [[-3.35, -1.9, 2.1, 1, .3, 3], [3.45, -1.5, 2.5, 1.05, 1.1, 9], [3, -2.6, 1.3, .75, 2.2, 12]].map(([x, z, h, sc, rot, seed]) => {
  const k8 = .88; x *= k8; z *= k8; h *= k8; sc *= k8; const r = seeded(seed), P = [], K = [], I = [], a1 = new T.Color('#3f7a22'), a2 = new T.Color('#a9c74e'), c = new T.Color(), nl = 16
  for (let k = 0; k < 8; k++) {
    const L = (1.7 + r() * .6) * sc, wd = (.34 + r() * .1) * sc, ri = (1.1 + r() * .6) * sc, dr = (.7 + r()) * sc, a = rot + k * 2.399 + (r() - .5) * .4, o = P.length / 3
    for (let i = 0; i <= nl; i++) { const t = i / nl, y = ri * Math.sin(t * 1.35) - dr * Math.pow(t, 2.3), X = L * (t - .1 * t * t), w = wd * Math.pow(Math.sin(Math.PI * Math.min(1, t * .93 + .07)), .62) * (1 - .25 * t); for (let j = 0; j < 7; j++) { const s = j / 3 - 1, wv = .035 * Math.sin(t * 26 + s * 2) * Math.abs(s), v = [X, y + Math.abs(s) * w * .32 + wv, s * w]; P.push(v[0] * Math.cos(a) - v[2] * Math.sin(a), v[1] - .02 * k, v[0] * Math.sin(a) + v[2] * Math.cos(a)); c.copy(a1).lerp(a2, (j === 3 ? .9 : .12 + .24 * (i % 2)) * (.6 + .4 * t)); K.push(c.r, c.g, c.b) } }
    for (let i = 0; i < nl; i++) for (let j = 0; j < 6; j++) { const q = o + i * 7 + j; I.push(q, q + 1, q + 8, q, q + 8, q + 7) }
  }
  const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('color', new T.Float32BufferAttribute(K, 3)); G.setIndex(I); G.computeVertexNormals()
  const g = new T.Group(), crown = cast(new T.Mesh(G, leafM)), stem = cast(new T.Mesh(new T.LatheGeometry([[.21 * sc, 0], [.17 * sc, h * .4], [.13 * sc, h * .8], [.09 * sc, h], [0, h + .05]].map(([a, b]) => new T.Vector2(a, b)), 16), solid('#7d8f3d', {roughness: .6}))); crown.position.y = h; g.add(stem, crown); g.position.set(x, TOP, z); spin.add(g); return {g, crown, sway: -9}
})

/* the glow of the windows and the light on the edges fall on the house only, so the wall and phone cost nothing extra */
const HU = {lp: {value: [new T.Vector3(), new T.Vector3()]}, lk: {value: [0, 0]}, rd: {value: [new T.Vector3(), new T.Vector3()]}}, rimAt = [new T.Vector3(-14, 5, -7).normalize(), new T.Vector3(13, 8, -6).normalize()], glowing = new Set()
spin.traverse((o) => { if (o.material && !o.material.isMeshBasicMaterial) glowing.add(o.material) })
glowing.forEach((m) => {
  const before = m.onBeforeCompile; m.customProgramCacheKey = () => 'house' + (m.isMeshLambertMaterial ? 'grass' : '')
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, HU); const call = 'RE_Direct(L,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);'
    s.fragmentShader = 'uniform vec3 lp[2],rd[2];uniform float lk[2];\n' + s.fragmentShader.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      {IncidentLight L;L.visible=true;for(int i=0;i<2;i++){vec3 v=lp[i]-geometryPosition;float d=length(v),f=clamp(1.-pow(d/9.,4.),0.,1.);L.direction=v/d;L.color=vec3(1.,.275,.042)*lk[i]*f*f/max(pow(d,1.6),.01);${call}}
      L.direction=rd[0];L.color=vec3(1.15,1.74,1.62);${call}L.direction=rd[1];L.color=vec3(2.8,1.21,.45);${call}}`)
  }
})

/* playing with it */
let build = 0, yaw = -.42, yawV = 0, dragging = null, dirty = true; const waves = []
const wave = (x, y, z, A = 1) => { waves.push({x, y, z, A, t: now}); if (waves.length > 4) waves.shift() }
function shove(x, y, z, v) { // how far a wave moves something at this spot
  v.set(0, 0, 0); for (const w of waves) { const dx = x - w.x, dy = y - w.y, dz = z - w.z, d = Math.hypot(dx, dy, dz) / Z, a = now - w.t - d * .026; if (a <= 0 || a > 1.3) continue; const s = w.A * Math.sin(a * 13) * Math.exp(-a * 4.6) * Math.exp(-d * .09) * Z * 1.25, q = s / (d + .6); v.x += dx / Z * q * .75; v.y += dy / Z * q * .5 + s * .55; v.z += dz / Z * q * .75 } return v
}
const lights = (i, on) => { windows[i].on = on; windows[i].at = now }
function drawHome(t, dt, idle) {
  const d = plot.x; home.visible = d > .004; if (!home.visible) { if (build) { build = 0; dirty = true; windows.forEach((w) => { w.on = false; w.k = 0 }) } return }
  home.position.set(place.hx, place.hy - (1 - d) * place.drop, 0); home.scale.setScalar(place.hs); home.rotation.x = .27 + lookY.x * -.03
  if (!dragging) { yaw += yawV * dt; yawV *= Math.exp(-dt * 2.4) } spin.rotation.y = yaw + Math.sin(t * .5) * .05 * idle + lookX.x * .05 + (1 - d) * -1.1
  const was = build; if (d > .45 && build < 1.7) build = calmQ.matches ? 1.7 : Math.min(1.7, build + dt); if (was < 1.45 && build >= 1.45) { lights(0, true); lights(1, true); windows[1].at = now + .22 }
  while (waves.length && now - waves[0].t > 2) { waves.shift(); dirty = true }
  if (was !== build || waves.length || dirty) {
    dirty = false; cells.forEach((q, i) => { const p = cl((build - q.at) / .5), e = out(p), s = p <= 0 ? 0 : mix(.55, 1, e); shove(q.x, q.y, q.z, V1); M4.compose(V1.add(V2.set(q.x, q.y + (1 - e) * 3.2, q.z)), Q0, V2.set(s, s, s)); blocks.setMatrixAt(i, M4) }); blocks.instanceMatrix.needsUpdate = true
  }
  windows.forEach((w, i) => { const e = back(cl((build - .72 - i * .08) / .45)); w.g.visible = e > .01; w.g.scale.setScalar(Math.max(.001, e)); shove(w.g.position.x, -1.5 * Z, 4 * Z, V1); w.g.children.length; w.g.position.set((i ? 1.5 : -1.5) * Z + V1.x, -1.5 * Z + V1.y, 4 * Z - .06 + V1.z)
    const a = now - w.at, on = w.on && a > 0 ? (a < .07 ? .55 : a < .15 ? .2 : 1) : w.on ? 0 : a < .06 ? .4 : 0; w.k += (on - w.k) * Math.min(1, dt * 26); w.m.emissiveIntensity = w.k * 1.5; w.glow.material.opacity = w.k * .55; HU.lk.value[i] = w.k * 5 * place.hs; w.g.localToWorld(HU.lp.value[i].set(0, -.2 * Z, 1.4 * Z)).applyMatrix4(cam.matrixWorldInverse) })
  { const e = back(cl((build - .35) / .4)); door.visible = e > .01; door.scale.set(1, Math.max(.001, e), 1); shove(0, -4.5 * Z, 3 * Z, V1); door.position.set(V1.x, -4.5 * Z + V1.y, 3 * Z + .02 + V1.z) }
  people.forEach((p, i) => { const e = back(cl((build - .95 - i * .16) / .5)), a = now - p.hop, h = a < .9 ? Math.abs(Math.sin(a / .45 * Math.PI)) * (a < .45 ? .62 : .26) : 0, sq = a < .9 ? 1 - .10 * Math.exp(-((a % .45) * 16)) : 1; p.g.visible = e > .01; p.g.scale.set(Math.max(.001, e) * (2 - sq), Math.max(.001, e) * sq, Math.max(.001, e) * (2 - sq)); shove(p.x, TOP, 5 * Z, V1); p.g.position.y = TOP + h + Math.max(0, V1.y); p.g.rotation.y = (a < .9 ? smooth(cl(a / .45)) * Math.PI * 2 : 0) + Math.sin(t * .9 + i * 2) * .06 * idle })
  trees.forEach((q, i) => { const a = now - q.sway, s = a < 2.5 ? Math.sin(a * 7) * Math.exp(-a * 1.9) * .16 : 0, e = back(cl((build - .15 - i * .1) / .6)); q.g.scale.setScalar(Math.max(.001, e)); q.crown.rotation.set(s + Math.sin(t * .9 + i) * .018 * idle, 0, s * .6 + Math.cos(t * .7 + i) * .018 * idle) })
}

/* ---------- where things go on this screen ---------- */
const place = {hx: 4, hy: 0, hs: 1, drop: 14}; let poses = {}, down = 561.5625, ratio = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2), fresh = true
function layout() { // the sums live in fit() in index.html, because the first picture needs them before this file has loaded
  const w = stage.clientWidth, h = stage.clientHeight, f = fit(w, h, ui.ctaBottom(), ui.bottom()), {H, W, D, u, land} = f
  if (view.w !== w || view.h !== h) { view.w = w; view.h = h; fresh = true }
  cam.aspect = w / h; cam.far = D + 30; cam.near = Math.max(2, D - 14); cam.position.set(0, 0, D); cam.updateProjectionMatrix()
  const s = key.shadow.camera, q = Math.max(W, H) * .5 * (D - WZ) / D + 1; s.left = -q; s.right = q; s.top = q; s.bottom = -q; s.near = 2; s.far = 50; s.updateProjectionMatrix()
  buildWall(W, H, D, land); poses = f.poses; down = DOWN + f.more; Object.assign(place, f.house)
  $('#hint').style.left = (place.hx + W / 2) * u + 'px'; place.drop = H * .5 + place.hy + 5; pose[1].hidden = poses.home[1]
}

/* ---------- moving between scenes ---------- */
let at = null
function go(name, dir, first) {
  const was = at; at = name
  canvas.setAttribute('aria-label', name === 'home' ? 'A small block house with two people. Use the left and right arrow keys to spin it, and Enter to switch its lights.' : 'A 3D phone showing Plantain Butler')
  if (first) { tint = {0: new T.Color(WALL[name])}; mark = 0; shown[0] = name; lane.forEach((g) => { g.x = g.y = g.to = 0 }) } else slideWall(WALL[name], dir)
  const H = name === 'home', leaving = was === 'home', d = leaving ? .1 : 0; pose.forEach((g) => { g.w = leaving ? 7.8 : 6.6 })
  poses[name].forEach((v, i) => pose[i].go(v, d)); night.go(H ? 1 : 0, .15); plot.w = H ? 5.6 : 9; plot.go(H ? 1 : 0, H ? .16 : 0); if (!H) { yaw = ((yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; yawV = 0; dragging = null; canvas.classList.remove('drag', 'tap') }
  if (H) { yaw = -.42; lift.forEach((g) => g.go(0)); bill.forEach((g) => g.go(0)); return }
  const W_ = name === 'wallets', P = name === 'pots', B = name === 'bills', quick = leaving || first
  if (leaving && pose[1].x < pose[1].hidden + 1) { // the phone is out of sight: have it come back on the right screen
    const put = (g, v) => { g.x = g.y = g.to = v; g.v = g.u = 0; g.next = null }; put(page, W_ ? 0 : 1); put(scroll, B ? down : 0); flip.forEach((g) => put(g, W_ ? 0 : 1)); peel.forEach((g) => put(g, W_ ? 0 : 1)); if (P) fill.forEach((g) => put(g, 0))
  }
  page.go(W_ ? 0 : 1, .12); scroll.go(B ? down : 0, W_ && was === 'bills' ? 0 : .06)
  flip.forEach((g, i) => g.go(W_ ? 0 : 1, quick ? 0 : [0, .10, .19, .28][W_ ? 3 - i : i])); lift.forEach((g, i) => g.go(W_ ? 1 : 0, W_ ? (quick ? .75 : .42) + i * .09 : i * .06)); peel.forEach((g, i) => g.go(W_ ? 0 : 1, W_ ? 0 : (quick ? 0 : .52) + i * .08))
  rest.forEach((g, i) => g.go(P ? 1 : 0, P ? .75 + i * .05 : 0)); fill.forEach((g, i) => g.go(W_ ? 0 : 1, W_ ? 0 : (quick ? .5 : .7) + i * .07)); bill.forEach((g, i) => g.go(B ? 1 : 0, B ? .62 + i * .12 : 0))
}
/* ---------- pointer ---------- */
const ray = new T.Raycaster(), ndc = new T.Vector2(), played = () => { body.classList.add('played'); ui.busy() }
function hit(e) {
  ndc.set(e.clientX / view.w * 2 - 1, 1 - e.clientY / view.h * 2); ray.setFromCamera(ndc, cam); probe.boundingSphere = null
  const list = ray.intersectObjects([probe, ...windows.map((w) => w.p), ...people.map((p) => p.g), ...trees.map((q) => q.g)], true).sort((a, b) => a.distance - b.distance)[0]; if (!list) return null
  const o = list.object, w = windows.findIndex((v) => v.p === o || v.g === o.parent), p = people.findIndex((v) => v.g === o.parent), q = trees.findIndex((v) => v.g === o.parent)
  return w >= 0 ? {kind: 'window', i: w} : p >= 0 ? {kind: 'person', i: p} : q >= 0 ? {kind: 'tree', i: q} : {kind: 'house', p: spin.worldToLocal(list.point.clone())}
}
function tap(e) {
  const h = hit(e); if (!h) return; played()
  if (h.kind === 'window') lights(h.i, !windows[h.i].on); else if (h.kind === 'person') people[h.i].hop = now; else if (h.kind === 'tree') trees[h.i].sway = now; else { wave(h.p.x, h.p.y, h.p.z); trees.forEach((q) => { q.sway = now + .12 }) }
}
canvas.addEventListener('pointerdown', (e) => { if (at !== 'home' || e.clientY < ui.ctaBottom() && view.w < view.h) return; ui.busy(); dragging = {x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), far: false}; yawV = 0; canvas.setPointerCapture(e.pointerId) })
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) { if (at === 'home' && !touch) canvas.classList.toggle('tap', !!hit(e)); return }
  const dx = e.clientX - dragging.x, tt = performance.now(), k = 7.2 / Math.min(innerWidth, 900); if (Math.hypot(e.clientX - dragging.x0, e.clientY - dragging.y0) > 6 && !dragging.far) { dragging.far = true; canvas.classList.add('drag'); played() }
  if (dragging.far) { ui.busy(); yaw += dx * k; yawV = mix(yawV, dx * k / Math.max(.008, (tt - dragging.t) / 1000), .5) } dragging.x = e.clientX; dragging.t = tt
})
const release = (e) => { if (!dragging) return; const far = dragging.far; if (performance.now() - dragging.t > 90) yawV = 0; yawV = Math.max(-7, Math.min(7, yawV)); dragging = null; canvas.classList.remove('drag'); if (!far && e.type === 'pointerup') tap(e) }
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release)
canvas.addEventListener('keydown', (e) => { if (at !== 'home') return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { yawV += e.key === 'ArrowRight' ? 1.6 : -1.6; played(); e.preventDefault() } else if (e.key === 'Enter' || e.key === ' ') { const on = !windows[0].on; lights(0, on); lights(1, on); played(); e.preventDefault() } })
if (!touch) addEventListener('pointermove', (e) => { if (calmQ.matches) return; lookX.go(e.clientX / view.w * 2 - 1); lookY.go(1 - e.clientY / view.h * 2) })

/* ---------- every frame ---------- */
const full = ratio, low = Math.max(1, full * .6), alive = new Glide(0, 2); let last = 0, count = 0, still = 0, slow = 0, seen = 0, before = 0
function frame(ms) {
  requestAnimationFrame(frame); if (document.hidden) { last = ms; slow = seen = 0; return }
  const real = (ms - last) / 1000; last = ms; const dt = Math.min(.05, Math.max(.001, real)); now += dt; let moving = build < 1.7 && at === 'home' || waves.length > 0 || dragging || Math.abs(yawV) > .01
  for (const g of glides) { g.step(dt); if (g !== alive && (g.v || g.next)) moving = true }
  ui.tick(dt); still = moving ? 0 : still + 1; if (!touch || still < 20 || still % 2) draw(dt, moving) // a phone at rest draws every other frame, which keeps it cool
  // if this device cannot keep up, draw fewer pixels; if that does not help, the limit is elsewhere, so go back to full sharpness
  if (now < 1.5 || real > .25) { slow = seen = 0; return } slow += real
  if (++seen === 30) { const mean = slow / 30; slow = seen = 0; if (before && mean > before * .92) { ratio = full; before = 1e9; fresh = true } else if (mean > .021 && ratio > low && before < 1e9) { before = mean; ratio = Math.max(low, ratio * .8); fresh = true } else if (before < 1e9) before = 0 }
}
function draw(dt, moving) {
  if (fresh) { fresh = false; R.setPixelRatio(ratio); R.setSize(view.w, view.h, false) } // only ever right before drawing, or the picture blinks
  const idle = alive.x, n = night.x
  key.intensity = mix(2.95, 1.95, n); scene.environmentIntensity = mix(.62, .42, n)
  const kk = mix(1, .66, n), ee = mix(1, .68, n); wallU.amb.value = .34 * (.35 * kk + .52 * ee) + .10 * n; wallU.sun.value = 1 - n; wallU.dark.value = n; wallU.sway.value = (Math.sin(now * .9) * .008 + Math.sin(now * 1.7 + 1) * .004) * idle
  const em = (1 - LIT * (kk * .83 + ee * .17)) / (1 - LIT); GU.uemi.value = em; for (const m of sheets) m.material.emissiveIntensity = (1 - LIT) * em * .96
  cam.position.x = lookX.x * .4; cam.position.y = lookY.x * .22; cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); rimAt.forEach((v, i) => HU.rd.value[i].copy(v).transformDirection(cam.matrixWorldInverse))
  drawWall(); wipeWords(); drawPhone(now, idle); drawHome(now, dt, idle)
  if (moving || !touch || ++count % 2) R.shadowMap.needsUpdate = true
  R.render(scene, cam)
}

/* ---------- load ---------- */
const load = (f, o = {}) => new T.TextureLoader().loadAsync('tex/' + f).then((t) => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = touch ? 4 : 8; Object.assign(t, o); return t }), plain = {generateMipmaps: false, minFilter: T.LinearFilter}
const [a, b, s, c, d, g] = await Promise.all([load('page_wallets.webp'), load('page_pots.webp'), load('status.webp', plain), load('cards.webp'), load('bar.png'), load('light.webp', {...plain, colorSpace: T.NoColorSpace})])
GU.ta.value = a; GU.tb.value = b; GU.st.value = s; wallU.gob.value = g; for (const m of sheets) { m.material.map = m.material.emissiveMap = c } dock.material.map = dock.material.emissiveMap = d
layout()
// prepare everything once, out of sight, so that no tab has to wait for it later
at = ui.first; home.visible = true; await R.compileAsync(scene, cam); [...windows, ...people].forEach((w) => { w.g.visible = true }); sheets.forEach((m) => { m.visible = true }); R.shadowMap.needsUpdate = true; fresh = false; R.setPixelRatio(.25); R.setSize(view.w, view.h, false); R.render(scene, cam); fresh = true; home.visible = false
const put = (g, v) => { g.x = g.y = g.to = v; g.v = g.u = 0; g.next = null }
poses.home.forEach((v, i) => put(pose[i], v)); go(ui.first, 1, true)
if (ui.first === 'wallets') { poses.wallets.forEach((v, i) => put(pose[i], v)); lift.forEach((g) => put(g, 1)) } // picks up exactly where the first picture stands
draw(.001, true); alive.go(calmQ.matches ? 0 : 1)
const again = () => { layout(); poses[at].forEach((v, i) => { if (Math.abs(pose[i].to - v) > 1e-3) pose[i].go(v, pose[i].next ? .1 : 0) }); if (at === 'bills') scroll.go(down) }
new ResizeObserver(again).observe(stage); document.fonts?.ready.then(again); document.fonts?.addEventListener?.('loadingdone', again)
requestAnimationFrame((ms) => { last = ms; frame(ms) })
return {go: (name, dir) => go(name, dir)}
}
