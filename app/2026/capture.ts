/**
 * html2canvas, made to agree with the browser.
 * - It finds each font's baseline by measuring a 1px <img> beside sample text, but Tailwind's base styles make every
 *   img `display: block`, which drops the probe a line lower and draws all text too low. Keep the probe inline.
 * - It can't clip a gradient to text, so `data-solid` elements become that solid colour.
 * - Let fonts load in its copy of the page before it renders.
 */
export async function capture(el: HTMLElement, opts: { backgroundColor: string | null; scale: number }) {
  const { default: html2canvas } = await import('html2canvas')
  const fix = document.createElement('style')
  fix.textContent = 'body > div > img[width="1"][height="1"] { display: inline !important; }'
  document.head.appendChild(fix)
  try {
    return await html2canvas(el, {
      ...opts,
      useCORS: true,
      onclone: async (doc) => {
        doc.querySelectorAll<HTMLElement>('[data-solid]').forEach((node) => {
          node.style.backgroundImage = 'none'
          node.style.color = node.dataset.solid!
        })
        await doc.fonts.ready
      },
    })
  } finally {
    fix.remove()
  }
}

/**
 * Hand an image to the person. Phones: the share sheet, whose "Save Image" puts it in the gallery. Computers: a download.
 * Resolves once they are done with it.
 */
export async function deliver(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) return
  const file = new File([blob], name, { type: 'image/png' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return // they closed the sheet
      return hold(blob) // the tap had expired by the time the image was ready (slow phones): let them press and hold it
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** The image, full screen, to press and hold ("Save to Photos"). Tap outside it to close. */
function hold(blob: Blob) {
  return new Promise<void>((done) => {
    const url = URL.createObjectURL(blob)
    const box = document.createElement('div')
    box.style.cssText = 'position:fixed;inset:0;z-index:300;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;background:rgba(20,17,24,0.94)'
    const img = document.createElement('img')
    img.src = url
    img.alt = 'Your slide'
    img.style.cssText = 'max-width:100%;max-height:78vh;border-radius:10px;box-shadow:0 0 0 1px rgba(243,237,226,0.3),0 20px 60px rgba(0,0,0,0.5);-webkit-touch-callout:default'
    const tip = document.createElement('p')
    tip.textContent = 'Press and hold the image to save it'
    tip.style.cssText = 'margin:0;color:#f3ede2;font:500 12px/1.4 ui-monospace,monospace;letter-spacing:0.14em;text-transform:uppercase;text-align:center;opacity:0.8'
    box.append(img, tip)
    box.addEventListener('click', (e) => {
      if (e.target === img) return
      box.remove()
      URL.revokeObjectURL(url)
      done()
    })
    document.body.appendChild(box)
  })
}
