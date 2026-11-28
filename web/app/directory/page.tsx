import Link from "next/link";
import publicCreatorsData from "@/public/data/public-creators.json";
import type { PublicCreator, PublicCreatorPlatform } from "@/lib/types";

const publicCreators = publicCreatorsData as PublicCreator[];
const platforms: { id: PublicCreatorPlatform; label: string }[] = [
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
  { id: "tiktok", label: "TikTok" },
];

function formatDate(date: string): string {
  return date.split("-").reverse().join("/");
}

export default function DirectoryPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <nav className="flex items-center justify-between gap-4">
        <Link href="/" className="text-sm text-muted hover:text-foreground hover:underline">
          ← Voltar para a curadoria
        </Link>
        <span className="rounded-full border border-line bg-card px-3 py-1 text-xs text-muted">
          Diretório de perfis públicos
        </span>
      </nav>

      <header className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Amostra de creators por plataforma
        </h1>
        <p className="text-base leading-relaxed text-foreground/85 sm:text-lg">
          45 perfis públicos, com 15 links para cada plataforma. A presença nesta amostra não
          indica parceria, recomendação ou endosso da YouShop.
        </p>
      </header>

      {platforms.map(({ id, label }) => {
        const creators = publicCreators.filter((creator) =>
          creator.profiles.some((profile) => profile.platform === id),
        );

        return (
          <section key={id} aria-labelledby={`${id}-heading`} className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`${id}-heading`} className="text-xl font-semibold">
                {label}
              </h2>
              <span className="text-sm text-muted">{creators.length} perfis</span>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {creators.map((creator) => {
                const profile = creator.profiles.find((item) => item.platform === id);
                if (!profile) return null;

                return (
                  <li
                    key={creator.slug}
                    className="space-y-2 rounded-xl border border-line bg-card p-4"
                  >
                    <h3 className="font-semibold">
                      <a
                        href={creator.instagramProfile.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline-offset-2 hover:underline"
                        aria-label={`Abrir o Instagram de ${creator.name} em nova aba`}
                      >
                        {creator.name}
                      </a>
                    </h3>
                    <p className="text-xs text-muted">{creator.category}</p>
                    <a
                      href={profile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-300"
                    >
                      {label} <span aria-hidden="true">↗</span>
                    </a>
                    <a
                      href={creator.instagramProfile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-xs text-muted underline-offset-2 hover:text-foreground hover:underline"
                      aria-label={`Abrir o Instagram de ${creator.name} (${creator.instagramProfile.handle})`}
                    >
                      {creator.instagramProfile.handle}
                    </a>
                    <p className="text-xs text-muted">
                      Fonte verificada em {formatDate(creator.checkedAt)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
