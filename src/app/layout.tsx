import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const devanagariSans = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://panchkram.pages.dev"),
  title: "पंचक्रम (PanchKram) — पंचकर्मा क्यू मैनेजमेंट सिस्टम",
  description:
    "पंचकर्मा क्यू मैनेजमेंट सिस्टम — Panchakarma Queue Management System for AYUSH Hospitals & Patients.",
  openGraph: {
    title: "पंचक्रम (PanchKram) — पंचकर्मा क्यू मैनेजमेंट सिस्टम",
    description:
      "पंचकर्मा क्यू मैनेजमेंट सिस्टम — Panchakarma Queue Management System for AYUSH Hospitals & Patients.",
    url: "https://panchkram.pages.dev",
    siteName: "PanchKram",
    type: "website",
    images: [
      {
        url: "/icons/icon-512.png",
        width: 512,
        height: 512,
        alt: "PanchKram — पंचकर्मा क्यू मैनेजमेंट सिस्टम",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "पंचक्रम (PanchKram) — पंचकर्मा क्यू मैनेजमेंट सिस्टम",
    description:
      "पंचकर्मा क्यू मैनेजमेंट सिस्टम — Panchakarma Queue Management System for AYUSH Hospitals & Patients.",
    images: ["/icons/icon-512.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Panchkram",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0F766E",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jakartaSans.variable} ${devanagariSans.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans bg-[#F2F4F4] text-slate-900">
        {children}
      </body>
    </html>
  );
}
