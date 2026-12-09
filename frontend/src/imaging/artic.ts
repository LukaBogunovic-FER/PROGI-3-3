import { apiFetch } from '../api/http'

// Uvoz slika iz zbirke Art Institute of Chicago (Artic).
// Javni API, ne treba kljuc. Koristimo samo djela u javnom vlasnistvu (CC0).
// Dokumentacija: https://api.artic.edu/docs/

const API_URL = 'https://api.artic.edu/api/v1/artworks/search'
const IIIF_URL = 'https://www.artic.edu/iiif/2'

export type Artwork = {
  id: number
  title: string
  artist: string
  imageId: string
}

// dio odgovora Artic API-ja koji nam treba
type ArticSearchResponse = {
  data: {
    id: number
    title: string | null
    artist_title: string | null
    image_id: string | null
    is_public_domain: boolean
  }[]
}

export function searchUrl(query: string, limit = 24): string {
  const params = new URLSearchParams({
    q: query,
    'query[term][is_public_domain]': 'true',
    fields: 'id,title,artist_title,image_id,is_public_domain',
    limit: String(limit),
  })
  return `${API_URL}?${params.toString()}`
}

// IIIF adresa slike zadane sirine (843 px je velicina koju Artic preporucuje)
export function imageUrl(imageId: string, width = 843): string {
  return `${IIIF_URL}/${imageId}/full/${width},/0/default.jpg`
}

// iz odgovora izbaci djela bez slike i ona koja nisu u javnom vlasnistvu
export function parseSearchResponse(json: ArticSearchResponse): Artwork[] {
  return json.data
    .filter((a) => a.is_public_domain && a.image_id)
    .map((a) => ({
      id: a.id,
      title: a.title || 'Bez naslova',
      artist: a.artist_title || 'Nepoznat autor',
      imageId: a.image_id as string,
    }))
}

export async function searchArtworks(query: string): Promise<Artwork[]> {
  const q = query.trim()
  if (!q) return []

  const response = await fetch(searchUrl(q))
  if (!response.ok) {
    throw new Error(`Artic API nije dostupan (${response.status})`)
  }
  return parseSearchResponse((await response.json()) as ArticSearchResponse)
}

// naziv datoteke iz naslova, npr. "artic-27992-the-bedroom.jpg"
export function fileName(artwork: Artwork): string {
  const slug = artwork.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `artic-${artwork.id}${slug ? `-${slug}` : ''}.jpg`
}

// Skine sliku s Artica i spremi je u radnu okolinu preko postojeceg POST /api/images.
// Vraca naziv pod kojim je backend spremio sliku.
export async function importArtwork(artwork: Artwork): Promise<string> {
  const imageResponse = await fetch(imageUrl(artwork.imageId))
  if (!imageResponse.ok) {
    throw new Error(`Slika se ne može preuzeti (${imageResponse.status})`)
  }
  const blob = await imageResponse.blob()

  const formData = new FormData()
  formData.append('file', new Blob([blob], { type: 'image/jpeg' }), fileName(artwork))

  const uploadResponse = await apiFetch('/api/images', { method: 'POST', body: formData })
  if (!uploadResponse.ok) {
    throw new Error('Spremanje slike nije uspjelo')
  }
  return uploadResponse.text()
}
