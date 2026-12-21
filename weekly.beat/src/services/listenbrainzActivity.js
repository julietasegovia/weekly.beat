const LISTENBRAINZ_API_URL = 'https://api.listenbrainz.org/1'
const MS_PER_DAY = 24 * 60 * 60 * 1000
const PAGE_LIMIT = 1000

async function fetchListensSince(username, sinceMs) {
    const items = []
    let maxTs = null

    // Pages run newest to oldest; max_ts asks for listens before that second.
    while (true) {
        const url = new URL(`${LISTENBRAINZ_API_URL}/user/${encodeURIComponent(username)}/listens`)
        url.searchParams.set('count', String(PAGE_LIMIT))
        if (maxTs) url.searchParams.set('max_ts', String(maxTs))

        const resp = await fetch(url)
        if (resp.status === 404) {
            throw new Error(`ListenBrainz user "${username}" not found`)
        }
        if (!resp.ok) {
            const text = await resp.text()
            throw new Error(`ListenBrainz API error ${resp.status}: ${text.slice(0, 200)}`)
        }

        const listens = (await resp.json()).payload?.listens || []
        for (const listen of listens) {
            if (listen.listened_at * 1000 >= sinceMs) items.push(listen)
        }

        const oldest = listens.at(-1)?.listened_at
        if (!oldest || oldest * 1000 < sinceMs) return items
        maxTs = oldest
    }
}

function summarize(items) {
    const artistCounts = new Map()

    for (const listen of items) {
        const name = listen.track_metadata?.artist_name?.trim()
        if (!name) continue

        const key = name.toLowerCase()
        const existing = artistCounts.get(key)
        if (existing) {
            existing.playCount += 1
        } else {
            artistCounts.set(key, { name, playCount: 1 })
        }
    }

    const topArtists = [...artistCounts.values()].sort((a, b) => b.playCount - a.playCount)

    return {
        totalPlays: items.length,
        topArtists,
    }
}

/**
 * ListenBrainz listening for the last 7 days.
 * Listens are public, so only a username is required (no API key).
 */
export async function getWeeklyActivity(username) {
    if (!username?.trim()) {
        throw new Error('A ListenBrainz username is required')
    }

    const sinceMs = Date.now() - 7 * MS_PER_DAY
    const items = await fetchListensSince(username.trim(), sinceMs)

    return { plays: items, summary: summarize(items) }
}
