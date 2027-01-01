import { useAuth } from '../auth/auth.tsx'
import { MotorDrawing } from '../features/equipment/MotorDrawing.tsx'
import { trackPointer } from '../lib/motion.ts'
import { Brand, Icon } from '../ui/Icon.tsx'
import { Circuit } from './Circuit.tsx'
import './sign-in.css'

export function SignIn() {
  const { signIn, notice } = useAuth()
  return (
    <main className="sign-in grid min-h-dvh place-items-center p-4" onPointerMove={trackPointer}>
      <Circuit />
      <div className="panel welcome">
        <div className="welcome-copy">
          <Brand />
          <h1>Electric asset monitor</h1>
          <p>Track motor health, investigate alerts and spot energy losses across industrial sites.</p>
          {notice && <p role="alert" className="rounded-md border border-warning bg-warning/15 px-3 py-2 text-sm">{notice}</p>}
          <button className="btn primary" onClick={signIn}>Sign in <Icon name="right" /></button>
          <small>Choose a demo role on the next screen. All sites and readings are simulated.</small>
        </div>
        <div className="blueprint" aria-hidden="true">
          <div className="blueprint-label"><Icon name="pulse" /> Motor diagnostics</div>
          <MotorDrawing moving />
          <svg className="blueprint-trace" viewBox="0 0 320 36" fill="none">
            <path d="M0 18H320" stroke="#63859f" strokeDasharray="2 4" />
            <path d="M0 18h34l9-5 8 10 9-5h20l7-9 9 21 10-27 9 24 8-16 6 7h46l8-5 8 10 10-5h18l8-9 9 21 10-27 9 24 8-16 6 7h51"
              stroke="#61e7cf" strokeWidth="1.7" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </main>
  )
}
