import React, { useEffect, useState } from 'react';
import { ref, get, update } from 'firebase/database';
import { db } from '../../firebase';
import {
  Button,
  Card,
  Input,
  SearchField,
  Skeleton,
  Spinner,
  Table
} from '@heroui/react';
import { Save } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface UserItem {
  uid: string;
  displayName: string;
  email: string;
  leaderboardRank?: number;
  leaderboardDisplayEarnings?: number;
}

const AdminLeaderboard: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canEditWeights = canControl('leaderboard', 'editWeights');
  const canSave = canControl('leaderboard', 'save');
  const [users, setUsers] = useState<UserItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'users'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val()).map(([uid, val]: any) => ({
          uid,
          displayName: val.displayName || 'Player',
          email: val.email || 'N/A',
          leaderboardRank: val.leaderboardRank,
          leaderboardDisplayEarnings: val.leaderboardDisplayEarnings
        }));
        list.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setUsers(list);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleFieldChange = (
    uid: string,
    field: 'leaderboardRank' | 'leaderboardDisplayEarnings',
    value: string
  ) => {
    if (!canEditWeights) return;
    setUsers((prev) =>
      prev.map((u) => {
        if (u.uid === uid) {
          const parsed = value === '' ? undefined : parseFloat(value);
          return { ...u, [field]: parsed };
        }
        return u;
      })
    );
  };

  const handleSave = async () => {
    if (!canSave) return;
    if (!confirm('Save all leaderboard rank modifications?')) return;
    setSaving(true);
    const updates: any = {};

    users.forEach((u) => {
      updates[`users/${u.uid}/leaderboardRank`] =
        u.leaderboardRank != null && u.leaderboardRank > 0 ? u.leaderboardRank : null;
      updates[`users/${u.uid}/leaderboardDisplayEarnings`] =
        u.leaderboardDisplayEarnings != null && u.leaderboardDisplayEarnings >= 0
          ? u.leaderboardDisplayEarnings
          : null;
    });

    try {
      await update(ref(db), updates);
      alert('Leaderboard data updated successfully!');
      fetchUsers();
    } catch (err: any) {
      alert('Failed to save settings: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filtered = users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Rank Leaderboard
          </h1>
          <p className="text-sm text-muted">
            Assign featured podium ranks and display earnings shown on the player Hall of Fame.
          </p>
        </div>

        {canSave && (
          <Button variant="primary" onPress={handleSave} isDisabled={saving} className="gap-1.5">
            {saving ? <Spinner size="sm" color="current" /> : <Save className="size-4" />}
            {saving ? 'Saving...' : 'Save Rankings'}
          </Button>
        )}
      </div>

      <SearchField value={search} onChange={setSearch} aria-label="Search players" variant="secondary">
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Search players by name or email..." />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>

      {loading ? (
        <Skeleton className="h-72 rounded-3xl" />
      ) : (
        <Card variant="default" className="p-2">
          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="Leaderboard ranking editor">
                <Table.Header>
                  <Table.Column isRowHeader>Player Account</Table.Column>
                  <Table.Column>Leaderboard Rank (#)</Table.Column>
                  <Table.Column>Display Earnings (₹)</Table.Column>
                </Table.Header>
                <Table.Body
                  renderEmptyState={() => (
                    <div className="py-10 text-center text-sm text-muted">No players found.</div>
                  )}
                >
                  {filtered.map((u) => (
                    <Table.Row key={u.uid}>
                      <Table.Cell>
                        <div className="font-medium text-foreground">{u.displayName}</div>
                        <div className="text-xs text-muted">{u.email}</div>
                      </Table.Cell>
                      <Table.Cell>
                        <Input
                          variant="secondary"
                          type="number"
                          className="w-28"
                          disabled={!canEditWeights}
                          value={u.leaderboardRank ?? ''}
                          onChange={(e) =>
                            handleFieldChange(u.uid, 'leaderboardRank', e.target.value)
                          }
                          placeholder="e.g. 1"
                          min={1}
                        />
                      </Table.Cell>
                      <Table.Cell>
                        <Input
                          variant="secondary"
                          type="number"
                          className="w-40"
                          disabled={!canEditWeights}
                          value={u.leaderboardDisplayEarnings ?? ''}
                          onChange={(e) =>
                            handleFieldChange(u.uid, 'leaderboardDisplayEarnings', e.target.value)
                          }
                          placeholder="e.g. 5000"
                          min={0}
                        />
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        </Card>
      )}
    </div>
  );
};

export default AdminLeaderboard;
