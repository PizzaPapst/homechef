import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Clock,
  Refrigerator,
  Search,
  Settings,
  X,
} from 'lucide-react';
import Layout from '../components/Layout.jsx';
import RecipeImage from '../components/RecipeImage.jsx';
import BottomSheet from '../components/BottomSheet.jsx';
import { fetchRecipes, fetchSettings } from '../api/client.js';
import {
  DEFAULT_PANTRY_STAPLES,
  isPantryStapleMatch,
  normalizeIngredientName,
  recipeMatchesIngredientTerm,
  stripPreparationSuffixes,
} from '../utils/pantryMatcher.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const ALPHA_BAR_MIN_RECIPES = 15;

const SORT_OPTIONS = [
  {
    value: 'az',
    shortLabel: 'A–Z',
    label: 'Alphabetisch (A–Z)',
    description: 'Mit Alphabet-Leiste am rechten Rand',
  },
  {
    value: 'duration',
    shortLabel: 'Dauer',
    label: 'Dauer (schnellste zuerst)',
    description: 'Von kurz nach lang sortiert',
  },
  {
    value: 'recent',
    shortLabel: 'Neueste',
    label: 'Zuletzt hinzugefügt',
    description: 'Neueste Rezepte ganz oben',
  },
];

const VALID_SORT_VALUES = new Set(SORT_OPTIONS.map((opt) => opt.value));

function getTotalMinutes(recipe) {
  const prep = Number(recipe?.prepTimeMinutes) || 0;
  const cook = Number(recipe?.cookTimeMinutes) || 0;
  const sum = prep + cook;
  return sum > 0 ? sum : null;
}

function getLeadingLetter(title) {
  if (!title || typeof title !== 'string') return '';
  const first = title.trim().charAt(0).toUpperCase();
  const mapped = first === 'Ä' ? 'A' : first === 'Ö' ? 'O' : first === 'Ü' ? 'U' : first;
  return /^[A-Z]$/.test(mapped) ? mapped : '';
}

function sortRecipeList(list, sortMode) {
  const copy = [...list];
  if (sortMode === 'duration') {
    return copy.sort((a, b) => {
      const durA = getTotalMinutes(a) ?? Number.MAX_SAFE_INTEGER;
      const durB = getTotalMinutes(b) ?? Number.MAX_SAFE_INTEGER;
      if (durA !== durB) return durA - durB;
      return (a.title || '').localeCompare(b.title || '', 'de', { sensitivity: 'base' });
    });
  }
  if (sortMode === 'recent') {
    return copy.sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }
  return copy.sort((a, b) =>
    (a.title || '').localeCompare(b.title || '', 'de', { sensitivity: 'base' }),
  );
}

const RecipeGrid = memo(function RecipeGrid({
  recipes,
  locationSearch,
  cardRefs,
  onCardClick,
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {recipes.map((recipe) => {
        const totalMinutes = getTotalMinutes(recipe);
        return (
          <Link
            key={recipe.id}
            ref={(el) => {
              if (el) cardRefs.current[recipe.id] = el;
              else delete cardRefs.current[recipe.id];
            }}
            to={`/rezept/${recipe.id}`}
            state={{ from: `/${locationSearch}` }}
            onClick={(e) => onCardClick(e, recipe.id)}
            className="scroll-mt-4 group flex flex-col rounded-[14px] bg-card border border-hairline overflow-hidden shadow-card hover:border-hairline-strong active:scale-[0.98] transition-[border-color,transform] duration-150"
          >
            <div className="aspect-[4/3] w-full overflow-hidden bg-raised border-b border-hairline">
              <RecipeImage
                src={recipe.imageUrl}
                alt={recipe.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-3 flex-1 flex flex-col justify-between gap-2 min-w-0">
              <h2 className="font-editorial text-[16px] font-medium text-ink leading-[1.25] line-clamp-2">
                {recipe.title}
              </h2>
              {totalMinutes !== null && (
                <div className="flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
                  <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span>{totalMinutes} Min.</span>
                </div>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
});

export default function CollectionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const urlQuery = searchParams.get('q') ?? '';
  const [inputQuery, setInputQuery] = useState(urlQuery);
  const lastSyncedQueryRef = useRef(urlQuery);
  const inputQueryRef = useRef(inputQuery);
  inputQueryRef.current = inputQuery;
  const debounceTimerRef = useRef(null);

  const rawIngredients = searchParams.getAll('zutat');
  const ingredientsKey = rawIngredients
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\u0000');

  const selectedIngredients = useMemo(() => {
    if (!ingredientsKey) return [];
    const seen = new Set();
    const result = [];
    for (const item of ingredientsKey.split('\u0000')) {
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(item);
    }
    return result;
  }, [ingredientsKey]);

  const sort = useMemo(() => {
    const rawSort = searchParams.get('sort');
    return rawSort && VALID_SORT_VALUES.has(rawSort) ? rawSort : 'az';
  }, [searchParams]);

  const updateQueryParam = useCallback(
    (nextQuery) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!nextQuery) {
            next.delete('q');
          } else {
            next.set('q', nextQuery);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const updateSortParam = useCallback(
    (nextSort) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!nextSort || nextSort === 'az' || !VALID_SORT_VALUES.has(nextSort)) {
            next.delete('sort');
          } else {
            next.set('sort', nextSort);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const updateIngredientsParam = useCallback(
    (updater) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const current = [];
          const seen = new Set();
          for (const item of prev.getAll('zutat')) {
            const trimmed = item.trim();
            if (!trimmed) continue;
            const key = trimmed.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            current.push(trimmed);
          }
          const updated = typeof updater === 'function' ? updater(current) : updater;
          next.delete('zutat');
          const outSeen = new Set();
          for (const item of updated) {
            const trimmed = typeof item === 'string' ? item.trim() : '';
            if (!trimmed) continue;
            const key = trimmed.toLowerCase();
            if (outSeen.has(key)) continue;
            outSeen.add(key);
            next.append('zutat', trimmed);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const [recipes, setRecipes] = useState([]);
  const [allRecipes, setAllRecipes] = useState([]);
  const [pantryStaples, setPantryStaples] = useState(DEFAULT_PANTRY_STAPLES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [pantrySheetOpen, setPantrySheetOpen] = useState(false);
  const [sheetSearch, setSheetSearch] = useState('');
  const [activeLetter, setActiveLetter] = useState('');
  const [scrubBubble, setScrubBubble] = useState(null);

  const cardRefs = useRef({});
  const alphaNavRef = useRef(null);
  const scrubStateRef = useRef({ pointerId: null, startY: 0, isScrubbing: false });
  const programmaticJumpUntilRef = useRef(0);
  const justScrubbedRef = useRef(false);
  const scrollRafRef = useRef(null);
  const hasFetchedAllRef = useRef(false);

  // Sync local inputQuery when URL query changes externally (e.g. Back navigation)
  useEffect(() => {
    if (urlQuery !== lastSyncedQueryRef.current) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      lastSyncedQueryRef.current = urlQuery;
      setInputQuery(urlQuery);
    }
  }, [urlQuery]);

  const flushQueryToUrl = useCallback(
    (nextVal) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      lastSyncedQueryRef.current = nextVal;
      updateQueryParam(nextVal);
    },
    [updateQueryParam],
  );

  // Debounce URL/API sync on input typing
  useEffect(() => {
    if (inputQuery === urlQuery) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      return undefined;
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      flushQueryToUrl(inputQuery);
    }, 275);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [inputQuery, urlQuery, flushQueryToUrl]);

  // Load pantry staples once on mount
  useEffect(() => {
    const controller = new AbortController();
    fetchSettings()
      .then((settings) => {
        if (!controller.signal.aborted && Array.isArray(settings?.pantryStaples)) {
          setPantryStaples(settings.pantryStaples);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, []);

  // Load unfiltered collection in background only when mounted filtered or sheet opens without cached list
  useEffect(() => {
    const hasActiveFilters = Boolean(urlQuery.trim()) || selectedIngredients.length > 0;
    if (hasFetchedAllRef.current || allRecipes.length > 0) return undefined;
    if (!hasActiveFilters && !pantrySheetOpen) return undefined;

    const controller = new AbortController();
    fetchRecipes('', { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data)) {
          hasFetchedAllRef.current = true;
          setAllRecipes(data);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [urlQuery, selectedIngredients, pantrySheetOpen, allRecipes.length]);

  const loadRecipes = useCallback(async (searchText, ingredients, signal) => {
    try {
      setError('');
      const data = await fetchRecipes(searchText, { ingredients, signal });
      if (!signal?.aborted) {
        const list = Array.isArray(data) ? data : [];
        setRecipes(list);
        if (!searchText.trim() && (!ingredients || ingredients.length === 0)) {
          hasFetchedAllRef.current = true;
          setAllRecipes(list);
        }
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(err.message || 'Rezepte konnten nicht geladen werden.');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadRecipes(urlQuery, selectedIngredients, controller.signal);

    return () => {
      controller.abort();
    };
  }, [urlQuery, selectedIngredients, loadRecipes]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    flushQueryToUrl(inputQuery);
    if (inputQuery === urlQuery) {
      loadRecipes(inputQuery, selectedIngredients);
    }
  };

  const handleCardClick = useCallback(
    (e, recipeId) => {
      const pendingQuery = inputQueryRef.current;
      if (pendingQuery === urlQuery) return;

      e.preventDefault();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const nextParams = new URLSearchParams(location.search);
      if (!pendingQuery) {
        nextParams.delete('q');
      } else {
        nextParams.set('q', pendingQuery);
      }
      const qs = nextParams.toString();
      const nextFrom = `/${qs ? `?${qs}` : ''}`;

      window.history.replaceState(null, '', nextFrom);
      lastSyncedQueryRef.current = pendingQuery;
      navigate(`/rezept/${recipeId}`, { state: { from: nextFrom } });
    },
    [urlQuery, location.search, navigate],
  );

  const sortedRecipes = useMemo(() => sortRecipeList(recipes, sort), [recipes, sort]);

  const isFiltered = Boolean(urlQuery.trim()) || selectedIngredients.length > 0;
  const showAlphaBar =
    sort === 'az' &&
    !isFiltered &&
    !loading &&
    sortedRecipes.length >= ALPHA_BAR_MIN_RECIPES;

  // Map first recipe id for each populated A-Z letter
  const letterToFirstRecipeId = useMemo(() => {
    const map = {};
    for (const recipe of sortedRecipes) {
      const letter = getLeadingLetter(recipe.title);
      if (letter && !map[letter]) {
        map[letter] = recipe.id;
      }
    }
    return map;
  }, [sortedRecipes]);

  const populatedLetters = useMemo(
    () => ALPHABET.filter((l) => Boolean(letterToFirstRecipeId[l])),
    [letterToFirstRecipeId],
  );

  useEffect(() => {
    if (populatedLetters.length === 0) {
      setActiveLetter('');
    } else if (!activeLetter || !letterToFirstRecipeId[activeLetter]) {
      setActiveLetter(populatedLetters[0]);
    }
  }, [populatedLetters, activeLetter, letterToFirstRecipeId]);

  const resolveNearestPopulatedLetter = useCallback(
    (targetLetter) => {
      if (!targetLetter) return populatedLetters[0] || '';
      if (letterToFirstRecipeId[targetLetter]) return targetLetter;
      if (populatedLetters.length === 0) return '';
      const targetIdx = ALPHABET.indexOf(targetLetter);
      let best = populatedLetters[0];
      let bestDist = Infinity;
      for (const candidate of populatedLetters) {
        const dist = Math.abs(ALPHABET.indexOf(candidate) - targetIdx);
        if (dist < bestDist) {
          bestDist = dist;
          best = candidate;
        }
      }
      return best;
    },
    [letterToFirstRecipeId, populatedLetters],
  );

  const jumpToLetter = useCallback(
    (letter, behavior = 'smooth') => {
      const resolved = resolveNearestPopulatedLetter(letter);
      if (!resolved) return '';
      const targetId = letterToFirstRecipeId[resolved];
      if (!targetId) return '';
      programmaticJumpUntilRef.current = performance.now() + 350;
      setActiveLetter(resolved);
      const el = cardRefs.current[targetId];
      if (el) {
        el.scrollIntoView({ behavior, block: 'start' });
      }
      return resolved;
    },
    [letterToFirstRecipeId, resolveNearestPopulatedLetter],
  );

  const handleJumpToLetter = (letter) => {
    if (justScrubbedRef.current) return;
    jumpToLetter(letter, 'smooth');
  };

  const getScrubTargetFromClientY = useCallback((clientY) => {
    const rect = alphaNavRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return null;
    const ratio = Math.max(0, Math.min(0.999999, (clientY - rect.top) / rect.height));
    const idx = Math.max(0, Math.min(25, Math.floor(ratio * 26)));
    const halfBubble = Math.min(18, rect.height / 2);
    const topPx = Math.max(halfBubble, Math.min(rect.height - halfBubble, clientY - rect.top));
    return {
      rawLetter: ALPHABET[idx],
      topPx,
    };
  }, []);

  const handleAlphaPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    scrubStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      isScrubbing: false,
    };
  };

  const handleAlphaPointerMove = (e) => {
    const state = scrubStateRef.current;
    if (state.pointerId !== e.pointerId) return;

    if (!state.isScrubbing) {
      if (Math.abs(e.clientY - state.startY) <= 3) return;
      state.isScrubbing = true;
      try {
        alphaNavRef.current?.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore if pointer cannot be captured
      }
    }

    const target = getScrubTargetFromClientY(e.clientY);
    if (!target) return;
    const resolved = jumpToLetter(target.rawLetter, 'auto');
    setScrubBubble({
      letter: resolved || target.rawLetter,
      topPx: target.topPx,
    });
  };

  const finishAlphaScrub = (e) => {
    const state = scrubStateRef.current;
    if (state.pointerId !== e.pointerId) return;

    if (state.isScrubbing) {
      programmaticJumpUntilRef.current = performance.now() + 350;
      justScrubbedRef.current = true;
      setTimeout(() => {
        justScrubbedRef.current = false;
      }, 0);
      try {
        if (alphaNavRef.current?.hasPointerCapture?.(e.pointerId)) {
          alphaNavRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release failures
      }
      setScrubBubble(null);
    }

    scrubStateRef.current = { pointerId: null, startY: 0, isScrubbing: false };
  };

  useEffect(() => {
    if (!showAlphaBar || sortedRecipes.length === 0) return undefined;

    const updateFromScroll = () => {
      scrollRafRef.current = null;
      if (scrubStateRef.current.isScrubbing) return;
      if (performance.now() < programmaticJumpUntilRef.current) return;

      const threshold = 150;
      let bestAbove = null;
      let bestAboveTop = -Infinity;
      let bestBelow = null;
      let bestBelowTop = Infinity;

      for (const recipe of sortedRecipes) {
        const el = cardRefs.current[recipe.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= threshold) {
          if (rect.top > bestAboveTop) {
            bestAboveTop = rect.top;
            bestAbove = recipe;
          }
        } else if (rect.top < bestBelowTop) {
          bestBelowTop = rect.top;
          bestBelow = recipe;
        }
      }

      const targetRecipe = bestAbove || bestBelow;
      const letter = getLeadingLetter(targetRecipe?.title);
      if (letter) {
        setActiveLetter((prev) => (prev === letter ? prev : letter));
      }
    };

    const handleScroll = () => {
      if (scrollRafRef.current !== null) return;
      scrollRafRef.current = window.requestAnimationFrame(updateFromScroll);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [showAlphaBar, sortedRecipes]);

  // Build unique ingredients across unfiltered collection for "Was hast du da?" (lazy when open)
  const allIngredientOptions = useMemo(() => {
    if (!pantrySheetOpen) return [];
    const byKey = new Map();
    for (const recipe of allRecipes) {
      const seenInRecipe = new Set();
      for (const ing of recipe.ingredients || []) {
        const rawName = (ing?.name || '').trim();
        if (!rawName) continue;
        const cleanLabel = stripPreparationSuffixes(rawName) || rawName;
        const norm = normalizeIngredientName(rawName) || cleanLabel.toLowerCase();
        if (seenInRecipe.has(norm)) continue;
        seenInRecipe.add(norm);

        const existing = byKey.get(norm);
        if (!existing) {
          byKey.set(norm, {
            key: norm,
            label: cleanLabel,
            totalRecipes: 1,
            isStaple: isPantryStapleMatch(rawName, pantryStaples),
          });
        } else {
          existing.totalRecipes += 1;
          // Prefer shorter clean label when aggregating
          if (cleanLabel.length < existing.label.length) {
            existing.label = cleanLabel;
            existing.isStaple = isPantryStapleMatch(rawName, pantryStaples);
          }
        }
      }
    }
    return Array.from(byKey.values());
  }, [pantrySheetOpen, allRecipes, pantryStaples]);

  // Matching recipes in "Was hast du da?" based on selectedIngredients (allRecipes unfiltered!)
  const sheetMatchingRecipes = useMemo(() => {
    if (!pantrySheetOpen) return [];
    if (selectedIngredients.length === 0) return allRecipes;
    return allRecipes.filter((recipe) =>
      selectedIngredients.every((term) => recipeMatchesIngredientTerm(recipe, term)),
    );
  }, [pantrySheetOpen, allRecipes, selectedIngredients]);

  const ingredientCounts = useMemo(() => {
    if (!pantrySheetOpen) return [];
    const selectedNorms = new Set(
      selectedIngredients.map((s) => normalizeIngredientName(s) || s.toLowerCase()),
    );

    return allIngredientOptions
      .filter((opt) => !selectedNorms.has(opt.key))
      .map((opt) => {
        const count = sheetMatchingRecipes.filter((recipe) =>
          recipeMatchesIngredientTerm(recipe, opt.label),
        ).length;
        return { ...opt, count };
      })
      .sort((a, b) => {
        // 0-match ingredients always last
        const aHas = a.count > 0 ? 1 : 0;
        const bHas = b.count > 0 ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;

        // Pantry staples sorted below non-staples
        const aStaple = a.isStaple ? 1 : 0;
        const bStaple = b.isStaple ? 1 : 0;
        if (aStaple !== bStaple) return aStaple - bStaple;

        // Higher match count first
        if (a.count !== b.count) return b.count - a.count;

        return a.label.localeCompare(b.label, 'de', { sensitivity: 'base' });
      });
  }, [pantrySheetOpen, allIngredientOptions, sheetMatchingRecipes, selectedIngredients]);

  const combinableIngredients = useMemo(() => {
    if (!pantrySheetOpen) return [];
    const filterText = sheetSearch.trim().toLowerCase();
    if (!filterText) return ingredientCounts;
    return ingredientCounts.filter((opt) =>
      opt.label.toLowerCase().includes(filterText),
    );
  }, [pantrySheetOpen, ingredientCounts, sheetSearch]);

  const handleToggleSheetIngredient = (label) => {
    updateIngredientsParam((prev) => {
      const exists = prev.some((item) => item.toLowerCase() === label.toLowerCase());
      if (exists) {
        return prev.filter((item) => item.toLowerCase() !== label.toLowerCase());
      }
      return [...prev, label];
    });
    setSheetSearch('');
  };

  const handleRemoveSelectedIngredient = (label) => {
    updateIngredientsParam((prev) =>
      prev.filter((item) => item.toLowerCase() !== label.toLowerCase()),
    );
  };

  const currentSortMeta = SORT_OPTIONS.find((opt) => opt.value === sort) || SORT_OPTIONS[0];
  const hasSelectedIngredients = selectedIngredients.length > 0;
  const searchPaddingRight = inputQuery
    ? hasSelectedIngredients
      ? 'pr-[92px]'
      : 'pr-[82px]'
    : hasSelectedIngredients
      ? 'pr-[56px]'
      : 'pr-[46px]';

  return (
    <Layout showBottomNav>
      <header className="px-4 pt-6 pb-3 flex items-end justify-between gap-4">
        <h1 className="font-editorial text-[28px] leading-[1.15] font-normal text-ink">
          Rezeptbuch
        </h1>
        <Link
          to="/einstellungen"
          state={{ from: `/${location.search}` }}
          aria-label="Einstellungen"
          className="inline-flex items-center justify-center w-11 h-11 -mr-1.5 rounded-[10px] text-ink-secondary hover:bg-raised hover:text-ink active:scale-[0.98] transition-[background-color,color,transform] duration-150"
        >
          <Settings className="w-[18px] h-[18px]" strokeWidth={1.5} aria-hidden="true" />
        </Link>
      </header>

      <div className="px-4">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <input
            type="search"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder="Gericht oder Zutat suchen"
            aria-label="Nach Gericht oder Zutaten suchen"
            className={`w-full h-11 pl-10 ${searchPaddingRight} rounded-[10px] bg-card border border-hairline-strong text-sm text-ink placeholder:text-ink-muted focus:border-accent transition-colors duration-150`}
          />
          {inputQuery && (
            <button
              type="button"
              onClick={() => {
                setInputQuery('');
                flushQueryToUrl('');
              }}
              aria-label="Suche zurücksetzen"
              className={`absolute ${
                hasSelectedIngredients ? 'right-[54px]' : 'right-[42px]'
              } top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-ink-muted hover:text-ink transition-colors duration-150`}
            >
              <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPantrySheetOpen(true)}
            aria-label="Was hast du da? Zutaten auswählen"
            className={`absolute right-[5px] top-[5px] h-[34px] rounded-[8px] inline-flex items-center justify-center gap-1 transition-colors duration-150 ${
              hasSelectedIngredients
                ? 'px-2 bg-accent text-card hover:bg-accent-hover'
                : 'w-[34px] bg-raised text-accent hover:bg-raised/80'
            }`}
          >
            <Refrigerator className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            {hasSelectedIngredients && (
              <span className="text-xs font-medium tabular-nums leading-none">
                {selectedIngredients.length}
              </span>
            )}
          </button>
        </form>
      </div>

      {hasSelectedIngredients && (
        <div className="px-4 pt-2.5 pb-0.5 flex items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {selectedIngredients.map((ing) => (
              <button
                key={ing}
                type="button"
                title={ing}
                onClick={() => handleRemoveSelectedIngredient(ing)}
                aria-label={`${ing} entfernen`}
                className="inline-flex items-center gap-1.5 h-[30px] max-w-full min-w-0 overflow-hidden pl-2.5 pr-2 rounded-[8px] bg-success-soft text-accent text-xs font-medium hover:bg-accent/15 transition-colors duration-150"
              >
                <span className="truncate">{ing}</span>
                <X className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => updateIngredientsParam([])}
            className="text-xs font-medium text-ink-muted hover:text-ink py-1.5 px-1 shrink-0 transition-colors duration-150"
          >
            Leeren
          </button>
        </div>
      )}

      <div className="px-4 pt-2.5 pb-0.5 flex items-center justify-between">
        <p className="text-xs text-ink-muted tabular-nums">
          {loading
            ? ''
            : isFiltered
              ? `${sortedRecipes.length} Treffer`
              : `${sortedRecipes.length} ${sortedRecipes.length === 1 ? 'Rezept' : 'Rezepte'}`}
        </p>
        <button
          type="button"
          onClick={() => setSortSheetOpen(true)}
          aria-label="Sortierung wählen"
          className="inline-flex items-center gap-1 h-9 pl-2 rounded-[8px] text-xs font-medium text-ink-secondary hover:text-ink transition-colors duration-150"
        >
          <ArrowUpDown className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>{currentSortMeta.shortLabel}</span>
          <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      <section
        aria-label="Rezeptsammlung"
        className={`pt-3 pb-4 ${showAlphaBar ? 'pl-4 pr-8' : 'px-4'}`}
      >
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-[10px] bg-danger-soft border border-danger/20 text-sm text-danger"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-3" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="rounded-[14px] bg-card border border-hairline overflow-hidden"
              >
                <div className="aspect-[4/3] bg-raised" />
                <div className="p-3 space-y-2">
                  <div className="h-4 bg-raised rounded-[4px] w-3/4" />
                  <div className="h-3 bg-raised/70 rounded-[4px] w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : sortedRecipes.length === 0 ? (
          <div className="text-center py-12 px-4 bg-card rounded-[14px] border border-hairline">
            <p className="text-sm font-medium text-ink">
              {isFiltered
                ? 'Keine passenden Rezepte gefunden'
                : 'Noch keine Rezepte in der Sammlung'}
            </p>
            <p className="text-xs text-ink-muted mt-1">
              {isFiltered
                ? 'Andere Zutaten wählen oder Suche zurücksetzen'
                : 'Über Import das erste Rezept hinzufügen'}
            </p>
          </div>
        ) : (
          <RecipeGrid
            recipes={sortedRecipes}
            locationSearch={location.search}
            cardRefs={cardRefs}
            onCardClick={handleCardClick}
          />
        )}
      </section>

      {showAlphaBar && (
        <div className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] pointer-events-none z-20">
          <nav
            ref={alphaNavRef}
            aria-label="Alphabetische Schnellnavigation"
            onPointerDown={handleAlphaPointerDown}
            onPointerMove={handleAlphaPointerMove}
            onPointerUp={finishAlphaScrub}
            onPointerCancel={finishAlphaScrub}
            className="pointer-events-auto absolute right-1 top-[172px] bottom-[76px] max-h-[520px] w-[22px] flex flex-col items-center justify-between py-1 touch-none select-none"
          >
            {scrubBubble !== null && (
              <div
                aria-hidden="true"
                style={{ top: `${scrubBubble.topPx}px` }}
                className="pointer-events-none absolute right-[30px] -translate-y-1/2 w-9 h-9 rounded-full bg-accent text-card text-sm font-medium shadow-floating flex items-center justify-center"
              >
                {scrubBubble.letter}
              </div>
            )}
            {ALPHABET.map((letter) => {
              const populated = Boolean(letterToFirstRecipeId[letter]);
              const isActive = populated && activeLetter === letter;
              if (!populated) {
                return (
                  <span
                    key={letter}
                    aria-hidden="true"
                    className="flex-1 min-h-0 max-h-[18px] w-[18px] inline-flex items-center justify-center text-[10px] leading-[12px] font-medium text-ink-muted opacity-35 select-none"
                  >
                    {letter}
                  </span>
                );
              }
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => handleJumpToLetter(letter)}
                  aria-label={`Zu Buchstabe ${letter} springen`}
                  className={`flex-1 min-h-0 max-h-[18px] w-[18px] inline-flex items-center justify-center text-[10px] leading-[12px] rounded-full transition-colors duration-150 ${
                    isActive
                      ? 'bg-accent text-card font-medium'
                      : 'text-ink-secondary font-medium hover:bg-raised'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      <BottomSheet
        isOpen={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="Sortieren nach"
        closeLabel="Sortierung schließen"
      >
        <div className="space-y-3 pb-2" role="radiogroup" aria-label="Sortierreihenfolge">
          {SORT_OPTIONS.map((opt) => {
            const selected = sort === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  updateSortParam(opt.value);
                  setSortSheetOpen(false);
                }}
                className={`w-full px-3.5 py-3 rounded-[10px] border text-left flex items-center justify-between gap-3 transition-colors duration-150 ${
                  selected
                    ? 'bg-success-soft border-accent'
                    : 'bg-paper border-hairline hover:bg-raised/60'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-sm font-medium leading-[20px] ${
                      selected ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    {opt.label}
                  </div>
                  <div className="text-xs text-ink-muted leading-[16px] mt-0.5">
                    {opt.description}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center w-5 h-5 rounded-full border shrink-0 transition-colors duration-150 ${
                    selected
                      ? 'bg-accent border-accent text-card'
                      : 'bg-card border-hairline-strong'
                  }`}
                >
                  {selected && <Check className="w-3 h-3" strokeWidth={2.2} />}
                </span>
              </button>
            );
          })}
        </div>
      </BottomSheet>

      <BottomSheet
        isOpen={pantrySheetOpen}
        onClose={() => setPantrySheetOpen(false)}
        title="Was hast du da?"
        subtitle="Zutaten aus deiner Sammlung kombinieren"
        closeLabel="Zutatenauswahl schließen"
        panelClassName="h-[85vh] supports-[height:100dvh]:h-[85dvh] max-h-[85vh] supports-[height:100dvh]:max-h-[85dvh]"
        stickyHeader={
          <div className="space-y-3 min-w-0">
            <div className="relative">
              <Search
                className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="search"
                value={sheetSearch}
                onChange={(e) => setSheetSearch(e.target.value)}
                placeholder="Zutat suchen"
                aria-label="Zutat suchen"
                className={`w-full h-11 pl-9 ${
                  sheetSearch ? 'pr-10' : 'pr-3'
                } rounded-[10px] bg-paper border border-hairline-strong text-sm text-ink placeholder:text-ink-muted focus:border-accent`}
              />
              {sheetSearch && (
                <button
                  type="button"
                  onClick={() => setSheetSearch('')}
                  aria-label="Zutatensuche zurücksetzen"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-ink-muted hover:text-ink transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
            </div>

            {hasSelectedIngredients && (
              <div className="flex flex-wrap gap-2 min-w-0">
                {selectedIngredients.map((ing) => (
                  <button
                    key={ing}
                    type="button"
                    title={ing}
                    onClick={() => handleRemoveSelectedIngredient(ing)}
                    aria-label={`${ing} entfernen`}
                    className="inline-flex items-center gap-1.5 h-8 max-w-full min-w-0 overflow-hidden pl-2.5 pr-2 rounded-[8px] bg-accent text-card text-xs font-medium hover:bg-accent-hover transition-colors duration-150"
                  >
                    <span className="truncate">{ing}</span>
                    <X className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
        }
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                updateIngredientsParam([]);
                setSheetSearch('');
              }}
              className="w-[84px] h-12 rounded-[10px] border border-hairline-strong bg-card text-sm font-medium text-ink-secondary hover:bg-raised/60 transition-colors duration-150 shrink-0"
            >
              Leeren
            </button>
            <button
              type="button"
              onClick={() => setPantrySheetOpen(false)}
              className="flex-1 h-12 px-4 rounded-[10px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] transition-[background-color,transform] duration-150"
            >
              {sheetMatchingRecipes.length}{' '}
              {sheetMatchingRecipes.length === 1 ? 'Rezept' : 'Rezepte'} anzeigen
            </button>
          </div>
        }
      >
        <div className="space-y-2.5 min-w-0">
          <p className="text-xs text-ink-muted">Kombinierbar</p>
          <div className="flex flex-wrap gap-2 min-w-0">
            {combinableIngredients.map((opt) => {
              const disabledLook = opt.count === 0;
              const fullLabel =
                opt.count > 0 ? `${opt.label} (${opt.count})` : opt.label;
              return (
                <button
                  key={opt.key}
                  type="button"
                  title={fullLabel}
                  onClick={() => handleToggleSheetIngredient(opt.label)}
                  className={`inline-flex items-center gap-1.5 h-[34px] max-w-full min-w-0 overflow-hidden px-2.5 rounded-[8px] border text-xs font-medium transition-colors duration-150 ${
                    disabledLook
                      ? 'bg-paper border-hairline text-ink-muted opacity-42 hover:opacity-75'
                      : 'bg-paper border-hairline-strong text-ink hover:bg-raised/60'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {opt.count > 0 && (
                    <span className="shrink-0 font-normal text-ink-muted tabular-nums">
                      {opt.count}
                    </span>
                  )}
                </button>
              );
            })}
            {combinableIngredients.length === 0 && (
              <p className="text-xs text-ink-muted py-2">
                Keine weiteren Zutaten gefunden.
              </p>
            )}
          </div>
        </div>
      </BottomSheet>
    </Layout>
  );
}
