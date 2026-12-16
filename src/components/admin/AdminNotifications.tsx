import React, { useEffect, useRef, useState } from 'react';
import { ref, get, push, set, remove, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import {
  Alert,
  Button,
  Card,
  Chip,
  Input,
  Label,
  ListBox,
  Spinner,
  Table,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react';
import { Bell, Globe, History, Lock, Send, Trash2, Upload, UserCheck, X } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { getCurrentOrg } from '../../firebase-database-wrapper';
import { dispatchServerPushNotification } from '../../utils/pushNotifications';
import { uploadImageOptimized } from '../../utils/uploadImage';

interface NotificationLog {
  id: string;
  title: string;
  message: string;
  imageUrl?: string;
  timestamp?: number;
  sentByMaster?: boolean;
}

interface UserListItem {
  uid: string;
  displayName: string;
  email: string;
}

const AdminNotifications: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canSendGlobal = canControl('notifications', 'sendGlobal');
  const canSendIndividual = canControl('notifications', 'sendIndividual');

  const [activeTab, setActiveTab] = useState<'global' | 'individual'>(() =>
    !canSendGlobal && canSendIndividual ? 'individual' : 'global'
  );

  const [globalTitle, setGlobalTitle] = useState('');
  const [globalMsg, setGlobalMsg] = useState('');
  const [globalImageUrl, setGlobalImageUrl] = useState('');
  const [globalFile, setGlobalFile] = useState<File | null>(null);
  const [globalLoading, setGlobalLoading] = useState(false);

  const [indTitle, setIndTitle] = useState('');
  const [indMsg, setIndMsg] = useState('');
  const [indImageUrl, setIndImageUrl] = useState('');
  const [indFile, setIndFile] = useState<File | null>(null);
  const [selectedUserUid, setSelectedUserUid] = useState('');
  const [indLoading, setIndLoading] = useState(false);

  const [users, setUsers] = useState<UserListItem[]>([]);
  const [userSearch, setUserSearch] = useState('');

  const [history, setHistory] = useState<NotificationLog[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);

  const globalFileRef = useRef<HTMLInputElement>(null);
  const indFileRef = useRef<HTMLInputElement>(null);

  const fetchGlobalHistory = async () => {
    setHistoryLoading(true);
    try {
      const snap = await get(ref(db, 'notifications'));
      if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
        const list: NotificationLog[] = Object.entries(snap.val())
          .filter(([, val]) => Boolean(val && typeof val === 'object'))
          .map(([id, val]: any) => ({
            id,
            title: String(val.title ?? 'Announcement'),
            message: String(val.message ?? ''),
            imageUrl: typeof val.imageUrl === 'string' ? val.imageUrl : undefined,
            timestamp: typeof val.timestamp === 'number' ? val.timestamp : undefined,
            sentByMaster: Boolean(val.sentByMaster),
          }));
        list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setHistory(list);
      } else {
        setHistory([]);
      }
    } catch (err) {
      console.error('Error fetching notification history:', err);
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const snap = await get(ref(db, 'users'));
      if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
        const list: UserListItem[] = Object.entries(snap.val())
          .filter(([, val]) => Boolean(val && typeof val === 'object'))
          .map(([uid, val]: any) => ({
            uid: String(uid),
            displayName: String(val.displayName || 'Player'),
            email: String(val.email || 'N/A'),
          }));
        setUsers(list);
      } else {
        setUsers([]);
      }
    } catch (err) {
      console.error('Error loading users list:', err);
    }
  };

  useEffect(() => {
    fetchGlobalHistory();
    fetchUsers();
  }, []);

  const handleUploadImage = (file: File): Promise<string> =>
    uploadImageOptimized(file, { maxDimension: 1440 });

  const handleSendGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSendGlobal) return;
    setFeedback(null);
    if (!globalTitle.trim() || !globalMsg.trim()) {
      setFeedback({ status: 'danger', text: 'Title and Message details are required.' });
      return;
    }
    setGlobalLoading(true);
    try {
      let finalImgUrl = globalImageUrl.trim();
      if (globalFile) {
        finalImgUrl = await handleUploadImage(globalFile);
      }

      const titleClean = globalTitle.trim();
      const msgClean = globalMsg.trim();
      const orgSlug = getCurrentOrg() || 'default';

      const newRef = push(ref(db, 'notifications'));
      await set(newRef, {
        title: titleClean,
        message: msgClean,
        imageUrl: finalImgUrl || null,
        timestamp: serverTimestamp(),
      });

      const pushRes = await dispatchServerPushNotification({
        targetType: 'org',
        org: orgSlug,
        title: titleClean,
        body: msgClean,
        imageUrl: finalImgUrl || undefined,
        url: `/${orgSlug}`,
      });

      const pushSuffix =
        pushRes.configured && pushRes.sentCount > 0
          ? ` (Push delivered to ${pushRes.sentCount} device${pushRes.sentCount === 1 ? '' : 's'})`
          : '';
      setFeedback({
        status: 'success',
        text: `Global notification broadcasted successfully!${pushSuffix}`,
      });
      setGlobalTitle('');
      setGlobalMsg('');
      setGlobalImageUrl('');
      setGlobalFile(null);
      if (globalFileRef.current) globalFileRef.current.value = '';
      fetchGlobalHistory();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Broadcast failed: ' + err.message });
    } finally {
      setGlobalLoading(false);
    }
  };

  const handleSendIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSendIndividual) return;
    setFeedback(null);
    if (!selectedUserUid) {
      setFeedback({ status: 'danger', text: 'Please select a target player from the search results.' });
      return;
    }
    if (!indTitle.trim() || !indMsg.trim()) {
      setFeedback({ status: 'danger', text: 'Title and Message details are required.' });
      return;
    }
    setIndLoading(true);
    try {
      let finalImgUrl = indImageUrl.trim();
      if (indFile) {
        finalImgUrl = await handleUploadImage(indFile);
      }

      const titleClean = indTitle.trim();
      const msgClean = indMsg.trim();
      const orgSlug = getCurrentOrg() || 'default';

      const userNotifRef = push(ref(db, `users/${selectedUserUid}/notifications`));
      await set(userNotifRef, {
        title: titleClean,
        message: msgClean,
        imageUrl: finalImgUrl || null,
        timestamp: serverTimestamp(),
      });

      const pushRes = await dispatchServerPushNotification({
        targetType: 'user',
        org: orgSlug,
        targetUid: selectedUserUid,
        title: titleClean,
        body: msgClean,
        imageUrl: finalImgUrl || undefined,
        url: `/${orgSlug}`,
      });

      const pushSuffix =
        pushRes.configured && pushRes.sentCount > 0
          ? ` (Push delivered to ${pushRes.sentCount} device${pushRes.sentCount === 1 ? '' : 's'})`
          : '';
      setFeedback({
        status: 'success',
        text: `Individual notification delivered successfully!${pushSuffix}`,
      });
      setIndTitle('');
      setIndMsg('');
      setIndImageUrl('');
      setIndFile(null);
      setSelectedUserUid('');
      setUserSearch('');
      if (indFileRef.current) indFileRef.current.value = '';
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Delivery failed: ' + err.message });
    } finally {
      setIndLoading(false);
    }
  };

  const handleDeleteBroadcast = async (id: string) => {
    if (!canSendGlobal) return;
    const target = history.find((item) => item.id === id);
    if (target?.sentByMaster) {
      setFeedback({
        status: 'danger',
        text: 'Notifications sent by Master Host are locked and cannot be deleted by admins.',
      });
      return;
    }
    if (!confirm('Remove this broadcast notification from history?')) return;
    try {
      await remove(ref(db, `notifications/${id}`));
      setFeedback({ status: 'success', text: 'Broadcast removed from feed.' });
      fetchGlobalHistory();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Delete failed: ' + err.message });
    }
  };

  const searchLower = userSearch.trim().toLowerCase();
  const filteredUsers = searchLower
    ? users
        .filter(
          (u) =>
            u.displayName.toLowerCase().includes(searchLower) ||
            u.email.toLowerCase().includes(searchLower) ||
            u.uid.toLowerCase().includes(searchLower)
        )
        .slice(0, 6)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Announcements &amp; Alerts
          </h1>
          <p className="text-sm text-muted">
            Broadcast organization-wide announcements or send targeted alerts to individual players.
          </p>
        </div>

        <Tabs
          selectedKey={activeTab}
          onSelectionChange={(key) => {
            if (!key) return;
            setActiveTab(String(key) as 'global' | 'individual');
            setFeedback(null);
          }}
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Notification delivery mode">
              <Tabs.Tab id="global">
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <Globe size={15} />
                  Global Broadcaster
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab id="individual">
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <UserCheck size={15} />
                  Individual Alert
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </div>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          {activeTab === 'global' ? (
            <Card>
              <Card.Header>
                <Card.Title className="flex items-center gap-2">
                  <Bell size={17} className="text-accent" />
                  Broadcast Global Notification
                </Card.Title>
                <Card.Description>
                  Appears in the notification feed for all registered users.
                </Card.Description>
              </Card.Header>
              <Card.Content>
                <form onSubmit={handleSendGlobal} className="space-y-4">
                  <TextField isRequired fullWidth>
                    <Label>Alert Title</Label>
                    <Input
                      variant="secondary"
                      value={globalTitle}
                      onChange={(e) => setGlobalTitle(e.target.value)}
                      placeholder="e.g. Server Maintenance Scheduled"
                    />
                  </TextField>

                  <TextField isRequired fullWidth>
                    <Label>Message Details</Label>
                    <TextArea
                      variant="secondary"
                      rows={4}
                      value={globalMsg}
                      onChange={(e) => setGlobalMsg(e.target.value)}
                      placeholder="Write message content here..."
                    />
                  </TextField>

                  <TextField fullWidth>
                    <Label>Banner Image URL (Optional)</Label>
                    <Input
                      variant="secondary"
                      type="text"
                      value={globalImageUrl}
                      onChange={(e) => setGlobalImageUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Upload size={14} className="text-muted" />
                      Or Upload Banner File
                    </label>
                    <input
                      ref={globalFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => setGlobalFile(e.target.files?.[0] || null)}
                      className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-default/80"
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isDisabled={globalLoading || !canSendGlobal}
                  >
                    {globalLoading ? <Spinner size="sm" color="current" /> : <Send size={15} />}
                    {globalLoading ? 'Broadcasting...' : 'Broadcast Alert'}
                  </Button>
                </form>
              </Card.Content>
            </Card>
          ) : (
            <Card>
              <Card.Header>
                <Card.Title className="flex items-center gap-2">
                  <UserCheck size={17} className="text-accent" />
                  Send Individual Alert
                </Card.Title>
                <Card.Description>
                  Deliver a direct inbox alert to a specific player account.
                </Card.Description>
              </Card.Header>
              <Card.Content>
                <form onSubmit={handleSendIndividual} className="space-y-4">
                  <div className="space-y-2">
                    <TextField isRequired fullWidth>
                      <Label>Target Player Search</Label>
                      <Input
                        variant="secondary"
                        value={userSearch}
                        onChange={(e) => {
                          setUserSearch(e.target.value);
                          if (selectedUserUid) setSelectedUserUid('');
                        }}
                        placeholder="Search by name, email or UID..."
                      />
                    </TextField>

                    {selectedUserUid && (
                      <div className="flex items-center gap-2">
                        <Chip color="success" variant="soft" size="sm">
                          Selected UID: {selectedUserUid}
                        </Chip>
                        <Button
                          type="button"
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 min-w-6"
                          aria-label="Clear selected player"
                          onPress={() => {
                            setSelectedUserUid('');
                            setUserSearch('');
                          }}
                        >
                          <X size={13} />
                        </Button>
                      </div>
                    )}

                    {searchLower && !selectedUserUid && (
                      <Card variant="secondary">
                        <Card.Content className="p-2">
                          {filteredUsers.length > 0 ? (
                            <ListBox
                              aria-label="Matching players"
                              selectionMode="single"
                              selectedKeys={selectedUserUid ? new Set([selectedUserUid]) : new Set()}
                              onSelectionChange={(keys) => {
                                if (keys === 'all') return;
                                const uid = String(Array.from(keys)[0] || '');
                                const picked = filteredUsers.find((u) => u.uid === uid);
                                if (picked) {
                                  setSelectedUserUid(picked.uid);
                                  setUserSearch(`${picked.displayName} (${picked.email})`);
                                }
                              }}
                            >
                              {filteredUsers.map((u) => (
                                <ListBox.Item key={u.uid} id={u.uid} textValue={u.displayName}>
                                  <div className="flex flex-col">
                                    <span className="text-sm font-medium text-foreground">
                                      {u.displayName}
                                    </span>
                                    <span className="text-xs text-muted">
                                      {u.email} · {u.uid}
                                    </span>
                                  </div>
                                </ListBox.Item>
                              ))}
                            </ListBox>
                          ) : (
                            <p className="px-3 py-2 text-xs text-muted">No players found.</p>
                          )}
                        </Card.Content>
                      </Card>
                    )}
                  </div>

                  <TextField isRequired fullWidth>
                    <Label>Alert Title</Label>
                    <Input
                      variant="secondary"
                      value={indTitle}
                      onChange={(e) => setIndTitle(e.target.value)}
                      placeholder="e.g. Deposit Completed Successfully"
                    />
                  </TextField>

                  <TextField isRequired fullWidth>
                    <Label>Message Details</Label>
                    <TextArea
                      variant="secondary"
                      rows={4}
                      value={indMsg}
                      onChange={(e) => setIndMsg(e.target.value)}
                      placeholder="Write message content here..."
                    />
                  </TextField>

                  <TextField fullWidth>
                    <Label>Attached Image URL (Optional)</Label>
                    <Input
                      variant="secondary"
                      type="text"
                      value={indImageUrl}
                      onChange={(e) => setIndImageUrl(e.target.value)}
                      placeholder="https://..."
                    />
                  </TextField>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                      <Upload size={14} className="text-muted" />
                      Or Upload File Image
                    </label>
                    <input
                      ref={indFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => setIndFile(e.target.files?.[0] || null)}
                      className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-default/80"
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isDisabled={indLoading || !canSendIndividual}
                  >
                    {indLoading ? <Spinner size="sm" color="current" /> : <Send size={15} />}
                    {indLoading ? 'Sending Alert...' : 'Send Alert'}
                  </Button>
                </form>
              </Card.Content>
            </Card>
          )}
        </div>

        <div className="lg:col-span-6">
          <Card>
            <Card.Header>
              <Card.Title className="flex items-center gap-2">
                <History size={17} className="text-accent" />
                Broadcast History Logs
              </Card.Title>
              <Card.Description>
                Most recent global announcements sent to players.
              </Card.Description>
            </Card.Header>
            <Card.Content>
              {historyLoading ? (
                <div className="flex justify-center py-12">
                  <Spinner size="lg" />
                </div>
              ) : history.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                  <History size={28} />
                  <p className="text-sm">No announcements broadcasted yet.</p>
                </div>
              ) : (
                <Table variant="secondary">
                  <Table.ScrollContainer className="max-h-[440px]">
                    <Table.Content aria-label="Broadcast history logs">
                      <Table.Header>
                        <Table.Column>Time</Table.Column>
                        <Table.Column isRowHeader>Title</Table.Column>
                        <Table.Column>Details</Table.Column>
                        {canSendGlobal && <Table.Column className="text-right">Action</Table.Column>}
                      </Table.Header>
                      <Table.Body>
                        {history.map((h) => (
                          <Table.Row key={h.id}>
                            <Table.Cell className="whitespace-nowrap text-xs text-muted">
                              {h.timestamp
                                ? new Date(h.timestamp).toLocaleDateString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                  })
                                : 'N/A'}
                            </Table.Cell>
                            <Table.Cell className="font-medium text-foreground">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{h.title}</span>
                                {h.sentByMaster && (
                                  <Chip size="sm" variant="soft" color="warning">
                                    Host
                                  </Chip>
                                )}
                              </div>
                            </Table.Cell>
                            <Table.Cell>
                              <span
                                className="block max-w-[180px] truncate text-xs text-muted"
                                title={h.message}
                              >
                                {h.message}
                              </span>
                            </Table.Cell>
                            {canSendGlobal && (
                              <Table.Cell className="text-right">
                                {h.sentByMaster ? (
                                  <Chip size="sm" variant="soft" color="default">
                                    <Lock size={11} className="mr-1 text-warning" />
                                    Locked
                                  </Chip>
                                ) : (
                                  <Button
                                    isIconOnly
                                    size="sm"
                                    variant="danger-soft"
                                    aria-label={`Delete ${h.title}`}
                                    onPress={() => handleDeleteBroadcast(h.id)}
                                  >
                                    <Trash2 size={13} />
                                  </Button>
                                )}
                              </Table.Cell>
                            )}
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              )}
            </Card.Content>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default AdminNotifications;
