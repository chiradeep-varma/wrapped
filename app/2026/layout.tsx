import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Mono, Instrument_Serif } from 'next/font/google'
import './zine.css'

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif' })
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex' })

export const metadata: Metadata = {
  title: 'Co-Authored · GitHub Wrapped 2026',
  description: 'Your 2026 on GitHub, printed in two inks: pink is you, blue is the machine.',
}

// A story app, not a document: the screen stays put (no pinch or double-tap zoom, no zoom on focusing the input).
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, themeColor: '#141118' }

export default function Edition2026({ children }: { children: React.ReactNode }) {
  return <div className={`${serif.variable} ${mono.variable} zine`}>{children}</div>
}
