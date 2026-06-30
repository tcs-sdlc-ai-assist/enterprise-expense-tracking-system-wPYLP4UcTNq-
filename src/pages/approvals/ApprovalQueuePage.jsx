import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import VisibilityIcon from '@mui/icons-material/Visibility';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import dayjs from 'dayjs';
import DataTable from '../../components/common/DataTable.jsx';
import FilterBar from '../../components/common/FilterBar.jsx';
import StatusChip from '../../components/common/StatusChip.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getPendingApprovals } from '../../services/approvalService.js';
import { getUsers } from '../../services/storageService.js';
import { EXPENSE_STATUS, DATE_FORMATS, REFERENCE_DATE } from '../../constants.js';

/**
 * Number of days after which a pending claim is considered overdue (warning).
 * @type {number}
 */
const OVERDUE_DAYS = 2;

/**
 * Number of days after which a pending claim is considered escalated (critical).
 * @type {number}
 */
const ESCALATION_DAYS = 5;

/**
 * Formats a currency amount to a display string.
 *
 * @param {number} amount - The amount to format.
 * @param {string} [currency='USD'] - The currency code.
 * @returns {string} Formatted amount string.
 */
const formatAmount = (amount, currency = 'USD') => {
  if (amount === null || amount === undefined) {
    return '—';
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
};

/**
 * Calculates the number of days a claim has been pending.
 *
 * @param {Object} claim - The claim object.
 * @returns {number} Number of days pending.
 */
const getDaysPending = (claim) => {
  const pendingSince = claim.submittedAt || claim.updatedAt || claim.createdAt;
  if (!pendingSince) {
    return 0;
  }
  const referenceDate = dayjs(REFERENCE_DATE);
  const pendingDate = dayjs(pendingSince);
  const days = referenceDate.diff(pendingDate, 'day');
  return days >= 0 ? days : 0;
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
  const user = userMap[userId];
  if (user) return `${user.firstName} ${user.lastName}`;
  return userId;
};

/**
 * ApprovalQueuePage component that renders the manager approval queue.
 *
 * Shows claims routed to the current manager for approval in a DataTable
 * with columns for Claim ID, Employee, Amount, Category, Submitted Date,
 * Days Pending, and Status. Overdue claims (>2 days) are highlighted with
 * a warning indicator; escalated claims (>5 days) are flagged with an error
 * indicator. Clicking a row navigates to the ClaimDetailPage for action.
 *
 * @returns {React.ReactElement}
 */
const ApprovalQueuePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userMap, setUserMap] = useState({});
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    category: '',
    startDate: '',
    endDate: '',
  });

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
      console.error('[ApprovalQueuePage] Error loading users:', err);
    }
  }, []);

  /**
   * Loads pending approvals for the current user.
   */
  const loadApprovals = useCallback(() => {
    if (!user || !user.id) {
      setClaims([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const pendingClaims = getPendingApprovals(user.id);
      // Enrich claims with daysPending for sorting
      const enriched = pendingClaims.map((claim) => ({
        ...claim,
        daysPending: getDaysPending(claim),
        employeeName: resolveUserName(claim.submittedBy, userMap),
      }));
      setClaims(enriched);
    } catch (err) {
      console.error('[ApprovalQueuePage] Error loading approvals:', err);
      setError('Failed to load approval queue. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user, userMap]);

  useEffect(() => {
    if (Object.keys(userMap).length > 0) {
      loadApprovals();
    }
  }, [loadApprovals, userMap]);

  /**
   * Filters claims based on the current filter state.
   */
  const filteredClaims = useMemo(() => {
    let result = [...claims];

    if (filters.status) {
      result = result.filter((claim) => claim.status === filters.status);
    }

    if (filters.category) {
      result = result.filter((claim) => claim.category === filters.category);
    }

    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      result = result.filter((claim) => {
        const titleMatch = claim.title && claim.title.toLowerCase().includes(searchLower);
        const idMatch = claim.id && claim.id.toLowerCase().includes(searchLower);
        const employeeMatch = claim.employeeName && claim.employeeName.toLowerCase().includes(searchLower);
        return titleMatch || idMatch || employeeMatch;
      });
    }

    if (filters.startDate) {
      const start = dayjs(filters.startDate).startOf('day');
      result = result.filter((claim) => {
        if (!claim.submittedAt) return false;
        const submittedDate = dayjs(claim.submittedAt);
        return submittedDate.isAfter(start) || submittedDate.isSame(start, 'day');
      });
    }

    if (filters.endDate) {
      const end = dayjs(filters.endDate).endOf('day');
      result = result.filter((claim) => {
        if (!claim.submittedAt) return false;
        const submittedDate = dayjs(claim.submittedAt);
        return submittedDate.isBefore(end) || submittedDate.isSame(end, 'day');
      });
    }

    return result;
  }, [claims, filters]);

  /**
   * Handles filter changes from the FilterBar.
   *
   * @param {Object} newFilters - The updated filters object.
   */
  const handleFilterChange = useCallback((newFilters) => {
    setFilters(newFilters);
  }, []);

  /**
   * Handles row click to navigate to claim detail.
   *
   * @param {Object} row - The clicked row data.
   */
  const handleRowClick = useCallback((row) => {
    navigate(`/expenses/${row.id}`);
  }, [navigate]);

  /**
   * Counts of overdue and escalated claims.
   */
  const overdueCounts = useMemo(() => {
    let overdue = 0;
    let escalated = 0;
    claims.forEach((claim) => {
      if (claim.daysPending >= ESCALATION_DAYS) {
        escalated += 1;
      } else if (claim.daysPending >= OVERDUE_DAYS) {
        overdue += 1;
      }
    });
    return { overdue, escalated };
  }, [claims]);

  /**
   * Status options relevant to the approval queue.
   * @type {string[]}
   */
  const statusOptions = useMemo(() => [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  ], []);

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(() => [
    {
      id: 'id',
      label: 'Claim ID',
      minWidth: 120,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 500, fontFamily: 'monospace', fontSize: '0.8rem' }}>
          {row.id}
        </Typography>
      ),
    },
    {
      id: 'employeeName',
      label: 'Employee',
      minWidth: 150,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {row.employeeName || resolveUserName(row.submittedBy, userMap)}
        </Typography>
      ),
    },
    {
      id: 'title',
      label: 'Title',
      minWidth: 200,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {row.title}
        </Typography>
      ),
    },
    {
      id: 'amount',
      label: 'Amount',
      minWidth: 110,
      align: 'right',
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {formatAmount(row.amount, row.currency)}
        </Typography>
      ),
    },
    {
      id: 'category',
      label: 'Category',
      minWidth: 140,
      format: (value) => value || '—',
    },
    {
      id: 'submittedAt',
      label: 'Submitted',
      minWidth: 120,
      format: (value) => {
        if (!value) return '—';
        return dayjs(value).format(DATE_FORMATS.DISPLAY);
      },
    },
    {
      id: 'daysPending',
      label: 'Days Pending',
      minWidth: 130,
      align: 'center',
      render: (row) => {
        const days = row.daysPending;

        if (days >= ESCALATION_DAYS) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
              <ErrorOutlineIcon sx={{ fontSize: 16, color: 'error.main' }} />
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main' }}>
                {days}d
              </Typography>
              <Chip
                label="Escalated"
                size="small"
                color="error"
                variant="outlined"
                sx={{ fontSize: '0.65rem', height: 18, ml: 0.5 }}
              />
            </Box>
          );
        }

        if (days >= OVERDUE_DAYS) {
          return (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
              <WarningAmberIcon sx={{ fontSize: 16, color: 'warning.main' }} />
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'warning.main' }}>
                {days}d
              </Typography>
              <Chip
                label="Overdue"
                size="small"
                color="warning"
                variant="outlined"
                sx={{ fontSize: '0.65rem', height: 18, ml: 0.5 }}
              />
            </Box>
          );
        }

        return (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
            <AccessTimeIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant="body2" color="text.secondary">
              {days}d
            </Typography>
          </Box>
        );
      },
    },
    {
      id: 'status',
      label: 'Status',
      minWidth: 160,
      render: (row) => <StatusChip status={row.status} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      sortable: false,
      align: 'center',
      minWidth: 80,
      render: (row) => (
        <Box
          sx={{ display: 'flex', justifyContent: 'center' }}
          onClick={(e) => e.stopPropagation()}
        >
          <Tooltip title="Review">
            <IconButton
              size="small"
              color="primary"
              onClick={() => navigate(`/expenses/${row.id}`)}
              aria-label={`Review claim ${row.id}`}
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ], [userMap, navigate]);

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
            Approval Queue
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Review and approve expense claims assigned to you.
          </Typography>
        </Box>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Escalation / Overdue Alerts */}
      {!loading && overdueCounts.escalated > 0 && (
        <Alert severity="error" sx={{ mb: 2 }} icon={<ErrorOutlineIcon />}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {overdueCounts.escalated} claim{overdueCounts.escalated !== 1 ? 's' : ''} ha{overdueCounts.escalated !== 1 ? 've' : 's'} been
            pending for more than {ESCALATION_DAYS} days and require{overdueCounts.escalated === 1 ? 's' : ''} immediate attention.
          </Typography>
        </Alert>
      )}

      {!loading && overdueCounts.overdue > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }} icon={<WarningAmberIcon />}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {overdueCounts.overdue} claim{overdueCounts.overdue !== 1 ? 's' : ''} ha{overdueCounts.overdue !== 1 ? 've' : 's'} been
            pending for more than {OVERDUE_DAYS} days. Please review soon.
          </Typography>
        </Alert>
      )}

      {/* Summary Chips */}
      {!loading && claims.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip
            label={`Total Pending: ${claims.length}`}
            size="small"
            variant="outlined"
          />
          <Chip
            label={`Total Amount: ${formatAmount(claims.reduce((sum, c) => sum + (c.amount || 0), 0))}`}
            size="small"
            variant="outlined"
          />
          {overdueCounts.overdue > 0 && (
            <Chip
              label={`Overdue: ${overdueCounts.overdue}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#ed6c02', color: '#ed6c02' }}
            />
          )}
          {overdueCounts.escalated > 0 && (
            <Chip
              label={`Escalated: ${overdueCounts.escalated}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#d32f2f', color: '#d32f2f' }}
            />
          )}
        </Box>
      )}

      {/* Filter Bar */}
      <FilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        showSearch
        showStatus
        showCategory
        showDepartment={false}
        showCostCentre={false}
        showDateRange
        showAmountRange={false}
        statusOptions={statusOptions}
        searchPlaceholder="Search by title, ID, or employee..."
        collapsible
        defaultExpanded={false}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={filteredClaims}
        loading={loading}
        onRowClick={handleRowClick}
        defaultSortField="daysPending"
        defaultSortOrder="desc"
        rowKeyField="id"
        emptyMessage="No claims pending your approval."
        hover
        pagination
        ariaLabel="Approval queue table"
      />
    </Box>
  );
};

export default ApprovalQueuePage;