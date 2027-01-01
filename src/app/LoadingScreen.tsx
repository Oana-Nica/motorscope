import { Brand } from '../ui/Icon.tsx'

export function LoadingScreen({ message }: { message: string }) {
  return (
    <main className="boot-screen" role="status">
      <Brand />
      <div className="boot-track" aria-hidden />
      <p>{message}</p>
    </main>
  )
}

export function LoadFailure() {
  return (
    <main className="boot-screen" role="alert">
      <Brand />
      <p>Could not load the dashboard. Check your connection and try again.</p>
      <button className="btn primary" onClick={() => location.reload()}>Reload page</button>
    </main>
  )
}
