const paths:Record<string,string>={
  pair:'M3 4h7v16H3z M14 4h7v16h-7z',
  wipe:'M8 5H4v14h4M16 5h4v14h-4M12 2v20M9 10l-2 2 2 2M15 10l2 2-2 2',
  solo:'M4 4h16v16H4zM9 12l2.2 2.2L16 9',
  full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  exit:'M9 4v5H4M15 4v5h5M20 15h-5v5M9 20v-5H4',
  play:'M7 4.5 19 12 7 19.5Z',pause:'M7 5h3v14H7zM14 5h3v14h-3z',
  next:'M5 5l10 7-10 7z M19 5v14',prev:'M19 5 9 12l10 7z M5 5v14',
  step:'M5 6l8 6-8 6z M17 5v14 M21 5v14',
  restart:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  loop:'M4 10V8c0-2 1-3 3-3h13l-3-3M20 5l-3 3M20 14v2c0 2-1 3-3 3H4l3 3M4 19l3-3',
  list:'M3 6h13M3 12h13M3 18h8M16 15l5 3-5 3z',
  check:'M4 12l5 5L20 6',arrow:'M12 4v16m-6-6 6 6 6-6',
  sparkle:'M12 2Q12 11 22 12Q12 13 12 22Q11 13 2 12Q11 11 12 2Z',
  stand:'M5 20V9L4 3l5 3q3-1 6 0l5-3-1 6v11M5 20h4v-4m10 4h-4v-4M9 10v1m6-1v1',
  ears:'M4 18 5 7l6 5h2l6-5 1 11M2 6 4 3m18 3-2-3M9 16v1m6-1v1',
  new:'M12 3v13m-5-5 5 5 5-5M5 21h14',
  quick:'M6 5l6 5 6-5M6 12l6 5 6-5M5 21h14',
  rise:'M12 17V4m-6 6 6-6 6 6M5 21h14',
  run:'M2 8h7M2 12h4M5 16h3M10 13l5-9-1 7h7l-9 10 2-8z',
  walk:'M8 13c-3 0-4-3-3-6s5-4 5 0v4q0 2-2 2M6 16h4m5-6c3 0 5 3 4 6s-5 4-5 0v-4q0-2 1-2m-1-3h4',
  idle:'M2 13h4l3-8 4 14 3-10 2 4h4',
  touch:'M9 13V5a1.7 1.7 0 0 1 3.4 0v6m0-2 5 1q3 .5 3 4v1c0 4-2 6-6 6h-2q-2 0-4-2l-5-6q1-3 4-1l2 2',
  stretch:'M3 11V4h7M3 4l7 7m11 2v7h-7m7 0-7-7',
  belly:'M12 20 4 12Q0 6 6 4q4-1 6 3 2-4 6-3 6 2 2 8z',
  pickup:'M3 15v-4m18 4v-4M2 15q3 7 10 6t10-6M12 15V3m-5 5 5-5 5 5',
  hen:'M3 17q0-7 6-8l1-5 4 3 6-2-1 5q4 4 1 8H5q-3 0-2-2M13 12h.1m4 0h.1M9 18v-2',
  loaf:'M3 13h18q1 7-5 7H8q-6 0-5-7ZM7 9Q10 7 7 5m5 4q3-3 0-6m5 6q3-2 0-4',
  sleep:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14ZM17 3v6m-3-3h6',
  zoom:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM6 10h8M10 6v8',
  minimize:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM6 10h8'
}

export default function Icon({name}:{name:string}) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill={['play','pause'].includes(name)?'currentColor':'none'} stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
