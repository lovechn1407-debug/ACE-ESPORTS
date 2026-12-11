import React, { useEffect, useRef, useState } from 'react';
import { ref, get, push, remove, update } from 'firebase/database';
import { db } from '../../firebase';
import { Button, Card, Chip, Skeleton, Spinner, Tabs } from '@heroui/react';
import { Check, Copy, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { isOtherSiteAvatarUrl } from '../../utils/ffItemSearch';
import { uploadImageOptimized } from '../../utils/uploadImage';

interface LibraryItem {
  id: string;
  url: string;
  isMaster?: boolean;
  label?: string;
}

type LibraryCategory = 'all' | 'avatars' | 'banners' | 'profileBanners';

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

  const [masterOtherBanners, setMasterOtherBanners] = useState<LibraryItem[]>([]);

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
        fetchCategory('uploads/profileBanners', true),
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

  useEffect(() => {
    fetchAllLibraries();
  }, []);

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
    if (
      !canDelete ||
      item.isMaster ||
      dbPath.startsWith('masterLibrary') ||
      dbPath === 'uploads/profileBanners'
    ) {
      return;
    }
    if (!confirm(`Remove this ${label} from the library?`)) return;
    try {
      await remove(ref(db, `${dbPath}/${item.id}`));
      await fetchAllLibraries();
    } catch (err: any) {
      alert('Delete failed: ' + err.message);
    }
  };

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      alert('URL: ' + url);
    }
  };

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
      description: 'Wide banners available when creating or editing tournament matches.',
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
      description: 'Shared background banners players can equip on their profile card (Master controlled).',
      items: profileBanners,
      dbPath: 'masterLibrary/profileBanners',
      readOnly: true,
      uploading: false,
      setUploading: undefined as React.Dispatch<React.SetStateAction<boolean>> | undefined,
      inputRef: undefined as React.RefObject<HTMLInputElement | null> | undefined,
      uploadLabel: '',
      aspectClass: 'aspect-video',
      gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
    },
    ...(masterOtherBanners.length > 0
      ? [
          {
            key: 'otherBanners' as const,
            filterGroup: 'all' as const,
            title: 'Shared Banners',
            description: 'General banners shared across organisations.',
            items: masterOtherBanners,
            dbPath: 'masterLibrary/otherBanners',
            readOnly: true,
            uploading: false,
            setUploading: undefined as React.Dispatch<React.SetStateAction<boolean>> | undefined,
            inputRef: undefined as React.RefObject<HTMLInputElement | null> | undefined,
            uploadLabel: '',
            aspectClass: 'aspect-video',
            gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
          }
        ]
      : [])
  ];

  const visibleSections = sections.filter(
    (s) => activeFilter === 'all' || s.filterGroup === activeFilter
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
                Avatars ({avatarLibrary.length})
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

                {canUpload && !sec.readOnly && sec.inputRef && sec.setUploading && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      isDisabled={sec.uploading}
                      onPress={() => sec.inputRef?.current?.click()}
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
                      onChange={(e) =>
                        handleUpload(e, sec.dbPath, sec.setUploading!, sec.inputRef!)
                      }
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

              </Card.Content>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminImageLibrary;
