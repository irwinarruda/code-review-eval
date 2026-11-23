import type { Metadata } from 'next';
import { Chakra_Petch, IBM_Plex_Sans, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppEntry } from '~/client/main';
import { Palette, Theme } from '~/client/shared/app/entities/Prefs';
import { PrefsBootScript } from '~/client/shared/app/gateways/StoragePrefsGateway';
import '~/client/shared/styles/tailwind.css';

const plexSans = IBM_Plex_Sans({ subsets: ['latin'], variable: '--font-plex-sans' });
const chakraPetch = Chakra_Petch({ subsets: ['latin'], weight: '600', variable: '--font-chakra-petch' });
const jetBrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains-mono' });

export const metadata: Metadata = {
  title: {
    default: 'Code review eval',
    template: '%s · Code review eval',
  },
  description: 'A benchmark that scores language models at reviewing real pull requests.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/brand/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/brand/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme={Theme.Dark}
      data-palette={Palette.Barro}
      className={`${plexSans.variable} ${chakraPetch.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: the saved theme and palette must be applied before the first paint, which only an inline script can do */}
        <script dangerouslySetInnerHTML={{ __html: PrefsBootScript }} />
      </head>
      <body>
        <AppEntry>{children}</AppEntry>
      </body>
    </html>
  );
}
