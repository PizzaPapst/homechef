import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, Plus, X } from 'lucide-react';
import Layout from '../components/Layout.jsx';
import BottomSheet from '../components/BottomSheet.jsx';
import RecipeImage from '../components/RecipeImage.jsx';
import {
  addShoppingItem,
  clearRecentlyCheckedShopping,
  fetchShopping,
  removeRecipeFromShopping,
  updateShoppingItem,
} from '../api/client.js';
import {
  buildBringDeeplink,
  formatShoppingListAsText,
  isPubliclyReachableOrigin,
} from '../utils/shoppingExport.js';

function getEffectiveOrigin() {
  if (
    typeof window !== 'undefined' &&
    typeof window.__REZEPTBUCH_ORIGIN_OVERRIDE__ === 'string' &&
    window.__REZEPTBUCH_ORIGIN_OVERRIDE__.trim()
  ) {
    return window.__REZEPTBUCH_ORIGIN_OVERRIDE__.trim().replace(/\/+$/, '');
  }
  return window.location.origin;
}

const LONG_PRESS_MS = 450;
const MOVE_CANCEL_PX = 8;
const MAX_NOTE_LENGTH = 40;

export default function ShoppingPage() {
  const [items, setItems] = useState([]);
  const [recentlyChecked, setRecentlyChecked] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Quick-Add single-line input (163:73)
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const newInputRef = useRef(null);

  // Artikel-Details Long-Press BottomSheet (165:73)
  const [detailItem, setDetailItem] = useState(null);
  const [detailNote, setDetailNote] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);

  // Export feedback
  const [copyFeedback, setCopyFeedback] = useState('');
  const [bringNotice, setBringNotice] = useState(null);
  const bringHandoffCleanupRef = useRef(null);

  // Long-press pointer tracking
  const longPressRef = useRef({
    timer: null,
    startX: 0,
    startY: 0,
    triggered: false,
  });

  const applyPayload = useCallback((data) => {
    if (!data || typeof data !== 'object') return;
    setItems(Array.isArray(data.items) ? data.items : []);
    setRecentlyChecked(
      Array.isArray(data.recentlyChecked) ? data.recentlyChecked.slice(0, 8) : []
    );
    setRecipes(Array.isArray(data.recipes) ? data.recipes : []);
  }, []);

  const loadItems = useCallback(async () => {
    try {
      const data = await fetchShopping();
      setError('');
      applyPayload(data);
    } catch (err) {
      setError(err.message || 'Einkaufsliste konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    loadItems();
    const interval = setInterval(() => {
      loadItems();
    }, 10000);
    return () => clearInterval(interval);
  }, [loadItems]);

  const clearBringHandoff = useCallback(() => {
    if (bringHandoffCleanupRef.current) {
      bringHandoffCleanupRef.current();
      bringHandoffCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (longPressRef.current.timer) {
        clearTimeout(longPressRef.current.timer);
      }
      clearBringHandoff();
    };
  }, [clearBringHandoff]);

  const handleAddItem = async (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      newInputRef.current?.focus();
      return;
    }
    setAdding(true);
    setError('');
    try {
      const data = await addShoppingItem({ name: trimmed });
      applyPayload(data);
      setNewName('');
    } catch (err) {
      setError(err.message || 'Artikel konnte nicht hinzugefügt werden.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveRecipe = async (rec) => {
    setError('');
    try {
      const data = await removeRecipeFromShopping({
        recipeId: rec.recipeId,
        recipeTitle: rec.recipeTitle,
      });
      applyPayload(data);
    } catch (err) {
      setError(err.message || 'Rezept konnte nicht von der Liste entfernt werden.');
    }
  };

  const handleCheckOffItem = async (item) => {
    // Optimistic update: remove from active grid and prepend to recentlyChecked (max 8)
    setItems((prev) => prev.filter((it) => it.id !== item.id));
    setRecentlyChecked((prev) =>
      [{ ...item, checked: true }, ...prev.filter((it) => it.id !== item.id)].slice(0, 8)
    );
    setError('');
    try {
      const data = await updateShoppingItem(item.id, { checked: true });
      applyPayload(data);
    } catch (err) {
      setError(err.message || 'Artikel konnte nicht abgehakt werden.');
      await loadItems();
    }
  };

  const handleRestoreItem = async (item) => {
    setError('');
    try {
      const data = await updateShoppingItem(item.id, { checked: false });
      applyPayload(data);
    } catch (err) {
      setError(err.message || 'Artikel konnte nicht wiederhergestellt werden.');
    }
  };

  const handleClearRecentlyChecked = async () => {
    setError('');
    try {
      const data = await clearRecentlyCheckedShopping();
      applyPayload(data);
    } catch (err) {
      setError(err.message || 'Abgehakte Artikel konnten nicht geleert werden.');
    }
  };

  const openDetailSheet = useCallback((item) => {
    setDetailItem(item);
    setDetailNote((item?.note || '').slice(0, MAX_NOTE_LENGTH));
  }, []);

  const handleSaveDetail = async (e) => {
    e?.preventDefault();
    if (!detailItem || savingDetail) return;
    setSavingDetail(true);
    setError('');
    try {
      const trimmedNote = detailNote.trim().slice(0, MAX_NOTE_LENGTH);
      const data = await updateShoppingItem(detailItem.id, {
        note: trimmedNote,
      });
      applyPayload(data);
      setDetailItem(null);
    } catch (err) {
      setError(err.message || 'Notiz konnte nicht gespeichert werden.');
    } finally {
      setSavingDetail(false);
    }
  };

  // Pointer handlers for 1-tap check-off vs Long-Press (~450ms)
  const clearLongPressTimer = () => {
    if (longPressRef.current.timer) {
      clearTimeout(longPressRef.current.timer);
      longPressRef.current.timer = null;
    }
  };

  const handleTilePointerDown = (e, item) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearLongPressTimer();
    longPressRef.current.triggered = false;
    longPressRef.current.startX = e.clientX;
    longPressRef.current.startY = e.clientY;
    longPressRef.current.timer = setTimeout(() => {
      longPressRef.current.triggered = true;
      longPressRef.current.timer = null;
      openDetailSheet(item);
    }, LONG_PRESS_MS);
  };

  const handleTilePointerMove = (e) => {
    if (!longPressRef.current.timer) return;
    const dx = Math.abs(e.clientX - longPressRef.current.startX);
    const dy = Math.abs(e.clientY - longPressRef.current.startY);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
      clearLongPressTimer();
    }
  };

  const handleTilePointerUp = () => {
    clearLongPressTimer();
  };

  const handleTilePointerCancel = () => {
    clearLongPressTimer();
    longPressRef.current.triggered = false;
  };

  const handleTileClick = (item) => {
    if (longPressRef.current.triggered) {
      longPressRef.current.triggered = false;
      return;
    }
    handleCheckOffItem(item);
  };

  const handleCopyText = async () => {
    const text = formatShoppingListAsText(items);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        copied = true;
      } catch {
        copied = false;
      }
    }

    setCopyFeedback(copied ? 'Als Text kopiert!' : 'Text bereitgestellt');
    setTimeout(() => setCopyFeedback(''), 2500);
  };

  const effectiveOrigin = getEffectiveOrigin();
  const bringExportUrl = `${effectiveOrigin}/api/shopping/bring-export`;
  const bringDeeplink = buildBringDeeplink(bringExportUrl);

  const handleBringExport = () => {
    clearBringHandoff();
    setBringNotice(null);

    if (items.length === 0) {
      setBringNotice({
        message: 'Deine Einkaufsliste ist leer – füge zuerst Artikel hinzu.',
        showCopyFallback: false,
      });
      return;
    }

    const currentOrigin = getEffectiveOrigin();
    if (!isPubliclyReachableOrigin(currentOrigin)) {
      setBringNotice({
        message:
          'Bring! kann lokale Adressen nicht abrufen. Nutze stattdessen ‚Als Text kopieren‘.',
        showCopyFallback: true,
      });
      return;
    }

    const targetDeeplink = buildBringDeeplink(`${currentOrigin}/api/shopping/bring-export`);
    let settled = false;
    let timerId = null;

    const cleanup = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };

    const settle = () => {
      if (settled) return;
      settled = true;
      clearBringHandoff();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        settle();
      }
    };

    const handlePageHide = () => {
      settle();
    };

    bringHandoffCleanupRef.current = cleanup;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    timerId = setTimeout(() => {
      if (settled) return;
      const stillVisible = !document.hidden;
      settle();
      if (stillVisible) {
        setBringNotice({
          message:
            'Die Bring!-App wurde auf diesem Gerät nicht gefunden oder konnte nicht geöffnet werden. Installiere Bring! oder nutze ‚Als Text kopieren‘.',
          showCopyFallback: true,
        });
      }
    }, 2000);

    window.open(targetDeeplink, '_blank', 'noopener,noreferrer');
  };

  return (
    <Layout showBottomNav>
      <header className="px-4 pt-6 pb-4">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="font-editorial text-[28px] leading-[1.15] font-normal tracking-[-0.02em] text-ink">
            Einkaufsliste
          </h1>
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {items.length} Artikel
          </span>
        </div>
      </header>

      <div className="px-4 space-y-4 pb-6">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-danger-soft border border-danger/20 text-sm text-danger"
          >
            {error}
          </div>
        )}

        {/* 1-Line Quick-Add (163:73) */}
        <form
          onSubmit={handleAddItem}
          className="flex items-center gap-2 h-11 pl-3.5 pr-[5px] rounded-[12px] bg-card border border-hairline-strong shadow-card focus-within:border-accent transition-colors duration-150"
        >
          <input
            ref={newInputRef}
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Artikel hinzufügen, z. B. Brot"
            aria-label="Neuer Einkaufsartikel"
            className="flex-1 min-w-0 h-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="submit"
            disabled={adding}
            aria-label="Hinzufügen"
            className="inline-flex items-center justify-center w-[34px] h-[34px] rounded-[8px] bg-accent text-card hover:bg-accent-hover active:scale-[0.96] transition-[background-color,transform] duration-150 shrink-0"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </form>

        {/* Enthaltene Rezepte (164:73) */}
        {recipes.length > 0 && (
          <section aria-label="Enthaltene Rezepte" className="space-y-2">
            <h2 className="text-xs font-medium text-ink-muted">
              Enthaltene Rezepte
            </h2>
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {recipes.map((rec) => {
                const key = rec.recipeId ?? rec.recipeTitle;
                return (
                  <div
                    key={key}
                    className="relative shrink-0 w-[164px] rounded-[12px] bg-card border border-hairline overflow-hidden shadow-card"
                  >
                    <div className="relative h-[70px] w-full bg-raised overflow-hidden">
                      <RecipeImage src={rec.imageUrl} alt={rec.recipeTitle} />
                      <button
                        type="button"
                        onClick={() => handleRemoveRecipe(rec)}
                        aria-label={`${rec.recipeTitle} von Einkaufsliste entfernen`}
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-card/90 blur-bar border border-hairline text-ink hover:bg-card hover:text-danger inline-flex items-center justify-center shadow-floating transition-colors duration-150"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="text-xs font-medium text-ink truncate">
                        {rec.recipeTitle}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 2-Column Bring!-Style Tile Grid (163:92) */}
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-[72px] rounded-[12px] bg-card border border-hairline" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-card rounded-[14px] border border-hairline p-8 text-center shadow-card">
            <p className="text-sm font-medium text-ink">
              Deine Einkaufsliste ist leer.
            </p>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              Zutaten aus einem Rezept übernehmen oder oben manuell eintragen
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5" aria-label="Offene Einkaufsartikel">
            {items.map((item) => {
              const note = typeof item.note === 'string' ? item.note.trim() : '';
              return (
                <button
                  key={item.id}
                  type="button"
                  onPointerDown={(e) => handleTilePointerDown(e, item)}
                  onPointerMove={handleTilePointerMove}
                  onPointerUp={handleTilePointerUp}
                  onPointerCancel={handleTilePointerCancel}
                  onPointerLeave={clearLongPressTimer}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => handleTileClick(item)}
                  className="h-[72px] p-[14px] rounded-[12px] bg-card border border-hairline shadow-card text-left flex flex-col justify-center hover:bg-raised/40 active:scale-[0.98] transition-[background-color,transform] duration-150 select-none"
                >
                  <span className="text-[15px] leading-[22px] font-medium text-ink truncate w-full">
                    {item.name}
                  </span>
                  {note ? (
                    <span className="text-xs leading-[16px] text-ink-secondary truncate w-full mt-0.5 tabular-nums">
                      {note}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        {/* Kürzlich abgehakt (163:113, max 8 FIFO, hidden when empty) */}
        {recentlyChecked.length > 0 && (
          <section aria-label="Kürzlich abgehakt" className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-medium text-ink-muted tabular-nums">
                Kürzlich abgehakt ({recentlyChecked.length})
              </h2>
              <button
                type="button"
                onClick={handleClearRecentlyChecked}
                className="text-xs font-medium text-ink-secondary hover:text-ink px-1 py-0.5 rounded-[6px] transition-colors duration-150"
              >
                Leeren
              </button>
            </div>
            <div className="flex flex-wrap gap-2 min-w-0">
              {recentlyChecked.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.name}
                  onClick={() => handleRestoreItem(item)}
                  className="inline-flex items-center gap-1.5 h-[30px] max-w-full min-w-0 overflow-hidden px-2.5 rounded-[8px] bg-raised text-xs font-medium text-ink-secondary hover:text-ink hover:bg-raised/80 active:scale-[0.98] transition-[background-color,color,transform] duration-150"
                >
                  <Plus className="w-3 h-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span className="truncate">{item.name}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Export-Leiste (146:394) */}
        <section aria-label="Einkaufsliste exportieren" className="pt-2 space-y-2">
          {bringNotice && (
            <div
              role="alert"
              className="p-3.5 rounded-[12px] bg-danger-soft border border-danger/20 text-sm text-ink space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2.5">
                <p className="leading-snug text-danger">{bringNotice.message}</p>
                <button
                  type="button"
                  onClick={() => setBringNotice(null)}
                  aria-label="Bring!-Hinweis schließen"
                  className="shrink-0 w-7 h-7 -mt-1 -mr-1 rounded-[8px] text-ink-secondary hover:text-ink hover:bg-card/60 inline-flex items-center justify-center transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              {bringNotice.showCopyFallback && (
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="w-full h-10 px-3 rounded-[8px] border border-hairline-strong bg-card text-xs font-medium text-ink hover:bg-raised/60 active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150"
                >
                  <Copy className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.5} aria-hidden="true" />
                  <span>Als Text kopieren</span>
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleBringExport}
            data-bring-deeplink={bringDeeplink}
            className="w-full h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
          >
            <span>Zu Bring! hinzufügen</span>
            <ExternalLink className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleCopyText}
            className="w-full h-12 px-4 rounded-[10px] border border-hairline-strong bg-card text-sm font-medium text-ink hover:bg-raised/60 active:scale-[0.98] inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
          >
            {copyFeedback ? (
              <>
                <Check className="w-4 h-4 text-accent" strokeWidth={1.5} aria-hidden="true" />
                <span>{copyFeedback}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-ink-secondary" strokeWidth={1.5} aria-hidden="true" />
                <span>Als Text kopieren</span>
              </>
            )}
          </button>
        </section>
      </div>

      {/* Artikel-Details BottomSheet (165:73) */}
      <BottomSheet
        isOpen={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.name || ''}
        closeLabel="Artikel-Details schließen"
        footer={
          <button
            type="button"
            disabled={savingDetail}
            onClick={handleSaveDetail}
            className="w-full h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
          >
            {savingDetail && (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
            )}
            <span>Speichern</span>
          </button>
        }
      >
        <form onSubmit={handleSaveDetail} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="shopping-detail-note"
              className="text-xs font-medium text-ink-secondary"
            >
              Notiz
            </label>
            <span className="text-xs text-ink-muted tabular-nums">
              {detailNote.length} / {MAX_NOTE_LENGTH}
            </span>
          </div>
          <textarea
            id="shopping-detail-note"
            aria-label="Notiz"
            maxLength={MAX_NOTE_LENGTH}
            rows={2}
            value={detailNote}
            onChange={(e) => setDetailNote(e.target.value.slice(0, MAX_NOTE_LENGTH))}
            placeholder="z. B. 2 Stück, geschnitten"
            className="w-full h-16 p-3 rounded-[10px] bg-paper border-[1.5px] border-accent text-sm text-ink placeholder:text-ink-muted resize-none focus:outline-none"
          />
        </form>
      </BottomSheet>
    </Layout>
  );
}
