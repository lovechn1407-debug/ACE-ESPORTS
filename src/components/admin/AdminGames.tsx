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
  Switch,
  Table,
  TextField
} from '@heroui/react';
import { Gamepad2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { uploadImageOptimized } from '../../utils/uploadImage';

interface Game {
  id: string;
  name: string;
  imageUrl: string;
  hidden?: boolean;
}

const AdminGames: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canCreate = canControl('games', 'create');
  const canEdit = canControl('games', 'edit');
  const canDelete = canControl('games', 'delete');
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(null);

  const fetchGames = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'games'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val()).map(([id, val]: any) => ({
          id,
          ...val
        }));
        setGames(list);
      } else {
        setGames([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGames();
  }, []);

  const handleOpenAdd = () => {
    if (!canCreate) return;
    setEditId(null);
    setName('');
    setImageUrl('');
    setImageFile(null);
    setMsg(null);
    setShowModal(true);
  };

  const handleOpenEdit = (game: Game) => {
    if (!canEdit) return;
    setEditId(game.id);
    setName(game.name);
    setImageUrl(game.imageUrl);
    setImageFile(null);
    setMsg(null);
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!canDelete) return;
    if (!confirm('Are you sure you want to delete this game?')) return;
    try {
      await remove(ref(db, `games/${id}`));
      fetchGames();
    } catch (err: any) {
      alert('Delete failed: ' + err.message);
    }
  };

  const handleToggleVisible = async (game: Game, visible: boolean) => {
    if (!canEdit) return;
    try {
      await update(ref(db, `games/${game.id}`), { hidden: !visible });
      setGames((prev) =>
        prev.map((g) => (g.id === game.id ? { ...g, hidden: !visible } : g))
      );
    } catch (err: any) {
      alert('Update failed: ' + err.message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setMsg({ text: 'Game name is required.', type: 'warning' });
      return;
    }
    if (!imageUrl.trim() && !imageFile && !editId) {
      setMsg({ text: 'Image URL or Upload required.', type: 'warning' });
      return;
    }

    setUploading(true);
    setMsg(null);
    let finalUrl = imageUrl.trim();

    try {
      if (imageFile) {
        finalUrl = await uploadImageOptimized(imageFile, { maxDimension: 1280 });
      }

      const gameData: any = {
        name: name.trim(),
        imageUrl: finalUrl
      };

      if (editId) {
        gameData.updatedAt = serverTimestamp();
        await update(ref(db, `games/${editId}`), gameData);
      } else {
        gameData.createdAt = serverTimestamp();
        const newRef = push(ref(db, 'games'));
        await set(newRef, gameData);
      }

      setShowModal(false);
      fetchGames();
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
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Manage Games</h1>
          <p className="text-sm text-muted">Configure esport titles available for tournaments.</p>
        </div>
        {canCreate && (
          <Button variant="primary" onPress={handleOpenAdd} className="gap-1.5">
            <Plus className="size-4" />
            Add Game
          </Button>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <Card variant="default" className="p-2">
          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="Games catalog table">
                <Table.Header>
                  <Table.Column isRowHeader>Banner</Table.Column>
                  <Table.Column>Game Name</Table.Column>
                  <Table.Column>Game ID</Table.Column>
                  <Table.Column>Visible</Table.Column>
                  <Table.Column className="text-right">Actions</Table.Column>
                </Table.Header>
                <Table.Body
                  renderEmptyState={() => (
                    <div className="py-10 text-center text-sm text-muted">
                      No games configured yet. Click &ldquo;Add Game&rdquo; to create one.
                    </div>
                  )}
                >
                  {games.map((game) => (
                    <Table.Row key={game.id}>
                      <Table.Cell>
                        <img
                          src={game.imageUrl}
                          alt={game.name}
                          className="h-10 w-16 rounded-lg object-cover"
                        />
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex items-center gap-2 font-medium text-foreground">
                          <Gamepad2 className="size-4 text-muted" />
                          {game.name}
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        <Chip size="sm" variant="soft" className="font-mono">
                          {game.id}
                        </Chip>
                      </Table.Cell>
                      <Table.Cell>
                        <Switch
                          isSelected={!game.hidden}
                          isDisabled={!canEdit}
                          onChange={(val) => void handleToggleVisible(game, val)}
                          aria-label={`Toggle visibility for ${game.name}`}
                        >
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb />
                            </Switch.Control>
                          </Switch.Content>
                        </Switch>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex justify-end gap-2">
                          {canEdit && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="secondary"
                              onPress={() => handleOpenEdit(game)}
                              aria-label="Edit game"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              isIconOnly
                              size="sm"
                              variant="danger-soft"
                              onPress={() => handleDelete(game.id)}
                              aria-label="Delete game"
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
                <Modal.Heading>{editId ? 'Edit Game' : 'Add New Game'}</Modal.Heading>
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

                  <TextField isRequired fullWidth>
                    <Label>Game Name</Label>
                    <Input
                      variant="secondary"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Free Fire"
                    />
                  </TextField>

                  <TextField fullWidth>
                    <Label>Banner Image URL</Label>
                    <Input
                      variant="secondary"
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>

                  <div className="flex flex-col gap-1.5">
                    <Label>Or Upload Image File</Label>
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
                    {uploading ? <Spinner size="sm" color="current" /> : 'Save Game'}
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

export default AdminGames;
