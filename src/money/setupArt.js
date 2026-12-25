// The moving pictures behind setup: bars of money in and out, a house or a person made of
// squares, and a skyline that grows with each wallet. Drawn on one canvas so they can fade
// over one another as the steps change.
import { calm } from './parts'

export const PIX = {
  supplies: '....#....|...#.#...|..#...#..|#########|#########|.#.#.#.#.|.#######.|.#.#.#.#.|..#####..', home: '....####.|...####..|..####...|.#######.|...#####.|...###...|..###....|..oo.....|.oo......', car: '.........|..#####..|.##.#.##.|.#######.|#########|#o#####o#|#########|.##...##.|.........',
  family: '.##......|####.....|.##...o..|.....ooo.|####..o..|####.....|####.ooo.|####.ooo.|#..#.o.o.', giving: '.........|.##...##.|####.##o#|#########|#########|.#######.|..#####..|...###...|....#....', other: '##.......|##..##...|....##...|.......oo|.##....oo|.##......|.....##..|##...##..|##.......',
  daily: '.........|#######..|#########|#######.#|#######.#|#########|#######..|.#####...|.........', subs: '##.......|####.....|######...|########.|#########|########.|######...|####.....|##.......', save: '.......oo|.......oo|....##.oo|....##.oo|....##.oo|.##.##.oo|.##.##.oo|.##.##.oo|.........', own: '....#....|...###...|..#####..|.#######.|####o####|.#######.|..#####..|...###...|....#....',
}
const HOUSE = '.................|........#........|.......###.......|......#####......|.....#######.....|....#########....|...###########...|....##oo#oo##....|....##oo#oo##....|....#########....|....####.####....|....####.####....|.................'
const PERSON = '.................|.......###.......|......#####......|......#####......|......#####......|.......###.......|.................|.....#######.....|....#########....|....######oo#....|....######oo#....|....#########....|.................'
export const WALLET_COLORS = ['#ffb200', '#ff4802', '#f4ddd3', '#d1dedb']
const N = 43, clamp = (x) => Math.max(0, Math.min(1, x))

export function createArt(canvas) {
  const S = { cur: '', was: '', t0: 0, raf: 0, x: -999, where: {}, h: [], own: [], v: [], max: 1, px: null, kind: 'household', w: 0, H: 0, d: 1, dead: false }
  const PICS = {
    flow(g, t, [y0, y1], w, o) {
      const n = 26, G = w / n, H = y1 - y0, A = g.createLinearGradient(0, y0, 0, y0 + H * 0.36), B = g.createLinearGradient(0, y1, 0, y1 - H * 0.36)
      const near = (i) => { const q = (i * G + G / 2 - S.x) / 46; return Math.exp(-q * q) }
      A.addColorStop(0, '#ffb20000'); A.addColorStop(1, '#ffb200'); B.addColorStop(0, '#ff480200'); B.addColorStop(1, '#ff4802')
      const a = (i) => H * (0.27 + 0.13 * Math.sin(i * 0.36 + t * 0.55) + 0.05 * Math.sin(i * 1.1 - t * 0.9) + 0.1 * near(i)), b = (i) => H * (0.25 + 0.13 * Math.sin(i * 0.31 - t * 0.45 + 2.2) + 0.05 * Math.sin(i * 0.9 + t * 0.8) + 0.06 * near(i))
      for (let i = 0; i < n; i++) {
        const x = i * G + G / 2, p = a(i), q = b(i)
        g.globalAlpha = o * 0.28; g.fillStyle = '#f4ddd3'; g.fillRect(x - 0.5, y0 + p, 1, H - p - q)
        g.globalAlpha = o; g.fillStyle = A; g.fillRect(x - 3, y0, 6, p); g.fillStyle = B; g.fillRect(x - 3, y1 - q, 6, q)
      }
      for (let j = 0; j < 16; j++) {
        const u = t * (0.16 + (j % 5) * 0.03) + j * 0.37, s = u % 1, i = Math.floor(((j * 0.618 + Math.floor(u) * 0.271) % 1) * n), ya = y0 + a(i), y = ya + (y1 - b(i) - ya) * s
        g.globalAlpha = o * Math.min(1, s * 8, (1 - s) * 8); g.fillStyle = s < 0.5 ? '#ffb200' : '#ff4802'; g.fillRect(i * G + G / 2 - 3, y - 3, 6, 6)
      }
    },
    // One grid shows a house or a person, so switching only dims and lights squares
    who(g, t, [y0, y1], w, o) {
      const C = 17, R = 13, z = Math.min((w - 40) / C, (y1 - y0) / R) / 1.7, ox = (w - z * C) / 2, oy = y0 + (y1 - y0 - z * R) / 2, pic = (S.kind === 'personal' ? PERSON : HOUSE).split('|'), e = calm() ? 1 : 0.16
      S.px ||= pic.map((r) => [...r].map((c) => [c === '.' ? 0 : 1, c === 'o' ? 1 : 0]))
      const top = -Math.ceil(oy / z), end = R + Math.floor((y1 - oy - z * R) / z), side = Math.ceil(ox / z), full = y0 + (oy - y0) * 0.75
      g.fillStyle = '#f4ddd3'
      for (let y = top; y < end; y++) { const k = clamp((oy + (y + 0.5) * z) / full); g.globalAlpha = o * 0.055 * k * k * (3 - 2 * k); if (k) for (let x = -side; x < C + side; x++) g.fillRect(ox + x * z, oy + y * z, z - 2, z - 2) }
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
        const q = S.px[y][x], c = pic[y][x]
        q[0] += ((c === '.' ? 0 : 1) - q[0]) * e; q[1] += ((c === 'o' ? 1 : 0) - q[1]) * e
        if (q[0] > 0.02) { g.globalAlpha = o * q[0]; g.fillStyle = q[1] > 0.5 ? '#ff4802' : '#ffb200'; g.fillRect(ox + x * z, oy + y * z, z - 2, z - 2) }
      }
    },
    bars(g, t, [y0, y1], w, o, live) {
      const G = (w - 36) / N, H = y1 - y0
      for (let i = 0; i < N; i++) {
        const k = S.own[i], aim = k == null ? 0.07 : S.own[i + 1] !== k && i < N - 1 ? 0 : 0.3 + 0.6 * Math.sqrt(S.v[k] / S.max) + 0.07 * Math.sin(i * 0.6 + t * 1.2)
        if (live) S.h[i] = (S.h[i] || 0) + (aim - (S.h[i] || 0)) * (calm() ? 1 : 0.12)
        const h = (S.h[i] || 0) * H, x = 20 + i * G
        g.fillStyle = '#f4ddd3'; g.globalAlpha = o * 0.15; g.fillRect(x + 1.5, y0, 1, H - h)
        g.globalAlpha = o * (k == null ? 0.3 : 1); g.fillStyle = k == null ? '#f4ddd3' : WALLET_COLORS[k % 4]; g.fillRect(x, y1 - h, 4, h)
      }
    },
  }
  function tick(now) {
    S.raf = 0
    if (S.dead) return
    const g = canvas.getContext('2d'), still = calm(), t = still ? 1.4 : now / 1000, q = still ? 1e4 : now - S.t0
    g.setTransform(S.d, 0, 0, S.d, 0, 0); g.clearRect(0, 0, S.w, S.H)
    const out = clamp(1 - q / 160), inn = clamp((q - 120) / 260)
    if (out && PICS[S.was] && S.where[S.was]) PICS[S.was](g, t, S.where[S.was], S.w, out)
    if (inn && PICS[S.cur] && S.where[S.cur]) PICS[S.cur](g, t, S.where[S.cur], S.w, inn, true)
    g.globalAlpha = 1
    if (PICS[S.cur] ? !still : q < 200) S.raf = requestAnimationFrame(tick)
  }
  return {
    show({ picture, box, kind, values }) {
      S.kind = kind; S.d = Math.min(2, window.devicePixelRatio || 1)
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (canvas.width !== Math.round(w * S.d) || canvas.height !== Math.round(h * S.d)) { canvas.width = Math.round(w * S.d); canvas.height = Math.round(h * S.d) }
      S.w = w; S.H = h
      if (box) S.where[picture] = box
      const T = values.reduce((a, b) => a + b, 0)
      S.v = values; S.max = Math.max(...values, 1)
      let own = []
      if (T > 0) { values.forEach((a, i) => { if (a > 0) own.push(...Array(Math.max(2, Math.round((a / T) * N))).fill(i)) }); own = Array.from({ length: N }, (_, i) => own[Math.floor((i * own.length) / N)]) }
      S.own = own
      if (picture !== S.cur) { S.was = S.cur; S.cur = picture; S.t0 = performance.now(); if (picture === 'bars') S.h = [] }
      if (!S.raf) S.raf = requestAnimationFrame(tick)
    },
    point(x) { S.x = x },
    stop() { S.dead = true; cancelAnimationFrame(S.raf) },
  }
}
