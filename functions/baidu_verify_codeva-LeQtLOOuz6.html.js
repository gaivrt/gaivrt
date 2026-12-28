// Serve the exact Baidu verification URL without Pages' .html redirect.
export function onRequest() {
  return new Response('d0081406ad24fbf7bfab1092ab058109', {
    headers: {'Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex'},
  })
}
