const images = import.meta.glob('/characters/*/portrait.jpg', {eager:true, import:'default', query:'?url'})
export const cardPaintings = Object.fromEntries(Object.entries(images).map(([path, src]) => [path.split('/').at(-2), src]))

// A cat opts into foil by supplying a complete set alongside its resting portrait.
const layers = import.meta.glob('/characters/*/holo/*.{png,jpg}', {eager:true, import:'default', query:'?url'})
/** @type {Record<string, Record<string, string>>} */
export const holoPaintings = {}
for (const id of Object.keys(cardPaintings)) {
  const base = '/characters/' + id + '/holo/'
  const art = {
    background:layers[base+'background.jpg'],
    subject:layers[base+'subject.png'],
    lineart:layers[base+'lineart.png'],
    lettering:layers[base+'text.png'],
    cushion:layers[base+'shadow.png']
  }
  if (Object.values(art).every(Boolean)) holoPaintings[id] = art
}
