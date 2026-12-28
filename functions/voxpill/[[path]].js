// Serve only the static VoxPill build. Other routes stay with the Astro site.
const origin = 'https://raw.githubusercontent.com/gaivrt/voxpill/website-dist/'
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
  xml: 'application/xml',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  wasm: 'application/wasm',
}

export async function onRequest({request}) {
  const url = new URL(request.url)
  if (url.pathname === '/voxpill' || url.pathname === '/voxpill/en') {
    url.pathname += '/'
    return Response.redirect(url.href, 301)
  }
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405})
  if (!url.pathname.startsWith('/voxpill/')) return new Response(null,{status:404})
  let path = url.pathname.slice('/voxpill/'.length)
  if (!path || path === 'en/') path += 'index.html'
  const chunk = /^runtime\/[a-f0-9]{64}$/.test(path)
  if (!chunk && !/^(?:en\/index\.html|(?:runtime\/)?[\w-]+\.(?:html|css|js|svg|txt|xml|json|wasm))$/.test(path)) {
    return new Response(null,{status:404})
  }
  const upstream = await fetch(origin+path,{method:request.method,redirect:'manual'})
  if (!upstream.ok) return new Response(null,{status:upstream.status===404?404:502})
  const headers = {
    'Content-Type': chunk ? 'application/octet-stream' : types[path.split('.').pop()],
    'Cache-Control': chunk ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }
  return new Response(upstream.body,{headers})
}
