import { Inter } from "next/font/google"

/**
 * Inter, the single web family (ADR-0009, brand direction §2.3): a neutral
 * grotesque with an open licence, self-hosted by the framework at weights
 * 400/500/600. It replaces the geometric Poppins for the Tesla-like direction;
 * it is an OFL stand-in for the *tone* of Tesla's Universal Sans, never a copy
 * of that proprietary face.
 *
 * One instance is shared by the site root layout and both global error/404
 * documents so they serve the same self-hosted font files and CSS variable.
 */
export const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
})
