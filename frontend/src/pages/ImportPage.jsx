import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ImagePlus,
  Info,
  Link2,
  Loader2,
  X,
} from 'lucide-react';
import Layout from '../components/Layout.jsx';
import { createRecipe, importFromScreenshot, importFromUrl } from '../api/client.js';

const MAX_SCREENSHOTS = 8;
const RESIZE_MAX_BYTES = 1.5 * 1024 * 1024;
const RESIZE_MAX_DIMENSION = 1600;

async function maybeResizeImage(file) {
  if (!file || !file.type?.startsWith('image/')) {
    return file;
  }

  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const needsResize =
      file.size > RESIZE_MAX_BYTES ||
      width > RESIZE_MAX_DIMENSION ||
      height > RESIZE_MAX_DIMENSION;

    if (!needsResize || !width || !height) {
      return file;
    }

    const scale = Math.min(
      1,
      RESIZE_MAX_DIMENSION / width,
      RESIZE_MAX_DIMENSION / height,
    );
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob || blob.size === 0) return file;

    const baseName = (file.name || 'screenshot').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function formatUrlPreview(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/^https?:\/\/(?:www\.)?/i, '');
}

function extractSupportedUrl(text) {
  if (!text || typeof text !== 'string') return '';
  const match = text.trim().match(/(?:https?|demo):\/\/\S+/i);
  return match ? match[0].replace(/[),.;!?]+$/, '') : '';
}

function buildRecipeCreatePayload(extracted) {
  const cleanIngredients = (extracted?.ingredients || [])
    .filter((ing) => ing?.name && String(ing.name).trim())
    .map((ing, idx) => ({
      name: String(ing.name).trim(),
      ...(ing.normalizedName ? { normalizedName: String(ing.normalizedName).trim() } : {}),
      amount:
        ing.amount === '' || ing.amount === null || ing.amount === undefined
          ? null
          : Number(String(ing.amount).replace(',', '.')),
      unit: ing.unit ? String(ing.unit).trim() || null : null,
      stepNumber:
        ing.stepNumber !== '' && ing.stepNumber !== null && ing.stepNumber !== undefined
          ? Number(ing.stepNumber)
          : null,
      orderIndex: typeof ing.orderIndex === 'number' ? ing.orderIndex : idx,
    }));

  const cleanInstructions = (extracted?.instructions || [])
    .filter((step) => step?.text && String(step.text).trim())
    .map((step, idx) => ({
      stepNumber: typeof step.stepNumber === 'number' ? step.stepNumber : idx + 1,
      text: String(step.text).trim(),
    }));

  return {
    title: String(extracted?.title || '').trim() || 'Importiertes Rezept',
    description: extracted?.description ? String(extracted.description).trim() || null : null,
    sourceType: extracted?.sourceType || 'WEB',
    sourceUrl: extracted?.sourceUrl || null,
    imageUrl: extracted?.imageUrl || null,
    servings: Math.max(1, Number(extracted?.servings) || 2),
    prepTimeMinutes:
      extracted?.prepTimeMinutes === '' || extracted?.prepTimeMinutes === null || extracted?.prepTimeMinutes === undefined
        ? null
        : Number(extracted.prepTimeMinutes),
    cookTimeMinutes:
      extracted?.cookTimeMinutes === '' || extracted?.cookTimeMinutes === null || extracted?.cookTimeMinutes === undefined
        ? null
        : Number(extracted.cookTimeMinutes),
    ingredients: cleanIngredients,
    instructions: cleanInstructions,
  };
}

export default function ImportPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [detectedUrl, setDetectedUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [showManualUrlFallback, setShowManualUrlFallback] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importTargetLabel, setImportTargetLabel] = useState('');
  const [error, setError] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState(null);

  const abortControllerRef = useRef(null);
  const autoImportTriggeredRef = useRef(false);
  const autoImportUrlRef = useRef('');

  // Cleanup active request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const runImport = useCallback(
    async (targetLabel, extractFn) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setError('');
      setDuplicateInfo(null);
      setImporting(true);
      setImportTargetLabel(targetLabel);

      try {
        const extracted = await extractFn(controller.signal);
        if (controller.signal.aborted) return;

        const payload = buildRecipeCreatePayload(extracted);
        if (controller.signal.aborted) return;

        if (!payload.ingredients.length || !payload.instructions.length) {
          setShowManualUrlFallback(true);
          setError(
            'Hier wurde kein vollständiges Rezept erkannt. Bitte gib einen Link zu einem konkreten Rezept ein oder lade einen Rezept-Screenshot hoch.',
          );
          return;
        }

        const created = await createRecipe(payload, { signal: controller.signal });
        if (controller.signal.aborted) return;

        setShowManualUrlFallback(false);
        navigate(`/rezept/${created.id}`);
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted) {
          return;
        }
        if (err?.status === 409 && err?.data?.existingRecipeId) {
          setDuplicateInfo({
            id: err.data.existingRecipeId,
            title: err.data.existingRecipeTitle || '',
            message:
              err.message ||
              'Dieses Rezept ist bereits in deiner Sammlung.',
          });
          return;
        }
        setShowManualUrlFallback(true);
        setError(
          err?.message ||
            'Das Rezept konnte nicht ausgelesen werden. Versuche es mit einem anderen Link oder per Screenshot.',
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setImporting(false);
        }
      }
    },
    [navigate],
  );

  // Detect URL from PWA Web Share Target (?url= / ?text=) or granted clipboard permission
  useEffect(() => {
    let active = true;
    const paramUrl = searchParams.get('url');
    const paramText = searchParams.get('text');

    const sharedUrl = extractSupportedUrl(paramUrl || '') || extractSupportedUrl(paramText || '');
    if (sharedUrl) {
      if (autoImportTriggeredRef.current && autoImportUrlRef.current === sharedUrl) {
        return undefined;
      }
      const timerId = window.setTimeout(() => {
        if (!active) return;
        if (autoImportTriggeredRef.current && autoImportUrlRef.current === sharedUrl) {
          return;
        }
        autoImportTriggeredRef.current = true;
        autoImportUrlRef.current = sharedUrl;
        setDetectedUrl(sharedUrl);
        setShowManualUrlFallback(false);
        navigate('/import', { replace: true });
        runImport(formatUrlPreview(sharedUrl), (signal) =>
          importFromUrl(sharedUrl, { signal }),
        );
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timerId);
      };
    }

    if (autoImportTriggeredRef.current) {
      return undefined;
    }

    const detectClipboardWithoutPrompt = async () => {
      try {
        if (!navigator.permissions?.query || !navigator.clipboard?.readText) return;
        const status = await navigator.permissions.query({ name: 'clipboard-read' });
        if (!active || status?.state !== 'granted') return;
        const clipText = await navigator.clipboard.readText();
        if (!active) return;
        const clipUrl = extractSupportedUrl(clipText);
        if (clipUrl) {
          setDetectedUrl(clipUrl);
          setShowManualUrlFallback(false);
        }
      } catch {
        // Browsers like Safari/Firefox may reject permissions.query({ name: 'clipboard-read' })
      }
    };

    detectClipboardWithoutPrompt();

    return () => {
      active = false;
    };
  }, [navigate, runImport, searchParams]);

  const handleClipboardImport = async () => {
    setError('');
    setDuplicateInfo(null);

    if (detectedUrl) {
      await runImport(formatUrlPreview(detectedUrl), (signal) =>
        importFromUrl(detectedUrl, { signal }),
      );
      return;
    }

    try {
      if (!navigator.clipboard?.readText) {
        setShowManualUrlFallback(true);
        setError('Zwischenablage wird in diesem Browser nicht unterstützt. Gib den Link bitte unten ein.');
        return;
      }
      const clipText = await navigator.clipboard.readText();
      const clipUrl = extractSupportedUrl(clipText);
      if (!clipUrl) {
        setShowManualUrlFallback(true);
        setError('Kein gültiger Rezept-Link in der Zwischenablage gefunden. Gib den Link bitte unten ein.');
        return;
      }
      await runImport(formatUrlPreview(clipUrl), (signal) =>
        importFromUrl(clipUrl, { signal }),
      );
    } catch {
      setShowManualUrlFallback(true);
      setError('Zugriff auf die Zwischenablage nicht möglich. Gib den Link bitte unten ein.');
    }
  };

  const handleManualUrlSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setDuplicateInfo(null);

    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Bitte einen Rezept-Link eingeben.');
      return;
    }
    await runImport(formatUrlPreview(trimmed), (signal) =>
      importFromUrl(trimmed, { signal }),
    );
  };

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    setError('');
    setDuplicateInfo(null);

    if (files.length > MAX_SCREENSHOTS) {
      setError(`Maximal ${MAX_SCREENSHOTS} Screenshots gleichzeitig möglich.`);
      return;
    }

    const label =
      files.length === 1 ? files[0].name : `${files.length} Screenshots`;

    await runImport(label, async (signal) => {
      const preparedFiles = await Promise.all(files.map(maybeResizeImage));
      if (signal.aborted) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      return importFromScreenshot({ files: preparedFiles, signal });
    });
  };

  const handleCancelImport = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setImporting(false);
  };

  return (
    <Layout showBottomNav>
      <header className="px-4 pt-6 pb-4">
        <h1 className="font-editorial text-[28px] leading-[1.15] font-normal text-ink">
          {importing ? 'Rezept wird importiert' : 'Rezept importieren'}
        </h1>
        <p className="text-xs text-ink-muted mt-1">
          Website, Social Media oder Screenshot
        </p>
      </header>

      <div className="px-4 space-y-4">
        {importing ? (
          <div className="bg-success-soft border border-hairline rounded-[14px] pt-8 pb-6 px-5 flex flex-col items-center justify-center text-center gap-3">
            <Loader2
              className="w-6 h-6 animate-spin text-accent"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-1 max-w-full">
              <p className="text-sm font-medium text-ink">
                Rezept wird importiert …
              </p>
              {importTargetLabel && (
                <p className="text-xs text-ink-secondary truncate max-w-[320px] mx-auto">
                  {importTargetLabel}
                </p>
              )}
              <p className="text-xs text-ink-muted">
                Zutaten und Schritte werden erkannt
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelImport}
              className="mt-1 min-h-[44px] px-5 py-2 rounded-[8px] bg-card border border-hairline text-xs font-medium text-ink-secondary hover:bg-raised/60 transition-colors duration-150"
            >
              Abbrechen
            </button>
          </div>
        ) : (
          <>
            {duplicateInfo && (
              <div
                role="status"
                className="bg-success-soft border border-accent/25 rounded-[10px] pl-3.5 pr-3 py-3 flex items-start gap-2.5"
              >
                <Info
                  className="w-4 h-4 text-accent shrink-0 mt-0.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-medium text-ink leading-[20px]">
                    {duplicateInfo.message}
                  </p>
                  <Link
                    to={`/rezept/${duplicateInfo.id}`}
                    className="inline-flex items-center min-h-[28px] py-0.5 text-xs font-medium text-accent hover:text-accent-hover underline underline-offset-2"
                  >
                    Zum Rezept öffnen →
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => setDuplicateInfo(null)}
                  aria-label="Hinweis schließen"
                  className="inline-flex items-center justify-center w-8 h-8 -mr-1 -mt-1 rounded-[6px] text-ink-muted hover:text-ink transition-colors duration-150 shrink-0"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="bg-danger-soft border border-hairline rounded-[10px] pl-3.5 pr-3 py-3 flex items-start gap-2.5"
              >
                <AlertCircle
                  className="w-4 h-4 text-danger shrink-0 mt-0.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-danger leading-[20px]">
                    Import fehlgeschlagen
                  </p>
                  <p className="text-xs text-ink-secondary leading-[16px]">
                    {error}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Fehlermeldung schließen"
                  className="inline-flex items-center justify-center w-8 h-8 -mr-1 -mt-1 rounded-[6px] text-ink-muted hover:text-ink transition-colors duration-150 shrink-0"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="bg-card border border-hairline rounded-[14px] p-4 shadow-card space-y-3">
              {detectedUrl ? (
                <div className="space-y-1">
                  <h2 className="font-editorial text-[20px] leading-[1.2] font-normal text-accent">
                    Kopierter Link erkannt
                  </h2>
                  <p className="text-sm font-medium text-ink truncate">
                    {formatUrlPreview(detectedUrl)}
                  </p>
                </div>
              ) : (
                <h2 className="font-editorial text-[20px] leading-[1.2] font-normal text-ink">
                  Per Link
                </h2>
              )}

              <button
                type="button"
                onClick={handleClipboardImport}
                className="w-full h-11 px-4 rounded-[8px] bg-accent text-card text-sm font-medium hover:bg-accent-hover active:scale-[0.98] inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150"
              >
                <span>Kopierten Link importieren</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              </button>

              {(!detectedUrl || Boolean(error) || showManualUrlFallback || Boolean(urlInput)) && (
                <>
                  <div className="my-4 flex items-center gap-3">
                    <span aria-hidden="true" className="h-px flex-1 bg-[var(--hairline)]" />
                    <span className="text-[12px] text-ink-muted">oder Link eingeben</span>
                    <span aria-hidden="true" className="h-px flex-1 bg-[var(--hairline)]" />
                  </div>

                  <form noValidate onSubmit={handleManualUrlSubmit} className="relative flex items-center">
                    <Link2
                      className="w-4 h-4 text-ink-muted absolute left-3 pointer-events-none"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      inputMode="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://…"
                      aria-label="Rezept-Link eingeben"
                      className="w-full h-11 pl-9 pr-12 rounded-[10px] bg-paper border border-hairline-strong text-sm text-ink placeholder:text-ink-muted focus:border-accent transition-colors duration-150"
                    />
                    <button
                      type="submit"
                      aria-label="Link importieren"
                      className="absolute right-[5px] top-[5px] w-[34px] h-[34px] rounded-[8px] bg-raised text-ink-secondary hover:text-ink inline-flex items-center justify-center transition-colors duration-150"
                    >
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </form>
                </>
              )}
            </div>

            <div className="bg-card border border-hairline rounded-[14px] p-4 shadow-card space-y-3">
              <h2 className="font-editorial text-[20px] leading-[1.2] font-normal text-ink">
                Per Screenshot
              </h2>
              <label className="flex flex-col items-center justify-center gap-1.5 py-5 px-4 rounded-[10px] border border-dashed border-hairline-strong bg-paper hover:bg-raised/60 cursor-pointer text-center transition-colors duration-150">
                <ImagePlus className="w-5 h-5 text-accent" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-sm font-medium text-ink">
                  Screenshots oder Fotos auswählen
                </span>
                <span className="text-xs text-ink-muted">
                  Ein oder mehrere Bilder · PNG, JPG oder WEBP
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Tipp: Du kannst Rezept-Links auch direkt über das Teilen-Menü deines Smartphones an Rezeptbuch senden.
            </p>
          </>
        )}
      </div>
    </Layout>
  );
}
