import Link from 'next/link';
import { MapPin, Home, Building2, Compass, ArrowUpRight, HelpCircle } from 'lucide-react';
import { APP_PLATFORM } from '@/lib/platform';
import { SEO_LOCATIONS } from '@/lib/seo';

export const HOME_SEO_FAQS: ReadonlyArray<{ question: string; answer: string }> = [
  {
    question: 'Quel est le loyer moyen d’une maison ou d’un appartement à Antananarivo ?',
    answer:
      'À Antananarivo, un studio ou appartement T1/T2 dans les quartiers accessibles (Ambohipo, Itaosy, 67ha, Ambolokandrina) coûte généralement entre 250 000 Ar et 550 000 Ar par mois. Les appartements modernes ou maisons familiales à Nanisana, Ambatoroka ou Analamahitsy se situent entre 600 000 Ar et 1 200 000 Ar/mois, tandis que les villas de standing à Ivandry, Ambatobe, Ambohibao ou Talatamaty démarrent autour de 1 500 000 Ar à plus de 4 000 000 Ar/mois.',
  },
  {
    question: 'Comment trouver un trano ahofa fiable à Madagascar sans perdre de temps ?',
    answer:
      'TranoGasy centralise et vérifie plus de 14 000 annonces immobilières par mois (maisons, appartements, villas, bureaux et tsena) avec géolocalisation précise par fokontany, photos vérifiées, prix transparents en Ariary et équipements essentiels à Madagascar (JIRAMA, eau, accès voiture/moto, parking, sécurité). Utilisez la carte interactive ou parcourez nos pages par quartier pour contacter directement l’annonceur.',
  },
  {
    question: 'Peut-on aussi publier ou acheter un bien immobilier sur TranoGasy ?',
    answer:
      'Oui. Que vous soyez propriétaire particulier, démarcheur ou agence immobilière à Madagascar, vous pouvez publier vos biens en location (trano ahofa) ou en vente (trano amidy) gratuitement en quelques minutes depuis l’espace « Créer une annonce ».',
  },
  {
    question: 'Quels quartiers sont les plus recherchés pour louer à Antananarivo ?',
    answer:
      'Les quartiers les plus demandés sur TranoGasy sont Ambohipo, Itaosy, 67ha, Ambolokandrina, Ivandry, Nanisana, Ambatobe, Ankorondrano, Analamahitsy, Andoharanofotsy, Ambohibao, Talatamaty, Alasora et Mandroseza, ainsi que les grandes villes de province comme Toamasina, Antsirabe, Mahajanga et Nosy Be.',
  },
];

const FEATURED_NEIGHBORHOODS = SEO_LOCATIONS.slice(0, 24);

const POPULAR_SEARCHES = [
  { label: 'Location maison Antananarivo', href: '/immobilier/location/maison/antananarivo' },
  { label: 'Location appartement Antananarivo', href: '/immobilier/location/appartement/antananarivo' },
  { label: 'Location villa Ivandry', href: '/immobilier/location/villa/ivandry' },
  { label: 'Trano ahofa Ambohipo', href: '/immobilier/location/ambohipo' },
  { label: 'Trano ahofa Itaosy', href: '/immobilier/location/itaosy' },
  { label: 'Trano ahofa 67ha', href: '/immobilier/location/67ha' },
  { label: 'Location appartement Ankorondrano', href: '/immobilier/location/appartement/ankorondrano' },
  { label: 'Location villa Ambatobe', href: '/immobilier/location/villa/ambatobe' },
  { label: 'Location bureau Antananarivo', href: '/immobilier/location/bureau/antananarivo' },
  { label: 'Location tsena / box commercial', href: '/immobilier/location/tsena/antananarivo' },
  { label: 'Vente maison Antananarivo', href: '/immobilier/vente/maison/antananarivo' },
  { label: 'Location maison Ambohibao', href: '/immobilier/location/maison/ambohibao' },
];

export default function SeoDirectoryFooter({
  showFaq = true,
  totalListings,
}: {
  showFaq?: boolean;
  totalListings?: number;
}) {
  if (APP_PLATFORM !== 'web') {
    return null;
  }

  return (
    <footer className="mt-14 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-900/50">
      <div className="mx-auto w-full max-w-[2000px] px-4 sm:px-6 md:px-8 lg:px-28 xl:px-32 2xl:px-36 py-10 sm:py-12 space-y-10">
        {/* Intro + Quick Stats */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-zinc-200/70 dark:border-zinc-800 pb-6">
          <div className="max-w-3xl space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-brand-green">
              Plateforme Immobilière N°1 à Madagascar
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Immobilier à Madagascar — Trano ahofa & biens à vendre par quartier
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Explorez{' '}
              {totalListings && totalListings > 14000
                ? `plus de ${(Math.floor(totalListings / 100) * 100).toLocaleString('fr-FR')} annonces immobilières vérifiées`
                : 'plus de 14 000 annonces immobilières par mois'}{' '}
              à Antananarivo et dans les grandes villes de Madagascar : maisons individuelles,
              appartements, studios, villas, bureaux et locaux commerciaux (tsena) géolocalisés par
              fokontany.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/immobilier"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-4 py-2 text-xs font-bold hover:opacity-90 transition-opacity"
            >
              <Compass className="h-3.5 w-3.5 text-brand-green" />
              Annuaire Immobilier
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/search"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 px-4 py-2 text-xs font-bold hover:border-brand-green transition-colors"
            >
              Carte Interactive
            </Link>
            <Link
              href="/create-listing"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-full border border-brand-green/40 bg-brand-green/10 text-brand-green px-4 py-2 text-xs font-bold hover:bg-brand-green/15 transition-colors"
            >
              Publier une annonce
            </Link>
          </div>
        </div>

        {/* Structured Internal Linking Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Column 1: Location par type */}
          <nav aria-label="Locations par type de bien">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white mb-3">
              <Home className="h-3.5 w-3.5 text-brand-green" />
              Location à Madagascar
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <Link href="/immobilier/location" prefetch={false} className="hover:text-brand-green transition-colors font-medium">
                  Toutes les locations (Trano ahofa)
                </Link>
              </li>
              <li>
                <Link href="/immobilier/location/maison" prefetch={false} className="hover:text-brand-green transition-colors">
                  Location Maison Madagascar
                </Link>
              </li>
              <li>
                <Link href="/immobilier/location/appartement" prefetch={false} className="hover:text-brand-green transition-colors">
                  Location Appartement & Studio
                </Link>
              </li>
              <li>
                <Link href="/immobilier/location/villa" prefetch={false} className="hover:text-brand-green transition-colors">
                  Location Villa & Standing
                </Link>
              </li>
              <li>
                <Link href="/immobilier/location/bureau" prefetch={false} className="hover:text-brand-green transition-colors">
                  Location Bureau & Open-Space
                </Link>
              </li>
              <li>
                <Link href="/immobilier/location/tsena" prefetch={false} className="hover:text-brand-green transition-colors">
                  Location Tsena, Box & Commerce
                </Link>
              </li>
            </ul>
          </nav>

          {/* Column 2: Vente & Services */}
          <nav aria-label="Vente immobilière et services">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white mb-3">
              <Building2 className="h-3.5 w-3.5 text-brand-green" />
              Vente & Services TranoGasy
            </h3>
            <ul className="space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              <li>
                <Link href="/immobilier/vente" prefetch={false} className="hover:text-brand-green transition-colors font-medium">
                  Tous les biens à vendre (Trano amidy)
                </Link>
              </li>
              <li>
                <Link href="/immobilier/vente/maison" prefetch={false} className="hover:text-brand-green transition-colors">
                  Vente Maison Madagascar
                </Link>
              </li>
              <li>
                <Link href="/immobilier/vente/villa" prefetch={false} className="hover:text-brand-green transition-colors">
                  Vente Villa Antananarivo
                </Link>
              </li>
              <li>
                <Link href="/immobilier/vente/appartement" prefetch={false} className="hover:text-brand-green transition-colors">
                  Vente Appartement Madagascar
                </Link>
              </li>
              <li>
                <Link href="/explore" prefetch={false} className="hover:text-brand-green transition-colors">
                  TranoFeed — Découverte Immersive
                </Link>
              </li>
              <li>
                <Link href="/pricing" prefetch={false} className="hover:text-brand-green transition-colors">
                  Tarifs & Accès Contacts Directs
                </Link>
              </li>
            </ul>
          </nav>

          {/* Column 3: Recherches populaires */}
          <nav aria-label="Recherches immobilières populaires" className="sm:col-span-2">
            <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white mb-3">
              <MapPin className="h-3.5 w-3.5 text-brand-green" />
              Recherches les plus populaires à Antananarivo
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              {POPULAR_SEARCHES.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} prefetch={false} className="hover:text-brand-green transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Quartiers & Villes pills */}
        <div className="pt-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white mb-3">
            Parcourir par quartier & ville à Madagascar
          </h3>
          <div className="flex flex-wrap gap-2">
            {FEATURED_NEIGHBORHOODS.map((loc) => (
              <Link
                key={loc.slug}
                href={`/immobilier/location/${loc.slug}`}
                prefetch={false}
                className="rounded-full border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-brand-green hover:text-brand-green transition-colors"
              >
                Location {loc.name}
              </Link>
            ))}
          </div>
        </div>

        {/* FAQ Section for Users & Rich Results */}
        {showFaq && (
          <section
            aria-label="Questions fréquentes sur l'immobilier à Madagascar"
            className="pt-4 border-t border-zinc-200/70 dark:border-zinc-800"
          >
            <h3 className="flex items-center gap-2 text-base sm:text-lg font-bold text-zinc-900 dark:text-white mb-4">
              <HelpCircle className="h-4.5 w-4.5 text-brand-green" />
              Questions fréquentes — Immobilier à Madagascar
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {HOME_SEO_FAQS.map((faq) => (
                <details
                  key={faq.question}
                  className="group rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-4"
                >
                  <summary className="cursor-pointer list-none font-bold text-sm text-zinc-900 dark:text-white flex items-center justify-between gap-3">
                    <span>{faq.question}</span>
                    <span className="text-brand-green text-base font-bold group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* Bottom Legal / Copyright bar */}
        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <p>
            © {new Date().getFullYear()} TranoGasy — Immobilier à Antananarivo et partout à Madagascar.
          </p>
          <p>Location & Vente : Maisons, Appartements, Villas, Bureaux & Tsena (Trano ahofa).</p>
        </div>
      </div>
    </footer>
  );
}
