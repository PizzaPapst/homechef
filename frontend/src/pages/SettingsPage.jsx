import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Ruler,
  ShoppingBasket,
  User,
  Users,
} from 'lucide-react';
import Layout from '../components/Layout.jsx';
import { fetchSettings } from '../api/client.js';
import { DEFAULT_PANTRY_STAPLES } from '../utils/pantryMatcher.js';

export default function SettingsPage() {
  const location = useLocation();
  const rawFrom = location.state?.from;
  const backTarget =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/';
  const [unitSystem, setUnitSystem] = useState('METRIC');
  const [pantryCount, setPantryCount] = useState(DEFAULT_PANTRY_STAPLES.length);

  useEffect(() => {
    let active = true;
    fetchSettings()
      .then((data) => {
        if (!active) return;
        if (data?.unitSystem) {
          setUnitSystem(data.unitSystem);
        }
        if (Array.isArray(data?.pantryStaples)) {
          setPantryCount(data.pantryStaples.length);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const unitLabel = unitSystem === 'IMPERIAL' ? 'US-Einheiten' : 'Metrisch';
  const pantryLabel = `${pantryCount} ${pantryCount === 1 ? 'Zutat' : 'Zutaten'}`;

  return (
    <Layout showBottomNav>
      <header className="px-4 pt-6 pb-4 flex items-center gap-3">
        <Link
          to={backTarget}
          aria-label="Zurück zur Sammlung"
          className="inline-flex items-center justify-center w-11 h-11 rounded-[10px] bg-card border border-hairline-strong text-ink hover:bg-raised active:scale-[0.98] transition-[background-color,transform] duration-150 shrink-0"
        >
          <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
        </Link>
        <h1 className="font-editorial text-[28px] leading-[1.15] font-normal text-ink">
          Einstellungen
        </h1>
      </header>

      <div className="px-4 pb-6 space-y-5">
        <section aria-label="Allgemein">
          <div className="bg-card rounded-[14px] border border-hairline shadow-card overflow-hidden">
            <div className="h-[52px] pl-4 pr-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <User className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">Profil</span>
              </div>
              <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <div className="h-px bg-[var(--hairline)]" />
            <div className="h-[52px] pl-4 pr-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">Haushalt</span>
              </div>
              <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
            </div>
          </div>
        </section>

        <section aria-label="Präferenzen" className="space-y-2">
          <h2 className="text-xs font-medium text-ink-secondary">
            Präferenzen
          </h2>
          <div className="bg-card rounded-[14px] border border-hairline shadow-card overflow-hidden">
            <Link
              to="/einstellungen/einheiten"
              className="h-[52px] pl-4 pr-3.5 flex items-center justify-between hover:bg-raised/40 transition-colors duration-150"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Ruler className="w-[18px] h-[18px] text-accent shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">Einheiten</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-medium text-accent">{unitLabel}</span>
                <ChevronRight className="w-4 h-4 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
              </div>
            </Link>
            <div className="h-px bg-[var(--hairline)]" />
            <Link
              to="/einstellungen/grundzutaten"
              className="h-[52px] pl-4 pr-3.5 flex items-center justify-between hover:bg-raised/40 transition-colors duration-150"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ShoppingBasket className="w-[18px] h-[18px] text-accent shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">Grundzutaten</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-medium text-accent tabular-nums">
                  {pantryLabel}
                </span>
                <ChevronRight className="w-4 h-4 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
              </div>
            </Link>
          </div>
        </section>

        <section aria-label="Sonstiges" className="space-y-2">
          <h2 className="text-xs font-medium text-ink-secondary">
            Sonstiges
          </h2>
          <div className="bg-card rounded-[14px] border border-hairline shadow-card overflow-hidden">
            <div className="h-[52px] pl-4 pr-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <HelpCircle className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">Hilfe & FAQ</span>
              </div>
              <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <div className="h-px bg-[var(--hairline)]" />
            <div className="h-[52px] pl-4 pr-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <Info className="w-[18px] h-[18px] text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">Über Rezeptbuch</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-medium text-ink-muted">v1.0</span>
                <ChevronRight className="w-4 h-4 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
              </div>
            </div>
          </div>
        </section>
      </div>
    </Layout>
  );
}
