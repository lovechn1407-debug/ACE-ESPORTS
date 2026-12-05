import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ref, set, update, onValue } from 'firebase/database';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { db, firebaseConfig } from '../../firebase';
import {
  ADMIN_MENU_DEFINITIONS,
  MENU_LABELS,
  buildAllControlsForMenu,
  normalizeStaffControlPermissions,
  useAdminPermissions,
  type ControlPermissionsMap,
} from '../../contexts/AdminPermissionsContext';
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
import { ChevronDown, ChevronRight, Lock, Plus, ShieldCheck, ShieldOff, Unlock } from 'lucide-react';

interface StaffMember {
  uid: string;
  id: string;
  password?: string;
  accessibleMenus: string[];
  controlPermissions?: ControlPermissionsMap;
  active: boolean;
  createdAt: number;
}

const AdminStaffs: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  const { canControl } = useAdminPermissions();
  const canCreate = canControl('staffs', 'create');
  const canEdit = canControl('staffs', 'edit');
  const canToggleStatus = canControl('staffs', 'toggleStatus');

  const [staffs, setStaffs] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedStaffUid, setSelectedStaffUid] = useState('');

  const [staffIdInput, setStaffIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [menuPermissions, setMenuPermissions] = useState<Record<string, boolean>>({});
  const [controlPermissions, setControlPermissions] = useState<ControlPermissionsMap>({});
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({});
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
    if (!canCreate) return;
    setEditMode(false);
    setSelectedStaffUid('');
    setStaffIdInput('');
    setPasswordInput('');
    setFeedback(null);
    const initMenus: Record<string, boolean> = {};
    ADMIN_MENU_DEFINITIONS.forEach((m) => {
      initMenus[m.id] = false;
    });
    setMenuPermissions(initMenus);
    setControlPermissions(normalizeStaffControlPermissions([], {}));
    setExpandedMenus({});
    setShowModal(true);
  };

  const handleOpenEdit = (staff: StaffMember) => {
    if (!canEdit) return;
    setEditMode(true);
    setSelectedStaffUid(staff.uid);
    setStaffIdInput(staff.id);
    setPasswordInput(staff.password || '');
    setFeedback(null);
    const activeMenus = staff.accessibleMenus || [];
    const initMenus: Record<string, boolean> = {};
    const initExpanded: Record<string, boolean> = {};
    ADMIN_MENU_DEFINITIONS.forEach((m) => {
      const enabled = activeMenus.includes(m.id);
      initMenus[m.id] = enabled;
      if (enabled) initExpanded[m.id] = true;
    });
    setMenuPermissions(initMenus);
    setControlPermissions(normalizeStaffControlPermissions(activeMenus, staff.controlPermissions));
    setExpandedMenus(initExpanded);
    setShowModal(true);
  };

  const handleToggleActive = async (staff: StaffMember) => {
    if (!org || !canToggleStatus) return;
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

  const handleMenuToggle = (menuId: string, checked: boolean) => {
    setMenuPermissions((prev) => ({
      ...prev,
      [menuId]: checked,
    }));
    setControlPermissions((prev) => ({
      ...prev,
      [menuId]: buildAllControlsForMenu(menuId, checked),
    }));
    if (checked) {
      setExpandedMenus((prev) => ({ ...prev, [menuId]: true }));
    }
  };

  const handleControlToggle = (menuId: string, controlId: string, checked: boolean) => {
    setControlPermissions((prev) => ({
      ...prev,
      [menuId]: {
        ...(prev[menuId] || {}),
        [controlId]: checked,
      },
    }));
    // Enabling any control inside a disabled menu automatically grants access to that menu
    if (checked) {
      setMenuPermissions((prev) => ({ ...prev, [menuId]: true }));
    }
  };

  const handleSetAllControlsForMenu = (menuId: string, enabled: boolean) => {
    setControlPermissions((prev) => ({
      ...prev,
      [menuId]: buildAllControlsForMenu(menuId, enabled),
    }));
    if (enabled) {
      setMenuPermissions((prev) => ({ ...prev, [menuId]: true }));
      setExpandedMenus((prev) => ({ ...prev, [menuId]: true }));
    }
  };

  const handleToggleAllMenus = (enabled: boolean) => {
    const nextMenus: Record<string, boolean> = {};
    const nextControls: ControlPermissionsMap = {};
    const nextExpanded: Record<string, boolean> = {};
    ADMIN_MENU_DEFINITIONS.forEach((m) => {
      nextMenus[m.id] = enabled;
      nextControls[m.id] = buildAllControlsForMenu(m.id, enabled);
      nextExpanded[m.id] = enabled;
    });
    setMenuPermissions(nextMenus);
    setControlPermissions(nextControls);
    setExpandedMenus(nextExpanded);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;
    if (editMode && !canEdit) return;
    if (!editMode && !canCreate) return;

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
    const selectedMenus = Object.keys(menuPermissions).filter((k) => menuPermissions[k]);
    const sanitizedControls = normalizeStaffControlPermissions(selectedMenus, controlPermissions);

    try {
      if (editMode) {
        const staffRef = ref(db, `organisations/${org}/staffs/${selectedStaffUid}`);
        await update(staffRef, {
          password: passwordInput.trim(),
          accessibleMenus: selectedMenus,
          controlPermissions: sanitizedControls,
        });
        setFeedback({ status: 'success', text: 'Staff menu & control permissions updated successfully!' });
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
          controlPermissions: sanitizedControls,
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
            Create scoped staff credentials and configure per-menu &amp; per-control permissions.
          </p>
        </div>
        {canCreate && (
          <Button variant="primary" size="sm" onPress={handleOpenCreate}>
            <Plus size={16} />
            Create Staff
          </Button>
        )}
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
                    <Table.Column>Menu &amp; Control Access</Table.Column>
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
                          <div className="flex max-w-lg flex-wrap gap-1.5">
                            {staff.accessibleMenus && staff.accessibleMenus.length > 0 ? (
                              staff.accessibleMenus.map((menu) => {
                                const def = ADMIN_MENU_DEFINITIONS.find((m) => m.id === menu);
                                const ctrlMap = staff.controlPermissions?.[menu];
                                const totalCount = def?.controls.length || 0;
                                const enabledCount =
                                  def && ctrlMap
                                    ? def.controls.filter((c) => Boolean(ctrlMap[c.id])).length
                                    : totalCount;
                                const suffix =
                                  def && ctrlMap && enabledCount < totalCount
                                    ? ` (${enabledCount}/${totalCount})`
                                    : '';

                                return (
                                  <Chip key={menu} variant="soft" size="sm">
                                    {MENU_LABELS[menu] || menu}
                                    {suffix}
                                  </Chip>
                                );
                              })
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
                            {canEdit && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onPress={() => handleOpenEdit(staff)}
                              >
                                <ShieldCheck size={14} />
                                Edit Rules
                              </Button>
                            )}
                            {canToggleStatus && (
                              <Button
                                variant={staff.active ? 'danger-soft' : 'primary'}
                                size="sm"
                                onPress={() => handleToggleActive(staff)}
                              >
                                {staff.active ? <Lock size={14} /> : <Unlock size={14} />}
                                {staff.active ? 'Suspend' : 'Activate'}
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
          </Card.Content>
        </Card>
      )}

      <Modal isOpen={showModal} onOpenChange={(open) => !open && setShowModal(false)}>
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-3xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>
                  {editMode ? 'Edit Staff Menu & Control Rules' : 'Create Staff Member'}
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

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Accessible Menus &amp; Individual Panel Controls
                        </p>
                        <p className="text-xs text-muted">
                          Enable a menu, then check or uncheck the exact controls allowed inside that panel.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onPress={() => handleToggleAllMenus(true)}
                        >
                          Grant All
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="tertiary"
                          onPress={() => handleToggleAllMenus(false)}
                        >
                          Clear All
                        </Button>
                      </div>
                    </div>

                    <Card variant="secondary" className="p-0 overflow-hidden">
                      <Card.Content className="gap-0 divide-y divide-separator p-0">
                        {ADMIN_MENU_DEFINITIONS.map((menu) => {
                          const isMenuEnabled = Boolean(menuPermissions[menu.id]);
                          const menuCtrls = controlPermissions[menu.id] || {};
                          const enabledCtrlCount = menu.controls.filter((c) => Boolean(menuCtrls[c.id])).length;
                          const isExpanded = Boolean(expandedMenus[menu.id]);

                          return (
                            <div
                              key={menu.id}
                              className={`px-3.5 py-2.5 transition-colors ${
                                isMenuEnabled ? 'bg-surface-tertiary/45' : ''
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <Button
                                    type="button"
                                    isIconOnly
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 min-w-7"
                                    aria-label={isExpanded ? 'Collapse controls' : 'Expand controls'}
                                    onPress={() =>
                                      setExpandedMenus((prev) => ({
                                        ...prev,
                                        [menu.id]: !prev[menu.id],
                                      }))
                                    }
                                  >
                                    {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                  </Button>

                                  <Checkbox
                                    variant="secondary"
                                    isSelected={isMenuEnabled}
                                    onChange={(checked) => handleMenuToggle(menu.id, checked)}
                                  >
                                    <Checkbox.Content className="gap-2.5">
                                      <Checkbox.Control>
                                        <Checkbox.Indicator />
                                      </Checkbox.Control>
                                      <Label className="text-sm font-medium text-foreground">
                                        {menu.label}
                                      </Label>
                                    </Checkbox.Content>
                                  </Checkbox>

                                  <Chip size="sm" variant="soft" color="default">
                                    {menu.group}
                                  </Chip>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <Chip
                                    size="sm"
                                    variant="soft"
                                    color={
                                      !isMenuEnabled
                                        ? 'default'
                                        : enabledCtrlCount === menu.controls.length
                                          ? 'success'
                                          : 'warning'
                                    }
                                  >
                                    {isMenuEnabled
                                      ? `${enabledCtrlCount}/${menu.controls.length} controls`
                                      : 'Hidden'}
                                  </Chip>
                                  {isMenuEnabled && (
                                    <>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 px-2 text-xs"
                                        onPress={() => handleSetAllControlsForMenu(menu.id, true)}
                                      >
                                        All
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 px-2 text-xs text-muted"
                                        onPress={() => handleSetAllControlsForMenu(menu.id, false)}
                                      >
                                        View Only
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="mt-2.5 border-t border-separator/60 pt-2.5 pl-9">
                                  <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {menu.controls.map((ctrl) => (
                                      <Checkbox
                                        key={ctrl.id}
                                        variant="secondary"
                                        isSelected={Boolean(menuCtrls[ctrl.id])}
                                        onChange={(checked) =>
                                          handleControlToggle(menu.id, ctrl.id, checked)
                                        }
                                      >
                                        <Checkbox.Content className="gap-2">
                                          <Checkbox.Control>
                                            <Checkbox.Indicator />
                                          </Checkbox.Control>
                                          <Label className="text-xs font-normal text-foreground/90">
                                            {ctrl.label}
                                          </Label>
                                        </Checkbox.Content>
                                      </Checkbox>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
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
