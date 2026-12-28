import axios from 'axios';

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'igshid',
  'igsh',
  'si',
  'ref',
  'ref_src',
  'feature',
  'share_id',
  '_r',
  'is_from_webapp',
  'sender_device',
  't',
  'start',
  'end',
  'list',
  'index',
  'pp',
  'ab_channel',
  'app',
  'hvrq',
  'fqnt',
  'jplx',
  '_t',
  'checksum',
]);

const SHORTLINK_HOSTS = new Set([
  'vm.tiktok.com',
  'vt.tiktok.com',
  'instagr.am',
  'bit.ly',
  'tinyurl.com',
]);

const DEFAULT_SHORTLINK_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower);
}

export function isShortlinkUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (SHORTLINK_HOSTS.has(host)) return true;
    if ((host === 'tiktok.com' || host === 'm.tiktok.com') && /^\/t\/[^/?#]+/i.test(parsed.pathname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isLoginOrChallengeUrl(candidateUrl: string): boolean {
  try {
    const parsed = new URL(candidateUrl);
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    if (pathname === '/') return true;
    return /^\/(?:login|accounts\/login|challenge|checkpoint)(?:\/|$)/i.test(pathname);
  } catch {
    return true;
  }
}

function sanitizeRedirectCandidate(candidateUrl: string, fallbackUrl: string): string {
  try {
    const parsed = new URL(candidateUrl, fallbackUrl);
    if (!/^https?:$/i.test(parsed.protocol)) {
      return fallbackUrl;
    }

    if (isLoginOrChallengeUrl(parsed.toString())) {
      for (const param of ['redirect_url', 'next', 'url', 'target']) {
        const inner = parsed.searchParams.get(param);
        if (!inner) continue;
        try {
          const innerParsed = new URL(inner, parsed.origin);
          if (
            /^https?:$/i.test(innerParsed.protocol) &&
            !isLoginOrChallengeUrl(innerParsed.toString())
          ) {
            return innerParsed.toString();
          }
        } catch {
          // ignore invalid nested URL
        }
      }
      return fallbackUrl;
    }

    return parsed.toString();
  } catch {
    return fallbackUrl;
  }
}

function extractAxiosFinalUrl(res: any, requestedUrl: string): string | null {
  if (!res || typeof res !== 'object') return null;
  const responseUrl = res.request?.res?.responseUrl;
  if (typeof responseUrl === 'string' && responseUrl.startsWith('http')) {
    return responseUrl;
  }
  const location = res.headers?.location;
  if (typeof location === 'string' && location.trim().length > 0) {
    try {
      return new URL(location.trim(), requestedUrl).toString();
    } catch {
      return null;
    }
  }
  const configUrl = res.config?.url;
  if (typeof configUrl === 'string' && configUrl.startsWith('http') && configUrl !== requestedUrl) {
    return configUrl;
  }
  return null;
}

export async function resolveShortlinkUrl(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<string> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return trimmed;

  const tryMethod = async (method: 'head' | 'get'): Promise<string | null> => {
    const res =
      method === 'head'
        ? await axios.head(trimmed, {
            maxRedirects: 5,
            timeout: 5000,
            headers: { 'User-Agent': DEFAULT_SHORTLINK_USER_AGENT },
            validateStatus: (status) => status >= 200 && status < 400,
            signal,
          })
        : await axios.get(trimmed, {
            maxRedirects: 5,
            timeout: 5000,
            responseType: 'stream',
            headers: { 'User-Agent': DEFAULT_SHORTLINK_USER_AGENT },
            validateStatus: (status) => status >= 200 && status < 400,
            signal,
          });

    if (res?.data && typeof (res.data as any).destroy === 'function') {
      try {
        (res.data as any).destroy();
      } catch {
        // ignore
      }
    }

    return extractAxiosFinalUrl(res, trimmed);
  };

  try {
    const headUrl = await tryMethod('head');
    if (headUrl) {
      const sanitized = sanitizeRedirectCandidate(headUrl, trimmed);
      if (sanitized !== trimmed) {
        return sanitized;
      }
    }
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError' || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
  }

  try {
    const getUrl = await tryMethod('get');
    if (getUrl) {
      return sanitizeRedirectCandidate(getUrl, trimmed);
    }
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError' || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
  }

  return trimmed;
}

export function normalizeSourceUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Handle demo:// URLs explicitly and gracefully
  if (/^demo:\/\//i.test(trimmed)) {
    const withoutHash = trimmed.split('#')[0];
    return withoutHash.replace(/\/+$/, '').toLowerCase();
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');

    // YouTube canonicalization
    if (hostname === 'youtu.be') {
      const id = pathname.replace(/^\/+/, '').split('/')[0];
      if (id) {
        return `https://youtube.com/watch?v=${encodeURIComponent(id)}`;
      }
    }

    if (
      hostname === 'youtube.com' ||
      hostname === 'm.youtube.com' ||
      hostname === 'music.youtube.com'
    ) {
      const pathMatch = pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/i);
      if (pathMatch?.[1]) {
        return `https://youtube.com/watch?v=${encodeURIComponent(pathMatch[1])}`;
      }
      if (pathname === '/watch') {
        const videoId = parsed.searchParams.get('v')?.trim();
        if (videoId) {
          return `https://youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        }
      }
    }

    // Instagram canonicalization (drops all tracking params like ?hvrq=, ?fqnt=, ?jplx=, ?igsh=)
    if (hostname === 'instagram.com' || hostname === 'instagr.am') {
      const igMatch = pathname.match(/^\/(reels?|p|tv)\/([^/?#]+)/i);
      if (igMatch) {
        const seg = igMatch[1].toLowerCase() === 'reels' ? 'reel' : igMatch[1].toLowerCase();
        return `https://instagram.com/${seg}/${igMatch[2]}`;
      }
    }

    // TikTok canonicalization (/photo/<id> <-> /video/<id>, drops all tracking params)
    if (hostname === 'tiktok.com' || hostname === 'm.tiktok.com') {
      const ttMatch = pathname.match(/^\/(@[^/]+)\/(?:video|photo)\/(\d+)/i);
      if (ttMatch) {
        return `https://tiktok.com/${ttMatch[1]}/video/${ttMatch[2]}`;
      }
    }

    const keptParams: Array<[string, string]> = [];
    parsed.searchParams.forEach((value, key) => {
      if (!isTrackingParam(key)) {
        keptParams.push([key, value]);
      }
    });

    keptParams.sort((a, b) => {
      if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
      return a[1].localeCompare(b[1]);
    });

    const search =
      keptParams.length > 0
        ? `?${new URLSearchParams(keptParams).toString()}`
        : '';

    return `${protocol}//${hostname}${port}${pathname}${search}`;
  } catch {
    return trimmed
      .split('#')[0]
      .replace(/\/+$/, '')
      .toLowerCase();
  }
}
