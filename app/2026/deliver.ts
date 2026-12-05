/**
 * Hand an image to the person. Phones: the share sheet, whose "Save Image" puts it in the gallery. Computers: a download.
 * Resolves once they are done with it.
 */
export async function deliver(blob: Blob, name: string) {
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
