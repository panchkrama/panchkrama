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
  title: "पंचक्रम (PanchKram) — AYUSH Hospital Management & Quota",
  description:
    "Mobile-first multi-tenant AYUSH Hospital Panchakarma scheduling, quota & billing PWA.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "पंचक्रम",
  },
  icons: {
    icon: "/images/panchkram-logo.jpg",
    apple: "/images/panchkram-logo.jpg",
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
