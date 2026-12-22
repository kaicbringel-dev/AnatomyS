// Visualizador 3D: um único canvas, um bloco de geometria por sistema e uma textura com a cor e o estado de cada peça.
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Atlas, Dados, Malha, Sis } from './atlas.ts'
import { corDe } from './cores.ts'

export type Modo = 0 | 1 | 2 // 0 escondida, 1 opaca, 2 fantasma
export type Marca = 'alvo' | 'certo' | 'outro' | 'origem' | 'insercao' | 'apagada'
const ESTADO: Record<Marca, number> = { alvo: 1, certo: 2, outro: 3, origem: 4, insercao: 5, apagada: 6 }
export interface Mira { c: [number, number, number]; r: number; dir?: [number, number, number]; de?: number; margem?: number }
export interface Corte { eixo: 0 | 1 | 2; pos: number; inv: boolean; capa?: boolean }

const VERT = /* glsl */ `
in vec4 aPos; in vec4 aNor;
uniform mat4 modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 uLo; uniform float uEsc, uEng; uniform highp sampler2D uTab;
out vec3 vN; out vec3 vNw; out vec3 vV; out vec3 vW; out float vT; flat out vec4 vCor; flat out float vId;
void main() {
  vec3 p = aPos.xyz * uEsc + uLo; int id = int(aPos.w + .5);
  vCor = texelFetch(uTab, ivec2(id & 63, id >> 6), 0); vId = float(id); vT = aNor.w;
  vNw = aNor.xyz / 127.; int e = int(vCor.a * 255. + .5); if (e >= 1 && e <= 3) p += vNw * uEng; vN = mat3(viewMatrix) * vNw; vW = p;
  vec4 v = modelViewMatrix * vec4(p, 1.); vV = v.xyz; gl_Position = projectionMatrix * v;
}`
const CAB = /* glsl */ `
precision highp float; precision highp int;
in vec3 vN; in vec3 vNw; in vec3 vV; in vec3 vW; in float vT; flat in vec4 vCor; flat in float vId; out vec4 sai;
uniform vec4 uCorte; uniform float uTemCorte;
void corta() { if (uTemCorte > .5 && dot(vW, uCorte.xyz) > uCorte.w) discard; }`
const SOLIDO = CAB + /* glsl */ `
uniform vec3 uAlvo, uCerto, uOutro, uFundo; uniform float uPulso, uInsercoes;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  corta();
  int e = int(vCor.a * 255. + .5); vec3 base = vCor.rgb; int t = int(vT + .5);
  if (uInsercoes > .5) base = t == 1 ? vec3(.78, .25, .2) : vec3(.2, .42, .74);
  else if (t == 1) base = vec3(.905, .85, .76); else if (t == 2) base = vec3(.77, .825, .815); else if (t == 3) base = vec3(.87, .79, .62);
  else if (t == 4) base = mix(base, vec3(.86, .79, .7), .7); else if (t == 5) base = mix(base, vec3(.8, .84, .81), .6); else if (t == 6) base = vec3(.93, .79, .73); else if (t == 7) base = vec3(.27, .21, .18);
  vec3 n = normalize(vN), v = normalize(-vV), nw = normalize(vNw); float s = dot(n, v) < 0. ? -1. : 1.; n *= s; nw *= s;
  bool dentro = uTemCorte > .5 && !gl_FrontFacing;
  if (e == 1) base = mix(base, uAlvo, .86 + .14 * uPulso); else if (e == 2) base = mix(base, uCerto, .85); else if (e == 3) base = mix(base, uOutro, .85); else if (e == 6) base = mix(base, uFundo, .5);
  vec3 c = lin(base); float ndv = max(dot(n, v), 0.);
  float k = max(0., (dot(n, normalize(vec3(-.42, .62, .72))) + .28) / 1.28), f = max(0., dot(n, normalize(vec3(.7, -.05, .45))));
  vec3 luz = mix(vec3(.30, .32, .34), vec3(.50, .52, .52), nw.y * .5 + .5) + k * vec3(.79, .775, .745) + f * vec3(.10, .12, .14);
  c *= luz * mix(.62, 1., smoothstep(0., .55, ndv));
  c += pow(max(dot(n, normalize(normalize(vec3(-.42, .62, .72)) + v)), 0.), 38.) * .07;
  if (e == 1) c += lin(uAlvo) * (.18 + .5 * uPulso) * pow(1. - ndv, 1.5);
  if (dentro) c = lin(base) * .74;
  sai = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`
const FANTASMA = CAB + /* glsl */ `
uniform vec3 uFant; uniform float uForca;
void main() { corta(); float f = pow(1. - abs(dot(normalize(vN), normalize(-vV))), 2.1); float a = mix(.055, .5, f) * uForca; sai = vec4(uFant * a, a); }`
const RAIOX = CAB + /* glsl */ `
uniform vec3 uAlvo, uCerto; void main() { corta(); float f = 1. - abs(dot(normalize(vN), normalize(-vV))); float a = .22 + .3 * f; vec3 c = int(vCor.a * 255. + .5) == 2 ? uCerto : uAlvo; sai = vec4(c * a, a); }`
// Com um corte ativo, o alvo é pintado por cima na altura do corte.
const CAPA = CAB + /* glsl */ `
uniform vec3 uAlvo, uCerto; void main() { corta(); if (uTemCorte < .5 || dot(vW, uCorte.xyz) < uCorte.w - 1.6) discard; vec3 c = int(vCor.a * 255. + .5) == 2 ? uCerto : uAlvo; sai = vec4(c * .82, .82); }`
const IDENT = CAB + `void main() { corta(); float i = vId + 1.; sai = vec4(mod(i, 256.) / 255., floor(i / 256.) / 255., 0., 1.); }`

interface Peca { dados: Dados; op: T.Mesh; pre: T.Mesh; fa: T.Mesh; rx: T.Mesh; capa: T.Mesh; id: T.Mesh; assOp: string; assFa: string; assRx: string }

export class Cena {
  readonly canvas: HTMLCanvasElement; readonly atlas: Atlas
  private r: T.WebGLRenderer; private cena = new T.Scene(); private cenaId = new T.Scene(); private cam = new T.PerspectiveCamera(24, 1, 1, 900); private ctl: OrbitControls
  private tab: T.DataTexture; private cores: Uint8Array; private pecas = new Map<Sis, Peca>(); private u: Record<string, T.IUniform>
  private modos: Uint8Array; private marcas = new Map<number, Marca>(); private sujo = true; private anim: ((t: number) => boolean) | null = null; private pulso0 = -1e9
  private pino = new T.Group(); private normalPino = new T.Vector3(); private viraPino = false; private rtId = new T.WebGLRenderTarget(1, 1); private folga = { t: 0, r: 0, b: 0, l: 0 }; private miraAtual: Mira = { c: [0, 88, 0], r: 92 }
  private uFino: T.IUniform = { value: 0 }; private comRx = true; private comCapa = false; private versao = 0; private mexeu = false; private tam = ''; private raf = 0; private obs: ResizeObserver
  aoTocar: ((malha: number, item: number) => void) | null = null
  aoPassar: ((item: number, x: number, y: number) => void) | null = null
  soCorpo = false // toques acertam a pele mesmo invisível (escolha de região)
  calmo = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(canvas: HTMLCanvasElement, atlas: Atlas) {
    this.canvas = canvas; this.atlas = atlas
    this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.outputColorSpace = T.LinearSRGBColorSpace; this.r.setClearColor(0, 0)
    this.modos = new Uint8Array(atlas.malhas.length); this.cores = new Uint8Array(64 * 64 * 4)
    atlas.malhas.forEach((m, k) => this.cores.set([...corDe(m, atlas), 0], k * 4))
    this.tab = new T.DataTexture(this.cores, 64, 64, T.RGBAFormat, T.UnsignedByteType); this.tab.needsUpdate = true
    this.u = { uTab: { value: this.tab }, uCorte: { value: new T.Vector4(0, 0, 0, 1e4) }, uTemCorte: { value: 0 }, uAlvo: { value: new T.Color() }, uCerto: { value: new T.Color() }, uOutro: { value: new T.Color() }, uFundo: { value: new T.Color() }, uFant: { value: new T.Color() }, uForca: { value: 1 }, uPulso: { value: 0 }, uEng: { value: 0 } }
    this.ctl = new OrbitControls(this.cam, canvas); Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.12, rotateSpeed: 0.75, zoomSpeed: 0.9, minDistance: 3, maxDistance: 620, screenSpacePanning: true, zoomToCursor: true })
    this.ctl.addEventListener('change', () => { this.sujo = true }); this.ctl.addEventListener('start', () => { this.anim = null; this.mexeu = true })
    this.fazPino(); this.cena.add(this.pino); this.tema(false); this.toques()
    this.obs = new ResizeObserver(() => this.mede()); this.obs.observe(canvas.parentElement!); this.mede()
    this.cam.position.set(0, 88, 420); this.ctl.target.set(0, 88, 0)
    const laco = (t: number) => { this.raf = requestAnimationFrame(laco); this.quadro(t) }; this.raf = requestAnimationFrame(laco)
  }
  fim() { cancelAnimationFrame(this.raf); this.obs.disconnect(); this.ctl.dispose(); this.r.dispose() }

  tema(escuro: boolean) {
    const c = (k: string, s: string) => (this.u[k].value as T.Color).setStyle(s, T.LinearSRGBColorSpace)
    c('uAlvo', escuro ? '#8f6bff' : '#6a35e8'); c('uCerto', escuro ? '#3fb487' : '#1f8a5c'); c('uOutro', '#c9702c'); c('uFundo', escuro ? '#24352f' : '#cfdad5'); c('uFant', escuro ? '#a9cabf' : '#4d6b62')
    this.u.uForca.value = escuro ? 0.8 : 1; this.sujo = true
  }

  // ---------- geometria ----------
  private mat(frag: string, o: T.ShaderMaterialParameters, ext: Record<string, T.IUniform>) {
    return new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'precision highp float; precision highp int;' + VERT, fragmentShader: frag, side: T.DoubleSide, uniforms: { ...this.u, ...ext }, ...o })
  }
  async carrega(s: Sis): Promise<void> {
    if (this.pecas.has(s)) return
    const dados = await this.atlas.bloco(s); if (this.pecas.has(s)) return
    const b = this.atlas.blocos[s], pos = new T.BufferAttribute(dados.pos, 4), nor = new T.BufferAttribute(dados.nor, 4)
    const fino = ['arterias', 'veias', 'nervos'].includes(s), ext = { ...(fino ? { uEng: this.uFino } : {}), uLo: { value: new T.Vector3(...b.lo) }, uEsc: { value: b.esc }, uInsercoes: { value: s === 'insercoes' ? 1 : 0 } }
    const faz = (mat: T.Material, ordem: number, cena = this.cena) => {
      const g = new T.BufferGeometry(); g.setAttribute('aPos', pos); g.setAttribute('aNor', nor); g.boundingSphere = new T.Sphere(new T.Vector3(0, 88, 0), 200); g.setDrawRange(0, 0)
      const m = new T.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = ordem; m.visible = false; cena.add(m); return m
    }
    const mistura: T.ShaderMaterialParameters = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }
    this.pecas.set(s, {
      dados, assOp: '', assFa: '', assRx: '',
      op: faz(this.mat(SOLIDO, s === 'insercoes' ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {}, ext), 0),
      rx: faz(this.mat(RAIOX, { ...mistura, depthFunc: T.GreaterDepth }, ext), 5),
      capa: faz(this.mat(CAPA, { ...mistura, depthTest: false, side: T.BackSide }, ext), 6),
      pre: faz(this.mat(FANTASMA, { transparent: true, colorWrite: false }, ext), 10),
      fa: faz(this.mat(FANTASMA, mistura, ext), 11),
      id: faz(this.mat(IDENT, {}, ext), 0, this.cenaId),
    })
  }
  private indices(p: Peca, malhas: Malha[], alvo: T.Mesh[]) {
    const n = malhas.reduce((a, m) => a + m.in, 0), g0 = alvo[0].geometry; let at = g0.index
    if (!at || at.count < n) { at = new T.BufferAttribute(new Uint32Array(Math.ceil(n * 1.15)), 1); at.setUsage(T.DynamicDrawUsage) }
    const a = at.array as Uint32Array; let o = 0
    for (const m of malhas) { a.set(p.dados.idx.subarray(m.i0, m.i0 + m.in), o); o += m.in }
    at.clearUpdateRanges(); at.addUpdateRange(0, n); at.needsUpdate = true
    for (const x of alvo) { if (x.geometry.index !== at) x.geometry.setIndex(at); x.geometry.setDrawRange(0, n); x.visible = n > 0 }
  }
  /** Define o que aparece. A função decide o modo de cada peça; sistemas ainda não baixados são carregados antes. */
  async mostra(sistemas: Sis[], modo: (m: Malha) => Modo): Promise<boolean> {
    const v = ++this.versao
    await Promise.all(sistemas.map((s) => this.carrega(s)))
    if (v !== this.versao) return false
    const usa = new Set(sistemas)
    this.atlas.malhas.forEach((m, k) => { this.modos[k] = usa.has(m.sis) ? modo(m) : 0 })
    this.refaz(); return true
  }
  private refaz() {
    for (const [s, p] of this.pecas) {
      const b = this.atlas.blocos[s], op: Malha[] = [], fa: Malha[] = [], rx: Malha[] = []
      for (let k = b.m0; k < b.m0 + b.mn; k++) { const mk = this.marcas.get(k); if (this.modos[k] === 1) op.push(this.atlas.malhas[k]); else if (this.modos[k] === 2) fa.push(this.atlas.malhas[k]); if ((mk === 'alvo' || mk === 'certo') && this.modos[k] === 1) rx.push(this.atlas.malhas[k]) }
      const as = (l: Malha[]) => l.length + ':' + l.reduce((a, m) => (a * 31 + m.n) | 0, 7)
      if (as(op) !== p.assOp) { this.indices(p, op, [p.op, p.id]); p.assOp = as(op) }
      if (as(fa) !== p.assFa) { this.indices(p, fa, [p.fa, p.pre]); p.assFa = as(fa) }
      if (as(rx) !== p.assRx) { this.indices(p, rx, [p.rx, p.capa]); p.assRx = as(rx) }
      p.rx.visible = rx.length > 0 && this.comRx; p.capa.visible = rx.length > 0 && this.comCapa
    }
    this.sujo = true
  }
  marca(m: Map<number, Marca>, pulsa = false) {
    this.marcas = m
    this.atlas.malhas.forEach((_, k) => { this.cores[k * 4 + 3] = ESTADO[m.get(k)!] ?? 0 })
    this.tab.needsUpdate = true; this.refaz(); if (pulsa && !this.calmo) this.pulso0 = performance.now()
  }
  modoDe(k: number) { return this.modos[k] as Modo }

  // ---------- alfinete ----------
  private fazPino() {
    const mat = new T.ShaderMaterial({ uniforms: { c: this.u.uAlvo }, vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n = normalize(normalMatrix * normal); vec4 v = modelViewMatrix * vec4(position, 1.); p = v.xyz; gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform vec3 c; varying vec3 n; varying vec3 p; void main(){ float d = max(0., dot(normalize(n), normalize(vec3(-.4, .6, .7)))); vec3 k = c * (.62 + .5 * d) + pow(d, 24.) * .35; gl_FragColor = vec4(k, 1.); }' })
    const ag = new T.Mesh(new T.CylinderGeometry(0.038, 0.014, 1.25, 10).translate(0, 0.625, 0), mat), cab = new T.Mesh(new T.SphereGeometry(0.15, 24, 16).translate(0, 1.32, 0), mat)
    const oculto = mat.clone(); oculto.uniforms = mat.uniforms; oculto.transparent = true; oculto.depthFunc = T.GreaterDepth; oculto.depthWrite = false; oculto.fragmentShader = 'uniform vec3 c; void main(){ gl_FragColor = vec4(c * .35, .35); }'; oculto.blending = T.CustomBlending; oculto.blendSrc = T.OneFactor; oculto.blendDst = T.OneMinusSrcAlphaFactor
    const cab2 = new T.Mesh(cab.geometry, oculto); cab2.renderOrder = 6
    this.pino.add(ag, cab, cab2, new T.Mesh(new T.SphereGeometry(0.055, 16, 12), mat)); this.pino.visible = false
  }
  alfinete(p: number[] | null) {
    this.pino.visible = !!p
    if (p) { this.pino.position.set(p[0], p[1], p[2]); this.normalPino.set(p[3], p[4], p[5]).normalize(); this.viraPino = true }
    this.sujo = true
  }

  // ---------- câmera ----------
  /** Espaço coberto por painéis, em pixels: o assunto fica centrado no que sobra. */
  margens(f: Partial<typeof this.folga>) { this.folga = { t: 0, r: 0, b: 0, l: 0, ...f }; this.mede() }
  private mede() {
    const e = this.canvas.parentElement!, w = Math.max(1, e.clientWidth), h = Math.max(1, e.clientHeight); if (w < 2 || h < 2) return
    this.r.setSize(w, h, false); this.cam.aspect = w / h
    const { t, r, b, l } = this.folga; this.cam.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h); this.cam.updateProjectionMatrix(); this.sujo = true
    // Mudou o espaço livre e ninguém girou o corpo: reenquadra.
    const k = [w, h, t, r, b, l].map(Math.round).join(); if (k !== this.tam) { this.tam = k; if (!this.mexeu && this.ctl) this.olha({ ...this.miraAtual, de: undefined }, 0) }
  }
  private distancia(raio: number) {
    const e = this.canvas.parentElement!, w = Math.max(1, e.clientWidth), h = Math.max(1, e.clientHeight), { t, r, b, l } = this.folga
    const uh = Math.max(0.2, (h - t - b) / h), uw = Math.max(0.2, (w - l - r) / w) * (w / h), meia = Math.tan((this.cam.fov * Math.PI) / 360)
    return raio / (meia * Math.min(uh, uw))
  }
  olha(m: Mira, dur = 900): void {
    this.miraAtual = m; this.mexeu = false
    const alvo = new T.Vector3(...m.c), falta = this.distancia(m.r * (m.margem ?? 1.12))
    // Alvos pequenos: a câmera fica fora do corpo e aproxima pela lente, para não entrar nas peças da frente.
    const d1 = Math.max(falta, 60), z0 = this.cam.zoom, z1 = d1 / falta
    const off = m.dir ? new T.Vector3(...m.dir) : this.cam.position.clone().sub(this.ctl.target).normalize()
    if (Math.abs(off.y) > 0.985) off.set(0, Math.sign(off.y), 0.16).normalize() // evita a câmera exatamente no polo
    const s1 = new T.Spherical().setFromVector3(off), s0 = new T.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)), t0 = this.ctl.target.clone()
    let zi = z0; if (m.de) { s0.radius = d1; zi = z1 / m.de; s0.theta = s1.theta; s0.phi = s1.phi; t0.copy(alvo) }
    s1.radius = d1; let dt = s1.theta - s0.theta; dt = Math.atan2(Math.sin(dt), Math.cos(dt))
    const poe = (k: number) => {
      const s = new T.Spherical(s0.radius * Math.pow(s1.radius / s0.radius, k), s0.phi + (s1.phi - s0.phi) * k, s0.theta + dt * k).makeSafe()
      this.ctl.target.lerpVectors(t0, alvo, k); this.cam.position.setFromSpherical(s).add(this.ctl.target); this.cam.lookAt(this.ctl.target); this.cam.zoom = zi * Math.pow(z1 / zi, k); this.cam.updateProjectionMatrix(); this.ctl.panSpeed = 1 / this.cam.zoom; this.sujo = true
    }
    this.viraPino = true
    if (this.calmo || dur <= 0) { this.anim = null; poe(1); return }
    const ini = performance.now(); poe(0)
    this.anim = (t) => { const x = Math.min(1, (t - ini) / dur), k = x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; poe(k); return x < 1 }
  }
  /** Desliza até o ponto se ele ficou fora da tela ou atrás de um painel, sem mudar o tamanho nem o ângulo. */
  traz(c: [number, number, number]) {
    const e = this.canvas.parentElement!, w = e.clientWidth, h = e.clientHeight, { t, r, b, l } = this.folga
    this.cam.updateMatrixWorld(); const p = new T.Vector3(...c).project(this.cam), x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h
    if (x > l + 24 && x < w - r - 24 && y > t + 24 && y < h - b - 40) return
    const uh = Math.max(0.2, (h - t - b) / h), uw = Math.max(0.2, (w - l - r) / w) * (w / h), d = this.cam.position.distanceTo(this.ctl.target) / this.cam.zoom
    this.olha({ c, r: d * Math.tan((this.cam.fov * Math.PI) / 360) * Math.min(uh, uw), margem: 1 }, 450)
  }
  /** Gira meia-volta em torno do que está no centro. */
  gira() { const o = this.cam.position.clone().sub(this.ctl.target).normalize(); this.olha({ ...this.miraAtual, de: undefined, dir: [-o.x, o.y, -o.z] }, 800) }
  recentra() { this.olha({ ...this.miraAtual, de: undefined }, 500) }
  corte(c: Corte | null) {
    this.u.uTemCorte.value = c ? 1 : 0; const rx = !c, cp = !!c?.capa; if (rx !== this.comRx || cp !== this.comCapa) { this.comRx = rx; this.comCapa = cp; this.refaz() }
    if (c) { const v = [0, 0, 0]; v[c.eixo] = c.inv ? -1 : 1; (this.u.uCorte.value as T.Vector4).set(v[0], v[1], v[2], c.inv ? -c.pos : c.pos) }
    this.sujo = true
  }

  private quadro(t: number) {
    if (this.anim && !this.anim(t)) this.anim = null
    if (!this.anim) this.ctl.update()
    const dp = (t - this.pulso0) / 1500; if (dp < 1.1) { this.u.uPulso.value = dp >= 0 && dp < 1 ? Math.sin(dp * Math.PI * 2) ** 2 * (1 - dp) : 0; this.sujo = true }
    if (!this.sujo || this.canvas.parentElement!.clientWidth < 2) return
    this.sujo = false
    const d = this.cam.position.distanceTo(this.ctl.target); this.cam.near = Math.max(0.3, d * 0.06, d - 190); this.cam.far = d + 260; this.cam.updateProjectionMatrix()
    // Inclina o alfinete para cima na tela, para a cabeça não tapar o ponto que ele marca.
    if (this.pino.visible && (this.viraPino || this.anim)) { this.viraPino = false; const e = this.cam.matrixWorld.elements, v = new T.Vector3(e[4] * 0.9 + e[0] * 0.4, e[5] * 0.9 + e[1] * 0.4, e[6] * 0.9 + e[2] * 0.4).add(this.normalPino).normalize(); this.pino.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v) }
    this.uFino.value = (d / this.cam.zoom) * 0.0011
    if (this.pino.visible) { const k = (this.cam.position.distanceTo(this.pino.position) * 0.052) / this.cam.zoom; this.pino.scale.setScalar(k) }
    this.r.render(this.cena, this.cam)
  }

  // ---------- toque ----------
  /** Desenha já, sem esperar o próximo quadro (usado para conferir muitas vistas de uma vez). */
  desenha() { this.sujo = true; this.pulso0 = -1e9; this.quadro(performance.now()) }
  pega(x: number, y: number): number {
    const b = this.canvas.getBoundingClientRect(), w = b.width, h = b.height, px = x - b.left, py = y - b.top
    const { t, r, b: bb, l } = this.folga, cam = this.cam.clone(); cam.setViewOffset(w, h, (r - l) / 2 + px, (bb - t) / 2 + py, 1, 1); cam.updateProjectionMatrix()
    const vis = [...this.pecas].map(([s, p]) => [p, p.id.visible, s] as const)
    if (this.soCorpo) for (const [p, , s] of vis) { p.id.visible = s === 'superficie' }
    let troca: (() => void) | null = null
    if (this.soCorpo) { const p = this.pecas.get('superficie'); if (p) { const g = p.id.geometry, ix = g.index, dr = { ...g.drawRange }; g.setIndex(new T.BufferAttribute(p.dados.idx, 1)); g.setDrawRange(0, p.dados.idx.length); troca = () => { g.setIndex(ix); g.setDrawRange(dr.start, dr.count) } } }
    const px4 = new Uint8Array(4); this.r.setRenderTarget(this.rtId); this.r.clear(); this.r.render(this.cenaId, cam); this.r.readRenderTargetPixels(this.rtId, 0, 0, 1, 1, px4); this.r.setRenderTarget(null)
    troca?.(); for (const [p, v] of vis) p.id.visible = v
    return px4[0] + px4[1] * 256 - 1
  }
  /** Procura também em volta do dedo, para peças finas. */
  pegaPerto(x: number, y: number, raio: number): number {
    for (const f of raio ? [0, 0.5, 1] : [0]) for (let a = 0; a < (f ? 8 : 1); a++) { const k = this.pega(x + Math.cos((a * Math.PI) / 4) * raio * f, y + Math.sin((a * Math.PI) / 4) * raio * f); if (k >= 0) return k }
    return -1
  }
  private toques() {
    let x0 = 0, y0 = 0, t0 = 0, n = 0, ult = 0
    this.canvas.addEventListener('pointerdown', (e) => { n++; x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp; if (n > 1) t0 = -1e9 })
    const solta = (e: PointerEvent) => { n = Math.max(0, n - 1); if (e.type === 'pointerup' && this.aoTocar && e.timeStamp - t0 < 450 && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) { const k = this.pegaPerto(e.clientX, e.clientY, e.pointerType === 'mouse' ? 4 : 12); this.aoTocar(k, k < 0 ? -1 : this.atlas.malhas[k].item) } }
    addEventListener('pointerup', solta); addEventListener('pointercancel', solta)
    this.canvas.addEventListener('pointermove', (e) => { if (!this.aoPassar || e.pointerType !== 'mouse' || e.buttons || e.timeStamp - ult < 70) return; ult = e.timeStamp; const k = this.pega(e.clientX, e.clientY), b = this.canvas.getBoundingClientRect(); this.aoPassar(k < 0 ? -1 : this.atlas.malhas[k].item, e.clientX - b.left, e.clientY - b.top) })
    this.canvas.addEventListener('pointerleave', () => this.aoPassar?.(-1, 0, 0))
  }
}
