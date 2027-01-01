/** This screen belongs to the demo identity provider and runs without the React app. */
export function rolePage(links: string[]) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Choose a demo role · MotorScope</title>
<style>
:root { color-scheme:light dark; font:16px system-ui,sans-serif; color:light-dark(#14243e,#eef4fe); --muted:light-dark(#556780,#b4c5da); --accent:light-dark(#1957bd,#88bcff) }
body { margin:0; display:grid; place-items:center; min-height:100dvh; background:radial-gradient(ellipse at 80% 40%,#164a64,transparent 58%),#09172c }
main { width:min(29rem,100% - 2rem); margin:1rem 0; box-sizing:border-box; padding:clamp(1.3rem,5vw,2.4rem); background:light-dark(white,#131f32); border-radius:1.3rem; box-shadow:0 24px 72px #01091755 }
header { display:flex; align-items:center; gap:.6rem; font-size:1.18rem; font-weight:700; letter-spacing:-.045em }
svg { background:#51e0ce; padding:.45rem; border-radius:.65rem }
h1 { margin:1.7rem 0 .4rem; font-size:1.65rem; letter-spacing:-.035em }
p, small { color:var(--muted); line-height:1.55 }
p { margin:0 0 1.4rem; font-size:.91rem }
a { display:grid; grid-template-columns:1fr auto; align-items:center; gap:.25rem .6rem; margin-top:.65rem; padding:.9rem 1rem; border:1px solid light-dark(#dce3ed,#364b66); border-radius:.75rem; color:inherit; text-decoration:none }
a::after { content:'›'; grid-area:1/2/3; font-size:1.5rem; color:var(--accent) }
a:hover, a:focus-visible { border-color:var(--accent); background:light-dark(#eff5ff,#1e314a) }
a:focus-visible { outline:2px solid var(--accent); outline-offset:2px }
</style>
</head>
<body>
<main>
<header><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 13h5l3-9 4 16 3-10 2 3h3" fill="none" stroke="#082542" stroke-width="2" stroke-linejoin="round"/></svg>MotorScope</header>
<h1>Choose a demo role</h1>
<p>This demo identity provider signs you in without a password. Your role determines which sites and tools you can use.</p>
${links.join('\n')}
</main>
</body>
</html>`
}
