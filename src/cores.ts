import type { Atlas, Malha } from './atlas.ts'
type RGB = [number, number, number]
const h = (s: string): RGB => [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]
const ORGAOS: [RegExp, string][] = [
  [/liver|hepat/, '8f4a3c'], [/gallbladder|bile/, '7d9350'], [/lung|pulm/, 'd9a5a0'], [/semilunar|leaflet|coronary-leaf/, 'ecd9c6'], [/ventricle|atrium|heart/, 'b4524a'], [/spleen/, '7c3a4c'],
  [/pancrea/, 'd9b277'], [/kidney/, '96493f'], [/renal|ureter|bladder|urethra/, 'd8bd8e'], [/suprarenal/, 'd6a34f'], [/bronch|trachea|epiglottis/, 'c9d6d4'], [/stomach/, 'd99a88'], [/colon|appendix|taenia/, 'cf9a80'], [/jejunum/, 'e0ab98'], [/duodenum/, 'c98b72'],
  [/oesophagus|pharynx|faringe/, 'c97e72'], [/thyroid|tireo/, 'ab4f45'], [/omentum|mesocolon|meso-/, 'e6cf8f'], [/pleura/, 'c9dbe0'], [/tongue|gingiva|palate|uvula|mucosa/, 'd3807c'], [/gland|duct/, 'dcb48a'], [/hypophysis|hipofise|pineal/, 'd29ab0'], [/testis|epididymis|penis|prostate|seminal/, 'd1a08c'],
]
const SENTIDOS: [RegExp, string][] = [[/iris/, '6d8f86'], [/lens|cornea|vitreous|chamber/, 'bcd8df'], [/retina/, 'cf7a4a'], [/sclera/, 'efeae2'], [/cochlea|vestibule/, 'c8a6cf'], [/lacrimal/, 'd9b48f'], [/tympanic/, 'dcd3c4']]
const ENCEF = ['d9b3a4', 'cfa395', 'dfc0ae', 'c99c94', 'd6b8b0', 'e0b9a0']
const NUCLEOS = ['c58ca8', '8fa7c9', 'd9a45e', '7fae9a', 'b58fc4', 'c98a72']
const varia = (c: RGB, k: number, f = 0.09): RGB => { const r = (((k * 2654435761) >>> 0) % 1000) / 1000 - 0.5; return c.map((x) => Math.max(0, Math.min(255, Math.round(x * (1 + r * f * 2))))) as RGB }

export function corDe(m: Malha, a: Atlas): RGB {
  const id = m.item >= 0 ? a.itens[m.item].id : '', it = m.item
  switch (m.sis) {
    case 'ossos': return /tooth|molar|incisor|canine/.test(id) ? h('f3efe4') : /cartilage/.test(id) ? h('bcd0d2') : varia(h('e4d6ba'), it, 0.04)
    case 'musculos': return /retinaculum|aponeurosis|tract|ligament|linea-alba|tarsus|tendon/.test(id) ? h('e3d7c2') : varia(h('b25a4d'), it, 0.1)
    case 'fascias': return /bursa/.test(id) ? h('8fb9c9') : h('d8c7b2')
    case 'arterias': return /pulmonary|lobar|segmental|lingular|basal|lung/.test(id) ? h('4f7fb0') : h('c23b33')
    case 'veias': return /pulmonary|lobar|segmental|lingular|basal|lung/.test(id) ? h('c23b33') : h('3f6da6')
    case 'nervos': return h('dfb63f')
    case 'encefalo': return /nucleus|putamen|pallidus|thalam|caudate|amygdal|hippocamp|fornix|callosum|commissure|ventric|fasciculus|tract|substantia|claustrum|lentiform|horn|column|colliculus|geniculate/.test(id) ? varia(h(NUCLEOS[it % 6]), it, 0.05) : /falx|tentorium|dura/.test(id) ? h('cfc6d8') : varia(h(ENCEF[it % 6]), it, 0.05)
    case 'orgaos': { const o = ORGAOS.find(([r]) => r.test(id)); return varia(h(o ? o[1] : 'cf9a86'), it, 0.05) }
    case 'sentidos': { const o = SENTIDOS.find(([r]) => r.test(id)); return h(o ? o[1] : 'd8b9a4') }
    case 'articulacoes': return /disc|meniscus|symphysis|pulposus|labrum/.test(id) ? h('9fc0c4') : /capsule|membrane/.test(id) ? h('d5c3ad') : varia(h('c2d2ce'), it, 0.05)
    case 'linfaticos': return h('6fa578')
    case 'superficie': return /hair|eyelash|eyebrow/.test(id) ? h('4a3a31') : /nail/.test(id) ? h('e6c3b4') : h('c4937a')
    default: return h('cccccc')
  }
}
