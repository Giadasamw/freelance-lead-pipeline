/**
 * Shared HTML fetching and text extraction for the audit tools.
 *
 * Deliberately regex-based and browser-free: these tools run inside a serverless
 * function, so there is no headless browser and no JavaScript execution. What
 * you get is the server-rendered HTML and nothing more.
 */

export const AUDIT_USER_AGENT =
  "Mozilla/5.0 (compatible; WebsiteAuditBot/1.0; +https://vercel.com) AppleWebKit/537.36"

const MAX_HTML_BYTES = 400_000

export function decodeEntities(input: string) {
  return input
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

export function textContent(html: string) {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim()
}

export function attr(tag: string, name: string) {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i"))
  return match?.[1]?.trim()
}

export function normalizeUrl(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

export type FetchedPage = {
  ok: true
  url: string
  status: number
  html: string
  text: string
  loadMs: number
  bytes: number
}

export type FetchFailure = { ok: false; url: string; error: string }

export async function fetchPage(
  url: string,
  timeoutMs = 15_000
): Promise<FetchedPage | FetchFailure> {
  let parsed: URL
  try {
    parsed = new URL(normalizeUrl(url))
  } catch {
    return { ok: false, url, error: "Invalid URL" }
  }

  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(parsed.toString(), {
      headers: { "user-agent": AUDIT_USER_AGENT, accept: "text/html,*/*" },
      redirect: "follow",
      signal: controller.signal,
    })
    const html = (await response.text()).slice(0, MAX_HTML_BYTES)

    return {
      ok: true,
      url: response.url || parsed.toString(),
      status: response.status,
      html,
      text: textContent(html),
      loadMs: Date.now() - started,
      bytes: Buffer.byteLength(html, "utf8"),
    }
  } catch (error) {
    return {
      ok: false,
      url: parsed.toString(),
      error: error instanceof Error ? error.message : "Request failed",
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Pull same-origin links out of a page, as absolute URLs. Used to find the
 * about/team pages, which is where a company actually describes its size,
 * mission and voice — the homepage rarely does.
 */
export function internalLinks(html: string, baseUrl: string) {
  const base = new URL(baseUrl)
  const found = new Map<string, string>()

  for (const tag of html.match(/<a\b[^>]*>/gi) ?? []) {
    const href = attr(tag, "href")
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue

    try {
      const resolved = new URL(href, base)
      if (resolved.hostname !== base.hostname) continue
      resolved.hash = ""
      found.set(resolved.toString(), textContent(tag))
    } catch {
      // Malformed href, skip it.
    }
  }

  return [...found.keys()]
}
