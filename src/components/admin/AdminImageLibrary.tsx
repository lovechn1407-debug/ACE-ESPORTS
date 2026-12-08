import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ref, get, push, remove, update } from 'firebase/database';
import { db } from '../../firebase';
import { Button, Card, Chip, SearchField, Separator, Skeleton, Spinner, Tabs } from '@heroui/react';
import { Check, Copy, ExternalLink, Image as ImageIcon, Lock, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import {
  getAllHeadpicAvatars,
  isOtherSiteAvatarUrl,
  loadFfItemCatalog,
  type FfSearchResult,
} from '../../utils/ffItemSearch';
import { uploadImageOptimized } from '../../utils/uploadImage';

const HEADPIC_SOURCE_URL =
  'https://0xme.github.io/ItemID2/?q=itemType%3ACOLLECTION%26collectionType%3AHEADPIC';

interface LibraryItem {
  id: string;
  url: string;
  isMaster?: boolean;
  label?: string;
}

interface CatalogAvatarTileProps {
  item: FfSearchResult;
  isAdded: boolean;
  isAdding: boolean;
  copied: boolean;
  canUpload: boolean;
  canCopy: boolean;
  onAdd: (itemID: string, url: string) => void;
  onCopy: (itemID: string, url: string) => void;
  onUrlResolved: (itemID: string, url: string) => void;
}

const CatalogAvatarTile: React.FC<CatalogAvatarTileProps> = React.memo(
  ({ item, isAdded, isAdding, copied, canUpload, canCopy, onAdd, onCopy, onUrlResolved }) => {
    const [urlIndex, setUrlIndex] = useState(0);
    const [broken, setBroken] = useState(false);

    const activeUrl = item.candidateUrls[urlIndex] || '';

    if (broken || !activeUrl) return null;

    return (
      <div
        title={`${item.name} (${item.itemID})`}
        className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-surface-secondary"
      >
        <img
          src={activeUrl}
          alt={item.name}
          loading="lazy"
          decoding="async"
          data-no-retry="true"
          onLoad={() => onUrlResolved(item.itemID, activeUrl)}
          onError={() => {
            if (urlIndex + 1 < item.candidateUrls.length) {
              setUrlIndex((i) => i + 1);
            } else {
              setBroken(true);
            }
          }}
          className="h-full w-full object-cover"
        />

        {isAdded && (
          <span className="pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full bg-success/90 px-1.5 py-0.5 text-[10px] font-semibold text-black shadow">
            <Check className="size-2.5" />
            Added
          </span>
        )}

        <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-black/85 via-black/25 to-transparent p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
          <div className="flex justify-end gap-1">
            {canCopy && (
              <button
                type="button"
                onClick={() => onCopy(`catalog-${item.itemID}`, activeUrl)}
                aria-label={`Copy ${item.name} URL`}
                title="Copy image URL"
                className="inline-flex size-6 items-center justify-center rounded-lg bg-black/75 text-white transition hover:bg-black"
              >
                {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
              </button>
            )}
            {canUpload && (
              <button
                type="button"
                disabled={isAdded || isAdding}
                onClick={() => onAdd(item.itemID, activeUrl)}
                aria-label={isAdded ? `${item.name} already added` : `Add ${item.name} to Avatar Library`}
                title={isAdded ? 'Already in Avatar Library' : 'Add to Avatar Library'}
                className={`inline-flex size-6 items-center justify-center rounded-lg transition ${
                  isAdded
                    ? 'cursor-default bg-success text-black'
                    : 'bg-primary text-white hover:opacity-90 disabled:opacity-50'
                }`}
              >
                {isAdding ? (
                  <Spinner size="sm" color="current" />
                ) : isAdded ? (
                  <Check className="size-3" />
                ) : (
                  <Plus className="size-3" />
                )}
              </button>
            )}
          </div>
          <div className="truncate text-[10px] font-medium text-white drop-shadow">
            {item.name}
          </div>
        </div>
      </div>
    );
  }
);
CatalogAvatarTile.displayName = 'CatalogAvatarTile';

type LibraryCategory = 'all' | 'avatars' | 'banners' | 'profileBanners' | 'masterBanners';

const AdminImageLibrary: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canUpload = canControl('imageLibrary', 'upload');
  const canCopy = canControl('imageLibrary', 'copy');
  const canDelete = canControl('imageLibrary', 'delete');
  const [activeFilter, setActiveFilter] = useState<LibraryCategory>('all');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [avatarLibrary, setAvatarLibrary] = useState<LibraryItem[]>([]);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const [bannerLibrary, setBannerLibrary] = useState<LibraryItem[]>([]);
  const [bannerUploading, setBannerUploading] = useState(false);
  const bannerFileRef = useRef<HTMLInputElement>(null);

  const [profileBanners, setProfileBanners] = useState<LibraryItem[]>([]);
  const [profileBannerUploading, setProfileBannerUploading] = useState(false);
  const profileBannerFileRef = useRef<HTMLInputElement>(null);

  const [masterOtherBanners, setMasterOtherBanners] = useState<LibraryItem[]>([]);

  // ItemID2 HEADPIC Full Catalog State (All Pages)
  const [catalogAvatars, setCatalogAvatars] = useState<FfSearchResult[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const deferredCatalogSearch = useDeferredValue(catalogSearch);
  const [addingCatalogId, setAddingCatalogId] = useState<string | null>(null);
  const [batchAddingCatalog, setBatchAddingCatalog] = useState(false);
  const resolvedUrlMapRef = useRef<Map<string, string>>(new Map());

  const fetchCategory = async (path: string, isMaster = false): Promise<LibraryItem[]> => {
    const snap = await get(ref(db, path));
    if (!snap.exists()) return [];
    return Object.entries(snap.val())
      .map(([id, val]) => ({
        id: isMaster ? `master-${id}` : id,
        url: typeof val === 'string' ? val : ((val as any)?.url || (val as any)?.imageUrl || ''),
        isMaster,
        label: typeof val === 'object' ? (val as any)?.label || '' : '',
      }))
      .filter((item) => Boolean(item.url))
      .reverse();
  };

  const fetchAllLibraries = async () => {
    setLoading(true);
    try {
      const [avatars, orgMatchBanners, profBanners, masterProfBanners, mMatchBanners, mOtherBanners] = await Promise.all([
        fetchCategory('uploads/avatars'),
        fetchCategory('matchBannerLibrary'),
        fetchCategory('uploads/profileBanners'),
        fetchCategory('masterLibrary/profileBanners', true),
        fetchCategory('masterLibrary/matchBanners', true),
        fetchCategory('masterLibrary/otherBanners', true),
      ]);

      // Auto-clean any other-site avatar URLs (e.g. ShahGCreator / ff-item.netlify.app) previously stored
      const invalidAvatars = avatars.filter((a) => isOtherSiteAvatarUrl(a.url));
      const cleanAvatars = avatars.filter((a) => !isOtherSiteAvatarUrl(a.url));
      if (invalidAvatars.length > 0) {
        const removals: Record<string, null> = {};
        for (const bad of invalidAvatars) {
          removals[bad.id] = null;
        }
        update(ref(db, 'uploads/avatars'), removals).catch((err) =>
          console.error('Failed removing other-site avatars:', err)
        );
      }

      const seenMatch = new Set<string>();
      const combinedMatchBanners = [...mMatchBanners, ...orgMatchBanners].filter((item) => {
        if (seenMatch.has(item.url)) return false;
        seenMatch.add(item.url);
        return true;
      });

      const seenProfile = new Set<string>();
      const combinedProfileBanners = [...masterProfBanners, ...profBanners].filter((item) => {
        if (seenProfile.has(item.url)) return false;
        seenProfile.add(item.url);
        return true;
      });

      setAvatarLibrary(cleanAvatars);
      setBannerLibrary(combinedMatchBanners);
      setProfileBanners(combinedProfileBanners);
      setMasterOtherBanners(mOtherBanners);
    } catch (err) {
      console.error('Error loading image libraries:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadHeadpicCatalog = async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const catalog = await loadFfItemCatalog();
      const headpics = getAllHeadpicAvatars(catalog);
      setCatalogAvatars(headpics);
    } catch (err: any) {
      setCatalogError(err?.message || 'Failed to load ItemID2 HEADPIC avatar catalog.');
    } finally {
      setCatalogLoading(false);
    }
  };

  useEffect(() => {
    fetchAllLibraries();
    loadHeadpicCatalog();
  }, []);

  const refreshAvatarsOnly = useCallback(async () => {
    try {
      const avatars = await fetchCategory('uploads/avatars');
      setAvatarLibrary(avatars.filter((a) => !isOtherSiteAvatarUrl(a.url)));
    } catch (err) {
      console.error('Error refreshing avatars:', err);
    }
  }, []);

  const existingAvatarUrlSetRef = useRef<Set<string>>(new Set());

  const existingAvatarUrlSet = useMemo(() => {
    const set = new Set(avatarLibrary.map((item) => item.url));
    existingAvatarUrlSetRef.current = set;
    return set;
  }, [avatarLibrary]);

  const filteredCatalogAvatars = useMemo(() => {
    const q = deferredCatalogSearch.trim().toLowerCase();
    if (!q) return catalogAvatars;
    const tokens = q.split(/\s+/).filter(Boolean);
    return catalogAvatars.filter((item) => {
      const hay = `${item.name} ${item.subtitle} ${item.itemID} ${item.icon} ${item.rarity}`.toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
  }, [catalogAvatars, deferredCatalogSearch]);

  const unaddedVisibleCatalogAvatars = useMemo(
    () =>
      filteredCatalogAvatars.filter(
        (item) => !item.candidateUrls.some((url) => existingAvatarUrlSet.has(url))
      ),
    [filteredCatalogAvatars, existingAvatarUrlSet]
  );

  const handleResolveCatalogUrl = useCallback((itemID: string, url: string) => {
    resolvedUrlMapRef.current.set(itemID, url);
  }, []);

  const handleAddCatalogAvatar = useCallback(
    async (itemID: string, url: string) => {
      if (!canUpload || existingAvatarUrlSetRef.current.has(url)) return;
      setAddingCatalogId(itemID);
      try {
        await push(ref(db, 'uploads/avatars'), url);
        await refreshAvatarsOnly();
      } catch (err: any) {
        alert('Failed to add avatar: ' + (err?.message || 'Unknown error'));
      } finally {
        setAddingCatalogId(null);
      }
    },
    [canUpload, refreshAvatarsOnly]
  );

  const handleAddAllCatalogAvatars = async () => {
    if (!canUpload || unaddedVisibleCatalogAvatars.length === 0) return;
    if (
      !confirm(
        `Add ${unaddedVisibleCatalogAvatars.length} avatar(s) from the HEADPIC catalog to your Avatar Library so players can use them?`
      )
    ) {
      return;
    }

    setBatchAddingCatalog(true);
    try {
      const updates: Record<string, string> = {};
      for (const item of unaddedVisibleCatalogAvatars) {
        const key = push(ref(db, 'uploads/avatars')).key;
        if (!key) continue;
        updates[key] = resolvedUrlMapRef.current.get(item.itemID) || item.candidateUrls[0];
      }
      if (Object.keys(updates).length > 0) {
        await update(ref(db, 'uploads/avatars'), updates);
        await refreshAvatarsOnly();
      }
    } catch (err: any) {
      alert('Batch add failed: ' + (err?.message || 'Unknown error'));
    } finally {
      setBatchAddingCatalog(false);
    }
  };

  const uploadToImgbb = (file: File): Promise<string> =>
    uploadImageOptimized(file, { maxDimension: 1280 });

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    dbPath: string,
    setUploading: React.Dispatch<React.SetStateAction<boolean>>,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadToImgbb(file);
      await push(ref(db, dbPath), url);
      await fetchAllLibraries();
    } catch (err: any) {
      alert('Error: ' + (err.message || 'Upload failed'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async (dbPath: string, item: LibraryItem, label: string) => {
    if (!canDelete || item.isMaster) return;
    if (!confirm(`Remove this ${label} from the library?`)) return;
    try {
      await remove(ref(db, `${dbPath}/${item.id}`));
      await fetchAllLibraries();
    } catch (err: any) {
      alert('Delete failed: ' + err.message);
    }
  };

  const handleCopyUrl = useCallback(async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      alert('URL: ' + url);
    }
  }, []);

  const sections = [
    {
      key: 'avatars' as const,
      filterGroup: 'avatars' as const,
      title: 'Avatar Library',
      description: 'Profile avatars available for players to select in their profile.',
      items: avatarLibrary,
      dbPath: 'uploads/avatars',
      readOnly: false,
      uploading: avatarUploading,
      setUploading: setAvatarUploading,
      inputRef: avatarFileRef,
      uploadLabel: 'Upload Avatar',
      aspectClass: 'aspect-square',
      gridClass: 'grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9'
    },
    {
      key: 'banners' as const,
      filterGroup: 'banners' as const,
      title: 'Match Banner Library',
      description: 'Wide banners available when creating or editing tournament matches (Master banners are protected).',
      items: bannerLibrary,
      dbPath: 'matchBannerLibrary',
      readOnly: false,
      uploading: bannerUploading,
      setUploading: setBannerUploading,
      inputRef: bannerFileRef,
      uploadLabel: 'Upload Match Banner',
      aspectClass: 'aspect-video',
      gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
    },
    {
      key: 'profileBanners' as const,
      filterGroup: 'profileBanners' as const,
      title: 'Profile Banner Library',
      description: 'Background banners players can equip on their profile card (Master banners are protected).',
      items: profileBanners,
      dbPath: 'uploads/profileBanners',
      readOnly: false,
      uploading: profileBannerUploading,
      setUploading: setProfileBannerUploading,
      inputRef: profileBannerFileRef,
      uploadLabel: 'Upload Profile Banner',
      aspectClass: 'aspect-video',
      gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
    },
    {
      key: 'masterOtherBanners' as const,
      filterGroup: 'masterBanners' as const,
      title: 'Master Other Banners',
      description: 'Shared general banners synced from Master Panel (read-only for org admins).',
      items: masterOtherBanners,
      dbPath: 'masterLibrary/otherBanners',
      readOnly: true,
      uploading: false,
      setUploading: setProfileBannerUploading,
      inputRef: profileBannerFileRef,
      uploadLabel: '',
      aspectClass: 'aspect-video',
      gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
    }
  ];

  const visibleSections = sections.filter(
    (s) =>
      (activeFilter === 'all' && (!s.readOnly || s.items.length > 0)) ||
      activeFilter === s.filterGroup
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Image Library</h1>
          <p className="text-sm text-muted">
            Central media assets for avatars, match banners, and profile backgrounds.
          </p>
        </div>

        <Tabs
          selectedKey={activeFilter}
          onSelectionChange={(k) => setActiveFilter(k as LibraryCategory)}
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Image category filter">
              <Tabs.Tab id="all">
                All ({avatarLibrary.length + bannerLibrary.length + profileBanners.length + masterOtherBanners.length})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="avatars">
                Avatars ({avatarLibrary.length}
                {catalogAvatars.length > 0 ? ` + ${catalogAvatars.length}` : ''})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="banners">
                Match Banners ({bannerLibrary.length})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="profileBanners">
                Profile Banners ({profileBanners.length})
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="masterBanners">
                Other Master ({masterOtherBanners.length})
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-48 rounded-3xl" />
          <Skeleton className="h-48 rounded-3xl" />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {visibleSections.map((sec) => (
            <Card key={sec.key} variant="default" className="gap-4">
              <Card.Header className="flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Card.Title>{sec.title}</Card.Title>
                    <Chip size="sm" variant="soft">
                      {sec.items.length}
                    </Chip>
                  </div>
                  <Card.Description>{sec.description}</Card.Description>
                </div>

                {canUpload && !sec.readOnly && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      isDisabled={sec.uploading}
                      onPress={() => sec.inputRef.current?.click()}
                      className="gap-1.5"
                    >
                      {sec.uploading ? (
                        <Spinner size="sm" color="current" />
                      ) : (
                        <Upload className="size-3.5" />
                      )}
                      {sec.uploading ? 'Uploading...' : sec.uploadLabel}
                    </Button>

                    <input
                      ref={sec.inputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUpload(e, sec.dbPath, sec.setUploading, sec.inputRef)}
                    />
                  </>
                )}
              </Card.Header>

              <Card.Content>
                {sec.items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-8 text-center text-sm text-muted">
                    <ImageIcon className="size-8 opacity-50" />
                    <span>No images uploaded in {sec.title} yet.</span>
                  </div>
                ) : (
                  <div
                    className={`grid gap-3 ${sec.gridClass} ${
                      sec.key === 'avatars'
                        ? activeFilter === 'avatars'
                          ? 'max-h-[520px] overflow-y-auto pr-1'
                          : 'max-h-[380px] overflow-y-auto pr-1'
                        : ''
                    }`}
                  >
                    {sec.items.map((img) => (
                      <div
                        key={img.id}
                        className={`group relative overflow-hidden rounded-2xl bg-surface-secondary ${sec.aspectClass}`}
                      >
                        <img
                          src={img.url}
                          alt={img.label || sec.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                        {img.isMaster && (
                          <span className="pointer-events-none absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-warning shadow">
                            <Lock className="size-2.5" />
                            Master
                          </span>
                        )}
                        <div className="absolute inset-0 flex items-end justify-end gap-1.5 bg-gradient-to-t from-black/70 via-transparent to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
                          {canCopy && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="secondary"
                              onPress={() => handleCopyUrl(img.id, img.url)}
                              aria-label="Copy image URL"
                            >
                              {copiedId === img.id ? (
                                <Check className="size-3.5 text-success" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                            </Button>
                          )}
                          {canDelete && !img.isMaster && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="danger"
                              onPress={() => handleDelete(sec.dbPath, img, sec.title)}
                              aria-label="Delete image"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {sec.key === 'avatars' && (
                  <div className="mt-6 flex flex-col gap-4">
                    <Separator />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground">
                            ItemID2 HEADPIC Avatars (All Pages)
                          </h3>
                          <Chip size="sm" variant="soft" color="accent">
                            {catalogLoading
                              ? 'Loading...'
                              : `${filteredCatalogAvatars.length} / ${catalogAvatars.length}`}
                          </Chip>
                        </div>
                        <p className="text-xs text-muted">
                          Complete HEADPIC avatar collection synced from ItemID2. Hover any avatar to
                          copy its URL or add it directly to the Player Avatar Library.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={HEADPIC_SOURCE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-muted transition hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" />
                          Source
                        </a>
                        {canUpload && unaddedVisibleCatalogAvatars.length > 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            isDisabled={batchAddingCatalog || catalogLoading}
                            onPress={handleAddAllCatalogAvatars}
                            className="gap-1.5"
                          >
                            {batchAddingCatalog ? (
                              <Spinner size="sm" color="current" />
                            ) : (
                              <Plus className="size-3.5" />
                            )}
                            {batchAddingCatalog
                              ? 'Adding...'
                              : `Add All (${unaddedVisibleCatalogAvatars.length})`}
                          </Button>
                        )}
                      </div>
                    </div>

                    <SearchField
                      value={catalogSearch}
                      onChange={setCatalogSearch}
                      aria-label="Filter HEADPIC avatars"
                      fullWidth
                    >
                      <SearchField.Group>
                        <SearchField.SearchIcon />
                        <SearchField.Input placeholder="Filter all HEADPIC avatars by name, item ID, or rarity (e.g. Purple, Cobra, Bunny, 902...)..." />
                        <SearchField.ClearButton />
                      </SearchField.Group>
                    </SearchField>

                    {catalogLoading ? (
                      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
                        <Spinner size="sm" />
                        <span>Loading all ItemID2 HEADPIC avatar pages...</span>
                      </div>
                    ) : catalogError ? (
                      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-danger/30 bg-danger/10 p-6 text-center text-sm text-danger">
                        <span>{catalogError}</span>
                        <Button size="sm" variant="secondary" onPress={loadHeadpicCatalog} className="gap-1.5">
                          <RefreshCw className="size-3.5" />
                          Retry Load
                        </Button>
                      </div>
                    ) : filteredCatalogAvatars.length === 0 ? (
                      <div className="py-8 text-center text-sm text-muted">
                        No HEADPIC avatars matched &ldquo;{catalogSearch}&rdquo;.
                      </div>
                    ) : (
                      <div
                        className={`grid gap-3 overflow-y-auto pr-1 ${sec.gridClass} ${
                          activeFilter === 'avatars' ? 'max-h-[760px]' : 'max-h-[540px]'
                        }`}
                      >
                        {filteredCatalogAvatars.map((item) => {
                          const isAdded = item.candidateUrls.some((url) =>
                            existingAvatarUrlSet.has(url)
                          );
                          return (
                            <CatalogAvatarTile
                              key={item.itemID}
                              item={item}
                              isAdded={isAdded}
                              isAdding={addingCatalogId === item.itemID}
                              copied={copiedId === `catalog-${item.itemID}`}
                              canUpload={canUpload}
                              canCopy={canCopy}
                              onAdd={handleAddCatalogAvatar}
                              onCopy={handleCopyUrl}
                              onUrlResolved={handleResolveCatalogUrl}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </Card.Content>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminImageLibrary;
