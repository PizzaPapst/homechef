import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, X } from 'lucide-react';
import Layout from '../components/Layout.jsx';
import { fetchRecipes, fetchSettings, updateSettings } from '../api/client.js';
import {
  COMMON_PANTRY_SUGGESTIONS,
  DEFAULT_PANTRY_STAPLES,
  normalizeIngredientName,
  stripPreparationSuffixes,
} from '../utils/pantryMatcher.js';

export default function SettingsPantryPage() {
  const [pantryStaples, setPantryStaples] = useState(DEFAULT_PANTRY_STAPLES);
  const [recipeIngredients, setRecipeIngredients] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchSettings(),
      fetchRecipes('').catch(() => []),
    ])
      .then(([settings, recipes]) => {
        if (!active) return;
        if (Array.isArray(settings?.pantryStaples)) {
          setPantryStaples(settings.pantryStaples);
        }
        if (Array.isArray(recipes)) {
          const names = [];
          for (const recipe of recipes) {
            for (const ing of recipe?.ingredients || []) {
              if (ing?.name && String(ing.name).trim()) {
                names.push(String(ing.name).trim());
              }
            }
          }
          setRecipeIngredients(names);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Grundzutaten konnten nicht geladen werden.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const suggestions = useMemo(() => {
    const query = inputValue.trim().toLowerCase();
    if (!query) return [];

    const existingNorms = new Set(
      pantryStaples.map((item) => normalizeIngredientName(item) || item.toLowerCase()),
    );
    const existingLower = new Set(pantryStaples.map((item) => item.toLowerCase()));

    const cleanedRecipeIngredients = recipeIngredients
      .map((item) => stripPreparationSuffixes(item))
      .filter(Boolean)
      .sort((a, b) => {
        const commaDiff = Number(a.includes(',')) - Number(b.includes(','));
        if (commaDiff !== 0) return commaDiff;
        return a.length - b.length;
      });

    // Prioritize clean standard pantry suggestions over raw recipe ingredients
    const pool = [...COMMON_PANTRY_SUGGESTIONS, ...cleanedRecipeIngredients];
    const seenNorms = new Set();
    const matches = [];

    for (const candidate of pool) {
      const clean = candidate.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      const norm = normalizeIngredientName(clean) || lower;
      if (existingLower.has(lower) || existingNorms.has(norm) || seenNorms.has(norm)) {
        continue;
      }
      if (lower.includes(query) || norm.includes(query)) {
        seenNorms.add(norm);
        matches.push(clean);
      }
      if (matches.length >= 6) break;
    }

    return matches;
  }, [inputValue, pantryStaples, recipeIngredients]);

  const persistStaples = async (nextStaples) => {
    const previous = pantryStaples;
    setPantryStaples(nextStaples);
    setSaving(true);
    setError('');
    try {
      const updated = await updateSettings({ pantryStaples: nextStaples });
      if (Array.isArray(updated?.pantryStaples)) {
        setPantryStaples(updated.pantryStaples);
      }
    } catch (err) {
      setPantryStaples(previous);
      setError(err.message || 'Grundzutaten konnten nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddValue = async (rawName) => {
    const trimmed = stripPreparationSuffixes(rawName ?? inputValue).trim();
    if (!trimmed || saving) return;

    const targetNorm = normalizeIngredientName(trimmed);
    const exists = pantryStaples.some(
      (item) =>
        item.toLowerCase() === trimmed.toLowerCase() ||
        (targetNorm && normalizeIngredientName(item) === targetNorm),
    );
    setInputValue('');
    if (exists) return;

    await persistStaples([...pantryStaples, trimmed]);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!inputValue.trim()) {
      inputRef.current?.focus();
      return;
    }
    handleAddValue(inputValue);
  };

  const handleRemove = async (nameToRemove) => {
    if (saving) return;
    const next = pantryStaples.filter(
      (item) => item.toLowerCase() !== nameToRemove.toLowerCase(),
    );
    await persistStaples(next);
  };

  const handleReset = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const updated = await updateSettings({ resetPantryStaples: true });
      if (Array.isArray(updated?.pantryStaples)) {
        setPantryStaples(updated.pantryStaples);
      } else {
        setPantryStaples(DEFAULT_PANTRY_STAPLES);
      }
    } catch (err) {
      setError(err.message || 'Standard-Grundzutaten konnten nicht wiederhergestellt werden.');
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
          Grundzutaten
        </h1>
      </header>

      <div className="px-4 pt-1 pb-6 space-y-4">
        <p className="text-sm leading-[20px] text-ink-secondary">
          Diese Zutaten hast du meist zu Hause. Beim Übernehmen auf die Einkaufsliste erscheinen sie abgewählt unter „Das hast du vermutlich“.
        </p>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-danger-soft border border-danger/20 text-sm text-danger"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="relative">
          <div className="h-11 rounded-[10px] bg-card border border-hairline-strong shadow-card flex items-center justify-between pl-3.5 pr-[5px] gap-2 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/35 transition-colors duration-150">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Grundzutat hinzufügen, z. B. Knoblauch"
              aria-label="Neue Grundzutat"
              className="flex-1 min-w-0 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              aria-label="Grundzutat hinzufügen"
              className="w-[34px] h-[34px] rounded-[6px] bg-accent text-card hover:bg-accent-hover inline-flex items-center justify-center shrink-0 transition-colors duration-150"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {suggestions.length > 0 && (
            <div
              role="listbox"
              aria-label="Vorschläge für Grundzutaten"
              className="absolute left-0 right-0 top-[48px] z-20 bg-card border border-hairline-strong rounded-[10px] shadow-card overflow-hidden divide-y divide-hairline"
            >
              {suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="option"
                  aria-selected="false"
                  onClick={() => handleAddValue(item)}
                  className="w-full h-11 px-3.5 text-left text-sm text-ink hover:bg-raised/60 flex items-center justify-between transition-colors duration-150"
                >
                  <span>{item}</span>
                  <Plus className="w-3.5 h-3.5 text-accent" strokeWidth={1.5} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </form>

        <section
          aria-label="Deine Grundzutaten"
          className="bg-card border border-hairline rounded-[14px] p-4 shadow-card space-y-3"
        >
          <h2 className="text-xs font-medium text-ink-secondary leading-[16px]">
            Deine Grundzutaten ({pantryStaples.length})
          </h2>

          {loading ? (
            <div className="h-16 bg-raised rounded-[8px]" aria-busy="true" />
          ) : pantryStaples.length === 0 ? (
            <p className="text-xs text-ink-muted py-2">
              Keine Grundzutaten hinterlegt.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 min-w-0">
              {pantryStaples.map((staple) => (
                <button
                  key={staple}
                  type="button"
                  disabled={saving}
                  title={staple}
                  onClick={() => handleRemove(staple)}
                  aria-label={`${staple} entfernen`}
                  className="inline-flex items-center gap-1.5 max-w-full min-w-0 overflow-hidden pl-3 pr-2.5 py-[7px] rounded-[6px] bg-raised border border-hairline text-xs font-medium text-ink hover:bg-raised/80 active:scale-[0.98] transition-[background-color,transform] duration-150"
                >
                  <span className="truncate">{staple}</span>
                  <X className="w-3 h-3 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="pt-1 flex justify-center">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors duration-150"
          >
            Auf Standard zurücksetzen
          </button>
        </div>
      </div>
    </Layout>
  );
}
