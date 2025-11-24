
import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"

const _geist = Geist({ subsets: ["latin"] })
const _geistMono = Geist_Mono({ subsets: ["latin"] })

// Updated metadata for Kuber wallet app with light/dark icons
export const metadata: Metadata = {
  title: "Kuber",
  description: "Generate secure Solana and Ethereum wallets with ease",
  generator: "Ayush",
  icons: {
    icon: [
      {
        url: "/kuber-light.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/kuber-dark.png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    apple: "/kuber-light.png",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="font-mono antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
