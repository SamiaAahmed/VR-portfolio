// Loads the same fonts your website uses so the text drawn inside the 3D scene matches it.
const CDN = 'https://cdn.jsdelivr.net/npm/@fontsource';
const FILES = [
  ['Syne', '800', `${CDN}/syne/files/syne-latin-800-normal.woff`],
  ['DM Sans', '500', `${CDN}/dm-sans/files/dm-sans-latin-500-normal.woff`],
  ['DM Sans', '700', `${CDN}/dm-sans/files/dm-sans-latin-700-normal.woff`],
];

let promise = null;

export function loadFonts() {
  if (!promise) {
    const jobs = FILES.map(([family, weight, url]) => {
      const face = new FontFace(family, `url(${url})`, { weight });
      return face
        .load()
        .then((f) => {
          document.fonts.add(f);
        })
        .catch(() => null);
    });
    // never block the page for more than 3 seconds
    promise = Promise.race([Promise.all(jobs), new Promise((res) => setTimeout(res, 3000))]);
  }
  return promise;
}