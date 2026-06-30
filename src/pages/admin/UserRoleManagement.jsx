import React, { useState, useCallback, useEffect, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import EditIcon from '@mui/icons-material/Edit';
import PersonIcon from '@mui/icons-material/Person';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import SupervisorAccountIcon from '@mui/icons-material/SupervisorAccount';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import BadgeIcon from '@mui/icons-material/Badge';
import RefreshIcon from '@mui/icons-material/Refresh';
import HistoryIcon from '@mui/icons-material/History';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import dayjs from 'dayjs';
import DataTable from '../../components/common/DataTable.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getUserRoles, updateUserRole } from '../../services/configService.js';
import { getLogs } from '../../services/auditService.js';
import { getUsers } from '../../services/storageService.js';
import { USER_ROLES_LIST, DATE_FORMATS } from '../../constants.js';

/**
 * Maps a role string to an icon component.
 *
 * @param {string} role - The user role.
 * @returns {React.ReactElement} The icon element.
 */
const getRoleIcon = (role) => {
  switch (role) {
    case 'Admin':
      return <AdminPanelSettingsIcon fontSize="small" />;
    case 'Manager':
      return <SupervisorAccountIcon fontSize="small" />;
    case 'Finance':
      return <AccountBalanceIcon fontSize="small" />;
    case 'Employee':
    default:
      return <BadgeIcon fontSize="small" />;
  }
};

/**
 * Maps a role string to a color for display.
 *
 * @param {string} role - The user role.
 * @returns {string} A MUI color string.
 */
const getRoleColor = (role) => {
  switch (role) {
    case 'Admin':
      return 'error';
    case 'Manager':
      return 'warning';
    case 'Finance':
      return 'info';
    case 'Employee':
    default:
      return 'default';
  }
};

/**
 * Returns the user's initials for the avatar.
 *
 * @param {Object} user - The user object.
 * @returns {string} The user's initials.
 */
const getUserInitials = (user) => {
  if (!user) return '?';
  const first = user.firstName ? user.firstName.charAt(0).toUpperCase() : '';
  const last = user.lastName ? user.lastName.charAt(0).toUpperCase() : '';
  return `${first}${last}` || '?';
};

/**
 * Resolves a user's display name from their ID.
 *
 * @param {string} userId - The user ID.
 * @param {Object} userMap - Map of userId to user object.
 * @returns {string} The user's full name.
 */
const resolveUserName = (userId, userMap) => {
  if (!userId) return '—';
  if (userId === 'system') return 'System (Auto)';
  const user = userMap[userId];
  if (user) return `${user.firstName} ${user.lastName}`;
  return userId;
};

/**
 * Formats an audit action string for display.
 *
 * @param {string} action - The audit action string.
 * @returns {string} Human-readable label.
 */
const formatAction = (action) => {
  if (!action) return '—';
  return action
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

/**
 * UserRoleManagement component that renders the admin panel for managing
 * user roles.
 *
 * Lists all pre-provisioned users with their current role. Allows changing
 * role assignment (Employee, Manager, Finance, Admin). Supports editing
 * department, cost centre, and manager assignment. All changes are persisted
 * via configService and audit logged. Shows role change history from the
 * audit log.
 *
 * @returns {React.ReactElement}
 */
const UserRoleManagement = () => {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [userMap, setUserMap] = useState({});

  // Edit dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    role: '',
    department: '',
    costCentre: '',
    managerId: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Confirm dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // History dialog state
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
  const [historyUser, setHistoryUser] = useState(null);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  /**
   * Loads users from the config service.
   */
  const loadUsers = useCallback(() => {
    setLoading(true);
    setError('');

    try {
      const allUsers = getUserRoles();
      setUsers(allUsers);

      const map = {};
      allUsers.forEach((u) => {
        map[u.id] = u;
      });
      setUserMap(map);
    } catch (err) {
      console.error('[UserRoleManagement] Error loading users:', err);
      setError('Failed to load users. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  /**
   * Extracts distinct departments from users.
   */
  const departments = useMemo(() => {
    const deptSet = new Set();
    users.forEach((u) => {
      if (u.department) deptSet.add(u.department);
    });
    return Array.from(deptSet).sort();
  }, [users]);

  /**
   * Extracts distinct cost centres from users.
   */
  const costCentres = useMemo(() => {
    const ccSet = new Set();
    users.forEach((u) => {
      if (u.costCentre) ccSet.add(u.costCentre);
    });
    return Array.from(ccSet).sort();
  }, [users]);

  /**
   * Gets manager options (users with Manager role).
   */
  const managerOptions = useMemo(() => {
    return users.filter((u) => u.role === 'Manager' || u.role === 'Admin');
  }, [users]);

  /**
   * Role distribution counts.
   */
  const roleCounts = useMemo(() => {
    const counts = {};
    USER_ROLES_LIST.forEach((role) => {
      counts[role] = 0;
    });
    users.forEach((u) => {
      if (counts[u.role] !== undefined) {
        counts[u.role] += 1;
      }
    });
    return counts;
  }, [users]);

  /**
   * Opens the edit dialog for a user.
   *
   * @param {Object} userToEdit - The user to edit.
   */
  const handleOpenEditDialog = useCallback((userToEdit) => {
    setEditingUser(userToEdit);
    setFormData({
      role: userToEdit.role || '',
      department: userToEdit.department || '',
      costCentre: userToEdit.costCentre || '',
      managerId: userToEdit.managerId || '',
    });
    setFormErrors({});
    setDialogOpen(true);
  }, []);

  /**
   * Closes the edit dialog.
   */
  const handleCloseDialog = useCallback(() => {
    setDialogOpen(false);
    setEditingUser(null);
    setFormData({
      role: '',
      department: '',
      costCentre: '',
      managerId: '',
    });
    setFormErrors({});
  }, []);

  /**
   * Handles form field changes.
   *
   * @param {string} field - The field name.
   * @returns {function} Event handler function.
   */
  const handleFieldChange = useCallback(
    (field) => (event) => {
      const value = event.target.value;
      setFormData((prev) => ({ ...prev, [field]: value }));
      setFormErrors((prev) => {
        const updated = { ...prev };
        delete updated[field];
        return updated;
      });
    },
    [],
  );

  /**
   * Validates the form data.
   *
   * @returns {Object} Errors object with field names as keys.
   */
  const validateForm = useCallback(() => {
    const newErrors = {};

    if (!formData.role) {
      newErrors.role = 'Role is required.';
    } else if (!USER_ROLES_LIST.includes(formData.role)) {
      newErrors.role = `Role must be one of: ${USER_ROLES_LIST.join(', ')}.`;
    }

    return newErrors;
  }, [formData]);

  /**
   * Opens the confirm dialog before saving role changes.
   */
  const handleSaveClick = useCallback(() => {
    setError('');
    setSuccessMessage('');

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    // If role is changing, show confirmation
    if (editingUser && formData.role !== editingUser.role) {
      setConfirmDialogOpen(true);
    } else {
      // No role change, just save other fields
      handleSave();
    }
  }, [validateForm, editingUser, formData]);

  /**
   * Handles saving the user role update.
   */
  const handleSave = useCallback(() => {
    setConfirmDialogOpen(false);
    setSaving(true);
    setError('');
    setSuccessMessage('');

    try {
      if (!editingUser) {
        throw new Error('No user selected for editing.');
      }

      const updates = {};

      if (formData.role && formData.role !== editingUser.role) {
        updates.role = formData.role;
      }

      if (formData.department !== editingUser.department) {
        updates.department = formData.department;
      }

      if (formData.costCentre !== editingUser.costCentre) {
        updates.costCentre = formData.costCentre;
      }

      if (formData.managerId !== (editingUser.managerId || '')) {
        updates.managerId = formData.managerId || null;
      }

      if (Object.keys(updates).length === 0) {
        setSuccessMessage('No changes detected.');
        handleCloseDialog();
        setSaving(false);
        return;
      }

      updateUserRole(editingUser.id, updates);

      const changedFields = Object.keys(updates).join(', ');
      const roleChanged = updates.role
        ? ` Role changed from "${editingUser.role}" to "${updates.role}".`
        : '';

      setSuccessMessage(
        `User "${editingUser.firstName} ${editingUser.lastName}" updated successfully.${roleChanged} Fields changed: ${changedFields}.`,
      );

      handleCloseDialog();
      loadUsers();
    } catch (err) {
      console.error('[UserRoleManagement] Error saving user role:', err);
      setError(err.message || 'Failed to save user role. Please try again.');
    } finally {
      setSaving(false);
      setConfirmLoading(false);
    }
  }, [editingUser, formData, handleCloseDialog, loadUsers]);

  /**
   * Handles the confirm dialog confirmation.
   */
  const handleConfirmSave = useCallback(() => {
    setConfirmLoading(true);
    handleSave();
  }, [handleSave]);

  /**
   * Cancels the confirm dialog.
   */
  const handleCancelConfirm = useCallback(() => {
    setConfirmDialogOpen(false);
  }, []);

  /**
   * Opens the history dialog for a user.
   *
   * @param {Object} userForHistory - The user to view history for.
   */
  const handleOpenHistoryDialog = useCallback((userForHistory) => {
    setHistoryUser(userForHistory);
    setHistoryLoading(true);
    setHistoryDialogOpen(true);

    try {
      const logs = getLogs({
        sortOrder: 'desc',
      });

      // Filter logs related to this user's role changes
      const userLogs = logs.filter(
        (log) =>
          (log.action === 'user_role_updated' && log.expenseId === userForHistory.id) ||
          (log.action === 'user_role_updated' &&
            log.details &&
            (log.details.includes(userForHistory.firstName) ||
              log.details.includes(userForHistory.id))),
      );

      setHistoryLogs(userLogs);
    } catch (err) {
      console.error('[UserRoleManagement] Error loading history:', err);
      setHistoryLogs([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  /**
   * Closes the history dialog.
   */
  const handleCloseHistoryDialog = useCallback(() => {
    setHistoryDialogOpen(false);
    setHistoryUser(null);
    setHistoryLogs([]);
  }, []);

  /**
   * Handles manual refresh.
   */
  const handleRefresh = useCallback(() => {
    loadUsers();
  }, [loadUsers]);

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(
    () => [
      {
        id: 'name',
        label: 'User',
        minWidth: 220,
        render: (row) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Avatar
              sx={{
                width: 36,
                height: 36,
                fontSize: '0.85rem',
                bgcolor: 'primary.main',
              }}
            >
              {getUserInitials(row)}
            </Avatar>
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {row.firstName} {row.lastName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {row.email}
              </Typography>
            </Box>
          </Box>
        ),
      },
      {
        id: 'role',
        label: 'Role',
        minWidth: 140,
        render: (row) => (
          <Chip
            icon={getRoleIcon(row.role)}
            label={row.role}
            size="small"
            color={getRoleColor(row.role)}
            variant="outlined"
            sx={{
              fontSize: '0.75rem',
              height: 26,
              fontWeight: 600,
            }}
          />
        ),
      },
      {
        id: 'department',
        label: 'Department',
        minWidth: 140,
        format: (value) => value || '—',
      },
      {
        id: 'costCentre',
        label: 'Cost Centre',
        minWidth: 140,
        format: (value) => value || '—',
      },
      {
        id: 'managerId',
        label: 'Manager',
        minWidth: 160,
        render: (row) => {
          if (!row.managerId) {
            return (
              <Typography variant="body2" color="text.secondary">
                —
              </Typography>
            );
          }
          const manager = userMap[row.managerId];
          if (manager) {
            return (
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {manager.firstName} {manager.lastName}
              </Typography>
            );
          }
          return (
            <Typography variant="body2" color="text.secondary">
              {row.managerId}
            </Typography>
          );
        },
      },
      {
        id: 'id',
        label: 'User ID',
        minWidth: 120,
        render: (row) => (
          <Typography
            variant="body2"
            sx={{
              fontFamily: 'monospace',
              fontSize: '0.8rem',
              color: 'text.secondary',
            }}
          >
            {row.id}
          </Typography>
        ),
      },
      {
        id: 'actions',
        label: 'Actions',
        sortable: false,
        align: 'center',
        minWidth: 120,
        render: (row) => (
          <Box
            sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip title="Edit Role">
              <IconButton
                size="small"
                color="primary"
                onClick={() => handleOpenEditDialog(row)}
                aria-label={`Edit role for ${row.firstName} ${row.lastName}`}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="View History">
              <IconButton
                size="small"
                color="default"
                onClick={() => handleOpenHistoryDialog(row)}
                aria-label={`View role history for ${row.firstName} ${row.lastName}`}
              >
                <HistoryIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        ),
      },
    ],
    [userMap, handleOpenEditDialog, handleOpenHistoryDialog],
  );

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 3,
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
            User Role Management
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Manage user roles and assignments. Role changes affect what actions
            users can perform and which pages they can access.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Refresh">
            <IconButton
              onClick={handleRefresh}
              size="small"
              color="primary"
              disabled={loading}
              aria-label="Refresh users"
            >
              {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert
          severity="success"
          sx={{ mb: 2 }}
          onClose={() => setSuccessMessage('')}
        >
          {successMessage}
        </Alert>
      )}

      {/* Summary Chips */}
      {!loading && users.length > 0 && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            mb: 2,
            alignItems: 'center',
          }}
        >
          <Chip
            label={`Total Users: ${users.length}`}
            size="small"
            variant="outlined"
          />
          {USER_ROLES_LIST.map((role) => (
            <Chip
              key={role}
              icon={getRoleIcon(role)}
              label={`${role}: ${roleCounts[role] || 0}`}
              size="small"
              variant="outlined"
              color={getRoleColor(role)}
            />
          ))}
        </Box>
      )}

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={users}
        loading={loading}
        defaultSortField="name"
        defaultSortOrder="asc"
        rowKeyField="id"
        emptyMessage="No users found."
        hover
        pagination
        ariaLabel="User role management table"
      />

      {/* Edit User Role Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
        aria-labelledby="user-role-dialog-title"
      >
        <DialogTitle id="user-role-dialog-title">
          Edit User Role
        </DialogTitle>
        <DialogContent>
          {editingUser && (
            <>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  mb: 2,
                  p: 1.5,
                  backgroundColor: 'action.hover',
                  borderRadius: 1,
                }}
              >
                <Avatar
                  sx={{
                    width: 40,
                    height: 40,
                    fontSize: '0.9rem',
                    bgcolor: 'primary.main',
                  }}
                >
                  {getUserInitials(editingUser)}
                </Avatar>
                <Box>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {editingUser.firstName} {editingUser.lastName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {editingUser.email} • Current Role:{' '}
                    <strong>{editingUser.role}</strong>
                  </Typography>
                </Box>
              </Box>

              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mb: 2 }}
              >
                Update the role and assignment details for this user. Role
                changes take effect immediately and affect the user&apos;s
                permissions and accessible pages.
              </Typography>

              <Grid container spacing={2}>
                {/* Role */}
                <Grid item xs={12}>
                  <TextField
                    select
                    label="Role"
                    value={formData.role}
                    onChange={handleFieldChange('role')}
                    fullWidth
                    required
                    disabled={saving}
                    error={!!formErrors.role}
                    helperText={formErrors.role}
                    aria-label="User role"
                  >
                    {USER_ROLES_LIST.map((role) => (
                      <MenuItem key={role} value={role}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                          }}
                        >
                          {getRoleIcon(role)}
                          <Typography variant="body2">{role}</Typography>
                        </Box>
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                {/* Role change indicator */}
                {editingUser &&
                  formData.role &&
                  formData.role !== editingUser.role && (
                    <Grid item xs={12}>
                      <Paper
                        elevation={0}
                        sx={{
                          p: 1.5,
                          backgroundColor: 'warning.50',
                          border: 1,
                          borderColor: 'warning.200',
                          borderRadius: 1,
                        }}
                      >
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                          }}
                        >
                          <SwapHorizIcon
                            sx={{ fontSize: 18, color: 'warning.main' }}
                          />
                          <Typography
                            variant="caption"
                            color="warning.main"
                            sx={{ fontWeight: 500 }}
                          >
                            Role will change from &quot;{editingUser.role}&quot;
                            to &quot;{formData.role}&quot;. This will affect the
                            user&apos;s permissions immediately.
                          </Typography>
                        </Box>
                      </Paper>
                    </Grid>
                  )}

                {/* Department */}
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Department"
                    value={formData.department}
                    onChange={handleFieldChange('department')}
                    fullWidth
                    disabled={saving}
                    aria-label="Department"
                    helperText="User's department assignment"
                  >
                    <MenuItem value="">
                      <em>None</em>
                    </MenuItem>
                    {departments.map((dept) => (
                      <MenuItem key={dept} value={dept}>
                        {dept}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                {/* Cost Centre */}
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Cost Centre"
                    value={formData.costCentre}
                    onChange={handleFieldChange('costCentre')}
                    fullWidth
                    disabled={saving}
                    aria-label="Cost centre"
                    helperText="User's cost centre assignment"
                  >
                    <MenuItem value="">
                      <em>None</em>
                    </MenuItem>
                    {costCentres.map((cc) => (
                      <MenuItem key={cc} value={cc}>
                        {cc}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                {/* Manager */}
                <Grid item xs={12}>
                  <TextField
                    select
                    label="Reporting Manager"
                    value={formData.managerId}
                    onChange={handleFieldChange('managerId')}
                    fullWidth
                    disabled={saving}
                    aria-label="Reporting manager"
                    helperText="The manager this user reports to"
                  >
                    <MenuItem value="">
                      <em>None</em>
                    </MenuItem>
                    {managerOptions
                      .filter((m) => m.id !== (editingUser ? editingUser.id : ''))
                      .map((manager) => (
                        <MenuItem key={manager.id} value={manager.id}>
                          {manager.firstName} {manager.lastName} ({manager.role})
                        </MenuItem>
                      ))}
                  </TextField>
                </Grid>
              </Grid>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseDialog}
            disabled={saving}
            color="inherit"
            variant="outlined"
            sx={{ color: 'text.secondary', borderColor: 'divider' }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSaveClick}
            disabled={saving || !formData.role}
            color="primary"
            variant="contained"
            startIcon={
              saving ? <CircularProgress size={18} color="inherit" /> : null
            }
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Role Change Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDialogOpen}
        title="Confirm Role Change"
        message={
          editingUser
            ? `Are you sure you want to change the role of "${editingUser.firstName} ${editingUser.lastName}" from "${editingUser.role}" to "${formData.role}"? This will immediately affect their permissions and accessible pages.`
            : 'Are you sure you want to proceed with this role change?'
        }
        confirmLabel="Change Role"
        cancelLabel="Cancel"
        onConfirm={handleConfirmSave}
        onCancel={handleCancelConfirm}
        variant="warning"
        loading={confirmLoading}
      />

      {/* Role Change History Dialog */}
      <Dialog
        open={historyDialogOpen}
        onClose={handleCloseHistoryDialog}
        maxWidth="md"
        fullWidth
        aria-labelledby="history-dialog-title"
      >
        <DialogTitle id="history-dialog-title">
          Role Change History
          {historyUser && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {historyUser.firstName} {historyUser.lastName} ({historyUser.email})
            </Typography>
          )}
        </DialogTitle>
        <DialogContent>
          {historyLoading ? (
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                py: 4,
              }}
            >
              <CircularProgress size={32} />
            </Box>
          ) : historyLogs.length === 0 ? (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                py: 4,
              }}
            >
              <HistoryIcon
                sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}
              />
              <Typography variant="body2" color="text.secondary">
                No role change history found for this user.
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {historyLogs.map((log, index) => (
                <React.Fragment key={log.id}>
                  <ListItem
                    alignItems="flex-start"
                    sx={{ px: 0, py: 1.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                      <SwapHorizIcon
                        fontSize="small"
                        color="warning"
                      />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            flexWrap: 'wrap',
                          }}
                        >
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 500 }}
                          >
                            {resolveUserName(log.performedBy, userMap)}
                          </Typography>
                          <Chip
                            label={formatAction(log.action)}
                            size="small"
                            variant="outlined"
                            sx={{
                              fontSize: '0.7rem',
                              height: 20,
                              textTransform: 'capitalize',
                            }}
                          />
                          <Typography
                            variant="caption"
                            color="text.secondary"
                          >
                            {log.performedAt
                              ? dayjs(log.performedAt).format(
                                  DATE_FORMATS.DISPLAY_WITH_TIME,
                                )
                              : '—'}
                          </Typography>
                        </Box>
                      }
                      secondary={
                        <Box sx={{ mt: 0.5 }}>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block' }}
                          >
                            {log.details || '—'}
                          </Typography>
                          {log.previousStatus && log.newStatus && (
                            <Box
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.5,
                                mt: 0.5,
                              }}
                            >
                              <Chip
                                label={log.previousStatus}
                                size="small"
                                variant="outlined"
                                sx={{
                                  fontSize: '0.7rem',
                                  height: 20,
                                }}
                              />
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                →
                              </Typography>
                              <Chip
                                label={log.newStatus}
                                size="small"
                                color="primary"
                                variant="outlined"
                                sx={{
                                  fontSize: '0.7rem',
                                  height: 20,
                                }}
                              />
                            </Box>
                          )}
                        </Box>
                      }
                    />
                  </ListItem>
                  {index < historyLogs.length - 1 && (
                    <Divider component="li" variant="inset" sx={{ ml: 4.5 }} />
                  )}
                </React.Fragment>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseHistoryDialog}
            color="primary"
            variant="outlined"
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default UserRoleManagement;