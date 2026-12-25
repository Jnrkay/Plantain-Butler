// Line icons for the money screens, drawn on a 24 grid. House supplies keeps its own set in lib/icons.
const PATHS = {
  pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  file: 'M12 16V4M7 9l5-5 5 5M4 15v5h16v-5',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  flip: 'M8 9l4-4 4 4M8 15l4 4 4-4',
  chev: 'M6 9l6 6 6-6',
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  plus: 'M12 5v14M5 12h14',
  inbox: 'M4 13 7 5h10l3 8v6H4zM4 13h5l1 3h4l1-3h5',
  chat: 'M4 4h16v12H9l-5 4z',
  groceries: 'M4 9h16l-2 11H6zM8 9l3-5M16 9l-3-5M10 13v3M14 13v3',
  bills: 'M13 3 6 13h5l-1 8 8-11h-5z',
  car: 'M4 16v-4l2-6h12l2 6v4zM4 12h16M6 16v3M18 16v3M7 14h1M16 14h1',
  baby: 'M9 8h6l1 3v10H8V11zM10 8V5h4v3M12 2v3M8 14h4M8 17h4',
  school: 'M4 5h7l1 1 1-1h7v14h-7l-1 1-1-1H4zM12 6v13',
  health: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  church: 'M12 2v6M10 4h4M5 21v-8l7-5 7 5v8zM10 21v-5h4v5',
  family: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-4 2-6 5-6s5 2 5 6M16 11a3 3 0 1 0 0-6M16 14c3 0 5 2 5 6',
  rent: 'M14 10a4 4 0 1 0-4 4l1-1 1 1v2h2v2h2v3h4v-4l-6-6',
  eating: 'M7 3v7M4 3v5c0 2 1 3 3 3s3-1 3-3V3M7 11v10M17 3c-2 0-3 3-3 6v4h3M17 3v18',
  subs: 'M4 5h16v11H4zM9 20h6M12 16v4M10 8v5l4-2.500z',
  clothes: 'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c0 2-2 3-4 3S8 6 8 4z',
  save: 'M12 3 5 6v6c0 5 3 7 7 9 4-2 7-4 7-9V6z',
  pets: 'M12 12c-3 0-5 3-5 5s2 3 5 2c3 1 5 0 5-2s-2-5-5-5zM6 10v1M10 6v1M14 6v1M18 10v1',
  travel: 'M4 8h16v12H4zM9 8V4h6v4M9 8v12M15 8v12',
  other: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  back: 'M14 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  more: 'M6 6h.01M6 12h.01M6 18h.01M14 6h.01M14 12h.01M14 18h.01',
  x: 'M5 5l14 14M19 5 5 19',
  ok: 'M5 12l5 5 9-10',
  cam: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  paste: 'M6 5h12v16H6zM9 3h6v4H9zM9 12h6M9 16h4',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  lock: 'M6 11h12v9H6zM9 11V7a3 3 0 0 1 6 0v4',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  send: 'M4 12 20 4l-6 16-3-7z',
  find: 'M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM16 16l4 4',
  eye: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  shut: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM5 19 19 5',
  in: 'M12 4v13M6 11l6 6 6-6M5 21h14',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6h2H4zM10 20h4',
  tune: 'M4 8h9M17 8h3M15 6v4M4 16h3M11 16h9M9 14v4',
  wallet: 'M4 6h15v3M4 6v13h16V9H6L4 7M16 14h.01',
}
export function Ic({ k, s = 22 }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={k === 'more' ? 3 : 1.6} strokeLinecap="square" aria-hidden="true">
      <path d={PATHS[k] || PATHS.other} />
    </svg>
  )
}
// Small icons beside text, cut to their drawn edge so they line up with it
const BOX = { plus: [4.2, 4.2, 15.6, 15.6], swap: [3.2, 3.2, 17.6, 17.6], ok: [3.2, 5.2, 17.6, 13.6], next: [8.2, 4.2, 8.6, 15.6], chev: [5.2, 8.2, 13.6, 7.6], flip: [7.2, 4.2, 9.6, 15.6] }
export function Tic({ k, s = 15 }) {
  const b = BOX[k], z = (s / 24) * 1.1
  return (
    <svg className="ti" width={(b[2] * z).toFixed(2)} height={(b[3] * z).toFixed(2)} viewBox={b.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true">
      <path d={PATHS[k]} />
    </svg>
  )
}
