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
