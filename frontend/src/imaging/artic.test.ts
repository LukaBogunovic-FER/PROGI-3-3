import { afterEach, describe, expect, it, vi } from 'vitest'
import { fileName, imageUrl, importArtwork, parseSearchResponse, searchArtworks, searchUrl } from './artic'

// primjer odgovora Artic API-ja (skraceno), da testovi ne trebaju internet
const sampleResponse = {
  data: [
    { id: 27992, title: 'A Sunday on La Grande Jatte — 1884', artist_title: 'Georges Seurat', image_id: 'img-1', is_public_domain: true },
    { id: 111, title: 'Modern work', artist_title: 'Someone', image_id: 'img-2', is_public_domain: false },
    { id: 222, title: 'No picture', artist_title: 'Someone', image_id: null, is_public_domain: true },
    { id: 333, title: null, artist_title: null, image_id: 'img-3', is_public_domain: true },
  ],
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('urls', () => {
  it('search url asks only for public domain works', () => {
    const url = new URL(searchUrl('monet'))
    expect(url.origin).toBe('https://api.artic.edu')
    expect(url.searchParams.get('q')).toBe('monet')
    expect(url.searchParams.get('query[term][is_public_domain]')).toBe('true')
    expect(url.searchParams.get('fields')).toContain('image_id')
  })

  it('image url follows the IIIF format', () => {
    expect(imageUrl('abc')).toBe('https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg')
    expect(imageUrl('abc', 200)).toBe('https://www.artic.edu/iiif/2/abc/full/200,/0/default.jpg')
  })
})

describe('parseSearchResponse', () => {
  it('keeps only public domain works that have an image', () => {
    const result = parseSearchResponse(sampleResponse)
    expect(result.map((a) => a.id)).toEqual([27992, 333])
  })

  it('fills in a missing title and artist', () => {
    const result = parseSearchResponse(sampleResponse)
    expect(result[1].title).toBe('Bez naslova')
    expect(result[1].artist).toBe('Nepoznat autor')
  })
})

describe('fileName', () => {
  it('makes a safe file name from the title', () => {
    const name = fileName({ id: 27992, title: 'A Sunday on La Grande Jatte — 1884', artist: '', imageId: 'x' })
    expect(name).toBe('artic-27992-a-sunday-on-la-grande-jatte-1884.jpg')
  })

  it('removes accents', () => {
    expect(fileName({ id: 1, title: 'Été à Paris', artist: '', imageId: 'x' })).toBe('artic-1-ete-a-paris.jpg')
  })
})

describe('searchArtworks', () => {
  it('returns an empty list for an empty query without calling the API', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await searchArtworks('   ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('calls the API and parses the result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(sampleResponse), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await searchArtworks('seurat')
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0][0])).toContain('q=seurat')
    expect(result).toHaveLength(2)
  })

  it('throws a readable error when the API fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 503 })))
    await expect(searchArtworks('monet')).rejects.toThrow('Artic API nije dostupan (503)')
  })
})

describe('importArtwork', () => {
  const artwork = { id: 27992, title: 'La Grande Jatte', artist: 'Georges Seurat', imageId: 'img-1' }

  it('downloads the image and uploads it to /api/images', async () => {
    // testovi se vrte u Node-u bez preglednika, pa CSRF kolacic glumimo ovako
    vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=test-token' })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('https://www.artic.edu/iiif/')) {
        return new Response(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), { status: 200 })
      }
      if (url === '/api/csrf') return new Response('', { status: 200 })
      if (url === '/api/images' && init?.method === 'POST') return new Response('abc123.jpg', { status: 201 })
      return new Response('', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const saved = await importArtwork(artwork)
    expect(saved).toBe('abc123.jpg')

    const upload = fetchMock.mock.calls.find(([url]) => String(url) === '/api/images')!
    const body = upload[1]!.body as FormData
    const file = body.get('file') as File
    expect(file.name).toBe('artic-27992-la-grande-jatte.jpg')
    expect(file.type).toBe('image/jpeg')
  })

  it('throws when the image cannot be downloaded', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })))
    await expect(importArtwork(artwork)).rejects.toThrow('Slika se ne može preuzeti (404)')
  })
})
