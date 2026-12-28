import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, RotateCcw } from 'lucide-react';
import Layout from '../components/Layout.jsx';
import { adminReset } from '../api/client.js';

export default function AdminPage() {
  const [adminKey, setAdminKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleReset = async (e) => {
    e.preventDefault();
    if (!adminKey.trim()) {
      setError('Bitte Admin-Schlüssel eingeben.');
      return;
    }
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await adminReset(adminKey.trim());
      setResult(data);
    } catch (err) {
      setError(err.message || 'Zurücksetzen fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout showBottomNav={false}>
      <div className="px-4 py-8 space-y-5">
        <div>
          <h1 className="font-editorial text-[28px] leading-[1.15] font-normal tracking-[-0.02em] text-ink">
            Evaluation-Reset
          </h1>
          <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
            Setzt Rezepte, Notizen, Einkaufsliste und Einstellungen auf den Ausgangszustand zurück.
          </p>
        </div>

        <form
          onSubmit={handleReset}
          className="bg-card rounded-[14px] border border-hairline p-4 space-y-3 shadow-[0_1px_2px_rgba(31,27,22,0.04)]"
        >
          <div>
            <label htmlFor="admin-key-input" className="block text-xs font-medium text-ink-secondary mb-1">
              Admin-Schlüssel
            </label>
            <input
              id="admin-key-input"
              type="password"
              aria-label="Admin-Schlüssel"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder="Schlüssel eingeben"
              className="w-full h-11 px-3 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink placeholder:text-ink-muted focus:border-accent"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 px-4 rounded-[10px] bg-danger text-card text-sm font-medium hover:bg-danger-hover active:scale-[0.98] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            )}
            Testdaten auf Ausgangszustand zurücksetzen
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-danger-soft border border-danger/20 text-sm text-danger"
          >
            {error}
          </div>
        )}

        {result && (
          <div
            role="status"
            className="p-4 rounded-[14px] bg-success-soft border border-accent/20 text-sm text-accent space-y-2"
          >
            <div className="font-medium inline-flex items-center gap-2">
              <Check className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              Ausgangszustand wiederhergestellt
            </div>
            <p className="text-xs tabular-nums">
              {result.recipesCount} Seed-Rezepte aktiv, Einheitensystem: {result.unitSystem}.
            </p>
            <Link to="/" className="inline-block text-xs font-medium underline">
              Zur Rezeptsammlung
            </Link>
          </div>
        )}
      </div>
    </Layout>
  );
}
