import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import dayjs from 'dayjs';
import DataTable from '../../components/common/DataTable.jsx';
import FilterBar from '../../components/common/FilterBar.jsx';
import StatusChip from '../../components/common/StatusChip.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getLogs, getDistinctActions, getDistinctActors } from '../../services/auditService.js';
import { getUsers } from '../../services/storageService.js';
import { DATE_FORMATS, USER_ROLES } from '../../constants.js';

/**
 * Maps audit action strings to human-readable labels.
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
 * Resolves a user's role from their ID.
 *
 * @param {string} userId - The user ID.
 * @param {Object} userMap - Map of userId to user object.
 * @returns {string} The user's role.
 */
const resolveUserRole = (userId, userMap) => {
  if (!userId) return '—';
  if (userId === 'system') return 'System';
  const user = userMap[userId];
  if (user) return user.role;
  return '—';
};

/**
 * AuditLogPage component that renders the audit log view.
 *
 * Shows all logged actions in a DataTable with columns for Timestamp,
 * Actor, Role, Action, Target (Claim ID), Previous Status, New Status,
 * and Comments. Filterable by date range, actor, and action type.
 * Read-only for non-admin users. Admins see all logs; employees see
 * only their own claim logs.
 *
 * @returns {React.ReactElement}
 */
const AuditLogPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userMap, setUserMap] = useState({});
  const [actionOptions, setActionOptions] = useState([]);
  const [actorOptions, setActorOptions] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    startDate: '',
    endDate: '',
  });
  const [selectedActor, setSelectedActor] = useState('');
  const [selectedAction, setSelectedAction] = useState('');

  /**
   * Builds a user lookup map.
   */
  useEffect(() => {
    try {
      const users = getUsers();
      const map = {};
      users.forEach((u) => {
        map[u.id] = u;
      });
      setUserMap(map);
    } catch (err) {
      console.error('[AuditLogPage] Error loading users:', err);
    }
  }, []);

  /**
   * Loads distinct actions and actors for filter dropdowns.
   */
  useEffect(() => {
    try {
      const actions = getDistinctActions();
      setActionOptions(actions);
    } catch (err) {
      console.error('[AuditLogPage] Error loading distinct actions:', err);
    }

    try {
      const actors = getDistinctActors();
      setActorOptions(actors);
    } catch (err) {
      console.error('[AuditLogPage] Error loading distinct actors:', err);
    }
  }, []);

  /**
   * Loads audit log entries based on user role and filters.
   */
  const loadLogs = useCallback(() => {
    if (!user || !user.id) {
      setLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const logFilters = {
        sortOrder: 'desc',
      };

      if (filters.startDate) {
        logFilters.startDate = filters.startDate;
      }

      if (filters.endDate) {
        logFilters.endDate = filters.endDate;
      }

      if (selectedActor) {
        logFilters.actor = selectedActor;
      }

      if (selectedAction) {
        logFilters.action = selectedAction;
      }

      let result = getLogs(logFilters);

      // Employees can only see logs related to their own claims
      if (user.role === USER_ROLES.EMPLOYEE) {
        // Get the user's claim IDs from the expenses
        const { getExpenses } = require('../../services/storageService.js');
        const expenses = getExpenses();
        const userClaimIds = new Set(
          expenses
            .filter((exp) => exp.submittedBy === user.id)
            .map((exp) => exp.id),
        );

        result = result.filter(
          (log) =>
            log.performedBy === user.id ||
            userClaimIds.has(log.expenseId),
        );
      }

      // Apply search filter on details
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        result = result.filter((log) => {
          const detailsMatch = log.details && log.details.toLowerCase().includes(searchLower);
          const idMatch = log.expenseId && log.expenseId.toLowerCase().includes(searchLower);
          const actionMatch = log.action && log.action.toLowerCase().includes(searchLower);
          const actorName = resolveUserName(log.performedBy, userMap);
          const actorMatch = actorName.toLowerCase().includes(searchLower);
          return detailsMatch || idMatch || actionMatch || actorMatch;
        });
      }

      setLogs(result);
    } catch (err) {
      console.error('[AuditLogPage] Error loading audit logs:', err);
      setError('Failed to load audit logs. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user, filters, selectedActor, selectedAction, userMap]);

  useEffect(() => {
    if (Object.keys(userMap).length > 0) {
      loadLogs();
    }
  }, [loadLogs, userMap]);

  /**
   * Handles filter changes from the FilterBar.
   *
   * @param {Object} newFilters - The updated filters object.
   */
  const handleFilterChange = useCallback((newFilters) => {
    setFilters(newFilters);
  }, []);

  /**
   * Handles actor filter change.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleActorChange = useCallback((event) => {
    setSelectedActor(event.target.value);
  }, []);

  /**
   * Handles action filter change.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleActionChange = useCallback((event) => {
    setSelectedAction(event.target.value);
  }, []);

  /**
   * Handles row click to navigate to claim detail.
   *
   * @param {Object} row - The clicked row data.
   */
  const handleRowClick = useCallback((row) => {
    if (row.expenseId) {
      navigate(`/expenses/${row.expenseId}`);
    }
  }, [navigate]);

  /**
   * Whether the current user is an admin.
   */
  const isAdmin = useMemo(() => {
    return user && user.role === USER_ROLES.ADMIN;
  }, [user]);

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(() => [
    {
      id: 'performedAt',
      label: 'Timestamp',
      minWidth: 170,
      render: (row) => (
        <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
          {row.performedAt
            ? dayjs(row.performedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)
            : '—'}
        </Typography>
      ),
    },
    {
      id: 'performedBy',
      label: 'Actor',
      minWidth: 150,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {resolveUserName(row.performedBy, userMap)}
        </Typography>
      ),
    },
    {
      id: 'role',
      label: 'Role',
      minWidth: 100,
      sortable: false,
      render: (row) => {
        const role = resolveUserRole(row.performedBy, userMap);
        return (
          <Chip
            label={role}
            size="small"
            variant="outlined"
            sx={{ fontSize: '0.7rem', height: 22 }}
          />
        );
      },
    },
    {
      id: 'action',
      label: 'Action',
      minWidth: 160,
      render: (row) => (
        <Chip
          label={formatAction(row.action)}
          size="small"
          variant="outlined"
          sx={{
            fontSize: '0.7rem',
            height: 22,
            textTransform: 'capitalize',
          }}
        />
      ),
    },
    {
      id: 'expenseId',
      label: 'Target (Claim ID)',
      minWidth: 140,
      render: (row) => (
        <Typography
          variant="body2"
          sx={{
            fontWeight: 500,
            fontFamily: 'monospace',
            fontSize: '0.8rem',
            color: row.expenseId ? 'primary.main' : 'text.secondary',
            cursor: row.expenseId ? 'pointer' : 'default',
            '&:hover': row.expenseId ? { textDecoration: 'underline' } : {},
          }}
        >
          {row.expenseId || '—'}
        </Typography>
      ),
    },
    {
      id: 'previousStatus',
      label: 'Previous Status',
      minWidth: 150,
      render: (row) => {
        if (!row.previousStatus) {
          return (
            <Typography variant="body2" color="text.secondary">
              —
            </Typography>
          );
        }
        return <StatusChip status={row.previousStatus} size="small" variant="outlined" />;
      },
    },
    {
      id: 'newStatus',
      label: 'New Status',
      minWidth: 150,
      render: (row) => {
        if (!row.newStatus) {
          return (
            <Typography variant="body2" color="text.secondary">
              —
            </Typography>
          );
        }
        return <StatusChip status={row.newStatus} size="small" />;
      },
    },
    {
      id: 'details',
      label: 'Comments',
      minWidth: 250,
      sortable: false,
      render: (row) => (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            lineHeight: 1.4,
            fontSize: '0.8rem',
          }}
        >
          {row.details || '—'}
        </Typography>
      ),
    },
  ], [userMap]);

  /**
   * Actor options for the dropdown, enriched with display names.
   */
  const actorDropdownOptions = useMemo(() => {
    return actorOptions.map((actorId) => ({
      id: actorId,
      name: resolveUserName(actorId, userMap),
    }));
  }, [actorOptions, userMap]);

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto' }}>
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
            Audit Log
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {isAdmin
              ? 'View all system activity and status changes across all claims.'
              : user && user.role === USER_ROLES.EMPLOYEE
                ? 'View activity related to your expense claims.'
                : 'View system activity and status changes.'}
          </Typography>
        </Box>
        {!loading && logs.length > 0 && (
          <Chip
            label={`${logs.length} log entries`}
            size="small"
            variant="outlined"
          />
        )}
      </Box>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Filter Bar */}
      <FilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        showSearch
        showStatus={false}
        showCategory={false}
        showDepartment={false}
        showCostCentre={false}
        showDateRange
        showAmountRange={false}
        searchPlaceholder="Search by details, claim ID, action, or actor..."
        collapsible
        defaultExpanded={false}
      />

      {/* Additional Filters: Actor and Action */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2,
          mb: 2,
          alignItems: 'center',
        }}
      >
        {/* Actor Filter */}
        <TextField
          select
          label="Actor"
          value={selectedActor}
          onChange={handleActorChange}
          size="small"
          sx={{ minWidth: 200, flex: '0 1 220px' }}
          aria-label="Filter by actor"
        >
          <MenuItem value="">
            <em>All Actors</em>
          </MenuItem>
          {actorDropdownOptions.map((actor) => (
            <MenuItem key={actor.id} value={actor.id}>
              {actor.name}
            </MenuItem>
          ))}
        </TextField>

        {/* Action Filter */}
        <TextField
          select
          label="Action"
          value={selectedAction}
          onChange={handleActionChange}
          size="small"
          sx={{ minWidth: 200, flex: '0 1 220px' }}
          aria-label="Filter by action"
        >
          <MenuItem value="">
            <em>All Actions</em>
          </MenuItem>
          {actionOptions.map((action) => (
            <MenuItem key={action} value={action}>
              {formatAction(action)}
            </MenuItem>
          ))}
        </TextField>

        {/* Active filter chips */}
        {(selectedActor || selectedAction) && (
          <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
            {selectedActor && (
              <Chip
                label={`Actor: ${resolveUserName(selectedActor, userMap)}`}
                size="small"
                variant="outlined"
                onDelete={() => setSelectedActor('')}
                sx={{ fontSize: '0.75rem', height: 24 }}
                aria-label={`Remove actor filter: ${resolveUserName(selectedActor, userMap)}`}
              />
            )}
            {selectedAction && (
              <Chip
                label={`Action: ${formatAction(selectedAction)}`}
                size="small"
                variant="outlined"
                onDelete={() => setSelectedAction('')}
                sx={{ fontSize: '0.75rem', height: 24 }}
                aria-label={`Remove action filter: ${formatAction(selectedAction)}`}
              />
            )}
          </Box>
        )}
      </Box>

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={logs}
        loading={loading}
        onRowClick={handleRowClick}
        defaultSortField="performedAt"
        defaultSortOrder="desc"
        rowKeyField="id"
        emptyMessage={
          user && user.role === USER_ROLES.EMPLOYEE
            ? 'No audit log entries found for your claims.'
            : 'No audit log entries found.'
        }
        hover
        pagination
        ariaLabel="Audit log table"
      />
    </Box>
  );
};

export default AuditLogPage;