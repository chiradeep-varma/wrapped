import type { Metadata } from 'next'
import { IBM_Plex_Mono, Instrument_Serif } from 'next/font/google'
import './zine.css'

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-serif' })
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex' })

export const metadata: Metadata = {
  title: 'Co-Authored · GitHub Wrapped 2026',
  description: 'Your 2026 on GitHub, printed in two inks: pink is you, blue is the machine.',
}

export default function Edition2026({ children }: { children: React.ReactNode }) {
  return <div className={`${serif.variable} ${mono.variable} zine`}>{children}</div>
}
