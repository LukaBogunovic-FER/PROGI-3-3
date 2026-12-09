import { useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Group,
  Image,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { importArtwork, imageUrl, searchArtworks } from '../imaging/artic'
import type { Artwork } from '../imaging/artic'

type Props = {
  opened: boolean
  onClose: () => void
  // poziva se nakon uspjesnog uvoza, npr. da workspace ponovno ucita slike
  onImported?: (filename: string) => void
}

// Prozor za pretragu javnih djela u zbirci Art Institute of Chicago i uvoz u radnu okolinu
export default function ArticImportDialog({ opened, onClose, onImported }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Artwork[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [importingId, setImportingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function handleSearch() {
    if (!query.trim()) return
    setSearching(true)
    setError(null)
    setSuccess(null)
    try {
      setResults(await searchArtworks(query))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Pretraga nije uspjela')
    } finally {
      setSearching(false)
    }
  }

  async function handleImport(artwork: Artwork) {
    setImportingId(artwork.id)
    setError(null)
    setSuccess(null)
    try {
      const filename = await importArtwork(artwork)
      setSuccess(`"${artwork.title}" je spremljena u radnu okolinu.`)
      onImported?.(filename)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Uvoz nije uspio')
    } finally {
      setImportingId(null)
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Uvoz slike iz muzeja (Art Institute of Chicago)" size="xl">
      <Stack>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleSearch()
          }}
        >
          <Group align="flex-end">
            <TextInput
              label="Pretraga"
              placeholder="npr. monet, cat, landscape"
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              style={{ flex: 1 }}
            />
            <Button type="submit" loading={searching} disabled={!query.trim()}>
              Traži
            </Button>
          </Group>
        </form>

        <Text size="xs" c="dimmed">
          Prikazuju se samo djela u javnom vlasništvu (CC0). Klikom na "Uvezi" slika se sprema u radnu okolinu.
        </Text>

        {error && (
          <Alert color="red" withCloseButton onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert color="teal" withCloseButton onClose={() => setSuccess(null)}>
            {success}
          </Alert>
        )}

        {searching && (
          <Group justify="center">
            <Loader size="sm" />
          </Group>
        )}

        {!searching && results && results.length === 0 && (
          <Text c="dimmed">Nema djela u javnom vlasništvu za "{query}".</Text>
        )}

        {!searching && results && results.length > 0 && (
          <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
            {results.map((artwork) => (
              <Card key={artwork.id} withBorder padding="xs" radius="md">
                <Card.Section>
                  <Image src={imageUrl(artwork.imageId, 200)} h={130} fit="cover" alt={artwork.title} />
                </Card.Section>
                <Text size="sm" fw={600} mt="xs" lineClamp={2} title={artwork.title}>
                  {artwork.title}
                </Text>
                <Text size="xs" c="dimmed" lineClamp={1}>
                  {artwork.artist}
                </Text>
                <Button
                  size="xs"
                  mt="xs"
                  fullWidth
                  loading={importingId === artwork.id}
                  disabled={importingId !== null && importingId !== artwork.id}
                  onClick={() => void handleImport(artwork)}
                >
                  Uvezi
                </Button>
              </Card>
            ))}
          </SimpleGrid>
        )}
      </Stack>
    </Modal>
  )
}
