import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Edit3,
  Loader2,
  Minus,
  Plus,
  ShoppingCart,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import Layout from '../components/Layout.jsx';
import RecipeImage from '../components/RecipeImage.jsx';
import BottomSheet from '../components/BottomSheet.jsx';
import {
  addRecipeToShopping,
  createNote,
  deleteNote,
  deleteRecipe,
  fetchRecipe,
  fetchSettings,
  fetchSubstitutes,
  updateNote,
  updateRecipe,
} from '../api/client.js';
import {
  DEFAULT_PANTRY_STAPLES,
  IMPERIAL_UNIT_PRESETS,
  METRIC_UNIT_PRESETS,
  isPantryStapleMatch,
} from '../utils/pantryMatcher.js';
import { formatIngredientQuantity, scaleAmount } from '../utils/scaleAmount.js';
import { useWakeLock } from '../utils/wakeLock.js';

function isOneToOneRatio(ratio) {
  return typeof ratio === 'string' && /^1\s*:\s*1\b/i.test(ratio.trim());
}

function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = '0px';
  const borderY = el.offsetHeight - el.clientHeight;
  el.style.height = `${el.scrollHeight + borderY}px`;
}

function serializeEditDraft(draft) {
  if (!draft) return '';
  return JSON.stringify({
    title: String(draft.title ?? ''),
    description: String(draft.description ?? ''),
    servings: String(draft.servings ?? ''),
    prepTimeMinutes:
      draft.prepTimeMinutes === null || draft.prepTimeMinutes === undefined
        ? ''
        : String(draft.prepTimeMinutes),
    cookTimeMinutes:
      draft.cookTimeMinutes === null || draft.cookTimeMinutes === undefined
        ? ''
        : String(draft.cookTimeMinutes),
    ingredients: (draft.ingredients || []).map((ing) => ({
      name: String(ing.name ?? ''),
      amount:
        ing.amount === null || ing.amount === undefined ? '' : String(ing.amount),
      unit: String(ing.unit ?? ''),
      stepNumber:
        ing.stepNumber === '' || ing.stepNumber === null || ing.stepNumber === undefined
          ? null
          : Number(ing.stepNumber),
    })),
    instructions: (draft.instructions || []).map((step, idx) => ({
      stepNumber: idx + 1,
      text: String(step.text ?? ''),
    })),
  });
}

export default function RecipeDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from;
  const backTarget =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/';
  const wakeLock = useWakeLock(true);

  const [recipe, setRecipe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Global settings for pantry staples & unit combobox presets
  const [unitSystem, setUnitSystem] = useState('METRIC');
  const [pantryStaples, setPantryStaples] = useState(DEFAULT_PANTRY_STAPLES);

  // Portion stepper (independent from base recipe.servings)
  const [displayServings, setDisplayServings] = useState(2);

  // Session-only active substitutes: Record<string | number, { originalName, name, ratio, hint }>
  const [activeSubstitutes, setActiveSubstitutes] = useState({});

  // "Zutat fehlt?" BottomSheet state (105:83)
  const [subSheetOpen, setSubSheetOpen] = useState(false);
  const [subIngKey, setSubIngKey] = useState(null);
  const [subCache, setSubCache] = useState({});
  const [selectedSubOption, setSelectedSubOption] = useState(null);

  // "Auf die Einkaufsliste" BottomSheet state (170:73)
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [selectedIngIndices, setSelectedIngIndices] = useState([]);
  const [shoppingSubmitting, setShoppingSubmitting] = useState(false);
  const [shoppingFeedback, setShoppingFeedback] = useState('');

  // Recipe edit mode (115:1231)
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [initialEditSnapshot, setInitialEditSnapshot] = useState('');
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingRecipe, setDeletingRecipe] = useState(false);
  const [activeUnitRow, setActiveUnitRow] = useState(null);
  const [stepPickerStepNum, setStepPickerStepNum] = useState(null);

  // Simplified personal Notizen state (K9)
  const [noteText, setNoteText] = useState('');
  const noteTextareaRef = useRef(null);
  const descTextareaRef = useRef(null);
  const stepTextareaRefs = useRef({});
  const savedNoteRef = useRef({ id: null, text: '' });
  const savingNoteRef = useRef(false);

  const resizeAllTextareas = useCallback(() => {
    if (noteTextareaRef.current) {
      autoResizeTextarea(noteTextareaRef.current);
    }
    if (descTextareaRef.current) {
      autoResizeTextarea(descTextareaRef.current);
    }
    Object.values(stepTextareaRefs.current).forEach((el) => {
      if (el) autoResizeTextarea(el);
    });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setActiveSubstitutes({});
    setSubSheetOpen(false);
    setSubCache({});
    setShoppingOpen(false);
    setShoppingFeedback('');
    setEditing(false);
    setInitialEditSnapshot('');
    setDiscardConfirmOpen(false);
    setStepPickerStepNum(null);
    setDeleteConfirmOpen(false);

    Promise.all([
      fetchRecipe(id),
      fetchSettings().catch(() => null),
    ])
      .then(([data, settingsData]) => {
        if (!active) return;
        setRecipe(data);
        setDisplayServings(Math.max(1, Number(data.servings) || 2));

        const firstNote = Array.isArray(data.notes) && data.notes.length > 0 ? data.notes[0] : null;
        const initialText = firstNote?.text || '';
        setNoteText(initialText);
        savedNoteRef.current = {
          id: firstNote?.id ?? null,
          text: initialText.trim(),
        };

        if (settingsData) {
          if (settingsData.unitSystem === 'IMPERIAL' || settingsData.unitSystem === 'METRIC') {
            setUnitSystem(settingsData.unitSystem);
          }
          if (Array.isArray(settingsData.pantryStaples)) {
            setPantryStaples(settingsData.pantryStaples);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Rezept konnte nicht geladen werden.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [id, loading]);

  useEffect(() => {
    resizeAllTextareas();
    const rafId = window.requestAnimationFrame(resizeAllTextareas);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    resizeAllTextareas,
    noteText,
    editing,
    loading,
    editDraft?.description,
    editDraft?.instructions?.length,
  ]);

  useEffect(() => {
    let active = true;
    const handleResize = () => resizeAllTextareas();
    window.addEventListener('resize', handleResize);
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) resizeAllTextareas();
      });
    }
    return () => {
      active = false;
      window.removeEventListener('resize', handleResize);
    };
  }, [resizeAllTextareas]);

  // Substitutes sheet helpers (105:83)
  const loadSubstitutesForIngredient = useCallback(
    async (ingKey, ingName) => {
      if (!ingName || !recipe) return;

      const cached = subCache[ingKey];
      if (cached?.data?.substitutes?.length) {
        const existingActive = activeSubstitutes[ingKey];
        const preselected =
          (existingActive &&
            cached.data.substitutes.find((s) => s.name === existingActive.name)) ||
          cached.data.substitutes[0] ||
          null;
        setSelectedSubOption(preselected);
        return;
      }

      setSubCache((prev) => ({
        ...prev,
        [ingKey]: { loading: true, error: '', data: null },
      }));
      setSelectedSubOption(null);

      try {
        const data = await fetchSubstitutes({
          ingredient: ingName,
          recipeTitle: recipe.title,
        });
        setSubCache((prev) => ({
          ...prev,
          [ingKey]: { loading: false, error: '', data },
        }));
        const existingActive = activeSubstitutes[ingKey];
        const list = Array.isArray(data?.substitutes) ? data.substitutes : [];
        const preselected =
          (existingActive && list.find((s) => s.name === existingActive.name)) ||
          list[0] ||
          null;
        setSelectedSubOption(preselected);
      } catch (err) {
        setSubCache((prev) => ({
          ...prev,
          [ingKey]: {
            loading: false,
            error: err.message || 'Keine Ersatzvorschläge verfügbar.',
            data: null,
          },
        }));
      }
    },
    [activeSubstitutes, recipe, subCache]
  );

  const openSubstituteSheet = (initialKey = null) => {
    const ingredients = recipe?.ingredients || [];
    if (ingredients.length === 0) return;

    const firstActiveIndex = ingredients.findIndex(
      (ing, idx) => Boolean(activeSubstitutes[ing.id ?? idx])
    );
    const defaultIng =
      firstActiveIndex >= 0 ? ingredients[firstActiveIndex] : ingredients[0];
    const defaultKey =
      firstActiveIndex >= 0
        ? defaultIng.id ?? firstActiveIndex
        : defaultIng.id ?? 0;

    const targetKey = initialKey ?? defaultKey;
    const targetIndex = ingredients.findIndex(
      (ing, idx) => (ing.id ?? idx) === targetKey
    );
    const resolvedIng = targetIndex >= 0 ? ingredients[targetIndex] : defaultIng;
    const resolvedKey = resolvedIng.id ?? (targetIndex >= 0 ? targetIndex : 0);

    setSubIngKey(resolvedKey);
    setSubSheetOpen(true);
    loadSubstitutesForIngredient(resolvedKey, resolvedIng.name);
  };

  const handleSelectSubIngredient = (ingKey, ingName) => {
    setSubIngKey(ingKey);
    loadSubstitutesForIngredient(ingKey, ingName);
  };

  const handleApplySubstitute = () => {
    if (subIngKey === null || !selectedSubOption || !recipe) return;
    const ing = (recipe.ingredients || []).find(
      (item, idx) => (item.id ?? idx) === subIngKey
    );
    if (!ing) return;

    setActiveSubstitutes((prev) => ({
      ...prev,
      [subIngKey]: {
        originalName: ing.name,
        name: selectedSubOption.name,
        ratio: selectedSubOption.ratio || '1:1',
        hint: selectedSubOption.hint || '',
      },
    }));
    setSubSheetOpen(false);
  };

  const handleRevertSubstitute = (ingKey) => {
    setActiveSubstitutes((prev) => {
      const next = { ...prev };
      delete next[ingKey];
      return next;
    });
  };

  // Shopping sheet helpers (170:73)
  const shoppingCandidates = useMemo(() => {
    if (!recipe) return [];
    return (recipe.ingredients || []).map((ing, idx) => {
      const ingKey = ing.id ?? idx;
      const activeSub = activeSubstitutes[ingKey];
      const scaled = scaleAmount(ing.amount, recipe.servings, displayServings);
      const effectiveName = activeSub ? activeSub.name : ing.name;
      const oneToOne = activeSub ? isOneToOneRatio(activeSub.ratio) : true;

      let effectiveAmount = scaled;
      let effectiveUnit = ing.unit || null;
      let displayQty = formatIngredientQuantity(scaled, ing.unit);
      let note = undefined;

      if (activeSub && !oneToOne) {
        effectiveAmount = null;
        effectiveUnit = null;
        displayQty = activeSub.ratio || 'Ersatz';
        note = activeSub.ratio ? String(activeSub.ratio).slice(0, 40) : undefined;
      }

      const isPantry = isPantryStapleMatch(effectiveName, pantryStaples);

      return {
        idx,
        ingKey,
        name: effectiveName,
        normalizedName: activeSub ? undefined : ing.normalizedName,
        amount: effectiveAmount,
        unit: effectiveUnit,
        note,
        displayQty: displayQty || 'nach Bedarf',
        isSubstitute: Boolean(activeSub),
        originalName: activeSub ? activeSub.originalName : undefined,
        isPantry,
      };
    });
  }, [recipe, activeSubstitutes, displayServings, pantryStaples]);

  const openShoppingSheet = () => {
    const preselected = shoppingCandidates
      .filter((item) => !item.isPantry)
      .map((item) => item.idx);
    setSelectedIngIndices(preselected);
    setShoppingFeedback('');
    setShoppingOpen(true);
  };

  const toggleIngSelection = (idx) => {
    setSelectedIngIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleConfirmShopping = async () => {
    const items = shoppingCandidates
      .filter((item) => selectedIngIndices.includes(item.idx))
      .map((item) => {
        const entry = {
          name: item.name,
          amount: item.amount,
          unit: item.unit,
        };
        if (item.normalizedName) entry.normalizedName = item.normalizedName;
        if (item.note) entry.note = item.note;
        if (item.isSubstitute) {
          entry.isSubstitute = true;
          entry.originalName = item.originalName;
        }
        return entry;
      });

    if (items.length === 0) {
      setShoppingOpen(false);
      return;
    }

    setShoppingSubmitting(true);
    try {
      await addRecipeToShopping({
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        imageUrl: recipe.imageUrl,
        items,
      });
      setShoppingOpen(false);
      setShoppingFeedback(
        `${items.length} ${items.length === 1 ? 'Zutat' : 'Zutaten'} auf die Einkaufsliste übernommen.`
      );
    } catch (err) {
      setError(err.message || 'Zutaten konnten nicht übernommen werden.');
    } finally {
      setShoppingSubmitting(false);
    }
  };

  // Simplified Notizen auto-save on blur (K9)
  const handleNoteBlur = async () => {
    if (!recipe || savingNoteRef.current) return;
    const trimmed = noteText.trim();
    const saved = savedNoteRef.current;

    if (trimmed === saved.text) {
      return;
    }

    savingNoteRef.current = true;
    setError('');
    try {
      if (!trimmed) {
        if (saved.id != null) {
          await deleteNote(recipe.id, saved.id);
          savedNoteRef.current = { id: null, text: '' };
          setRecipe((prev) => (prev ? { ...prev, notes: [] } : prev));
        }
      } else if (saved.id != null) {
        const updated = await updateNote(recipe.id, saved.id, trimmed);
        savedNoteRef.current = { id: updated.id, text: trimmed };
        setRecipe((prev) =>
          prev
            ? {
                ...prev,
                notes: (prev.notes || []).map((n) =>
                  n.id === updated.id ? updated : n
                ),
              }
            : prev
        );
      } else {
        const created = await createNote(recipe.id, trimmed);
        savedNoteRef.current = { id: created.id, text: trimmed };
        setRecipe((prev) =>
          prev ? { ...prev, notes: [created, ...(prev.notes || [])] } : prev
        );
      }
    } catch (err) {
      setError(err.message || 'Notiz konnte nicht gespeichert werden.');
    } finally {
      savingNoteRef.current = false;
    }
  };

  // Recipe edit helpers (115:1231)
  const unitPresets =
    unitSystem === 'IMPERIAL' ? IMPERIAL_UNIT_PRESETS : METRIC_UNIT_PRESETS;

  const hasUnsavedChanges = useMemo(
    () =>
      Boolean(
        editing && editDraft && serializeEditDraft(editDraft) !== initialEditSnapshot,
      ),
    [editing, editDraft, initialEditSnapshot],
  );

  useEffect(() => {
    if (!discardConfirmOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDiscardConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [discardConfirmOpen]);

  const startEditing = () => {
    const initialDraft = {
      title: recipe.title || '',
      description: recipe.description || '',
      servings: recipe.servings || 2,
      prepTimeMinutes: recipe.prepTimeMinutes ?? '',
      cookTimeMinutes: recipe.cookTimeMinutes ?? '',
      ingredients: (recipe.ingredients || []).map((ing) => ({
        name: ing.name,
        amount: ing.amount ?? '',
        unit: ing.unit ?? '',
        stepNumber: ing.stepNumber ?? null,
      })),
      instructions: (recipe.instructions || []).map((step) => ({
        stepNumber: step.stepNumber,
        text: step.text,
      })),
    };
    setEditDraft(initialDraft);
    setInitialEditSnapshot(serializeEditDraft(initialDraft));
    setDiscardConfirmOpen(false);
    setActiveUnitRow(null);
    setStepPickerStepNum(null);
    setEditing(true);
  };

  const handleAttemptExitEdit = () => {
    if (hasUnsavedChanges) {
      setDiscardConfirmOpen(true);
      return;
    }
    setDiscardConfirmOpen(false);
    setEditing(false);
  };

  const handleDeleteStepInDraft = (stepIdx) => {
    const deletedStepNumber = stepIdx + 1;
    setEditDraft((prev) => {
      if (!prev) return prev;
      const nextInstructions = prev.instructions.filter((_, i) => i !== stepIdx);
      const nextIngredients = prev.ingredients.map((ing) => {
        const num =
          ing.stepNumber !== '' && ing.stepNumber !== null
            ? Number(ing.stepNumber)
            : null;
        if (num === deletedStepNumber) {
          return { ...ing, stepNumber: null };
        }
        if (num !== null && num > deletedStepNumber) {
          return { ...ing, stepNumber: num - 1 };
        }
        return ing;
      });
      return {
        ...prev,
        instructions: nextInstructions,
        ingredients: nextIngredients,
      };
    });
    setStepPickerStepNum((prev) => {
      if (prev === null) return null;
      if (prev === deletedStepNumber) return null;
      if (prev > deletedStepNumber) return prev - 1;
      return prev;
    });
  };

  const handleAssignIngredientToStep = (ingIdx, stepNumber) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const nextIngredients = prev.ingredients.map((ing, i) =>
        i === ingIdx ? { ...ing, stepNumber } : ing
      );
      return { ...prev, ingredients: nextIngredients };
    });
  };

  const handleUnassignIngredientFromStep = (ingIdx) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const nextIngredients = prev.ingredients.map((ing, i) =>
        i === ingIdx ? { ...ing, stepNumber: null } : ing
      );
      return { ...prev, ingredients: nextIngredients };
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editDraft.title.trim()) return;
    setSavingRecipe(true);
    setError('');
    try {
      const payload = {
        title: editDraft.title.trim(),
        description: editDraft.description.trim() || null,
        servings: Math.max(1, Number(editDraft.servings) || 2),
        prepTimeMinutes:
          editDraft.prepTimeMinutes === '' ? null : Number(editDraft.prepTimeMinutes),
        cookTimeMinutes:
          editDraft.cookTimeMinutes === '' ? null : Number(editDraft.cookTimeMinutes),
        ingredients: editDraft.ingredients
          .filter((ing) => ing.name && ing.name.trim())
          .map((ing, idx) => ({
            name: ing.name.trim(),
            amount:
              ing.amount === '' || ing.amount === null
                ? null
                : Number(String(ing.amount).replace(',', '.')),
            unit: ing.unit ? String(ing.unit).trim() || null : null,
            stepNumber:
              ing.stepNumber !== '' && ing.stepNumber !== null
                ? Number(ing.stepNumber)
                : null,
            orderIndex: idx,
          })),
        instructions: editDraft.instructions
          .filter((step) => step.text && step.text.trim())
          .map((step, idx) => ({
            stepNumber: idx + 1,
            text: step.text.trim(),
          })),
      };
      const updated = await updateRecipe(recipe.id, payload);
      setRecipe(updated);
      setDisplayServings(Math.max(1, Number(updated.servings) || 2));
      setDiscardConfirmOpen(false);
      setInitialEditSnapshot('');
      setEditing(false);
    } catch (err) {
      setError(err.message || 'Änderungen konnten nicht gespeichert werden.');
    } finally {
      setSavingRecipe(false);
    }
  };

  const handleConfirmDeleteRecipe = async () => {
    if (!recipe || deletingRecipe) return;
    setDeletingRecipe(true);
    setError('');
    try {
      await deleteRecipe(recipe.id);
      navigate(backTarget, { replace: true });
    } catch (err) {
      setError(err.message || 'Rezept konnte nicht gelöscht werden.');
      setDeleteConfirmOpen(false);
    } finally {
      setDeletingRecipe(false);
    }
  };

  if (loading) {
    return (
      <Layout showBottomNav={false}>
        <div className="p-4 space-y-4" aria-busy="true">
          <div className="aspect-[4/3] bg-raised rounded-[14px]" />
          <div className="h-7 bg-raised rounded-[6px] w-2/3" />
          <div className="h-24 bg-card border border-hairline rounded-[14px]" />
        </div>
      </Layout>
    );
  }

  if (error && !recipe) {
    return (
      <Layout showBottomNav={false}>
        <div className="p-4 space-y-4">
          <button
            type="button"
            onClick={() => navigate(backTarget)}
            aria-label="Zurück zur Sammlung"
            className="inline-flex items-center justify-center w-11 h-11 rounded-[10px] bg-card border border-hairline-strong text-ink hover:bg-raised transition-colors duration-150"
          >
            <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <div role="alert" className="p-4 rounded-[14px] bg-danger-soft border border-danger/20 text-sm text-danger">
            {error}
          </div>
        </div>
      </Layout>
    );
  }

  if (!recipe) return null;

  const prep = recipe.prepTimeMinutes;
  const cook = recipe.cookTimeMinutes;
  const total =
    prep !== null || cook !== null ? (Number(prep) || 0) + (Number(cook) || 0) : null;

  const currentSubIng =
    subIngKey !== null
      ? (recipe.ingredients || []).find((item, idx) => (item.id ?? idx) === subIngKey)
      : null;
  const currentSubEntry = subIngKey !== null ? subCache[subIngKey] : null;
  const currentSubScaledQty = currentSubIng
    ? formatIngredientQuantity(
        scaleAmount(currentSubIng.amount, recipe.servings, displayServings),
        currentSubIng.unit
      )
    : '';

  const regularShoppingItems = shoppingCandidates.filter((item) => !item.isPantry);
  const pantryShoppingItems = shoppingCandidates.filter((item) => item.isPantry);

  return (
    <Layout showBottomNav={false}>
      {/* Hero + Keep-on-Display (K14) / Delete (115:1231) */}
      <div className="relative">
        <div className="aspect-[4/3] w-full bg-raised overflow-hidden border-b border-hairline">
          <RecipeImage src={recipe.imageUrl} alt={recipe.title} />
        </div>

        <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={editing ? handleAttemptExitEdit : () => navigate(backTarget)}
            aria-label={editing ? 'Bearbeiten abbrechen' : 'Zurück zur Sammlung'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-[10px] bg-card/90 blur-bar border border-hairline text-ink shadow-floating hover:bg-card active:scale-[0.98] transition-[background-color,transform] duration-150"
          >
            {editing ? (
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>

          {editing ? (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 h-11 px-3 rounded-[10px] bg-card/95 blur-bar border border-hairline text-xs font-medium text-danger shadow-floating hover:bg-danger-soft active:scale-[0.98] transition-[background-color,transform] duration-150"
            >
              <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>Löschen</span>
            </button>
          ) : (
            <button
              type="button"
              aria-pressed={wakeLock.enabled}
              onClick={wakeLock.toggle}
              className={`inline-flex items-center gap-2 h-11 px-3 rounded-[10px] text-xs font-medium shadow-floating active:scale-[0.98] transition-[background-color,color,transform] duration-150 ${
                wakeLock.enabled
                  ? 'bg-accent/95 text-card border border-accent'
                  : 'bg-card/90 blur-bar text-ink-secondary border border-hairline hover:bg-card'
              }`}
            >
              <Sun className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>{wakeLock.enabled ? 'Display bleibt an' : 'Display-Sperre pausiert'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-6 space-y-6">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-danger-soft border border-danger/20 text-sm text-danger"
          >
            {error}
          </div>
        )}

        {/* Edit Mode (115:1231) */}
        {editing && editDraft ? (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <h1 className="font-editorial text-[28px] leading-[1.15] font-normal tracking-[-0.02em] text-ink">
              Rezept bearbeiten
            </h1>

            <div className="bg-card rounded-[14px] border border-hairline p-4 space-y-3 shadow-card">
              <h2 className="font-editorial text-[20px] leading-[1.2] font-normal text-ink">
                Allgemeine Informationen
              </h2>
              <div>
                <label htmlFor="edit-title" className="block text-xs font-medium text-ink-secondary mb-1">
                  Titel *
                </label>
                <input
                  id="edit-title"
                  type="text"
                  required
                  value={editDraft.title}
                  onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                  className="w-full h-11 px-3 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink focus:border-accent"
                />
              </div>

              <div>
                <label htmlFor="edit-desc" className="block text-xs font-medium text-ink-secondary mb-1">
                  Beschreibung
                </label>
                <textarea
                  ref={descTextareaRef}
                  id="edit-desc"
                  rows={4}
                  value={editDraft.description}
                  onChange={(e) => {
                    autoResizeTextarea(e.target);
                    setEditDraft({ ...editDraft, description: e.target.value });
                  }}
                  className="w-full min-h-[100px] p-3 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink leading-relaxed overflow-hidden resize-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="edit-servings" className="block text-xs font-medium text-ink-secondary mb-1">
                    Basis-Portionen
                  </label>
                  <input
                    id="edit-servings"
                    type="number"
                    min="1"
                    value={editDraft.servings}
                    onChange={(e) => setEditDraft({ ...editDraft, servings: e.target.value })}
                    className="w-full h-11 px-3 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink tabular-nums focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="edit-prep" className="block text-xs font-medium text-ink-secondary mb-1">
                    Vorb. (Min)
                  </label>
                  <input
                    id="edit-prep"
                    type="number"
                    min="0"
                    value={editDraft.prepTimeMinutes}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, prepTimeMinutes: e.target.value })
                    }
                    className="w-full h-11 px-3 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink tabular-nums focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="edit-cook" className="block text-xs font-medium text-ink-secondary mb-1">
                    Kochz. (Min)
                  </label>
                  <input
                    id="edit-cook"
                    type="number"
                    min="0"
                    value={editDraft.cookTimeMinutes}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, cookTimeMinutes: e.target.value })
                    }
                    className="w-full h-11 px-3 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink tabular-nums focus:border-accent"
                  />
                </div>
              </div>
            </div>

            {/* 3-Column Zutaten Editor with Unit Combobox */}
            <div className="bg-card rounded-[14px] border border-hairline p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-ink">Zutaten</h2>
                <button
                  type="button"
                  onClick={() =>
                    setEditDraft({
                      ...editDraft,
                      ingredients: [
                        ...editDraft.ingredients,
                        { name: '', amount: '', unit: '', stepNumber: null },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 h-11 px-3 rounded-[8px] text-xs font-medium text-accent hover:bg-accent/8 transition-colors duration-150"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  Zutat hinzufügen
                </button>
              </div>

              <div className="grid grid-cols-[72px_64px_1fr_32px] gap-2 text-xs text-ink-muted">
                <span>Menge</span>
                <span>Einheit</span>
                <span>Zutat</span>
                <span aria-hidden="true" />
              </div>

              <div className="space-y-2">
                {editDraft.ingredients.map((ing, idx) => {
                  const unitFilter = (ing.unit || '').trim().toLowerCase();
                  const filteredPresets = unitFilter
                    ? unitPresets.filter((p) => p.toLowerCase().includes(unitFilter))
                    : unitPresets;
                  const showUnitMenu =
                    activeUnitRow === idx && filteredPresets.length > 0;

                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-[72px_64px_1fr_32px] gap-2 items-center"
                    >
                      <input
                        type="number"
                        step="any"
                        placeholder="Menge"
                        aria-label={`Menge Zutat ${idx + 1}`}
                        value={ing.amount}
                        onChange={(e) => {
                          const next = [...editDraft.ingredients];
                          next[idx] = { ...next[idx], amount: e.target.value };
                          setEditDraft({ ...editDraft, ingredients: next });
                        }}
                        className="w-full min-w-0 h-11 px-2.5 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink tabular-nums focus:border-accent"
                      />

                      <div className="relative min-w-0">
                        <input
                          type="text"
                          role="combobox"
                          aria-expanded={showUnitMenu}
                          aria-autocomplete="list"
                          placeholder="Einheit"
                          aria-label={`Einheit Zutat ${idx + 1}`}
                          value={ing.unit}
                          onFocus={() => setActiveUnitRow(idx)}
                          onBlur={() => {
                            setTimeout(() => {
                              setActiveUnitRow((prev) => (prev === idx ? null : prev));
                            }, 120);
                          }}
                          onChange={(e) => {
                            const next = [...editDraft.ingredients];
                            next[idx] = { ...next[idx], unit: e.target.value };
                            setEditDraft({ ...editDraft, ingredients: next });
                            setActiveUnitRow(idx);
                          }}
                          className="w-full min-w-0 h-11 px-2 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink focus:border-accent"
                        />
                        {showUnitMenu && (
                          <div
                            role="listbox"
                            aria-label={`Einheitenvorschläge Zutat ${idx + 1}`}
                            className="absolute left-0 top-full mt-1 z-30 w-28 max-h-44 overflow-y-auto rounded-[8px] bg-card border border-hairline-strong shadow-sheet py-1"
                          >
                            {filteredPresets.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                role="option"
                                aria-selected={ing.unit === preset}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  const next = [...editDraft.ingredients];
                                  next[idx] = { ...next[idx], unit: preset };
                                  setEditDraft({ ...editDraft, ingredients: next });
                                  setActiveUnitRow(null);
                                }}
                                onClick={() => {
                                  const next = [...editDraft.ingredients];
                                  next[idx] = { ...next[idx], unit: preset };
                                  setEditDraft({ ...editDraft, ingredients: next });
                                  setActiveUnitRow(null);
                                }}
                                className={`w-full text-left px-2.5 py-1.5 text-xs hover:bg-success-soft hover:text-accent transition-colors ${
                                  ing.unit === preset
                                    ? 'bg-success-soft text-accent font-medium'
                                    : 'text-ink'
                                }`}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <input
                        type="text"
                        placeholder="Zutat"
                        aria-label={`Name Zutat ${idx + 1}`}
                        value={ing.name}
                        onChange={(e) => {
                          const next = [...editDraft.ingredients];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setEditDraft({ ...editDraft, ingredients: next });
                        }}
                        className="w-full min-w-0 h-11 px-2.5 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink focus:border-accent"
                      />

                      <button
                        type="button"
                        aria-label={`Zutat ${idx + 1} entfernen`}
                        onClick={() => {
                          const next = editDraft.ingredients.filter((_, i) => i !== idx);
                          setEditDraft({ ...editDraft, ingredients: next });
                        }}
                        className="inline-flex items-center justify-center w-8 h-11 text-ink-muted hover:text-danger transition-colors duration-150"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Schritte Editor with In-Step Ingredient Chips */}
            <div className="bg-card rounded-[14px] border border-hairline p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-ink">Schritte</h2>
                <button
                  type="button"
                  onClick={() =>
                    setEditDraft({
                      ...editDraft,
                      instructions: [
                        ...editDraft.instructions,
                        { stepNumber: editDraft.instructions.length + 1, text: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 h-11 px-3 rounded-[8px] text-xs font-medium text-accent hover:bg-accent/8 transition-colors duration-150"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  Schritt hinzufügen
                </button>
              </div>

              <div className="divide-y divide-hairline">
                {editDraft.instructions.map((step, idx) => {
                  const stepNum = idx + 1;
                  const assignedIndices = editDraft.ingredients
                    .map((ing, ingIdx) => ({ ing, ingIdx }))
                    .filter(({ ing }) => Number(ing.stepNumber) === stepNum);

                  return (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start gap-2">
                        <span className="mt-2.5 text-xs font-medium text-ink-muted w-5 shrink-0 tabular-nums">
                          {stepNum}.
                        </span>
                        <textarea
                          rows={2}
                          aria-label={`Schritt ${stepNum}`}
                          value={step.text}
                          onChange={(e) => {
                            autoResizeTextarea(e.target);
                            const next = [...editDraft.instructions];
                            next[idx] = { ...next[idx], text: e.target.value };
                            setEditDraft({ ...editDraft, instructions: next });
                          }}
                          ref={(el) => {
                            if (el) {
                              stepTextareaRefs.current[idx] = el;
                              autoResizeTextarea(el);
                            } else {
                              delete stepTextareaRefs.current[idx];
                            }
                          }}
                          className="flex-1 min-w-0 px-3 py-2 rounded-[8px] bg-paper border border-hairline-strong text-sm text-ink leading-relaxed overflow-hidden resize-none focus:border-accent"
                        />
                        <button
                          type="button"
                          aria-label={`Schritt ${stepNum} entfernen`}
                          onClick={() => handleDeleteStepInDraft(idx)}
                          className="inline-flex items-center justify-center w-11 h-11 text-ink-muted hover:text-danger transition-colors duration-150 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>

                      <div className="pl-7 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          {assignedIndices.map(({ ing, ingIdx }) => {
                            const ingName = ing.name.trim() || 'Unbenannte Zutat';
                            return (
                              <button
                                key={ingIdx}
                                type="button"
                                title={ingName}
                                onClick={() => handleUnassignIngredientFromStep(ingIdx)}
                                aria-label={`${ing.name.trim() || 'Zutat'} aus Schritt ${stepNum} entfernen`}
                                className="inline-flex items-center gap-1 h-7 max-w-full min-w-0 overflow-hidden px-2.5 rounded-[6px] bg-raised text-xs text-ink hover:bg-danger-soft hover:text-danger transition-colors duration-150"
                              >
                                <span className="truncate">{ingName}</span>
                                <X className="w-3 h-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => setStepPickerStepNum(stepNum)}
                            aria-label={`Zutat zu Schritt ${stepNum} zuordnen`}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] border border-dashed border-hairline-strong text-xs font-medium text-accent hover:bg-success-soft transition-colors duration-150 shrink-0"
                          >
                            <Plus className="w-3 h-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                            <span>Zutat</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAttemptExitEdit}
                className="flex-1 h-12 px-4 rounded-[10px] border border-hairline-strong bg-card text-sm font-medium text-ink hover:bg-raised/60 active:scale-[0.98] transition-[background-color,transform] duration-150"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={savingRecipe}
                className="flex-1 h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
              >
                {savingRecipe && (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                )}
                Speichern
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Recipe Title + Bearbeiten Header (70:196) */}
            <div>
              <div className="flex items-start justify-between gap-3">
                <h1 className="font-editorial text-[28px] leading-[1.15] font-medium tracking-[-0.02em] text-ink flex-1 min-w-0">
                  {recipe.title}
                </h1>
                <button
                  type="button"
                  onClick={startEditing}
                  className="shrink-0 h-11 px-3 rounded-[10px] border border-hairline-strong bg-card text-xs font-medium text-ink-secondary hover:bg-raised/60 hover:text-ink active:scale-[0.98] inline-flex items-center justify-center gap-2 transition-[background-color,color,transform] duration-150"
                >
                  <Edit3 className="w-4 h-4 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                  Bearbeiten
                </button>
              </div>
              {recipe.description && (
                <p className="text-sm text-ink-secondary mt-2 leading-relaxed">
                  {recipe.description}
                </p>
              )}
            </div>

            {/* Aufwand — 3-col editorial band */}
            <section aria-label="Aufwand" className="border-y border-hairline py-4">
              <h2 className="text-xs font-medium text-ink-muted mb-3">
                Aufwand
              </h2>
              <div className="grid grid-cols-3 divide-x divide-hairline">
                <div className="pr-3">
                  <div className="text-xs text-ink-muted">Vorbereitung</div>
                  <div className="text-sm font-medium text-ink tabular-nums mt-1">
                    {prep !== null && prep !== undefined ? `${prep} Min.` : '—'}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-ink-muted">Zubereitung</div>
                  <div className="text-sm font-medium text-ink tabular-nums mt-1">
                    {cook !== null && cook !== undefined ? `${cook} Min.` : '—'}
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-xs text-ink-muted">Gesamt</div>
                  <div className="text-sm font-medium text-accent tabular-nums mt-1">
                    {total !== null ? `${total} Min.` : '—'}
                  </div>
                </div>
              </div>
            </section>

            {/* Zutaten + Portionsstepper (K13) + Zutat fehlt? Footer (105:73 / 90:1049) */}
            <section aria-label="Zutaten" className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-[22px] leading-[1.2] font-normal text-ink">
                    Zutaten
                  </h2>
                  <p className="text-sm font-medium text-accent tabular-nums mt-1">
                    Für {displayServings} {displayServings === 1 ? 'Portion' : 'Portionen'}
                  </p>
                </div>

                <div className="inline-flex items-center rounded-[12px] bg-card border border-hairline-strong divide-x divide-hairline overflow-hidden shadow-card">
                  <button
                    type="button"
                    aria-label="Portionen verringern"
                    disabled={displayServings <= 1}
                    onClick={() => setDisplayServings((s) => Math.max(1, s - 1))}
                    className="inline-flex items-center justify-center w-11 h-11 text-ink hover:bg-raised/70 active:scale-[0.96] disabled:opacity-40 transition-[background-color,transform] duration-150"
                  >
                    <Minus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Portionen erhöhen"
                    onClick={() => setDisplayServings((s) => s + 1)}
                    className="inline-flex items-center justify-center w-11 h-11 text-ink hover:bg-raised/70 active:scale-[0.96] transition-[background-color,transform] duration-150"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="bg-card rounded-[14px] border border-hairline divide-y divide-hairline shadow-card overflow-hidden">
                {(recipe.ingredients || []).map((ing, idx) => {
                  const ingKey = ing.id ?? idx;
                  const scaled = scaleAmount(ing.amount, recipe.servings, displayServings);
                  const qty = formatIngredientQuantity(scaled, ing.unit);
                  const activeSub = activeSubstitutes[ingKey];
                  const oneToOne = activeSub ? isOneToOneRatio(activeSub.ratio) : false;

                  if (activeSub) {
                    return (
                      <div key={ingKey} className="px-4 py-3 space-y-1">
                        <div className="flex items-baseline gap-3 min-w-0">
                          <span className="w-[72px] shrink-0 text-right text-sm font-medium tabular-nums line-through text-ink-muted">
                            {qty || ''}
                          </span>
                          <span className="text-sm line-through text-ink-muted truncate">
                            {ing.name}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-3 min-w-0">
                          {oneToOne ? (
                            <>
                              <span className="w-[72px] shrink-0 text-right text-sm font-medium text-accent tabular-nums">
                                {qty || ''}
                              </span>
                              <span className="text-sm font-medium text-accent truncate">
                                {activeSub.name}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="w-[72px] shrink-0 text-right text-xs font-medium text-accent">
                                Ersatz
                              </span>
                              <span className="text-sm font-medium text-accent min-w-0">
                                {activeSub.name}
                                {activeSub.ratio ? (
                                  <span className="font-normal text-accent/85 ml-1.5 text-xs tabular-nums">
                                    ({activeSub.ratio})
                                  </span>
                                ) : null}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={ingKey} className="px-4 py-3 min-h-[44px] flex items-center">
                      <div className="flex items-baseline gap-3 min-w-0 w-full">
                        <span className="w-[72px] shrink-0 text-right text-sm font-medium text-ink tabular-nums">
                          {qty || ''}
                        </span>
                        <span className="text-sm text-ink-secondary">{ing.name}</span>
                      </div>
                    </div>
                  );
                })}

                {(recipe.ingredients || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => openSubstituteSheet(null)}
                    className="w-full h-11 px-4 bg-paper border-t border-hairline flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary hover:bg-raised/70 hover:text-ink transition-colors duration-150"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
                      <span>Zutat fehlt? Ersatz finden</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                )}
              </div>

              {shoppingFeedback && (
                <div className="p-3 rounded-[10px] bg-success-soft border border-accent/20 text-xs text-accent flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    {shoppingFeedback}
                  </span>
                  <Link to="/einkauf" className="font-medium underline shrink-0">
                    Zur Liste
                  </Link>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={openShoppingSheet}
                  className="w-full h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
                >
                  <ShoppingCart className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  Auf Einkaufsliste
                </button>
              </div>
            </section>

            {/* Zubereitung mit Schritt-Zutaten direkt über jedem Schritt (K6, 90:1049) */}
            <section aria-label="Zubereitung" className="border-t border-hairline pt-6 space-y-4">
              <h2 className="font-editorial text-[22px] leading-[1.2] font-normal text-ink">
                Zubereitung
              </h2>
              <ol className="space-y-3">
                {(recipe.instructions || []).map((step) => {
                  const stepIngredients = (recipe.ingredients || [])
                    .map((ing, idx) => ({ ing, ingKey: ing.id ?? idx }))
                    .filter(({ ing }) => ing.stepNumber === step.stepNumber);

                  const activeStepSubs = stepIngredients
                    .map(({ ingKey }) => activeSubstitutes[ingKey])
                    .filter((sub) => sub && sub.hint);

                  return (
                    <li
                      key={step.id ?? step.stepNumber}
                      className="bg-card rounded-[14px] border border-hairline p-4 space-y-3 shadow-card"
                    >
                      {stepIngredients.length > 0 && (
                        <div
                          className="flex flex-wrap gap-2 pb-3 border-b border-hairline min-w-0"
                          aria-label={`Zutaten für Schritt ${step.stepNumber}`}
                        >
                          {stepIngredients.map(({ ing, ingKey }, i) => {
                            const scaled = scaleAmount(
                              ing.amount,
                              recipe.servings,
                              displayServings
                            );
                            const qty = formatIngredientQuantity(scaled, ing.unit);
                            const activeSub = activeSubstitutes[ingKey];

                            if (activeSub) {
                              const oneToOne = isOneToOneRatio(activeSub.ratio);
                              const subFullLabel = oneToOne
                                ? `${qty ? `${qty} ` : ''}${activeSub.name}`
                                : `${activeSub.name}${activeSub.ratio ? ` (${activeSub.ratio})` : ''}`;
                              return (
                                <span
                                  key={ing.id ?? i}
                                  title={subFullLabel}
                                  className="inline-flex items-center max-w-full min-w-0 overflow-hidden px-2 py-1 rounded-[6px] bg-success-soft text-xs text-accent tabular-nums"
                                >
                                  <ArrowLeftRight
                                    className="w-3 h-3 mr-1 shrink-0"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                  {oneToOne ? (
                                    <>
                                      {qty ? (
                                        <span className="font-medium mr-1 shrink-0">{qty}</span>
                                      ) : null}
                                      <span className="truncate">{activeSub.name}</span>
                                    </>
                                  ) : (
                                    <span className="truncate">{subFullLabel}</span>
                                  )}
                                </span>
                              );
                            }

                            const fullLabel = `${qty ? `${qty} ` : ''}${ing.name}`;
                            return (
                              <span
                                key={ing.id ?? i}
                                title={fullLabel}
                                className="inline-flex items-center max-w-full min-w-0 overflow-hidden px-2 py-1 rounded-[6px] bg-raised text-xs text-ink tabular-nums"
                              >
                                {qty ? (
                                  <span className="font-medium mr-1 shrink-0">{qty}</span>
                                ) : null}
                                <span className="text-ink-secondary truncate">{ing.name}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-start gap-3">
                        <span className="w-6 shrink-0 font-editorial text-[18px] leading-[1.4] text-accent tabular-nums">
                          {step.stepNumber}.
                        </span>
                        <p className="text-sm text-ink leading-relaxed flex-1">
                          {step.text}
                        </p>
                      </div>

                      {activeStepSubs.map((sub, sIdx) => (
                        <div
                          key={sIdx}
                          className="bg-success-soft border border-hairline rounded-[8px] px-3 py-2 flex items-start gap-2 text-xs text-ink-secondary leading-relaxed"
                        >
                          <ArrowLeftRight
                            className="w-3 h-3 text-accent shrink-0 mt-0.5"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-medium text-ink">
                              Statt {sub.originalName}:
                            </strong>{' '}
                            {sub.hint}
                          </span>
                        </div>
                      ))}
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* Vereinfachte Notizen-Sektion (K9 - AI-Only U3-Sonde) */}
            <section
              aria-label="Eigene Notizen"
              className="border-t border-hairline pt-6 space-y-3"
            >
              <h2 className="font-editorial text-[22px] leading-[1.2] font-normal text-ink">
                Notizen
              </h2>
              <textarea
                ref={noteTextareaRef}
                rows={4}
                value={noteText}
                onChange={(e) => {
                  setNoteText(e.target.value);
                  autoResizeTextarea(e.target);
                }}
                onBlur={handleNoteBlur}
                placeholder="z. B. Wenn Julia mitisst, Mais weglassen"
                aria-label="Persönliche Notiz"
                className="w-full min-h-[112px] p-4 rounded-[14px] bg-card border border-hairline-strong text-sm text-ink placeholder:text-ink-muted leading-relaxed overflow-hidden resize-none focus:border-accent shadow-card"
              />
            </section>

            {/* Quelle */}
            {recipe.sourceUrl && (
              <section aria-label="Quelle" className="border-t border-hairline pt-6 space-y-2">
                <h2 className="font-editorial text-[22px] leading-[1.2] font-normal text-ink">
                  Quelle
                </h2>
                {/^https?:\/\//i.test(recipe.sourceUrl) ? (
                  <a
                    href={recipe.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline text-sm text-accent underline break-all"
                  >
                    {recipe.sourceUrl}
                  </a>
                ) : (
                  <p className="text-sm text-ink-secondary break-all">{recipe.sourceUrl}</p>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* Zutat fehlt? BottomSheet (105:83) */}
      <BottomSheet
        isOpen={subSheetOpen}
        onClose={() => setSubSheetOpen(false)}
        title="Zutat fehlt?"
        closeLabel="Ersatz-Auswahl schließen"
        panelClassName="h-[70vh] supports-[height:100dvh]:h-[70dvh] max-h-[85vh] supports-[height:100dvh]:max-h-[85dvh]"
        footer={
          <button
            type="button"
            disabled={!selectedSubOption || currentSubEntry?.loading}
            onClick={handleApplySubstitute}
            className="w-full h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] disabled:opacity-45 inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
          >
            <Check className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Ersatzzutat wählen</span>
          </button>
        }
      >
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap gap-2 min-w-0" aria-label="Zutat auswählen">
            {(recipe.ingredients || []).map((ing, idx) => {
              const ingKey = ing.id ?? idx;
              const isSelected = ingKey === subIngKey;
              return (
                <button
                  key={ingKey}
                  type="button"
                  title={ing.name}
                  onClick={() => handleSelectSubIngredient(ingKey, ing.name)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center h-[34px] max-w-full min-w-0 overflow-hidden px-3 rounded-[8px] text-xs font-medium transition-colors duration-150 ${
                    isSelected
                      ? 'bg-accent text-card border border-accent'
                      : 'bg-paper text-ink-secondary border border-hairline-strong hover:bg-raised hover:text-ink'
                  }`}
                >
                  <span className="truncate">{ing.name}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-hairline pt-4 space-y-3 min-h-[290px] min-w-0">
            {currentSubIng && (
              <div className="flex items-center justify-between gap-2 min-w-0">
                <h3 className="text-sm font-medium text-ink min-w-0 break-words">
                  Ersatz für {currentSubIng.name}
                </h3>
                {activeSubstitutes[subIngKey] && (
                  <button
                    type="button"
                    onClick={() => {
                      handleRevertSubstitute(subIngKey);
                      setSubSheetOpen(false);
                    }}
                    aria-label={`Ersetzung für ${currentSubIng.name} aufheben`}
                    className="shrink-0 h-9 px-2.5 rounded-[8px] text-xs font-medium text-danger hover:bg-danger-soft transition-colors duration-150"
                  >
                    Ersetzung aufheben
                  </button>
                )}
              </div>
            )}

            {currentSubEntry?.loading && (
              <div
                className="space-y-2.5"
                aria-busy="true"
                aria-label="Suche passende Alternativen…"
              >
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    aria-hidden="true"
                    className="w-full p-3.5 rounded-[12px] bg-card border border-hairline-strong animate-pulse space-y-2"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="h-4 w-32 rounded-[4px] bg-raised" />
                      <div className="h-3.5 w-14 rounded-[4px] bg-raised" />
                    </div>
                    <div className="h-3 w-full rounded-[4px] bg-raised" />
                    <div className="h-3 w-3/4 rounded-[4px] bg-raised" />
                  </div>
                ))}
              </div>
            )}

            {currentSubEntry?.error && (
              <p role="alert" className="text-xs text-danger">
                {currentSubEntry.error}
              </p>
            )}

            {currentSubEntry?.data?.substitutes && (
              <div className="space-y-2.5 min-w-0">
                {currentSubEntry.data.substitutes.map((item, sIdx) => {
                  const isPicked = selectedSubOption?.name === item.name;
                  const ratioLabel =
                    item.ratio && isOneToOneRatio(item.ratio) && currentSubScaledQty
                      ? `1:1 (${currentSubScaledQty})`
                      : item.ratio;

                  return (
                    <button
                      key={sIdx}
                      type="button"
                      onClick={() => setSelectedSubOption(item)}
                      aria-pressed={isPicked}
                      className={`w-full overflow-hidden min-w-0 text-left p-3.5 rounded-[12px] transition-colors duration-150 ${
                        isPicked
                          ? 'bg-success-soft border-[1.5px] border-accent'
                          : 'bg-card border border-hairline-strong hover:bg-paper'
                      }`}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 min-w-0">
                        <span className="text-sm font-medium text-ink min-w-0 break-words">
                          {item.name}
                        </span>
                        {ratioLabel && (
                          <span className="text-xs font-medium text-accent tabular-nums max-w-full break-words leading-snug text-right">
                            {ratioLabel}
                          </span>
                        )}
                      </div>
                      {item.hint && (
                        <p className="text-xs text-ink-secondary mt-1 leading-relaxed break-words">
                          {item.hint}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Pantry-aware "Auf die Einkaufsliste" BottomSheet (170:73) */}
      <BottomSheet
        isOpen={shoppingOpen}
        onClose={() => setShoppingOpen(false)}
        title="Auf die Einkaufsliste"
        subtitle={`${recipe.title} · ${displayServings} ${
          displayServings === 1 ? 'Portion' : 'Portionen'
        }`}
        closeLabel="Auswahl schließen"
        footer={
          <button
            type="button"
            disabled={shoppingSubmitting || selectedIngIndices.length === 0}
            onClick={handleConfirmShopping}
            className="w-full h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] disabled:opacity-50 inline-flex items-center justify-center gap-2 tabular-nums transition-[background-color,transform] duration-150"
          >
            {shoppingSubmitting && (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
            )}
            <span>
              {selectedIngIndices.length}{' '}
              {selectedIngIndices.length === 1 ? 'Zutat' : 'Zutaten'} hinzufügen
            </span>
          </button>
        }
      >
        <div className="space-y-4">
          {regularShoppingItems.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-ink-muted">Zutaten</h3>
              <div className="grid grid-cols-2 gap-2">
                {regularShoppingItems.map((item) => {
                  const selected = selectedIngIndices.includes(item.idx);
                  return (
                    <button
                      key={item.ingKey}
                      type="button"
                      onClick={() => toggleIngSelection(item.idx)}
                      aria-pressed={selected}
                      className={`min-h-[58px] px-3 py-2 rounded-[12px] text-left flex items-center justify-between gap-2 transition-colors duration-150 ${
                        selected
                          ? 'bg-success-soft border-[1.5px] border-accent'
                          : 'bg-raised border border-hairline'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-ink-secondary tabular-nums truncate mt-0.5">
                          {item.displayQty}
                        </div>
                      </div>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="w-[18px] h-[18px] rounded-full bg-accent text-card inline-flex items-center justify-center shrink-0"
                        >
                          <Check className="w-3 h-3" strokeWidth={2} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {pantryShoppingItems.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-ink-muted">
                Das hast du vermutlich
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {pantryShoppingItems.map((item) => {
                  const selected = selectedIngIndices.includes(item.idx);
                  return (
                    <button
                      key={item.ingKey}
                      type="button"
                      onClick={() => toggleIngSelection(item.idx)}
                      aria-pressed={selected}
                      className={`min-h-[58px] px-3 py-2 rounded-[12px] text-left flex items-center justify-between gap-2 transition-colors duration-150 ${
                        selected
                          ? 'bg-success-soft border-[1.5px] border-accent'
                          : 'bg-raised border border-hairline'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-ink truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-ink-secondary tabular-nums truncate mt-0.5">
                          {item.displayQty}
                        </div>
                      </div>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="w-[18px] h-[18px] rounded-full bg-accent text-card inline-flex items-center justify-center shrink-0"
                        >
                          <Check className="w-3 h-3" strokeWidth={2} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Zutaten für Schritt n BottomSheet (Ticket 10) */}
      <BottomSheet
        isOpen={Boolean(editing && editDraft && stepPickerStepNum !== null)}
        onClose={() => setStepPickerStepNum(null)}
        title={stepPickerStepNum !== null ? `Zutaten für Schritt ${stepPickerStepNum}` : ''}
        subtitle={(() => {
          if (!editDraft || stepPickerStepNum === null) return undefined;
          const stepText = (
            editDraft.instructions[stepPickerStepNum - 1]?.text || ''
          ).trim();
          if (!stepText) return undefined;
          return stepText.length > 90
            ? `${stepText.slice(0, 89).trimEnd()}…`
            : stepText;
        })()}
        closeLabel="Zutatenauswahl schließen"
        footer={
          <button
            type="button"
            onClick={() => setStepPickerStepNum(null)}
            className="w-full h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] transition-[background-color,transform] duration-150"
          >
            Übernehmen
          </button>
        }
      >
        {editDraft && stepPickerStepNum !== null && (() => {
          const activeItems = editDraft.ingredients
            .map((ing, ingIdx) => ({ ing, ingIdx }))
            .filter(
              ({ ing }) =>
                ing.name &&
                ing.name.trim().length > 0 &&
                Number(ing.stepNumber) === stepPickerStepNum
            );
          const availableItems = editDraft.ingredients
            .map((ing, ingIdx) => ({ ing, ingIdx }))
            .filter(
              ({ ing }) =>
                ing.name &&
                ing.name.trim().length > 0 &&
                Number(ing.stepNumber) !== stepPickerStepNum
            );

          return (
            <div className="space-y-4 min-w-0">
              <div className="space-y-2 min-w-0">
                <h3 className="text-xs font-medium text-ink-muted">Aktiv</h3>
                {activeItems.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    Noch keine Zutaten diesem Schritt zugeordnet.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 min-w-0">
                    {activeItems.map(({ ing, ingIdx }) => {
                      const name = ing.name.trim();
                      return (
                        <button
                          key={ingIdx}
                          type="button"
                          title={name}
                          onClick={() => handleUnassignIngredientFromStep(ingIdx)}
                          aria-label={`${name} abwählen`}
                          className="inline-flex items-center gap-1.5 h-8 max-w-full min-w-0 overflow-hidden pl-2.5 pr-2 rounded-[8px] bg-accent text-card text-xs font-medium hover:bg-accent-hover transition-colors duration-150"
                        >
                          <span className="truncate">{name}</span>
                          <X className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-hairline pt-3 space-y-2 min-w-0">
                <h3 className="text-xs font-medium text-ink-muted">Verfügbar</h3>
                {availableItems.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    Keine weiteren Zutaten verfügbar.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 min-w-0">
                    {availableItems.map(({ ing, ingIdx }) => {
                      const name = ing.name.trim();
                      const otherStep =
                        ing.stepNumber !== '' && ing.stepNumber !== null
                          ? Number(ing.stepNumber)
                          : null;
                      const fullLabel = otherStep
                        ? `${name} (Schr. ${otherStep})`
                        : name;

                      return (
                        <button
                          key={ingIdx}
                          type="button"
                          title={fullLabel}
                          onClick={() =>
                            handleAssignIngredientToStep(ingIdx, stepPickerStepNum)
                          }
                          className="inline-flex items-center gap-1.5 h-[34px] max-w-full min-w-0 overflow-hidden px-2.5 rounded-[8px] bg-paper border border-hairline-strong text-xs font-medium text-ink hover:bg-success-soft hover:border-accent hover:text-accent transition-colors duration-150"
                        >
                          <span className="truncate">{name}</span>
                          {otherStep !== null && (
                            <span className="shrink-0 text-[11px] font-normal text-ink-muted tabular-nums">
                              Schr. {otherStep}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* Discard Changes Confirmation Dialog (Ticket 05) */}
      {discardConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => setDiscardConfirmOpen(false)}
            className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-edit-title"
            className="relative z-10 w-full max-w-[360px] bg-card rounded-[14px] border border-hairline p-5 space-y-4 shadow-sheet"
          >
            <div className="space-y-1.5">
              <h2
                id="discard-edit-title"
                className="font-editorial text-[20px] leading-[1.2] font-normal text-ink"
              >
                Änderungen verwerfen?
              </h2>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Deine ungespeicherten Änderungen an diesem Rezept gehen verloren.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="flex-1 h-11 px-4 rounded-[10px] border border-hairline-strong bg-card text-sm font-medium text-ink hover:bg-raised/60 transition-colors duration-150"
              >
                Weiter bearbeiten
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscardConfirmOpen(false);
                  setEditing(false);
                }}
                className="flex-1 h-11 px-4 rounded-[10px] bg-danger text-card text-sm font-medium hover:bg-danger-hover transition-colors duration-150"
              >
                Verwerfen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog (115:1231) */}
      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => !deletingRecipe && setDeleteConfirmOpen(false)}
            className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-recipe-title"
            className="relative z-10 w-full max-w-[360px] bg-card rounded-[14px] border border-hairline p-5 space-y-4 shadow-sheet"
          >
            <div className="space-y-1.5">
              <h2
                id="delete-recipe-title"
                className="font-editorial text-[20px] leading-[1.2] font-normal text-ink"
              >
                Rezept dauerhaft löschen?
              </h2>
              <p className="text-xs text-ink-secondary leading-relaxed">
                „{recipe.title}“ wird endgültig aus deiner Sammlung entfernt.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deletingRecipe}
                onClick={() => setDeleteConfirmOpen(false)}
                className="flex-1 h-11 px-4 rounded-[10px] border border-hairline-strong bg-card text-sm font-medium text-ink hover:bg-raised/60 transition-colors duration-150"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={deletingRecipe}
                onClick={handleConfirmDeleteRecipe}
                className="flex-1 h-11 px-4 rounded-[10px] bg-danger text-card text-sm font-medium hover:bg-danger-hover disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors duration-150"
              >
                {deletingRecipe && (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                )}
                Löschen
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
