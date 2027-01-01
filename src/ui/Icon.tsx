const paths = {
  pulse: 'M2 13h5l3-9 4 16 3-10 2 3h3',
  motors: 'M3 5h7v5H3z M14 5h7v5h-7z M3 14h7v5H3z M14 14h7v5h-7z',
  energy: 'M14 2 4 14h7l-1 8 10-12h-7z',
  alerts: 'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3z M10 20a2.5 2.5 0 0 0 4 0',
  maintenance: 'M21 5a6 6 0 0 1-7.6 7.6l-8 8a2 2 0 0 1-3-3l8-8A6 6 0 0 1 18 2l-4 4 3 3z',
  critical: 'M8 3h8l5 5v8l-5 5H8l-5-5V8z M12 8v5m0 3v.2',
  warning: 'M12 3 2 20h20z M12 9v5m0 3v.1',
  running: 'M2 12h5l3-8 4 16 3-8h5',
  stopped: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9 9h6v6H9z',
  offline: 'M2 2l20 20 M2 8a16 16 0 0 1 4-2 M10 5q7-1 12 3 M5 12q2-2 5-2 M15 10q2 0 4 2 M9 16q3-2 6 0 M12 20h.1',
  eye: 'M2 12Q12-3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  sort: 'm8 9 4-4 4 4m-8 6 4 4 4-4',
  asc: 'M12 20V4m-6 6 6-6 6 6',
  desc: 'M12 4v16m-6-6 6 6 6-6',
  right: 'm9 5 7 7-7 7',
  left: 'm15 5-7 7 7 7',
  close: 'M6 6l12 12M6 18 18 6',
  pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  compact: 'M4 5h16M4 10h16M4 15h16M4 20h16',
  check: 'm5 12 4 4L19 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2',
  peak: 'M3 18l6-7 4 3 8-10 M14 4h7v7',
  leaf: 'M4 20 15 9 M6 18C-1 5 14 7 20 3c1 12-3 19-14 15Z',
  savings: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M15 9h-4a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H9 M12 7v2m0 6v2',
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

export function Brand() {
  return <span className="brand"><span><Icon name="pulse" size={24} /></span>MotorScope</span>
}
