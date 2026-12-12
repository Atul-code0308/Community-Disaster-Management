export type CapMsgType = 'Alert' | 'Update' | 'Cancel' | 'Ack' | 'Error';

export interface SachetFeedEntry {
  title: string;
  link: string;
  identifier: string;
  publishedAt: string | null;
}

export interface CapReference {
  sender: string;
  identifier: string;
  sent: string;
}

export interface CapGeocode {
  valueName: string;
  value: string;
}

export interface CapLocalizedInfo {
  language: string;
  category: string;
  event: string;
  urgency: string;
  severity: string;
  certainty: string;
  headline: string;
  description: string;
  instruction: string;
  effectiveAt: string | null;
  onsetAt: string | null;
  expiresAt: string | null;
  areaDesc: string;
}

export interface ParsedCapAlert {
  sourceIdentifier: string;
  sender: string;
  sentAt: string;
  status: string;
  msgType: CapMsgType;
  scope: string;
  references: CapReference[];
  language: string;
  category: string;
  eventType: string;
  urgency: string;
  severity: string;
  certainty: string;
  headline: string;
  description: string;
  instructions: string;
  effectiveAt: string | null;
  onsetAt: string | null;
  expiresAt: string | null;
  affectedArea: string;
  geocodes: CapGeocode[];
  polygonUrl: string | null;
  polygonCoordinates: [number, number][] | null;
  latitude: number | null;
  longitude: number | null;
  localizedInfo: CapLocalizedInfo[];
}

const VALID_MSG_TYPES = new Set<string>(['Alert', 'Update', 'Cancel', 'Ack', 'Error']);

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&');
}

export function isAllowedSachetUrl(rawUrl: string, allowedHosts: string[] = ['sachet.ndma.gov.in']): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && allowedHosts.includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function validateTimestamp(raw: string | null | undefined, requireExplicitTimezone = true): string | null {
  const value = (raw ?? '').trim();
  if (!value) return null;
  if (requireExplicitTimezone && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
    throw new Error(`Timestamp missing explicit timezone offset: ${value}`);
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    throw new Error(`Invalid timestamp: ${value}`);
  }
  return new Date(ms).toISOString();
}

function getAllTagBlocks(xml: string, localName: string): string[] {
  const re = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localName}>`, 'gi');
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    matches.push(match[1]);
  }
  return matches;
}

function getFirstTagText(xml: string, localName: string): string {
  const selfClosing = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localName}(?:\\s[^>]*)?\\/>`, 'i');
  const blockRe = new RegExp(`<(?:[a-zA-Z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localName}>`, 'i');
  const blockMatch = blockRe.exec(xml);
  if (blockMatch) {
    return decodeXmlEntities(blockMatch[1]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (selfClosing.test(xml)) return '';
  return '';
}

function extractIdentifierFromLink(link: string, fallback = ''): string {
  try {
    const u = new URL(link);
    const idParam = u.searchParams.get('identifier');
    if (idParam) return idParam.trim();
  } catch {
    // fallback below
  }
  return fallback.trim();
}

/**
 * Parses either SACHET RSS 2.0 XML (`<rss><channel><item>...`) or SACHET's HTML index feed
 * (`https://sachet.ndma.gov.in/cap_public_website/rss/rss_karnataka.xml`).
 */
export function parseSachetFeed(rawFeed: string, allowedHosts: string[] = ['sachet.ndma.gov.in']): SachetFeedEntry[] {
  const body = rawFeed.trim();
  if (!body) throw new Error('External SACHET feed response was empty.');

  const entries: SachetFeedEntry[] = [];
  const seenLinks = new Set<string>();

  if (/<(?:rss|feed|rdf:RDF)\b/i.test(body)) {
    const itemBlocks = getAllTagBlocks(body, 'item');
    const atomEntries = itemBlocks.length ? itemBlocks : getAllTagBlocks(body, 'entry');
    if (!atomEntries.length && !/<(?:channel|feed)\b/i.test(body)) {
      throw new Error('Malformed RSS/Atom feed document.');
    }
    for (const block of atomEntries) {
      let link = getFirstTagText(block, 'link');
      if (!link) {
        const hrefMatch = /<link[^>]+href=["']([^"']+)["']/i.exec(block);
        if (hrefMatch) link = decodeXmlEntities(hrefMatch[1]).trim();
      }
      if (!link || !isAllowedSachetUrl(link, allowedHosts) || seenLinks.has(link)) continue;
      seenLinks.add(link);
      const title = getFirstTagText(block, 'title');
      const guid = getFirstTagText(block, 'guid') || getFirstTagText(block, 'id');
      const pubRaw = getFirstTagText(block, 'pubDate') || getFirstTagText(block, 'updated');
      let publishedAt: string | null = null;
      if (pubRaw) {
        const ms = Date.parse(pubRaw);
        if (Number.isFinite(ms)) publishedAt = new Date(ms).toISOString();
      }
      const identifier = extractIdentifierFromLink(link, guid || link);
      entries.push({ title, link, identifier, publishedAt });
    }
    return entries;
  }

  // SACHET's official state RSS endpoint serves an XSLT-rendered HTML index with FetchXMLFile links.
  if (/<html\b/i.test(body) && /FetchXMLFile\?identifier=/i.test(body)) {
    const pairRe =
      /<dd>\s*<a[^>]+href=["']([^"']*FetchXMLFile\?identifier=[^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/dd>(?:\s*<dt>[\s\S]*?<span[^>]*class=["']comments["'][^>]*>([\s\S]*?)<\/span>[\s\S]*?<\/dt>)?/gi;
    let m: RegExpExecArray | null;
    while ((m = pairRe.exec(body)) !== null) {
      const link = decodeXmlEntities(m[1]).trim();
      if (!isAllowedSachetUrl(link, allowedHosts) || seenLinks.has(link)) continue;
      seenLinks.add(link);
      const title = decodeXmlEntities(m[2]).replace(/\s+/g, ' ').trim();
      const pubRaw = m[3] ? decodeXmlEntities(m[3]).trim() : '';
      let publishedAt: string | null = null;
      if (pubRaw) {
        const ms = Date.parse(pubRaw);
        if (Number.isFinite(ms)) publishedAt = new Date(ms).toISOString();
      }
      const identifier = extractIdentifierFromLink(link, link);
      entries.push({ title, link, identifier, publishedAt });
    }
    return entries;
  }

  throw new Error('Unsupported or malformed SACHET feed format.');
}

export function parseCapReferences(raw: string): CapReference[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const refs: CapReference[] = [];
  // OASIS CAP 1.2 references are space-delimited triplets "sender,identifier,sent", where sent uses ISO-8601.
  const tokens = trimmed.match(/[^\s,]+,[^\s,]+,[^\s,]+/g) ?? [];
  for (const token of tokens) {
    const parts = token.split(',');
    if (parts.length >= 3) {
      refs.push({
        sender: parts[0].trim(),
        identifier: parts[1].trim(),
        sent: parts.slice(2).join(',').trim(),
      });
    }
  }
  return refs;
}

export function parseCapPolygonCoordinates(rawPolygon: string): {
  coordinates: [number, number][];
  centroidLat: number;
  centroidLon: number;
} | null {
  const pairs = rawPolygon
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [latStr, lonStr] = pair.split(',');
      const lat = Number(latStr);
      const lon = Number(lonStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return null;
      }
      return [lat, lon] as [number, number];
    })
    .filter((pt): pt is [number, number] => pt !== null);

  if (!pairs.length) return null;

  let sumLat = 0;
  let sumLon = 0;
  for (const [lat, lon] of pairs) {
    sumLat += lat;
    sumLon += lon;
  }
  return {
    coordinates: pairs.slice(0, 500),
    centroidLat: Number((sumLat / pairs.length).toFixed(6)),
    centroidLon: Number((sumLon / pairs.length).toFixed(6)),
  };
}

export function parseSachetPolygonXml(rawXml: string): {
  coordinates: [number, number][];
  centroidLat: number;
  centroidLon: number;
} | null {
  const poly = getFirstTagText(rawXml, 'polygon');
  if (!poly) return null;
  return parseCapPolygonCoordinates(poly);
}

function choosePrimaryInfo(infos: CapLocalizedInfo[]): CapLocalizedInfo {
  const english = infos.find((info) => /^en(?:-|$)/i.test(info.language));
  if (english) return english;
  return infos[0];
}

export function parseCapXml(rawXml: string, allowedHosts: string[] = ['sachet.ndma.gov.in']): ParsedCapAlert {
  const trimmed = rawXml.trim();
  const alertMatch = /<(?:[a-zA-Z0-9_-]+:)?alert\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9_-]+:)?alert>/i.exec(trimmed);
  if (!alertMatch) {
    throw new Error('Malformed CAP XML: missing valid <alert> envelope.');
  }
  const alertBody = alertMatch[1];

  const sourceIdentifier = getFirstTagText(alertBody, 'identifier');
  const sender = getFirstTagText(alertBody, 'sender');
  const sentRaw = getFirstTagText(alertBody, 'sent');
  const status = getFirstTagText(alertBody, 'status') || 'Actual';
  const msgTypeRaw = getFirstTagText(alertBody, 'msgType');
  const scope = getFirstTagText(alertBody, 'scope') || 'Public';

  if (!sourceIdentifier || !sender || !sentRaw || !VALID_MSG_TYPES.has(msgTypeRaw)) {
    throw new Error('Malformed CAP XML: missing required identifier, sender, sent timestamp, or msgType.');
  }

  const sentAt = validateTimestamp(sentRaw, true)!;
  const msgType = msgTypeRaw as CapMsgType;
  const references = parseCapReferences(getFirstTagText(alertBody, 'references'));

  const infoBlocks = getAllTagBlocks(alertBody, 'info');
  if (infoBlocks.length === 0 && msgType !== 'Cancel' && msgType !== 'Ack') {
    throw new Error(`Malformed CAP XML (${sourceIdentifier}): missing <info> block for msgType=${msgType}.`);
  }

  const localizedInfo: CapLocalizedInfo[] = [];
  const geocodes: CapGeocode[] = [];
  const seenGeo = new Set<string>();
  let polygonUrl: string | null = null;
  let polygonCoordinates: [number, number][] | null = null;
  let latitude: number | null = null;
  let longitude: number | null = null;

  for (const block of infoBlocks) {
    const language = getFirstTagText(block, 'language') || 'en-IN';
    const category = getFirstTagText(block, 'category') || 'Other';
    const event = getFirstTagText(block, 'event');
    const urgency = getFirstTagText(block, 'urgency') || 'Unknown';
    const severity = getFirstTagText(block, 'severity') || 'Unknown';
    const certainty = getFirstTagText(block, 'certainty') || 'Unknown';
    const headline = getFirstTagText(block, 'headline');
    const description = getFirstTagText(block, 'description');
    const instruction = getFirstTagText(block, 'instruction');
    const effectiveAt = validateTimestamp(getFirstTagText(block, 'effective'), true);
    const onsetAt = validateTimestamp(getFirstTagText(block, 'onset'), true);
    const expiresAt = validateTimestamp(getFirstTagText(block, 'expires'), true);

    const areaBlocks = getAllTagBlocks(block, 'area');
    const areaDescParts: string[] = [];
    for (const area of areaBlocks) {
      const areaDesc = getFirstTagText(area, 'areaDesc');
      if (areaDesc) areaDescParts.push(areaDesc);

      for (const geoBlock of getAllTagBlocks(area, 'geocode')) {
        const valueName = getFirstTagText(geoBlock, 'valueName');
        const value = getFirstTagText(geoBlock, 'value');
        const key = `${valueName}:${value}`;
        if (value && !seenGeo.has(key)) {
          seenGeo.add(key);
          geocodes.push({ valueName, value });
        }
      }

      if (!polygonCoordinates) {
        const polyText = getFirstTagText(area, 'polygon');
        const parsedPoly = polyText ? parseCapPolygonCoordinates(polyText) : null;
        if (parsedPoly) {
          polygonCoordinates = parsedPoly.coordinates;
          latitude = parsedPoly.centroidLat;
          longitude = parsedPoly.centroidLon;
        }
      }

      if (latitude === null || longitude === null) {
        const circleText = getFirstTagText(area, 'circle');
        if (circleText) {
          const [latLon] = circleText.trim().split(/\s+/);
          const [latStr, lonStr] = (latLon ?? '').split(',');
          const lat = Number(latStr);
          const lon = Number(lonStr);
          if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
            latitude = Number(lat.toFixed(6));
            longitude = Number(lon.toFixed(6));
          }
        }
      }
    }

    if (!polygonUrl) {
      for (const paramBlock of getAllTagBlocks(block, 'parameter')) {
        const pName = getFirstTagText(paramBlock, 'valueName');
        const pVal = getFirstTagText(paramBlock, 'value');
        if (/polygon\s*url/i.test(pName) && pVal && isAllowedSachetUrl(pVal, allowedHosts)) {
          polygonUrl = pVal;
          break;
        }
      }
    }

    localizedInfo.push({
      language,
      category,
      event,
      urgency,
      severity,
      certainty,
      headline,
      description,
      instruction,
      effectiveAt,
      onsetAt,
      expiresAt,
      areaDesc: areaDescParts.join('; '),
    });
  }

  const primary = localizedInfo.length
    ? choosePrimaryInfo(localizedInfo)
    : {
        language: 'en-IN',
        category: 'Other',
        event: msgType === 'Cancel' ? 'Cancellation' : 'Alert',
        urgency: 'Unknown',
        severity: 'Unknown',
        certainty: 'Unknown',
        headline: msgType === 'Cancel' ? `CAP Cancellation for ${references[0]?.identifier || sourceIdentifier}` : '',
        description: '',
        instruction: '',
        effectiveAt: null,
        onsetAt: null,
        expiresAt: null,
        areaDesc: '',
      };

  return {
    sourceIdentifier,
    sender,
    sentAt,
    status,
    msgType,
    scope,
    references,
    language: primary.language,
    category: primary.category,
    eventType: primary.event,
    urgency: primary.urgency,
    severity: primary.severity,
    certainty: primary.certainty,
    headline: primary.headline,
    description: primary.description,
    instructions: primary.instruction,
    effectiveAt: primary.effectiveAt,
    onsetAt: primary.onsetAt,
    expiresAt: primary.expiresAt,
    affectedArea: primary.areaDesc,
    geocodes,
    polygonUrl,
    polygonCoordinates,
    latitude,
    longitude,
    localizedInfo,
  };
}
