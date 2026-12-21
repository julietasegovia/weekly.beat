import { useEffect, useState } from 'react'
import { getWeeklyActivity } from './listenbrainzActivity'
import { readWeeklyFeedCache, writeWeeklyFeedCache } from './weeklyFeedCache'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8787'

const FALLBACK_TRACK = [
    { title: 'Girl', artist: "your backend aint connected", blurb: 'dumbass' },
]

function applyFeed(feed, setters) {
    setters.setTracks(feed.tracks)
    setters.setArtistOfWeek(feed.artistOfWeek)
    setters.setAlbumOfWeek(feed.albumOfWeek)
}

export function useWeeklyRecs(username) {
    const [tracks, setTracks] = useState(
        () => readWeeklyFeedCache(username)?.tracks ?? null,
    )
    const [artistOfWeek, setArtistOfWeek] = useState(
        () => readWeeklyFeedCache(username)?.artistOfWeek ?? null,
    )
    const [albumOfWeek, setAlbumOfWeek] = useState(
        () => readWeeklyFeedCache(username)?.albumOfWeek ?? null,
    )
    const [usingFallback, setUsingFallback] = useState(false)
    const [error, setError] = useState(null)

    useEffect(() => {
        if (!username?.trim()) {
            setTracks(null)
            setArtistOfWeek(null)
            setAlbumOfWeek(null)
            setUsingFallback(false)
            setError(null)
            return
        }

        const cached = readWeeklyFeedCache(username)
        if (cached) {
            applyFeed(cached, { setTracks, setArtistOfWeek, setAlbumOfWeek })
            setUsingFallback(false)
            setError(null)
            return
        }

        setTracks(null)
        setArtistOfWeek(null)
        setAlbumOfWeek(null)
        setUsingFallback(false)
        setError(null)

        let cancelled = false

        async function load() {
            try {
                const { summary } = await getWeeklyActivity(username)

                if (summary.topArtists.length === 0) {
                    throw new Error('No listens found in the last 7 days for this profile')
                }

                const resp = await fetch(`${API_BASE}/api/recs/weekly`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        topArtists: summary.topArtists.map(({ name, playCount }) => ({
                            name,
                            playCount,
                        })),
                    }),
                })
                if (!resp.ok) throw new Error(`Backend error ${resp.status}`)

                const data = await resp.json()
                if (cancelled) return

                const feed = {
                    tracks: (data.tracks || []).map((t) => ({ ...t, imageUrl: t.bandcampImageUrl || null })),
                    artistOfWeek: data.artistOfWeek
                        ? { ...data.artistOfWeek, imageUrl: data.artistOfWeek.representativeTrack?.bandcampImageUrl || null }
                        : null,
                    albumOfWeek: data.albumOfWeek
                        ? { ...data.albumOfWeek, imageUrl: data.albumOfWeek.bandcampImageUrl || null }
                        : null,
                }
                // Thrown before caching, so a reload tries again.
                if (feed.tracks.length === 0) throw new Error('No picks returned for this profile')
                writeWeeklyFeedCache(username, feed)
                applyFeed(feed, { setTracks, setArtistOfWeek, setAlbumOfWeek })
                setUsingFallback(false)
                setError(null)
            } catch (err) {
                if (!cancelled) {
                    setTracks(FALLBACK_TRACK)
                    setArtistOfWeek(null)
                    setAlbumOfWeek(null)
                    setUsingFallback(true)
                    setError(err.message)
                }
            }
        }
        load()
        return () => {
            cancelled = true
        }
    }, [username])

    return {
        tracks,
        artistOfWeek,
        albumOfWeek,
        loading: !!username && tracks === null,
        usingFallback,
        error,
    }
}
