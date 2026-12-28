import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import Layout from '../components/Layout.jsx';
import { fetchSettings, updateSettings } from '../api/client.js';

const UNIT_OPTIONS = [
  {
    value: 'METRIC',
    label: 'Metrisch',
    description: 'Gramm (g), Milliliter (ml), EL/TL und °C',
  },
  {
    value: 'IMPERIAL',
    label: 'US-Einheiten',
    description: 'Cups, Ounces (oz), tbsp/tsp und °F',
  },
];

export default function SettingsUnitsPage() {
  const [unitSystem, setUnitSystem] = useState('METRIC');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchSettings()
      .then((data) => {
        if (!active) return;
        if (data?.unitSystem) {
          setUnitSystem(data.unitSystem);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Einstellungen konnten nicht geladen werden.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelect = async (nextSystem) => {
    if (saving || nextSystem === unitSystem) return;
    const previous = unitSystem;
    setUnitSystem(nextSystem);
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const updated = await updateSettings({ unitSystem: nextSystem });
      setUnitSystem(updated?.unitSystem || nextSystem);
      setFeedback('Einheitensystem gespeichert.');
    } catch (err) {
      setUnitSystem(previous);
      setError(err.message || 'Einstellung konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout showBottomNav={false}>
      <header className="px-4 pt-6 pb-4 flex items-center gap-3">
        <Link
          to="/einstellungen"
          aria-label="Zurück zu Einstellungen"
          className="inline-flex items-center justify-center w-11 h-11 rounded-[10px] bg-card border border-hairline-strong text-ink hover:bg-raised active:scale-[0.98] transition-[background-color,transform] duration-150 shrink-0"
        >
          <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
        </Link>
        <h1 className="font-editorial text-[28px] leading-[1.15] font-normal text-ink">
          Einheiten
        </h1>
      </header>

      <div className="px-4 pt-1 pb-6 space-y-3">
        <p className="text-sm leading-[20px] text-ink-secondary">
          Neu importierte Rezepte werden automatisch in dein gewähltes Einheitensystem umgerechnet.
        </p>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-danger-soft border border-danger/20 text-sm text-danger"
          >
            {error}
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="p-3 rounded-[10px] bg-success-soft border border-accent/20 text-xs font-medium text-accent inline-flex items-center gap-2 w-full"
          >
            <Check className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-[74px] bg-raised rounded-[14px]" />
            <div className="h-[74px] bg-raised rounded-[14px]" />
          </div>
        ) : (
          <div className="space-y-3">
            {UNIT_OPTIONS.map((opt) => {
              const selected = unitSystem === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  disabled={saving}
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full p-4 rounded-[14px] text-left flex items-center justify-between gap-3 transition-colors duration-150 ${
                    selected
                      ? 'bg-success-soft border-[1.5px] border-accent'
                      : 'bg-card border border-hairline shadow-card hover:bg-raised/40'
                  }`}
                >
                  <div className="min-w-0 space-y-[3px]">
                    <div
                      className={`text-sm font-medium leading-[20px] ${
                        selected ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {opt.label}
                    </div>
                    <div className="text-xs leading-[16px] text-ink-secondary">
                      {opt.description}
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`inline-flex items-center justify-center w-[22px] h-[22px] rounded-full shrink-0 transition-colors duration-150 ${
                      selected
                        ? 'bg-accent text-card'
                        : 'bg-card border-[1.5px] border-hairline-strong'
                    }`}
                  >
                    {selected && <Check className="w-[13px] h-[13px]" strokeWidth={2} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
