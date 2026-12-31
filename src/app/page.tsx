import type { Metadata } from "next";
import { connection } from "next/server";
import { LandingPage } from "@/components/landing/LandingPage";
import { redirectToLocalSession } from "@/lib/config/localMode";
import { isShowcase } from "@/lib/config/supabaseEnv";
import { DOWNLOAD_PAGE, getSiteUrl } from "@/lib/seo/site";

const ONLINE = {
  title: "My Heroes — Jeu de stratégie fantasy gratuit en ligne",
  description:
    "Explorez un monde fantasy, développez vos villes, recrutez des héros et remportez des combats tactiques au tour par tour dans votre navigateur.",
};
const WINDOWS = {
  title: "My Heroes — Jeu de stratégie fantasy gratuit pour Windows",
  description:
    "Explorez un monde fantasy, développez vos villes, recrutez des héros et remportez des combats tactiques au tour par tour, seul ou avec vos amis.",
};
const getTexts = () => (isShowcase() ? WINDOWS : ONLINE);

const buildMetadata = ({ title, description }: typeof ONLINE): Metadata => ({
  title,
  description,
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "My Heroes",
    locale: "fr_FR",
    type: "website",
    images: [
      {
        url: "/assets/banners/my-heroes-banner.png",
        width: 2172,
        height: 724,
        alt: "My Heroes, jeu de stratégie fantasy au tour par tour",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/assets/banners/my-heroes-banner.png"],
  },
});

/** Read at runtime: the same build serves the online game and the site that only presents it. */
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return buildMetadata(getTexts());
}

const buildStructuredData = ({ description }: typeof ONLINE) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${getSiteUrl("/")}#website`,
      name: "My Heroes",
      url: getSiteUrl("/"),
      inLanguage: ["fr", "en"],
    },
    {
      "@type": "VideoGame",
      "@id": `${getSiteUrl("/")}#game`,
      name: "My Heroes",
      description,
      url: getSiteUrl("/"),
      image: getSiteUrl("/assets/covers/my-heroes-cover.png"),
      genre: ["Stratégie", "Fantasy", "Tour par tour", "Tactique"],
      gamePlatform: isShowcase() ? "PC" : "Navigateur Web",
      operatingSystem: isShowcase() ? "Windows 10, Windows 11" : "Tout système avec un navigateur moderne",
      ...(isShowcase() ? { downloadUrl: DOWNLOAD_PAGE } : {}),
      inLanguage: ["fr", "en"],
      publisher: {
        "@type": "Organization",
        name: "NTH Studio",
        url: "https://nthstudio.eu",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      },
      sameAs: [
        "https://nth-studio.itch.io/my-heroes",
        "https://www.facebook.com/people/My-Heroes/61590578679625/",
      ],
    },
  ],
});

export default async function HomePage() {
  await redirectToLocalSession();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildStructuredData(getTexts())).replace(/</g, "\\u003c") }}
      />
      <LandingPage downloadUrl={isShowcase() ? process.env.DOWNLOAD_URL || DOWNLOAD_PAGE : undefined} />
    </>
  );
}
