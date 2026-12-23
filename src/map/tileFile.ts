import { PMTiles, type RangeResponse, type Source } from 'pmtiles'

/**
 * Lit la carte depuis un fichier chargé en une fois. Le lecteur d'origine demande des
 * morceaux (en-tête « Range »), ce que Cloudflare Pages ne sait pas servir. La carte est
 * légère, et le mode hors ligne la télécharge de toute façon en entier.
 */
export class WholeFileSource implements Source {
  private file: Promise<ArrayBuffer> | null = null
  private readonly url: string

  constructor(url: string) {
    this.url = url
  }

  getKey() {
    return this.url
  }

  private load() {
    this.file ??= fetch(this.url)
      .then((response) => {
        if (!response.ok) throw new Error(`${this.url} : ${response.status}`)
        return response.arrayBuffer()
      })
      .catch((error: unknown) => {
        this.file = null // Permet de réessayer.
        throw error
      })
    return this.file
  }

  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    return { data: (await this.load()).slice(offset, offset + length) }
  }
}

export const openTiles = (url: string) => new PMTiles(new WholeFileSource(url))
