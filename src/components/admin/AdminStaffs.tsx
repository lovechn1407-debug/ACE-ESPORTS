import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ref, set, update, onValue } from 'firebase/database';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { db, firebaseConfig } from '../../firebase';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Chip,
  Input,
  Label,
  Modal,
  Skeleton,
  Spinner,
  Table,
  TextField,
} from '@heroui/react';
import { Lock, Plus, ShieldCheck, ShieldOff, Unlock } from 'lucide-react';

interface StaffMember {
  uid: string;
  id: string;
  password?: string;
  accessibleMenus: string[];
  active: boolean;
  createdAt: number;
}

const MENU_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  games: 'Manage Games',
  promotions: 'Promotions Slider',
  tournaments: 'Manage Matches',
  lanTournaments: 'LAN Tournaments',
  score: 'Match Scores',
  leaderboard: 'Rank Leaderboard',
  users: 'Player Accounts',
  badges: 'Player Badges',
  imageLibrary: 'Image Library',
  earningZone: 'Earning Zone',
  withdrawals: 'Withdraw Requests',
  deposits: 'Deposit Requests',
  referrals: 'Referral Audits',
  notifications: 'Broadcast Alerts',
  analytics: 'Player Analytics',
  reports: 'Match Disputes',
  theme: 'Live Theme Editor',
  settings: 'Global Configs',
  staffs: 'Manage Staffs',
};

const AdminStaffs: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  const [staffs, setStaffs] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedStaffUid, setSelectedStaffUid] = useState('');

  const [staffIdInput, setStaffIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    if (!org) return;
    const staffsRef = ref(db, `organisations/${org}/staffs`);
    const unsubscribe = onValue(staffsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.entries(data).map(([uid, val]: any) => ({
          uid,
          ...val,
        }));
        setStaffs(list);
      } else {
        setStaffs([]);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [org]);

  const handleOpenCreate = () => {
    setEditMode(false);
    setSelectedStaffUid('');
    setStaffIdInput('');
    setPasswordInput('');
    setFeedback(null);
    const initPerms: Record<string, boolean> = {};
    Object.keys(MENU_LABELS).forEach((k) => {
      initPerms[k] = false;
    });
    setPermissions(initPerms);
    setShowModal(true);
  };

  const handleOpenEdit = (staff: StaffMember) => {
    setEditMode(true);
    setSelectedStaffUid(staff.uid);
    setStaffIdInput(staff.id);
    setPasswordInput(staff.password || '');
    setFeedback(null);
    const initPerms: Record<string, boolean> = {};
    Object.keys(MENU_LABELS).forEach((k) => {
      initPerms[k] = (staff.accessibleMenus || []).includes(k);
    });
    setPermissions(initPerms);
    setShowModal(true);
  };

  const handleToggleActive = async (staff: StaffMember) => {
    if (!org) return;
    setFeedback(null);
    try {
      const staffRef = ref(db, `organisations/${org}/staffs/${staff.uid}`);
      await update(staffRef, { active: !staff.active });
      setFeedback({
        status: 'success',
        text: `@${staff.id} status updated to ${!staff.active ? 'Active' : 'Suspended'}.`,
      });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to update staff status: ' + err.message });
    }
  };

  const handleCheckboxChange = (menuKey: string, checked: boolean) => {
    setPermissions((prev) => ({
      ...prev,
      [menuKey]: checked,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;

    const finalStaffId = staffIdInput.trim().toLowerCase();
    if (!finalStaffId) {
      setFeedback({ status: 'danger', text: 'Staff ID is required.' });
      return;
    }

    if (!editMode && staffs.some((s) => s.id === finalStaffId)) {
      setFeedback({
        status: 'danger',
        text: 'Staff ID username already exists. Please choose a different one.',
      });
      return;
    }

    if (!passwordInput.trim() || passwordInput.trim().length < 6) {
      setFeedback({
        status: 'danger',
        text: 'Password is required and must be at least 6 characters.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const selectedMenus = Object.keys(permissions).filter((k) => permissions[k]);

    try {
      if (editMode) {
        const staffRef = ref(db, `organisations/${org}/staffs/${selectedStaffUid}`);
        await update(staffRef, {
          password: passwordInput.trim(),
          accessibleMenus: selectedMenus,
        });
        setFeedback({ status: 'success', text: 'Staff permissions updated successfully!' });
      } else {
        const staffEmail = `${finalStaffId}@${org}.esports.com`;
        const secondaryApp = initializeApp(firebaseConfig, 'SecondaryAuthApp');
        const secondaryAuth = getAuth(secondaryApp);

        let newUid = '';
        try {
          const cred = await createUserWithEmailAndPassword(
            secondaryAuth,
            staffEmail,
            passwordInput.trim()
          );
          newUid = cred.user.uid;
        } catch (authErr: any) {
          if (authErr.code === 'auth/email-already-in-use') {
            throw new Error('Staff Auth account already exists for this username.');
          }
          throw authErr;
        } finally {
          await deleteApp(secondaryApp);
        }

        const staffRef = ref(db, `organisations/${org}/staffs/${newUid}`);
        await set(staffRef, {
          id: finalStaffId,
          password: passwordInput.trim(),
          accessibleMenus: selectedMenus,
          active: true,
          createdAt: Date.now(),
        });
        setFeedback({ status: 'success', text: 'Staff account created successfully!' });
      }
      setShowModal(false);
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to save staff: ' + err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Staff Management</h1>
          <p className="text-sm text-muted">
            Create scoped staff credentials and control access across admin sections.
          </p>
        </div>
        <Button variant="primary" size="sm" onPress={handleOpenCreate}>
          <Plus size={16} />
          Create Staff
        </Button>
      </div>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <Card>
          <Card.Content className="p-0 sm:p-2">
            <Table variant="secondary">
              <Table.ScrollContainer>
                <Table.Content aria-label="Staff members table">
                  <Table.Header>
                    <Table.Column isRowHeader>Staff ID</Table.Column>
                    <Table.Column>Menu Access Permissions</Table.Column>
                    <Table.Column>Status</Table.Column>
                    <Table.Column className="text-right">Actions</Table.Column>
                  </Table.Header>
                  <Table.Body
                    renderEmptyState={() => (
                      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                        <ShieldOff size={28} />
                        <p className="text-sm">No staff accounts created yet.</p>
                      </div>
                    )}
                  >
                    {staffs.map((staff) => (
                      <Table.Row key={staff.uid}>
                        <Table.Cell className="font-mono font-semibold text-accent">
                          @{staff.id}
                        </Table.Cell>
                        <Table.Cell>
                          <div className="flex max-w-md flex-wrap gap-1.5">
                            {staff.accessibleMenus && staff.accessibleMenus.length > 0 ? (
                              staff.accessibleMenus.map((menu) => (
                                <Chip key={menu} variant="soft" size="sm">
                                  {MENU_LABELS[menu] || menu}
                                </Chip>
                              ))
                            ) : (
                              <span className="text-xs text-muted">No menus permitted</span>
                            )}
                          </div>
                        </Table.Cell>
                        <Table.Cell>
                          <Chip
                            color={staff.active ? 'success' : 'danger'}
                            variant="soft"
                            size="sm"
                          >
                            {staff.active ? 'Active' : 'Suspended'}
                          </Chip>
                        </Table.Cell>
                        <Table.Cell>
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              onPress={() => handleOpenEdit(staff)}
                            >
                              <ShieldCheck size={14} />
                              Edit Rules
                            </Button>
                            <Button
                              variant={staff.active ? 'danger-soft' : 'primary'}
                              size="sm"
                              onPress={() => handleToggleActive(staff)}
                            >
                              {staff.active ? <Lock size={14} /> : <Unlock size={14} />}
                              {staff.active ? 'Suspend' : 'Activate'}
                            </Button>
                          </div>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </Card.Content>
        </Card>
      )}

      <Modal isOpen={showModal} onOpenChange={(open) => !open && setShowModal(false)}>
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-2xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>
                  {editMode ? 'Edit Staff Rules' : 'Create Staff Member'}
                </Modal.Heading>
              </Modal.Header>
              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Modal.Body className="space-y-5 pt-2">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField isRequired isDisabled={editMode} fullWidth>
                      <Label>Staff Username / ID</Label>
                      <Input
                        variant="secondary"
                        value={staffIdInput}
                        onChange={(e) => setStaffIdInput(e.target.value)}
                        placeholder="e.g. support_john"
                      />
                    </TextField>

                    <TextField isRequired fullWidth>
                      <Label>Password (min 6 characters)</Label>
                      <Input
                        variant="secondary"
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Enter password"
                        minLength={6}
                      />
                    </TextField>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-sm font-medium text-foreground">Configure Accessible Menus</p>
                    <Card variant="secondary">
                      <Card.Content className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-3">
                        {Object.entries(MENU_LABELS).map(([key, label]) => (
                          <Checkbox
                            key={key}
                            isSelected={Boolean(permissions[key])}
                            onChange={(checked) => handleCheckboxChange(key, checked)}
                          >
                            <Checkbox.Control>
                              <Checkbox.Indicator />
                            </Checkbox.Control>
                            <Checkbox.Content>
                              <Label className="text-xs font-normal text-foreground">{label}</Label>
                            </Checkbox.Content>
                          </Checkbox>
                        ))}
                      </Card.Content>
                    </Card>
                  </div>
                </Modal.Body>
                <Modal.Footer className="gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onPress={() => setShowModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={saving}>
                    {saving && <Spinner size="sm" color="current" />}
                    {saving ? 'Saving...' : 'Confirm'}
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

export default AdminStaffs;
