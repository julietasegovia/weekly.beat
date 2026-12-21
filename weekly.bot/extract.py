
from urllib.parse import urlparse, urlunparse


def _clean_url(url: str | None) -> str | None:
    if not url:
        return None
    parsed = urlparse(url)
    return urlunparse((parsed.scheme, parsed.netloc, parsed.path, "", "", ""))


def _first(item: dict, *keys):
    """First non-empty value among keys (Bandcamp has used snake_case and camelCase)."""
    for key in keys:
        if item.get(key):
            return item[key]
    return None


def _item_tags(item: dict) -> list[str]:
    tags: list[str] = []
    for key in ("tags", "item_tags", "tag_names", "tag_norm_names", "genre_text", "genre"):
        value = item.get(key)
        if not value:
            continue
        if isinstance(value, str):
            tags.append(value)
        elif isinstance(value, list):
            for entry in value:
                if isinstance(entry, str):
                    tags.append(entry)
                elif isinstance(entry, dict):
                    name = entry.get("name") or entry.get("norm_name")
                    if name:
                        tags.append(name)

    seen, out = set(), []
    for tag in tags:
        t = tag.strip().lower()
        if t and t not in seen:
            seen.add(t)
            out.append(t)
    return out


def from_discover_result(item: dict) -> dict:
    item_type = _first(item, "itemType", "item_type", "resultType", "result_type") or "a"
    item_id = _first(item, "itemId", "item_id")
    featured = _first(item, "playerData", "featured_track") or {}

    artist = (
        _first(featured, "artistName", "band_name")
        or _first(item, "albumArtist", "album_artist", "bandName", "band_name")
        or ""
    ).strip()

    if featured.get("title"):
        track = featured["title"].strip()
        track_id = featured.get("id") or item_id
        guid = f"t:{track_id}" if track_id else None
    else:
        track = (item.get("title") or "").strip()
        guid = f"{item_type}:{item_id}" if item_id else None

    album_title = (item.get("title") or "").strip()
    if album_title and track and album_title != track:
        raw_title = f"{artist} - {track} ({album_title})"
    elif artist and track:
        raw_title = f"{artist} - {track}"
    else:
        raw_title = album_title or track or artist or guid or ""

    return {
        "guid": guid,
        "link": _clean_url(_first(item, "itemUrl", "item_url")),
        "raw_title": raw_title,
        "artist": artist or None,
        "track": track or None,
        "album": album_title or None,
        "item_type": item_type or None,
        "published": _first(item, "releaseDate", "release_date"),
        "tags": _item_tags(item),
    }
