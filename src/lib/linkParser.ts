import { CapacitorHttp } from '@capacitor/core';
import { CROTCH_TYPE_OPTIONS, MATERIAL_OPTIONS } from '@/types';

export type LinkParseResult = {
  url: string | null;
  brand?: string;
  thickness?: string;
  item_no?: string;
  material?: string;
  crotch_type?: string;
};

const DEFAULT_BRANDS = [
  '宝娜斯', '浪莎', '梦娜', '永春', '诉吻', '伊丝魅莎', '足裳记', '珞樱', '花木妍', '段宇',
  '南极人', '恒源祥', '猫人', '婷美', '北极绒', '俞兆林', '红豆', '三枪', '都市丽人', '爱慕',
  '厚木', 'ATSUGI', 'Wolford', 'FALKE', 'Calzedonia', '优衣库', 'UNIQLO', '无印良品', 'MUJI',
  '蕉内', 'Bananain', 'ubras', '七匹狼', '花花公子', '金利来',
];

// Words that look like a brand when they appear before "丝袜/连裤袜" but are not.
const BRAND_STOPWORDS = [
  '女士', '男士', '女款', '男款', '女式', '男式', '女性', '夏季', '春夏', '春秋', '冬季', '秋冬',
  '薄款', '加厚', '新款', '正品', '官方', '旗舰', '品牌', '性感', '纯色', '黑色', '白色', '肤色',
  '肉色', '丝袜', '连裤袜', '打底裤', '打底', '袜子', '长筒袜', '过膝袜', '防勾丝', '任意剪',
  '均码', '大码', '中筒', '短袜', '船袜', '隐形', '冰丝', '蕾丝', '超薄', '显瘦', '光腿', '神器',
  '袜业', '内衣', '服饰', '专营店', '专卖店', '旗舰店', '官方旗舰店', '女', '男',
];

const MATERIAL_PATTERNS: Array<{ value: string; pattern: RegExp }> = [
  { value: 'velvet', pattern: /天鹅绒/ },
  { value: 'core_spun', pattern: /包[芯心]丝|包芯/ },
  { value: 'xuedaili', pattern: /雪[黛代]丽/ },
];

const CROTCH_PATTERNS: Array<{ value: string; pattern: RegExp }> = [
  { value: 'T_crotch', pattern: /T[档裆]/i },
  { value: 'seamless', pattern: /无缝[档裆]?/ },
  { value: 'one_line', pattern: /一线[档裆]?/ },
  { value: 'open', pattern: /开[档裆]/ },
  { value: 'suspender', pattern: /吊带/ },
  { value: 'long', pattern: /长筒|过膝|高筒/ },
];

const PRODUCT_NOUN = '丝袜|连裤袜|打底裤|长筒袜|过膝袜|中筒袜|短袜|船袜|袜子|袜';

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toHalfWidth = (value: string) =>
  value.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));

const decodeEntities = (value: string) =>
  value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));

export const extractUrl = (raw: string): string | null => {
  const match = raw.match(/https?:\/\/[^\s"'<>，。；、）)】」』]+/i);
  if (!match) return null;
  return match[0].replace(/[.,;!?]+$/, '');
};

/** Pulls the human-readable title out of a share copy (quoted text first). */
export const extractTitleText = (raw: string): string => {
  const text = toHalfWidth(decodeEntities(raw)).replace(/https?:\/\/\S+/gi, ' ');

  const quoted = Array.from(text.matchAll(/[「『“"]([^」』”"]{3,})[」』”"]/g))
    .map((match) => match[1].trim())
    .filter(Boolean);
  if (quoted.length > 0) {
    return quoted.sort((a, b) => b.length - a.length)[0];
  }

  return text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/【[^】]{0,16}】/g, ' ')
    .replace(/复制(?:这条|本条|此条)?(?:信息|口令|链接)?[^。！!]*/g, ' ')
    .replace(/(?:打开|前往)(?:手机)?(?:淘宝|天猫|京东|拼多多|1688|抖音)[^。！!]*/g, ' ')
    .replace(/[【】[\]「」『』]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const detectBrand = (title: string, knownBrands: string[]): string | undefined => {
  const brands = Array.from(new Set([...knownBrands, ...DEFAULT_BRANDS]))
    .map((brand) => brand.trim())
    .filter((brand) => brand.length >= 2)
    .sort((a, b) => b.length - a.length);
  const lower = title.toLowerCase();

  // 1. Known brands: prefer the earliest mention in the title.
  let best: { brand: string; index: number } | null = null;
  for (const brand of brands) {
    const isAscii = /^[\u0020-\u007e]+$/.test(brand);
    const index = isAscii
      ? new RegExp(`(?<![a-z])${escapeRegExp(brand.toLowerCase())}(?![a-z])`).exec(lower)?.index ?? -1
      : lower.indexOf(brand.toLowerCase());
    if (index >= 0 && (!best || index < best.index)) {
      best = { brand, index };
    }
  }
  if (best) return best.brand;

  // 2. "XX旗舰店 / 官方旗舰店 / 专卖店" patterns.
  const shop = title.match(/([\u4e00-\u9fa5A-Za-z]{2,10}?)(?:官方)?(?:旗舰店|专卖店|专营店)/);
  if (shop) {
    const candidate = shop[1].replace(/^(?:淘宝|天猫|京东|拼多多|1688)/, '');
    if (candidate.length >= 2 && !BRAND_STOPWORDS.some((word) => candidate.includes(word))) {
      return candidate;
    }
  }

  // 3. Leading word before a product noun, e.g. "宝娜斯丝袜女薄款".
  const leading = title.match(new RegExp(`^([\\u4e00-\\u9fa5A-Za-z]{2,8})(?=${PRODUCT_NOUN})`));
  if (leading) {
    const candidate = leading[1];
    if (!BRAND_STOPWORDS.some((word) => candidate.includes(word))) {
      return candidate;
    }
  }

  return undefined;
};

const detectThickness = (title: string): string | undefined => {
  // Keep spaces so "8080 80D" / "ATSUGI 110D" still see a word boundary before the number.
  const match =
    title.match(/(?<![A-Za-z0-9])(\d{1,3})\s*(?:D|d)(?![A-Za-z0-9])/) ??
    title.match(/(?<![0-9])(\d{1,3})\s*(?:丹尼尔|丹)/);
  if (!match) return undefined;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0 || value > 200) return undefined;
  return `${value}D`;
};

const detectItemNo = (title: string, brand?: string): string | undefined => {
  const explicit = title.match(/(?:货号|货號|型号|款号|编号|Item\s*No\.?)\s*[:：]?\s*([A-Za-z0-9][A-Za-z0-9._/-]{1,19})/i);
  if (explicit) return explicit[1].replace(/[._/-]+$/, '');

  if (brand) {
    const escaped = escapeRegExp(brand);
    // "宝娜斯 8080 80D" / "宝娜斯 BN-8080"
    const afterBrand = title.match(
      new RegExp(`${escaped}\\s*[-_ ]?([A-Za-z]{1,4}[-_]?\\d{2,6}|\\d{3,6})(?![A-Za-z0-9条双只件装%])`),
    );
    if (afterBrand) return afterBrand[1];
  }

  // Standalone model code anywhere in the title, e.g. "... 一线裆 NR-3301 肤色".
  const code = title.match(/(?<![A-Za-z0-9])([A-Za-z]{1,5}[-_]?\d{2,6})(?![A-Za-z0-9])/);
  if (code) return code[1];

  return undefined;
};

export const extractProductInfo = (rawText: string, knownBrands: string[] = []): LinkParseResult => {
  const url = extractUrl(rawText);
  const title = extractTitleText(rawText);
  if (!title) return { url };

  const brand = detectBrand(title, knownBrands);
  const thickness = detectThickness(title);
  const item_no = detectItemNo(title, brand);
  const material = MATERIAL_PATTERNS.find((item) => item.pattern.test(title))?.value;
  const crotch_type = CROTCH_PATTERNS.find((item) => item.pattern.test(title))?.value;

  return { url, brand, thickness, item_no, material, crotch_type };
};

/** Extracts title / description / keywords text from an HTML product page. */
export const extractPageText = (html: string): string => {
  if (!html) return '';
  const pick = (pattern: RegExp) => {
    const match = html.match(pattern);
    if (!match) return '';
    return decodeEntities(match[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  };
  const title = pick(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle =
    pick(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ||
    pick(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
  const description =
    pick(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']+)["']/i) ||
    pick(/<meta[^>]+property=["']og:description["'][^>]*content=["']([^"']+)["']/i);
  const keywords = pick(/<meta[^>]+name=["']keywords["'][^>]*content=["']([^"']+)["']/i);
  return [title, ogTitle, description, keywords].filter(Boolean).join(' ').slice(0, 3000);
};

export type ProductPageData = {
  text: string;
  images: string[];
};

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const IMAGE_META_PATTERNS = [
  /<meta[^>]+(?:property|name)\s*=\s*["'](?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["'][^>]*?content\s*=\s*["']([^"']+)["']/gi,
  /<meta[^>]+content\s*=\s*["']([^"']+)["'][^>]*?(?:property|name)\s*=\s*["'](?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["']/gi,
  /<link[^>]+rel\s*=\s*["']image_src["'][^>]*?href\s*=\s*["']([^"']+)["']/gi,
];

const IMAGE_URL_PATTERN = /(?:https?:)?\/\/[^\s"'<>\\]+?\.(?:jpe?g|png|webp)(?:[?#][^\s"'<>\\]*)?/gi;

const BAD_IMAGE_HINT =
  /(?:logo|favicon|sprite|avatar|qrcode|qr[-_]?code|placeholder|loading|blank|spacer|pixel|icon|banner|head|footer|nav_|_nav|shoplogo|sellericon)/i;

const normalizeImageUrl = (raw: string, baseUrl?: string): string | null => {
  let cleaned = decodeEntities(raw).trim().replace(/\\u002F/gi, '/').replace(/\\\//g, '/');
  if (!cleaned || cleaned.startsWith('data:')) return null;
  if (cleaned.startsWith('//')) cleaned = `https:${cleaned}`;
  if (!/^https?:\/\//i.test(cleaned)) {
    if (!baseUrl) return null;
    try {
      cleaned = new URL(cleaned, baseUrl).toString();
    } catch {
      return null;
    }
  }
  if (!/\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(cleaned)) return null;
  if (BAD_IMAGE_HINT.test(cleaned)) return null;
  return cleaned;
};

/** Pulls candidate product images out of a page: og:image / twitter:image first, then inline image URLs. */
export const extractPageImages = (html: string, baseUrl?: string): string[] => {
  if (!html) return [];
  const seen = new Set<string>();
  const images: string[] = [];
  const push = (raw: string | undefined) => {
    if (!raw) return;
    const url = normalizeImageUrl(raw, baseUrl);
    if (!url || seen.has(url)) return;
    seen.add(url);
    images.push(url);
  };

  for (const pattern of IMAGE_META_PATTERNS) {
    for (const match of html.matchAll(pattern)) push(match[1]);
  }
  for (const match of html.matchAll(IMAGE_URL_PATTERN)) push(match[0]);

  return images.slice(0, 8);
};

const getHeader = (headers: Record<string, string> | undefined, name: string): string => {
  if (!headers) return '';
  const key = Object.keys(headers).find((item) => item.toLowerCase() === name.toLowerCase());
  return key ? headers[key] || '' : '';
};

/**
 * Best-effort single fetch of the product page (native HTTP on Android, fetch on
 * web where CORS may block it). Returns title/description text plus image URLs.
 */
export const fetchProductPage = async (url: string): Promise<ProductPageData | null> => {
  try {
    const response = await CapacitorHttp.get({
      url,
      headers: {
        'User-Agent': MOBILE_UA,
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
      connectTimeout: 6000,
      readTimeout: 8000,
      responseType: 'text',
    });
    if (response.status < 200 || response.status >= 400) return null;
    const html = typeof response.data === 'string' ? response.data : '';
    if (!html) return null;
    const text = extractPageText(html);
    const images = extractPageImages(html, response.url || url);
    if (!text && images.length === 0) return null;
    return { text, images };
  } catch {
    return null;
  }
};

export const fetchProductTextFromUrl = async (url: string): Promise<string | null> => {
  const page = await fetchProductPage(url);
  return page?.text || null;
};

/** Downloads an image URL as a data URL (base64 string on both native and web). */
export const fetchImageAsDataUrl = async (imageUrl: string, referer?: string): Promise<string | null> => {
  try {
    const headers: Record<string, string> = {
      'User-Agent': MOBILE_UA,
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    };
    if (referer) headers.Referer = referer;
    const response = await CapacitorHttp.get({
      url: imageUrl,
      headers,
      connectTimeout: 5000,
      readTimeout: 10000,
      responseType: 'blob',
    });
    if (response.status < 200 || response.status >= 400) return null;
    const contentType = getHeader(response.headers as Record<string, string>, 'content-type');
    if (contentType && !/^image\//i.test(contentType)) return null;
    const data = response.data;
    if (typeof data !== 'string' || data.length < 1024) return null;
    // Guard against huge originals (base64 is ~4/3 of the binary size).
    if (data.length > 16 * 1024 * 1024) return null;
    const mime = (contentType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg';
    return data.startsWith('data:') ? data : `data:${mime};base64,${data}`;
  } catch {
    return null;
  }
};

export const describeMaterialOption = (value: string) =>
  MATERIAL_OPTIONS.find((option) => option.value === value)?.label ?? value;

export const describeCrotchOption = (value: string) =>
  CROTCH_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? value;
