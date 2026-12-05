import React, { useEffect, useRef, useState } from 'react';
import { ref, get, push, remove } from 'firebase/database';
import { db } from '../../firebase';
import { Button, Card, Chip, Skeleton, Spinner, Tabs } from '@heroui/react';
import { Check, Copy, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';

interface LibraryItem {
  id: string;
  url: string;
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
  const [profileBannerUploading, setProfileBannerUploading] = useState(false);
  const profileBannerFileRef = useRef<HTMLInputElement>(null);

  const fetchCategory = async (path: string): Promise<LibraryItem[]> => {
    const snap = await get(ref(db, path));
    if (!snap.exists()) return [];
    return Object.entries(snap.val())
      .map(([id, val]) => ({
        id,
        url: typeof val === 'string' ? val : (val as any)?.url || ''
      }))
      .filter((item) => Boolean(item.url))
      .reverse();
  };

  const fetchAllLibraries = async () => {
    setLoading(true);
    try {
      const [avatars, banners, profBanners] = await Promise.all([
        fetchCategory('uploads/avatars'),
        fetchCategory('uploads/banners'),
        fetchCategory('uploads/profileBanners')
      ]);
      setAvatarLibrary(avatars);
      setBannerLibrary(banners);
      setProfileBanners(profBanners);
    } catch (err) {
      console.error('Error loading image libraries:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllLibraries();
  }, []);

  const uploadToImgbb = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('image', file);
    const resp = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
      method: 'POST',
      body: formData
    });
    const data = await resp.json();
    if (!data.success) {
      throw new Error(data.error?.message || 'Upload failed');
    }
    return data.data.url as string;
  };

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

  const handleDelete = async (dbPath: string, id: string, label: string) => {
    if (!canDelete) return;
    if (!confirm(`Remove this ${label} from the library?`)) return;
    try {
      await remove(ref(db, `${dbPath}/${id}`));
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
      title: 'Avatar Library',
      description: 'Profile avatars available for players to select in their profile.',
      items: avatarLibrary,
      dbPath: 'uploads/avatars',
      uploading: avatarUploading,
      setUploading: setAvatarUploading,
      inputRef: avatarFileRef,
      uploadLabel: 'Upload Avatar',
      aspectClass: 'aspect-square',
      gridClass: 'grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9'
    },
    {
      key: 'banners' as const,
      title: 'Match Banner Library',
      description: 'Wide banners available when creating or editing tournament matches.',
      items: bannerLibrary,
      dbPath: 'uploads/banners',
      uploading: bannerUploading,
      setUploading: setBannerUploading,
      inputRef: bannerFileRef,
      uploadLabel: 'Upload Match Banner',
      aspectClass: 'aspect-video',
      gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
    },
    {
      key: 'profileBanners' as const,
      title: 'Profile Banner Library',
      description: 'Background banners players can equip on their profile card.',
      items: profileBanners,
      dbPath: 'uploads/profileBanners',
      uploading: profileBannerUploading,
      setUploading: setProfileBannerUploading,
      inputRef: profileBannerFileRef,
      uploadLabel: 'Upload Profile Banner',
      aspectClass: 'aspect-video',
      gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
    }
  ];

  const visibleSections = sections.filter(
    (s) => activeFilter === 'all' || activeFilter === s.key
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
                All ({avatarLibrary.length + bannerLibrary.length + profileBanners.length})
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

                {canUpload && (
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
                  <div className={`grid gap-3 ${sec.gridClass}`}>
                    {sec.items.map((img) => (
                      <div
                        key={img.id}
                        className={`group relative overflow-hidden rounded-2xl bg-surface-secondary ${sec.aspectClass}`}
                      >
                        <img
                          src={img.url}
                          alt={sec.title}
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
                          {canDelete && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="danger"
                              onPress={() => handleDelete(sec.dbPath, img.id, sec.title)}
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
