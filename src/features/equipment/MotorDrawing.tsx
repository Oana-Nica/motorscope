import { memo } from 'react'
import type { Severity } from '../../../shared/metrics.ts'

/** A schematic illustration. Readings and their status are kept in the adjacent text. */
export const MotorDrawing = memo(function MotorDrawing({ moving, heat, shake, spark }: {
  moving: boolean; heat?: Severity; shake?: Severity; spark?: Severity
}) {
  return (
    <svg viewBox="0 0 380 190" className="motor-art" data-moving={moving} data-heat={heat} data-shake={shake} data-spark={spark} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="casing" x2="0" y2="1">
          <stop stopColor="#8bddea" /><stop offset=".14" stopColor="#377ca8" />
          <stop offset=".46" stopColor="#174c7c" /><stop offset=".79" stopColor="#0b2849" /><stop offset="1" stopColor="#286487" />
        </linearGradient>
        <linearGradient id="rim" x2=".8" y2="1">
          <stop stopColor="#cefefa" /><stop offset=".32" stopColor="#5ea5c0" />
          <stop offset=".56" stopColor="#24517a" /><stop offset=".9" stopColor="#0c2544" /><stop offset="1" stopColor="#6097bf" />
        </linearGradient>
        <linearGradient id="shaft" x2="0" y2="1">
          <stop stopColor="#83c8e6" /><stop offset=".29" stopColor="#e8fcff" /><stop offset=".52" stopColor="#6895b7" /><stop offset=".78" stopColor="#244262" /><stop offset="1" stopColor="#84b4cd" />
        </linearGradient>
        <radialGradient id="heat" cx=".45" cy=".5" r=".62">
          <stop stopColor="#ffb454" stopOpacity=".95" /><stop offset=".5" stopColor="#ff5a3c" stopOpacity=".7" /><stop offset="1" stopColor="#ff2d55" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="arc">
          <stop stopColor="#fffbe0" stopOpacity=".95" /><stop offset=".35" stopColor="#ffd34d" stopOpacity=".55" /><stop offset="1" stopColor="#ff9d2e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="halo">
          <stop stopColor="#28d5d0" stopOpacity=".36" /><stop offset="1" stopColor="#0d83a4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="190" cy="93" rx="190" ry="104" fill="url(#halo)" />
      <g transform="rotate(8 190 95)" strokeLinejoin="round" strokeWidth="1.1">
        <g stroke="#78d7f7" strokeOpacity=".44" strokeWidth=".8">
          <path d="M15 94H368M89 16V168M238 9V176" strokeDasharray="8 5 2 5" />
          <ellipse cx="238" cy="94" rx="53" ry="77" strokeDasharray="3 5" />
          <path d="M56 31H32v18M329 130v18h-25M306 41h18v18M56 154H32v-18" />
        </g>
        <g stroke="#72c0df" className="motor-body">
          <path d="M103 121 94 147H79v10h61v-10h-13l4-25m62 3-9 22h-15v10h61v-10h-13l2-21" fill="url(#casing)" />
          <path d="M79 147h61m29 0h61m-142 5h7m83 0h7" />
          <path d="M112 41H85C36 41 36 147 85 147h27Z" fill="url(#casing)" />
          <path d="M84 44C50 58 50 131 84 144M95 42C60 57 60 132 95 146" stroke="#103357" strokeWidth="4" />
          <path d="M238 35H106C59 35 59 153 106 153H238Z" fill="url(#casing)" />
          <path d="M113 35a37 59 0 0 0 0 118" stroke="#103556" strokeWidth="3" />
          <path d="M116 35a37 59 0 0 0 0 118" stroke="#67dfda" strokeWidth="2" />
          {Array.from({ length: 15 }, (_, i) => {
            const angle = (i - 7) * .2
            const x = 119 - 36 * Math.cos(angle)
            const y = 94 + 57 * Math.sin(angle)
            return (
              <g key={i}>
                <path d={`M${x} ${y}h118`} stroke="#062946" strokeWidth="4.5" />
                <path d={`M${x} ${y - 1}h118`} stroke={i < 7 ? '#98e3f5' : '#4293b3'} strokeWidth="1.6" />
              </g>
            )
          })}
          <path className="motor-heat" d="M238 35H106C59 35 59 153 106 153H238Z" fill="url(#heat)" stroke="none" />
          <path d="M127 55V30h57v25Z" fill="#194570" />
          <path d="M127 30l17-12h56l-16 12zm57 0 16-12v26l-16 11Z" fill="url(#rim)" />
          <path d="M127 35h57l16-12M136 43h6m26 0h6" />
          <path d="M129 78h43v26h-43z" fill="#103251" />
          <path d="M134 92h7l4-9 6 17 5-12 3 4h8" stroke="#69fff0" strokeWidth="2" />
          <ellipse cx="225" cy="94" rx="41" ry="61" fill="url(#casing)" />
          <ellipse cx="231" cy="94" rx="41" ry="61" stroke="#63f2e6" strokeWidth="2.5" />
          <ellipse cx="238" cy="94" rx="41" ry="61" fill="url(#rim)" />
          <g transform="translate(238 94) scale(.67 1)">
            <circle r="53" fill="#123857" stroke="#b2f3ff" />
            <circle r="43" stroke="#4288a5" strokeWidth="4" />
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i} transform={`rotate(${i * 45})`}>
                <path d="M-7-19-4-46h8l3 27" fill="url(#rim)" />
                <circle cy="-49" r="3" fill="#06263f" stroke="#c5e6f8" />
              </g>
            ))}
            <circle r="27" fill="url(#rim)" /><circle r="21" fill="#132b45" stroke="#69fff0" />
          </g>
          <path d="M242 81h62v26h-62c-12 0-12-26 0-26Z" fill="url(#shaft)" />
          <ellipse cx="304" cy="94" rx="8.5" ry="13" fill="url(#rim)" />
          <ellipse cx="304" cy="94" rx="3" ry="5" fill="#122a43" />
          <clipPath id="shaft-mask"><rect x="253" y="81" width="41" height="26" /></clipPath>
          <g clipPath="url(#shaft-mask)">
            <path className="shaft-key" d="M259 84h30" stroke="#355d82" strokeWidth="3" strokeLinecap="round" />
          </g>
          <g transform="translate(304 94) scale(.65 1)">
            <g className="spin">
              <path d="M0-6V-11" stroke="#abffef" strokeWidth="3.5" />
            </g>
          </g>
          <g className="shaft-orbit" transform="translate(304 94) scale(.65 1)">
            <circle r="20" stroke="#61f9e9" strokeWidth="1" strokeOpacity=".45" />
            <g className="spin">
              <path d="M0-20A20 20 0 0 1 20 0" stroke="#61f9e9" strokeWidth="2" />
              <circle cy="-20" r="2.5" fill="#bcfff8" stroke="none" />
            </g>
          </g>
          <g className="motor-haze" stroke="#ffb27a" strokeWidth="2" strokeLinecap="round">
            {[98, 118, 206, 226].map(x => <path key={x} d={`M${x} 27c-5-5 5-9 0-14s5-9 0-14`} />)}
          </g>
          <g className="motor-spark" strokeLinecap="round" stroke="#fff6c2" strokeWidth="3">
            <circle cx="160" cy="34" r="46" fill="url(#arc)" stroke="none" />
            <path d="M126 38l-20-5 8-7-25-2 6-7-22-1" /><path d="M201 30l20-3-6-8 25-1-5-8 22-1" /><path d="M150 17l4-8 6 5 6-11" />
          </g>
        </g>
        <g className="motor-waves" stroke="#ff8ea2" strokeWidth="3.5" strokeLinecap="round">
          <path d="M44 66Q30 94 44 122M322 62Q338 94 322 126" /><path d="M31 56Q12 94 31 132M335 52Q356 94 335 136" /><path d="M18 46Q-6 94 18 142M348 42Q374 94 348 146" />
        </g>
      </g>
    </svg>
  )
})
