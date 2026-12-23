/**
 * Extrait d'un fichier complet, comme le ferait un serveur. La carte est lue par
 * morceaux (en-tête « Range »), ce que le cache des navigateurs ne sait pas faire.
 */
export function sliceResponse(file: Blob, range: string, type: string): Response {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  const [, from, to] = match ?? []
  // « bytes=-500 » demande les 500 derniers octets.
  const start = from ? Number(from) : Math.max(0, file.size - Number(to))
  const end = from && to ? Math.min(Number(to), file.size - 1) : file.size - 1
  if (!match || (!from && !Number(to)) || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.size}` } })
  }
  return new Response(file.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': type,
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${file.size}`,
      'Accept-Ranges': 'bytes',
    },
  })
}
