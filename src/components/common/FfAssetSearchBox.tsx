import React, { useEffect, useState } from 'react';
import { Alert, Button, Input, Label, Spinner } from '@heroui/react';
import { Check, ExternalLink, Image as ImageIcon, Search } from 'lucide-react';
import {
  buildExternalItemSearchUrls,
  loadFfAssetsCatalog,
  loadFfItemCatalog,
  searchFfAssets,
  searchFfItems,
  type FfSearchResult,
} from '../../utils/ffItemSearch';

export const FfResultThumb: React.FC<{
  urls: string[];
  alt: string;
  className?: string;
  onWorkingUrl?: (url: string) => void;
}> = ({ urls, alt, className, onWorkingUrl }) => {
  const [idx, setIdx] = useState(0);
  const currentUrl = urls[idx];

  useEffect(() => {
    setIdx(0);
  }, [urls]);

  if (!currentUrl) {
    return (
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface text-muted">
        <ImageIcon size={18} />
      </div>
    );
  }

  return (
    <img
      src={currentUrl}
      alt={alt}
      loading="lazy"
      data-no-retry="true"
      className={className || 'h-12 w-12 object-contain'}
      onLoad={() => onWorkingUrl?.(currentUrl)}
      onError={() => {
        if (idx + 1 < urls.length) {
          setIdx(idx + 1);
        } else {
          setIdx(urls.length);
        }
      }}
    />
  );
};

export type FfSearchMode = 'assets' | 'items';

interface FfAssetSearchBoxProps {
  query: string;
  onQueryChange: (q: string) => void;
  selectedItemId: string;
  selectedImageUrl: string;
  defaultMode?: FfSearchMode;
  quickTerms?: string[];
  placeholder?: string;
  onSelect: (result: FfSearchResult, resolvedUrl: string) => void;
}

const DEFAULT_QUICK_TERMS = ['AWM', 'M1887', 'Double Vector', 'Landmine', 'Flashbang', 'Gloo Wall', 'Vest'];

const FfAssetSearchBox: React.FC<FfAssetSearchBoxProps> = ({
  query,
  onQueryChange,
  selectedItemId,
  selectedImageUrl,
  defaultMode = 'assets',
  quickTerms = DEFAULT_QUICK_TERMS,
  placeholder = 'Search e.g. coin, diamond, AWM, M1887, bundle...',
  onSelect,
}) => {
  const [searchMode, setSearchMode] = useState<FfSearchMode>(defaultMode);
  const [results, setResults] = useState<FfSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [workingUrlsMap, setWorkingUrlsMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (searchMode === 'assets') {
      loadFfAssetsCatalog().catch(() => {});
    } else {
      loadFfItemCatalog().catch(() => {});
    }
  }, [searchMode]);

  useEffect(() => {
    let active = true;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        if (searchMode === 'assets') {
          const assets = await loadFfAssetsCatalog();
          if (!active) return;
          setResults(searchFfAssets(assets, trimmed, 160));
        } else {
          const catalog = await loadFfItemCatalog();
          if (!active) return;
          setResults(searchFfItems(catalog, trimmed, 100));
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Unable to load item archive.');
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, searchMode]);

  const externalUrls = buildExternalItemSearchUrls(query, searchMode);

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>
            Search ItemID2 ({searchMode === 'assets' ? 'Assets · mode=1' : 'Items · mode=2'})
          </Label>
          <div className="flex items-center gap-2 text-xs">
            <div className="inline-flex rounded-lg bg-surface-secondary p-0.5">
              <button
                type="button"
                onClick={() => setSearchMode('assets')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  searchMode === 'assets'
                    ? 'bg-accent text-white'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                Assets (mode=1)
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('items')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  searchMode === 'items'
                    ? 'bg-accent text-white'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                Items (mode=2)
              </button>
            </div>
            <a
              href={externalUrls.itemId2Url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent hover:underline"
            >
              ItemID2 <ExternalLink size={11} />
            </a>
            <span className="text-muted">·</span>
            <a
              href={externalUrls.ffItemUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-accent hover:underline"
            >
              FF-Item <ExternalLink size={11} />
            </a>
          </div>
        </div>
        <Input
          variant="secondary"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
        />
        {!query.trim() && quickTerms.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {quickTerms.map((term) => (
              <Button
                key={term}
                type="button"
                size="sm"
                variant="tertiary"
                className="h-7 px-2.5 text-xs"
                onPress={() => onQueryChange(term)}
              >
                <Search size={11} />
                {term}
              </Button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              Could not fetch remote catalog ({error}). You can paste or upload a custom image below.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-surface-secondary py-10 text-xs text-muted">
          <Spinner size="sm" />
          Searching item catalog...
        </div>
      ) : query.trim() ? (
        results.length === 0 ? (
          <div className="rounded-2xl bg-surface-secondary py-8 text-center text-xs text-muted">
            No matching items found for &ldquo;{query}&rdquo;. Try another keyword or upload/paste an image below.
          </div>
        ) : (
          <div className="max-h-60 overflow-y-auto rounded-2xl bg-surface-secondary p-2.5">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {results.map((res) => {
                const resolvedUrl = workingUrlsMap[res.itemID] || res.candidateUrls[0] || '';
                const isSelected = selectedItemId === res.itemID && selectedImageUrl === resolvedUrl;
                return (
                  <button
                    key={res.itemID}
                    type="button"
                    onClick={() => onSelect(res, resolvedUrl)}
                    className={`relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl p-2 text-center transition-colors ${
                      isSelected
                        ? 'bg-accent/20 ring-2 ring-accent'
                        : 'bg-surface hover:bg-surface-tertiary'
                    }`}
                  >
                    <FfResultThumb
                      urls={res.candidateUrls}
                      alt={res.name}
                      className="h-12 w-12 object-contain"
                      onWorkingUrl={(okUrl) =>
                        setWorkingUrlsMap((prev) =>
                          prev[res.itemID] === okUrl ? prev : { ...prev, [res.itemID]: okUrl }
                        )
                      }
                    />
                    <span className="line-clamp-2 w-full text-[11px] leading-tight font-medium text-foreground">
                      {res.name}
                    </span>
                    <span className="max-w-full truncate font-mono text-[10px] text-muted">
                      {res.itemType === 'ASSET' ? res.subtitle : `#${res.itemID}`}
                    </span>
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
                        <Check size={12} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )
      ) : null}
    </div>
  );
};

export default FfAssetSearchBox;
