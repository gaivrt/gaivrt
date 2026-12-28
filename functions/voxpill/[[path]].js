// Serve the VoxPill site and its release files. Other routes stay with the Astro site.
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

const releaseFile = /^download\/(VoxPill-(\d+\.\d+\.\d+)-(?:setup\.exe|portable\.zip|darwin-(?:arm64|x86_64)\.zip|linux-x86_64\.tar\.gz))$/

async function download(request, match, waitUntil) {
  const [, file, version] = match
  const range = request.headers.get('Range')
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return new Response(null,{status:416})
  const headers = new Headers({'Accept-Encoding':'identity'})
  if (range) headers.set('Range',range)
  const key = new Request(new URL('/voxpill/download/'+file,request.url),{headers})
  const cached = await caches.default.match(key)
  if (cached && (!range || cached.status === 206)) {
    return request.method==='HEAD' ? new Response(null,cached) : cached
  }

  // Resolve the expiring release URL on the edge. Never forward user credentials.
  const source = 'https://github.com/gaivrt/voxpill/releases/download/v'+version+'/'+file
  const options = {method:request.method, headers, redirect:'manual',cf:{cacheTtl:0}}
  let response = await fetch(source,options)
  if ([301,302,303,307,308].includes(response.status)) {
    const target = new URL(response.headers.get('Location'),source)
    await response.body?.cancel()
    if (target.origin !== 'https://release-assets.githubusercontent.com') return new Response(null,{status:502})
    response = await fetch(target.href,options)
  }
  if (![200,206].includes(response.status)) {
    const status = [404,416].includes(response.status) ? response.status : 502
    await response.body?.cancel()
    return new Response(null,{status})
  }
  const out = new Headers({
    'Content-Type':'application/octet-stream',
    'Content-Disposition':'attachment; filename="'+file+'"',
    'X-Content-Type-Options':'nosniff',
    'Accept-Ranges':'bytes',
    'Cache-Control':'public, max-age=86400, no-transform',
  })
  for (const h of ['Content-Length','Content-Range','ETag','Last-Modified']) {
    if (response.headers.has(h)) out.set(h,response.headers.get(h))
  }
  const result = new Response(response.body,{status:response.status,headers:out})
  if (request.method==='GET' && !range && response.status===200) {
    waitUntil(caches.default.put(key,result.clone()))
  }
  return result
}


export async function onRequest({request,waitUntil}) {
  const url = new URL(request.url)
  if (url.pathname === '/voxpill' || url.pathname === '/voxpill/en') {
    url.pathname += '/'
    return Response.redirect(url.href, 301)
  }
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405})
  if (!url.pathname.startsWith('/voxpill/')) return new Response(null,{status:404})
  let path = url.pathname.slice('/voxpill/'.length)
  const file = path.match(releaseFile)
  if (file) return download(request,file,waitUntil)
  if (!path || path === 'en/') path += 'index.html'
  const chunk = /^runtime\/[a-f0-9]{64}$/.test(path)
  if (!chunk && !/^(?:en\/index\.html|(?:runtime\/)?[\w-]+\.(?:html|css|js|svg|txt|xml|json|wasm))$/.test(path)) {
    return new Response(null,{status:404})
  }
  const sources = [origin, origin.replace('/website-dist/', '/refs/heads/website-dist/')]
  // Only immutable, browser-verified model chunks can use the CDN mirror.
  if (chunk) sources.unshift('https://cdn.jsdelivr.net/gh/gaivrt/voxpill@website-dist/')
  let upstream
  for (const base of sources) {
    try {
      upstream = await fetch(base+path,{
        method:request.method, redirect:'manual',
        cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':chunk?2592000:60,'400-599':0}},
      })
      if (upstream.ok) break
      await upstream.body?.cancel()
    } catch { upstream = null }
  }
  if (!upstream) return new Response(null,{status:502})
  if (!upstream.ok) return new Response(null,{status:upstream.status===404?404:502})
  const headers = {
    'Content-Type': chunk ? 'application/octet-stream' : types[path.split('.').pop()],
    'Cache-Control': chunk ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }
  return new Response(upstream.body,{headers})
}
