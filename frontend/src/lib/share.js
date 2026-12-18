// Pictures of the story to share: drawn from the page at their exact size, edge to edge, and handed to
// the phone's share menu, the clipboard or a download.
import { toBlob } from 'html-to-image';

// A film without a picture on its way: an empty space, not a failed picture.
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const SAFARI = typeof navigator !== 'undefined' && /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

/** The first family of a CSS font list: "'Syne', sans-serif" is Syne. */
const familyOf = (list) => list.split(',')[0].replace(/["']/g, '').trim();

const fetched = new Map();
const dataUrl = (url) => {
  if (!fetched.has(url)) {
    fetched.set(url, fetch(url).then(r => r.blob()).then(blob => new Promise((done, fail) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.onerror = fail;
      reader.readAsDataURL(blob);
    })).catch(() => null));
  }
  return fetched.get(url);
};

/**
 * The page's fonts, written into the picture: only the ones it uses, and only for Latin letters (a few
 * files, not every alphabet Google has; anything else is drawn in the device's own font). Read once.
 */
const fonts = new Map();
/** Whether a unicode-range has the letter A in it. Browsers write ranges their own way: U+0-FF, U+0000-00FF. */
const hasLatin = (range) => !range || range.split(',').some((part) => {
  const [from, to = from] = part.trim().replace(/^U\+/i, '').split('-');
  return parseInt(from.replace(/\?/g, '0'), 16) <= 0x41 && 0x41 <= parseInt(to.replace(/\?/g, 'F'), 16);
});
function fontCss() {
  const root = getComputedStyle(document.documentElement);
  const families = new Set(['Inter', familyOf(root.getPropertyValue('--font-display')), familyOf(root.getPropertyValue('--font-body'))]);
  const key = [...families].join();
  if (!fonts.has(key)) {
    fonts.set(key, (async () => {
      const rules = [];
      for (const sheet of document.styleSheets) {
        let list;
        try { list = sheet.cssRules; } catch { continue; }
        for (const rule of list) {
          if (rule.type !== CSSRule.FONT_FACE_RULE || !families.has(familyOf(rule.style.getPropertyValue('font-family')))) continue;
          if (hasLatin(rule.style.getPropertyValue('unicode-range'))) rules.push(rule);
        }
      }
      const css = await Promise.all(rules.map(async (rule) => {
        const url = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue('src'))?.[1];
        const data = url && await dataUrl(new URL(url, rule.parentStyleSheet?.href || location.href).href);
        return data ? rule.cssText.replace(/src:[^;]+;/, `src: url(${data}) format("woff2");`) : '';
      }));
      return css.join('\n');
    })().catch(() => ''));
  }
  return fonts.get(key);
}

/**
 * The node as a PNG: width × height CSS pixels, times scale. The node can be off the screen or
 * hidden: the picture shows it in place, as it is.
 */
export async function drawn(node, { width, height, scale = 1 }) {
  const images = [...node.querySelectorAll('img')];
  images.forEach(img => { img.loading = 'eager'; });     // a lazy one off the screen would never come
  await Promise.all(images.map(img => img.decode().catch(() => {})));
  await document.fonts?.ready;
  // Each picture is fetched again, new: TMDB sends the header that lets a page read one only when asked
  // for it, so a poster the page showed before is kept in the browser without it, and can't be read.
  const options = {
    width, height, pixelRatio: scale, fontEmbedCSS: await fontCss(), cacheBust: true, imagePlaceholder: NOTHING,
    style: { position: 'relative', inset: 'auto', margin: '0', transform: 'none', opacity: '1', visibility: 'visible' },
  };
  // Safari leaves the pictures out of the first one.
  if (SAFARI) await toBlob(node, options);
  const blob = await toBlob(node, options);
  if (!blob) throw new Error('No picture');
  return blob;
}

// What a card takes from around it.
const INHERITED = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'white-space', '-webkit-font-smoothing'];

/** The page's own styles that can be about these elements, as text: the ones for this screen, without its animations. */
function stylesFor(root) {
  const classes = new Set([root, ...root.querySelectorAll('*')].flatMap(el => [...el.classList])), css = [];
  const add = (rules) => {
    for (const rule of rules) {
      if (rule.selectorText) {
        const named = rule.selectorText.match(/\.[\w-]+/g);
        if (!named || named.some(name => classes.has(name.slice(1)))) css.push(rule.cssText);
      } else if (rule.type === CSSRule.MEDIA_RULE) {
        if (matchMedia(rule.conditionText || rule.media.mediaText).matches) add(rule.cssRules);
      } else if (rule.type === CSSRule.SUPPORTS_RULE) {
        if (CSS.supports(rule.conditionText)) add(rule.cssRules);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    try { add(sheet.cssRules); } catch { /* another site's (the fonts'): not readable, and added apart */ }
  }
  return `${css.join('\n')}\n* { animation: none !important; transition: none !important; }`;
}

/** An address as a picture that's ready to be drawn. */
const loaded = async (src) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/**
 * A card (ShareCards.jsx) as a PNG, its size. Its elements go into a picture together with the page's
 * styles, as they are: drawn() instead reads every style of every element, which on a full card holds a
 * phone up for seconds. Where this fails, it's done that way.
 */
export async function drawnCard(node, size) {
  if (!node) throw new Error('Nothing to draw yet');
  try {
    for (let i = 0; i < 30 && node.querySelector('[data-waiting]'); i++) await new Promise(go => setTimeout(go, 100));
    const copy = node.cloneNode(true);
    copy.style.visibility = 'visible';
    await Promise.all([...copy.querySelectorAll('img')].map(async (img) => {
      // Its own address again: one kept from showing the poster can't be read (see drawn).
      const src = img.getAttribute('src') || '';
      if (!src.startsWith('data:')) img.setAttribute('src', (src && await dataUrl(`${src}?card`)) || NOTHING);
    }));
    // What it's in, for the styles that go by that: there, but taking no part in the layout.
    let root = copy;
    for (let el = node.parentElement; el && el !== document.body; el = el.parentElement) {
      const around = document.createElement('div');
      around.className = el.className;
      around.style.display = 'contents';
      around.append(root);
      root = around;
    }
    const page = document.createElement('div'), style = document.createElement('style'), around = getComputedStyle(document.body);
    page.style.cssText = INHERITED.map(name => `${name}: ${around.getPropertyValue(name)}`).join('; ');
    // As a share of each text's own size, which is how the page has it, not in pixels, which is how it's told.
    page.style.lineHeight = String(parseFloat(around.lineHeight) / parseFloat(around.fontSize) || 'normal');
    style.textContent = `${await fontCss()}\n${stylesFor(root)}`;
    page.append(style, root);
    const { width, height } = size;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" data-theme="${document.documentElement.dataset.theme || ''}">`
      + `<foreignObject x="0" y="0" width="100%" height="100%">${new XMLSerializer().serializeToString(page)}</foreignObject></svg>`;
    const address = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    // Safari leaves the pictures out of the first one or two.
    for (let n = SAFARI ? 3 : 1; n > 0; n--) {
      const image = await loaded(address);
      if (SAFARI) await new Promise(go => setTimeout(go, 80));
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    }
    const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('No picture');
    return blob;
  } catch {
    return drawn(node, size);
  }
}

/** Into the phone's share menu (Instagram, X, WhatsApp…). False if it can't take a picture. */
export async function share(blob, name, text) {
  const files = [new File([blob], name, { type: 'image/png' })];
  // Some apps leave the list when there's text with the picture: then it goes without.
  const data = text && navigator.canShare?.({ files, text }) ? { files, text } : { files };
  if (!navigator.canShare?.(data)) return false;
  try {
    await navigator.share(data);
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  }
  return true;
}

/** On the clipboard, to paste into a post. False where the browser can't. */
export async function copy(blob) {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export const canCopy = () => typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write);

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The launch post on X (its link): a post from the story's last slide quotes it. Empty: the site's link instead. */
export const QUOTE_POST = 'https://x.com/powerhouseyy/status/2132537669553176895';

/** X with a post already written: the link at its end, a post's link, makes it a quote. */
export const xPost = (text, url) => `https://x.com/intent/post?text=${encodeURIComponent(text)}${url ? `&url=${encodeURIComponent(url)}` : ''}`;
