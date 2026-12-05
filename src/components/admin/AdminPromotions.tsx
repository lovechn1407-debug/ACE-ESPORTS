import React, { useEffect, useState } from 'react';
import { ref, get, set, update, remove, push, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import {
  Alert,
  Button,
  Card,
  Chip,
  Input,
  Label,
  Modal,
  Skeleton,
  Spinner,
  Table,
  TextField
} from '@heroui/react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface Promotion {
  id: string;
  imageUrl: string;
  link?: string;
}

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';

const AdminPromotions: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canCreate = canControl('promotions', 'create');
  const canEdit = canControl('promotions', 'edit');
  const canDelete = canControl('promotions', 'delete');
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [link, setLink] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(null);

  const fetchPromotions = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'promotions'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val()).map(([id, val]: any) => ({
          id,
          ...val
        }));
        setPromotions(list);
      } else {
        setPromotions([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPromotions();
  }, []);

  const handleOpenAdd = () => {
    if (!canCreate) return;
    setEditId(null);
    setImageUrl('');
    setLink('');
    setImageFile(null);
    setMsg(null);
    setShowModal(true);
  };

  const handleOpenEdit = (promo: Promotion) => {
    if (!canEdit) return;
    setEditId(promo.id);
    setImageUrl(promo.imageUrl);
    setLink(promo.link || '');
    setImageFile(null);
    setMsg(null);
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!canDelete) return;
    if (!confirm('Are you sure you want to delete this promotion?')) return;
    try {
      await remove(ref(db, `promotions/${id}`));
      fetchPromotions();
    } catch (err: any) {
      alert('Delete failed: ' + err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim() && !imageFile && !editId) {
      setMsg({ text: 'Image URL or File Upload is required.', type: 'warning' });
      return;
    }

    setUploading(true);
    setMsg(null);
    let finalUrl = imageUrl.trim();

    try {
      if (imageFile) {
        const formData = new FormData();
        formData.append('image', imageFile);
        const resp = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
          method: 'POST',
          body: formData
        });
        const data = await resp.json();
        if (data.success) {
          finalUrl = data.data.url;
        } else {
          throw new Error(data.error?.message || 'ImgBB upload failed.');
        }
      }

      const promoData: any = {
        imageUrl: finalUrl,
        link: link.trim() || null
      };

      if (editId) {
        promoData.updatedAt = serverTimestamp();
        await update(ref(db, `promotions/${editId}`), promoData);
      } else {
        promoData.createdAt = serverTimestamp();
        const newRef = push(ref(db, 'promotions'));
        await set(newRef, promoData);
      }

      setShowModal(false);
      fetchPromotions();
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Saving failed.', type: 'danger' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Promotions Slider</h1>
          <p className="text-sm text-muted">Manage featured banners shown at the top of the player home screen.</p>
        </div>
        {canCreate && (
          <Button variant="primary" onPress={handleOpenAdd} className="gap-1.5">
            <Plus className="size-4" />
            Add Promotion
          </Button>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <Card variant="default" className="p-2">
          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="Promotions table">
                <Table.Header>
                  <Table.Column isRowHeader>Banner Preview</Table.Column>
                  <Table.Column>Redirect Link</Table.Column>
                  <Table.Column>Promo ID</Table.Column>
                  <Table.Column className="text-right">Actions</Table.Column>
                </Table.Header>
                <Table.Body
                  renderEmptyState={() => (
                    <div className="py-10 text-center text-sm text-muted">
                      No promotional banners uploaded yet.
                    </div>
                  )}
                >
                  {promotions.map((promo) => (
                    <Table.Row key={promo.id}>
                      <Table.Cell>
                        <img
                          src={promo.imageUrl}
                          alt="Promo slider"
                          className="h-14 w-28 rounded-lg object-cover"
                        />
                      </Table.Cell>
                      <Table.Cell>
                        {promo.link ? (
                          <a
                            href={promo.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-accent hover:underline"
                          >
                            <span className="max-w-xs truncate">{promo.link}</span>
                            <ExternalLink className="size-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-xs text-muted">No redirect link</span>
                        )}
                      </Table.Cell>
                      <Table.Cell>
                        <Chip size="sm" variant="soft" className="font-mono">
                          {promo.id}
                        </Chip>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex justify-end gap-2">
                          {canEdit && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="secondary"
                              onPress={() => handleOpenEdit(promo)}
                              aria-label="Edit promotion"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="danger-soft"
                              onPress={() => handleDelete(promo.id)}
                              aria-label="Delete promotion"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        </Card>
      )}

      <Modal isOpen={showModal} onOpenChange={(open) => !open && setShowModal(false)}>
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>{editId ? 'Edit Promotion' : 'Add New Promotion'}</Modal.Heading>
              </Modal.Header>
              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Modal.Body className="flex flex-col gap-4 pt-2">
                  {msg && (
                    <Alert status={msg.type}>
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description>{msg.text}</Alert.Description>
                      </Alert.Content>
                    </Alert>
                  )}

                  <TextField fullWidth>
                    <Label>Slide Image URL</Label>
                    <Input
                      variant="secondary"
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>

                  <TextField fullWidth>
                    <Label>Redirect Link (Optional)</Label>
                    <Input
                      variant="secondary"
                      type="url"
                      value={link}
                      onChange={(e) => setLink(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>

                  <div className="flex flex-col gap-1.5">
                    <Label>Or Upload Slide Image File</Label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-muted file:mr-3 file:rounded-xl file:border-0 file:bg-surface-secondary file:px-3 file:py-2 file:text-xs file:font-medium file:text-foreground hover:file:bg-default"
                    />
                  </div>
                </Modal.Body>
                <Modal.Footer>
                  <Button variant="secondary" onPress={() => setShowModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={uploading}>
                    {uploading ? <Spinner size="sm" color="current" /> : 'Save Promotion'}
                  </Button>
                </Modal.Footer>
              </form>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminPromotions;
