// Media lines in a block's text: `![caption](url)` on a line of its own shows
// a video, a picture or a player from a video site. The viewer in
// @takesix/react has the full rules (utils/media.ts); this is what the
// validator needs to warn about a line that will show nothing.

const MEDIA_LINE = /^\s*!\[([^\]]*)\]\((?:<([^>]+)>|([^)\s]+))\)\s*$/
const MEDIA_EXT = /\.(mp4|m4v|webm|ogv|mov|png|jpe?g|gif|webp|avif|svg)$/i
const DATA_MEDIA = /^data:(video\/[\w.+-]+|image\/(png|jpeg|gif|webp|avif|svg\+xml));base64,/i
const VIDEO_SITE = /^https:\/\/(www\.|m\.|player\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|loom\.com)\//i
const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** Why a media URL shows nothing: `unsafe` (not https, relative or a data: video/picture) or `unknown`; null when it shows. */
export function mediaProblem(url: string): 'unsafe' | 'unknown' | null {
  if (DATA_MEDIA.test(url)) return null
  const relative = !SCHEME.test(url) && !url.startsWith('//')
  if (!relative && !/^https:\/\//i.test(url)) return 'unsafe'
  if (!relative && VIDEO_SITE.test(url)) return null
  return MEDIA_EXT.test(url.replace(/[?#].*$/, '')) ? null : 'unknown'
}

/** The URLs of the media lines of a Markdown text, outside code blocks. */
export function mediaUrls(text: string): string[] {
  const urls: string[] = []
  let fenced = false
  for (const line of text.split('\n')) {
    if (line.startsWith('```')) { fenced = !fenced; continue }
    const m = fenced ? null : MEDIA_LINE.exec(line)
    if (m) urls.push((m[2] ?? m[3]!).trim())
  }
  return urls
}
