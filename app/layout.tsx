import { connection } from "next/server";
import { ThemeProvider } from "next-themes";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { ProfileProvider } from "@/components/catalog/profile";
import { account } from "@/lib/auth/session";
import "./globals.css";
import { SystemLinksProvider } from "@/components/catalog/system-links-provider";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const siteUrl = new URL(process.env.SITE_URL || "http://localhost:8003");
  return {
    metadataBase: siteUrl,
    title: "DBT-UI",
    description: "Генератор YAML DBT",
    applicationName: "DBT-UI",
    openGraph: {
      title: "DBT-UI",
      description: "Генератор YAML DBT",
      url: siteUrl,
      siteName: "DBT-UI",
      locale: "ru_RU",
      type: "website",
    },
    twitter: {
      card: "summary",
      title: "DBT-UI",
      description: "Генератор YAML DBT",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const basePath = process.env.ONYX_WEBAPP_BASE_PATH ?? "";

  return (
    <html lang="ru" className={inter.variable} suppressHydrationWarning>
      <head>
        <meta name="onyx-webapp-base-path" content={basePath} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="dbt-ui-theme">
          <ProfileProvider user={await account()} basePath={basePath}>
            <SystemLinksProvider>{children}</SystemLinksProvider>
          </ProfileProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
