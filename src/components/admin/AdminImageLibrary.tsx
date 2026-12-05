import React, { useEffect, useRef, useState } from 'react';
import { ref, get, push, remove } from 'firebase/database';
import { db } from '../../firebase';

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';

interface LibraryItem {
  id: string;
  url: string;
}

type LibraryCategory = 'all' | 'avatars' | 'banners' | 'profileBanners';

const AdminImageLibrary: React.FC = () => {
  const [activeFilter, setActiveFilter] = useState<LibraryCategory>('all');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Avatar Library
  const [avatarLibrary, setAvatarLibrary] = useState<LibraryItem[]>([]);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  // Match Banner Library
  const [bannerLibrary, setBannerLibrary] = useState<LibraryItem[]>([]);
  const [bannerUploading, setBannerUploading] = useState(false);
  const bannerFileRef = useRef<HTMLInputElement>(null);

  // Profile Banner Library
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
    inputRef: React.RefObject<HTMLInputElement | null>,
    successMsg: string
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadToImgbb(file);
      await push(ref(db, dbPath), url);
      await fetchAllLibraries();
      alert(successMsg);
    } catch (err: any) {
      alert('Error: ' + (err.message || 'Upload failed'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async (dbPath: string, id: string, label: string) => {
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

  const showAvatars = activeFilter === 'all' || activeFilter === 'avatars';
  const showBanners = activeFilter === 'all' || activeFilter === 'banners';
  const showProfileBanners = activeFilter === 'all' || activeFilter === 'profileBanners';

  return (
    <div className="admin-image-library-view text-start">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h2 className="m-0 text-white fw-bold d-flex align-items-center gap-2">
            <i className="bi bi-collection-fill text-warning"></i> Image Library
          </h2>
          <p className="text-secondary small m-0 mt-1">
            Manage avatars, match banners, and profile background banners used across the platform.
          </p>
        </div>

        <div className="btn-group btn-group-sm" role="group" aria-label="Library filter">
          {[
            { id: 'all', label: `All (${avatarLibrary.length + bannerLibrary.length + profileBanners.length})` },
            { id: 'avatars', label: `Avatars (${avatarLibrary.length})` },
            { id: 'banners', label: `Match Banners (${bannerLibrary.length})` },
            { id: 'profileBanners', label: `Profile Banners (${profileBanners.length})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`btn ${activeFilter === tab.id ? 'btn-warning text-dark fw-bold' : 'btn-outline-secondary text-light'}`}
              onClick={() => setActiveFilter(tab.id as LibraryCategory)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-warning" role="status"></div>
          <p className="text-secondary small mt-2">Loading image libraries...</p>
        </div>
      ) : (
        <>
          {/* Avatar Library */}
          {showAvatars && (
            <div className="card custom-card p-4 mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <h5 className="m-0 text-white">Avatar Library</h5>
                  <small className="text-secondary">
                    Images uploaded here are available for users to pick as their profile photo.
                  </small>
                </div>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() => avatarFileRef.current?.click()}
                  disabled={avatarUploading}
                >
                  {avatarUploading ? (
                    <><span className="spinner-border spinner-border-sm me-1"></span>Uploading...</>
                  ) : (
                    <><i className="bi bi-cloud-upload-fill me-1"></i>Upload Avatar</>
                  )}
                </button>
                <input
                  ref={avatarFileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) =>
                    handleUpload(e, 'uploads/avatars', setAvatarUploading, avatarFileRef, 'Image added to avatar library!')
                  }
                />
              </div>

              {avatarLibrary.length === 0 ? (
                <div className="text-center text-secondary py-4">
                  <i className="bi bi-images fs-2 d-block mb-2"></i>
                  No avatars in the library yet. Upload some for users to choose from.
                </div>
              ) : (
                <div className="avatar-library-admin-grid">
                  {avatarLibrary.map((img) => (
                    <div key={img.id} className="avatar-library-admin-item position-relative">
                      <img src={img.url} alt="Library Avatar" />
                      <button
                        type="button"
                        className="avatar-library-delete-btn"
                        style={{ right: 34, background: 'rgba(15, 23, 42, 0.85)' }}
                        onClick={() => handleCopyUrl(img.id, img.url)}
                        title="Copy URL"
                      >
                        <i className={`bi ${copiedId === img.id ? 'bi-check-lg text-success' : 'bi-link-45deg'}`}></i>
                      </button>
                      <button
                        type="button"
                        className="avatar-library-delete-btn"
                        onClick={() => handleDelete('uploads/avatars', img.id, 'avatar')}
                        title="Remove"
                      >
                        <i className="bi bi-trash-fill"></i>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Match Banner Library */}
          {showBanners && (
            <div className="card custom-card p-4 mb-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <h5 className="m-0 text-white">Match Banner Library</h5>
                  <small className="text-secondary">
                    Banners uploaded here can be selected when configuring tournament match images.
                  </small>
                </div>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() => bannerFileRef.current?.click()}
                  disabled={bannerUploading}
                >
                  {bannerUploading ? (
                    <><span className="spinner-border spinner-border-sm me-1"></span>Uploading...</>
                  ) : (
                    <><i className="bi bi-cloud-upload-fill me-1"></i>Upload Match Banner</>
                  )}
                </button>
                <input
                  ref={bannerFileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) =>
                    handleUpload(e, 'uploads/banners', setBannerUploading, bannerFileRef, 'Banner added to library!')
                  }
                />
              </div>

              {bannerLibrary.length === 0 ? (
                <div className="text-center text-secondary py-4">
                  <i className="bi bi-image fs-2 d-block mb-2"></i>
                  No match banners yet. Upload wide/landscape images for matches.
                </div>
              ) : (
                <div className="banner-library-admin-grid">
                  {bannerLibrary.map((img) => (
                    <div key={img.id} className="banner-library-admin-item position-relative">
                      <img src={img.url} alt="Match Banner" />
                      <button
                        type="button"
                        className="avatar-library-delete-btn"
                        style={{ right: 34, background: 'rgba(15, 23, 42, 0.85)' }}
                        onClick={() => handleCopyUrl(img.id, img.url)}
                        title="Copy URL"
                      >
                        <i className={`bi ${copiedId === img.id ? 'bi-check-lg text-success' : 'bi-link-45deg'}`}></i>
                      </button>
                      <button
                        type="button"
                        className="avatar-library-delete-btn"
                        onClick={() => handleDelete('uploads/banners', img.id, 'match banner')}
                        title="Remove"
                      >
                        <i className="bi bi-trash-fill"></i>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Profile Banner Library */}
          {showProfileBanners && (
            <div className="card custom-card p-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <h5 className="m-0 text-white">Profile Banner Library</h5>
                  <small className="text-secondary">
                    Banners uploaded here are available for users to pick as their profile backgrounds.
                  </small>
                </div>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() => profileBannerFileRef.current?.click()}
                  disabled={profileBannerUploading}
                >
                  {profileBannerUploading ? (
                    <><span className="spinner-border spinner-border-sm me-1"></span>Uploading...</>
                  ) : (
                    <><i className="bi bi-cloud-upload-fill me-1"></i>Upload Profile Banner</>
                  )}
                </button>
                <input
                  ref={profileBannerFileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) =>
                    handleUpload(
                      e,
                      'uploads/profileBanners',
                      setProfileBannerUploading,
                      profileBannerFileRef,
                      'Profile banner added to library!'
                    )
                  }
                />
              </div>

              {profileBanners.length === 0 ? (
                <div className="text-center text-secondary py-4">
                  <i className="bi bi-image fs-2 d-block mb-2"></i>
                  No profile banners yet. Upload wide/landscape images for user profiles.
                </div>
              ) : (
                <div className="banner-library-admin-grid">
                  {profileBanners.map((img) => (
                    <div key={img.id} className="banner-library-admin-item position-relative">
                      <img src={img.url} alt="Profile Banner" />
                      <button
                        type="button"
                        className="avatar-library-delete-btn"
                        style={{ right: 34, background: 'rgba(15, 23, 42, 0.85)' }}
                        onClick={() => handleCopyUrl(img.id, img.url)}
                        title="Copy URL"
                      >
                        <i className={`bi ${copiedId === img.id ? 'bi-check-lg text-success' : 'bi-link-45deg'}`}></i>
                      </button>
                      <button
                        type="button"
                        className="avatar-library-delete-btn"
                        onClick={() => handleDelete('uploads/profileBanners', img.id, 'profile banner')}
                        title="Remove"
                      >
                        <i className="bi bi-trash-fill"></i>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminImageLibrary;
