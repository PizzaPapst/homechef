import { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';
import { selectFallbackRecipeImage } from '../utils/recipeFallbackImage.js';

export default function RecipeImage({
  src,
  alt,
  ingredients,
  className = 'w-full h-full object-cover',
  placeholderClassName = '',
}) {
  const normalizedSrc = src != null ? String(src).trim() : '';
  const hasSrc = Boolean(normalizedSrc);
  const fallbackSrc = selectFallbackRecipeImage({ title: alt, ingredients });

  const [stage, setStage] = useState(hasSrc ? 0 : 1);

  useEffect(() => {
    setStage(hasSrc ? 0 : 1);
  }, [hasSrc, normalizedSrc, alt, fallbackSrc]);

  if (stage === 2) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-raised text-ink-muted select-none ${placeholderClassName} ${className}`}
        role="img"
        aria-label={alt || 'Rezeptbild'}
      >
        <Utensils className="w-6 h-6 opacity-60" strokeWidth={1.5} aria-hidden="true" />
      </div>
    );
  }

  const effectiveSrc = stage === 0 ? normalizedSrc : fallbackSrc;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => {
        if (stage === 0 && normalizedSrc !== fallbackSrc) {
          setStage(1);
        } else {
          setStage(2);
        }
      }}
      loading="lazy"
    />
  );
}
