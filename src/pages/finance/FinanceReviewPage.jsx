import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import CircularProgress from '@mui/material/CircularProgress';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import VisibilityIcon from '@mui/icons-material/Visibility';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ReplayIcon from '@mui/icons-material/Replay';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import DescriptionIcon from '@mui/icons-material/Description';
import TableChartIcon from '@mui/icons-material/TableChart';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import dayjs from 'dayjs';
import DataTable from '../../components/common/DataTable.jsx';
import FilterBar from '../../components/common/FilterBar.jsx';
import StatusChip from '../../components/common/StatusChip.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  getPendingClaims,
  approveClaim,
  returnForCorrection,
  rejectClaim,
  getFinanceStats,
  getPendingDepartments,
  getPendingCategories,
} from '../../services/financeService.js';
import { generateExport, canExport } from '../../services/exportService.js';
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
 * FinanceReviewPage component that renders the finance review queue.
 *
 * Shows claims pending finance review in a DataTable with columns for
 * Claim ID, Employee, Title, Amount, Category, Department, Days Pending,
 * Exception Flag, and Status. Supports filtering by department, category,
 * amount range, and exception flag. Provides individual and bulk approve/return
 * actions with reason dialog. Export button (CSV/Excel) visible only to
 * finance/admin roles.
 *
 * @returns {React.ReactElement}
 */
const FinanceReviewPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [userMap, setUserMap] = useState({});
  const [stats, setStats] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    category: '',
    department: '',
    startDate: '',
    endDate: '',
    minAmount: '',
    maxAmount: '',
  });

  // Action dialog state
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [actionType, setActionType] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionTargetIds, setActionTargetIds] = useState([]);

  // Approve confirm dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmTargetIds, setConfirmTargetIds] = useState([]);

  // Export menu state
  const [exportAnchorEl, setExportAnchorEl] = useState(null);
  const exportMenuOpen = Boolean(exportAnchorEl);

  // Exception filter state
  const [exceptionFilter, setExceptionFilter] = useState('');

  // Department and category options
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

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
      console.error('[FinanceReviewPage] Error loading users:', err);
    }
  }, []);

  /**
   * Loads pending claims and stats.
   */
  const loadData = useCallback(() => {
    if (!user || !user.id) {
      setClaims([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const pendingClaims = getPendingClaims();
      const enriched = pendingClaims.map((claim) => ({
        ...claim,
        daysPending: getDaysPending(claim),
        employeeName: resolveUserName(claim.submittedBy, userMap),
        hasException: !!(claim.exception_flag || claim.exceptionFlag || claim.policyException),
      }));
      setClaims(enriched);

      try {
        const financeStats = getFinanceStats();
        setStats(financeStats);
      } catch (statsErr) {
        console.error('[FinanceReviewPage] Error loading stats:', statsErr);
      }

      try {
        const depts = getPendingDepartments();
        setDepartmentOptions(depts);
      } catch (deptErr) {
        console.error('[FinanceReviewPage] Error loading departments:', deptErr);
      }

      try {
        const cats = getPendingCategories();
        setCategoryOptions(cats);
      } catch (catErr) {
        console.error('[FinanceReviewPage] Error loading categories:', catErr);
      }
    } catch (err) {
      console.error('[FinanceReviewPage] Error loading claims:', err);
      setError('Failed to load finance review queue. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user, userMap]);

  useEffect(() => {
    if (Object.keys(userMap).length > 0) {
      loadData();
    }
  }, [loadData, userMap]);

  /**
   * Filters claims based on the current filter state and exception filter.
   */
  const filteredClaims = useMemo(() => {
    let result = [...claims];

    if (filters.category) {
      result = result.filter((claim) => claim.category === filters.category);
    }

    if (filters.department) {
      result = result.filter((claim) => claim.department === filters.department);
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

    if (filters.minAmount) {
      const minAmt = parseFloat(filters.minAmount);
      if (!isNaN(minAmt)) {
        result = result.filter((claim) => claim.amount >= minAmt);
      }
    }

    if (filters.maxAmount) {
      const maxAmt = parseFloat(filters.maxAmount);
      if (!isNaN(maxAmt)) {
        result = result.filter((claim) => claim.amount <= maxAmt);
      }
    }

    if (exceptionFilter === 'exceptions') {
      result = result.filter((claim) => claim.hasException);
    } else if (exceptionFilter === 'no_exceptions') {
      result = result.filter((claim) => !claim.hasException);
    }

    return result;
  }, [claims, filters, exceptionFilter]);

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
   * Handles selecting/deselecting a single claim.
   *
   * @param {string} claimId - The claim ID to toggle.
   */
  const handleToggleSelect = useCallback((claimId) => {
    setSelectedIds((prev) => {
      if (prev.includes(claimId)) {
        return prev.filter((id) => id !== claimId);
      }
      return [...prev, claimId];
    });
  }, []);

  /**
   * Handles selecting/deselecting all visible claims.
   */
  const handleToggleSelectAll = useCallback(() => {
    if (selectedIds.length === filteredClaims.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredClaims.map((c) => c.id));
    }
  }, [selectedIds, filteredClaims]);

  /**
   * Opens the approve confirmation dialog for one or more claims.
   *
   * @param {string[]} claimIds - The claim IDs to approve.
   */
  const handleOpenApproveConfirm = useCallback((claimIds) => {
    setConfirmTargetIds(claimIds);
    setConfirmDialogOpen(true);
  }, []);

  /**
   * Handles the approve confirmation.
   */
  const handleConfirmApprove = useCallback(() => {
    setConfirmDialogOpen(false);
    setActionLoading(true);
    setError('');
    setSuccessMessage('');

    const reviewerName = user ? `${user.firstName} ${user.lastName}` : '';
    let successCount = 0;
    const errors = [];

    confirmTargetIds.forEach((claimId) => {
      try {
        approveClaim(claimId, reviewerName, { comments: 'Approved.' });
        successCount += 1;
      } catch (err) {
        errors.push(`${claimId}: ${err.message}`);
      }
    });

    if (successCount > 0) {
      setSuccessMessage(`${successCount} claim${successCount !== 1 ? 's' : ''} approved successfully.`);
    }

    if (errors.length > 0) {
      setError(`Failed to approve ${errors.length} claim${errors.length !== 1 ? 's' : ''}: ${errors.join('; ')}`);
    }

    setSelectedIds([]);
    setConfirmTargetIds([]);
    setActionLoading(false);
    loadData();
  }, [confirmTargetIds, user, loadData]);

  /**
   * Cancels the approve confirmation.
   */
  const handleCancelConfirm = useCallback(() => {
    setConfirmDialogOpen(false);
    setConfirmTargetIds([]);
  }, []);

  /**
   * Opens the action dialog for return/reject.
   *
   * @param {string} type - The action type ('return' or 'reject').
   * @param {string[]} claimIds - The claim IDs to act on.
   */
  const handleOpenActionDialog = useCallback((type, claimIds) => {
    setActionType(type);
    setActionTargetIds(claimIds);
    setActionReason('');
    setActionDialogOpen(true);
  }, []);

  /**
   * Closes the action dialog.
   */
  const handleCloseActionDialog = useCallback(() => {
    setActionDialogOpen(false);
    setActionType('');
    setActionReason('');
    setActionTargetIds([]);
  }, []);

  /**
   * Submits the action (return/reject).
   */
  const handleSubmitAction = useCallback(() => {
    if (!actionReason.trim()) {
      return;
    }

    setActionLoading(true);
    setError('');
    setSuccessMessage('');

    const reviewerName = user ? `${user.firstName} ${user.lastName}` : '';
    let successCount = 0;
    const errors = [];

    actionTargetIds.forEach((claimId) => {
      try {
        if (actionType === 'return') {
          returnForCorrection(claimId, actionReason.trim(), reviewerName);
        } else if (actionType === 'reject') {
          rejectClaim(claimId, actionReason.trim(), reviewerName);
        }
        successCount += 1;
      } catch (err) {
        errors.push(`${claimId}: ${err.message}`);
      }
    });

    const actionLabel = actionType === 'return' ? 'returned for correction' : 'rejected';

    if (successCount > 0) {
      setSuccessMessage(`${successCount} claim${successCount !== 1 ? 's' : ''} ${actionLabel}.`);
    }

    if (errors.length > 0) {
      setError(`Failed to ${actionType} ${errors.length} claim${errors.length !== 1 ? 's' : ''}: ${errors.join('; ')}`);
    }

    setSelectedIds([]);
    handleCloseActionDialog();
    setActionLoading(false);
    loadData();
  }, [actionType, actionReason, actionTargetIds, user, handleCloseActionDialog, loadData]);

  /**
   * Opens the export menu.
   *
   * @param {React.MouseEvent<HTMLElement>} event - The click event.
   */
  const handleExportMenuOpen = useCallback((event) => {
    setExportAnchorEl(event.currentTarget);
  }, []);

  /**
   * Closes the export menu.
   */
  const handleExportMenuClose = useCallback(() => {
    setExportAnchorEl(null);
  }, []);

  /**
   * Handles exporting claims data.
   *
   * @param {string} format - The export format ('csv' or 'excel').
   */
  const handleExport = useCallback((format) => {
    handleExportMenuClose();
    setError('');
    setSuccessMessage('');

    try {
      const claimsToExport = selectedIds.length > 0
        ? filteredClaims.filter((c) => selectedIds.includes(c.id))
        : filteredClaims;

      const result = generateExport(claimsToExport, format);

      if (result.success) {
        setSuccessMessage(result.message);
      } else {
        setError(result.message || 'Export failed.');
      }
    } catch (err) {
      console.error('[FinanceReviewPage] Export error:', err);
      setError(err.message || 'Failed to export data.');
    }
  }, [filteredClaims, selectedIds, handleExportMenuClose]);

  /**
   * Whether the current user can export.
   */
  const userCanExport = useMemo(() => {
    try {
      return canExport();
    } catch {
      return false;
    }
  }, []);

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
   * Returns the action dialog title based on action type.
   *
   * @returns {string}
   */
  const getActionDialogTitle = () => {
    switch (actionType) {
      case 'return':
        return 'Return for Correction';
      case 'reject':
        return 'Reject Claim';
      default:
        return 'Action';
    }
  };

  /**
   * Returns the action dialog description based on action type.
   *
   * @returns {string}
   */
  const getActionDialogDescription = () => {
    const count = actionTargetIds.length;
    const claimText = count === 1 ? 'this claim' : `these ${count} claims`;
    switch (actionType) {
      case 'return':
        return `Please describe what corrections are needed for ${claimText}. The submitter(s) will be notified.`;
      case 'reject':
        return `Please provide a reason for rejecting ${claimText}. The submitter(s) will be notified.`;
      default:
        return '';
    }
  };

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(() => [
    {
      id: 'select',
      label: '',
      sortable: false,
      width: 50,
      render: (row) => (
        <Box onClick={(e) => e.stopPropagation()}>
          <Checkbox
            size="small"
            checked={selectedIds.includes(row.id)}
            onChange={() => handleToggleSelect(row.id)}
            aria-label={`Select claim ${row.id}`}
          />
        </Box>
      ),
    },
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
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {row.title}
          </Typography>
          {row.hasException && (
            <Chip
              label="Exception"
              size="small"
              color="warning"
              variant="outlined"
              sx={{ fontSize: '0.65rem', height: 18, mt: 0.5 }}
            />
          )}
        </Box>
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
      id: 'department',
      label: 'Department',
      minWidth: 130,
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
      minWidth: 160,
      render: (row) => (
        <Box
          sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}
          onClick={(e) => e.stopPropagation()}
        >
          <Tooltip title="Review">
            <IconButton
              size="small"
              onClick={() => navigate(`/expenses/${row.id}`)}
              aria-label={`Review claim ${row.id}`}
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Approve">
            <IconButton
              size="small"
              color="success"
              onClick={() => handleOpenApproveConfirm([row.id])}
              disabled={actionLoading}
              aria-label={`Approve claim ${row.id}`}
            >
              <CheckCircleOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Return for Correction">
            <IconButton
              size="small"
              color="warning"
              onClick={() => handleOpenActionDialog('return', [row.id])}
              disabled={actionLoading}
              aria-label={`Return claim ${row.id}`}
            >
              <ReplayIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Reject">
            <IconButton
              size="small"
              color="error"
              onClick={() => handleOpenActionDialog('reject', [row.id])}
              disabled={actionLoading}
              aria-label={`Reject claim ${row.id}`}
            >
              <CancelOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ], [selectedIds, userMap, navigate, handleToggleSelect, handleOpenApproveConfirm, handleOpenActionDialog, actionLoading]);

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
            Finance Review Queue
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Review, approve, or return expense claims pending finance review.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {/* Bulk Actions */}
          {selectedIds.length > 0 && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>
                {selectedIds.length} selected
              </Typography>
              <Button
                variant="contained"
                color="success"
                size="small"
                startIcon={<CheckCircleOutlineIcon />}
                onClick={() => handleOpenApproveConfirm(selectedIds)}
                disabled={actionLoading}
                aria-label="Bulk approve selected claims"
              >
                Approve ({selectedIds.length})
              </Button>
              <Button
                variant="outlined"
                color="warning"
                size="small"
                startIcon={<ReplayIcon />}
                onClick={() => handleOpenActionDialog('return', selectedIds)}
                disabled={actionLoading}
                aria-label="Bulk return selected claims"
              >
                Return ({selectedIds.length})
              </Button>
              <Button
                variant="outlined"
                color="error"
                size="small"
                startIcon={<CancelOutlinedIcon />}
                onClick={() => handleOpenActionDialog('reject', selectedIds)}
                disabled={actionLoading}
                aria-label="Bulk reject selected claims"
              >
                Reject ({selectedIds.length})
              </Button>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
            </>
          )}

          {/* Export Button */}
          {userCanExport && (
            <>
              <Button
                variant="outlined"
                color="primary"
                size="small"
                startIcon={<FileDownloadIcon />}
                onClick={handleExportMenuOpen}
                aria-label="Export claims"
                aria-controls={exportMenuOpen ? 'export-menu' : undefined}
                aria-haspopup="true"
                aria-expanded={exportMenuOpen ? 'true' : undefined}
              >
                Export
              </Button>
              <Menu
                id="export-menu"
                anchorEl={exportAnchorEl}
                open={exportMenuOpen}
                onClose={handleExportMenuClose}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              >
                <MenuItem onClick={() => handleExport('csv')}>
                  <ListItemIcon>
                    <DescriptionIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>Export as CSV</ListItemText>
                </MenuItem>
                <MenuItem onClick={() => handleExport('excel')}>
                  <ListItemIcon>
                    <TableChartIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText>Export as Excel</ListItemText>
                </MenuItem>
              </Menu>
            </>
          )}
        </Box>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMessage('')}>
          {successMessage}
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
          {stats && stats.exceptionsCount > 0 && (
            <Chip
              label={`Exceptions: ${stats.exceptionsCount}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#ff9800', color: '#ff9800' }}
            />
          )}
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
        showStatus={false}
        showCategory
        showDepartment
        showCostCentre={false}
        showDateRange
        showAmountRange
        categoryOptions={categoryOptions}
        departmentOptions={departmentOptions}
        searchPlaceholder="Search by title, ID, or employee..."
        collapsible
        defaultExpanded={false}
      />

      {/* Exception Filter */}
      <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>
          Exception Filter:
        </Typography>
        <Chip
          label="All"
          size="small"
          variant={exceptionFilter === '' ? 'filled' : 'outlined'}
          color={exceptionFilter === '' ? 'primary' : 'default'}
          onClick={() => setExceptionFilter('')}
          sx={{ cursor: 'pointer' }}
        />
        <Chip
          label="Exceptions Only"
          size="small"
          variant={exceptionFilter === 'exceptions' ? 'filled' : 'outlined'}
          color={exceptionFilter === 'exceptions' ? 'warning' : 'default'}
          onClick={() => setExceptionFilter('exceptions')}
          sx={{ cursor: 'pointer' }}
        />
        <Chip
          label="No Exceptions"
          size="small"
          variant={exceptionFilter === 'no_exceptions' ? 'filled' : 'outlined'}
          color={exceptionFilter === 'no_exceptions' ? 'success' : 'default'}
          onClick={() => setExceptionFilter('no_exceptions')}
          sx={{ cursor: 'pointer' }}
        />

        {/* Select All toggle */}
        {!loading && filteredClaims.length > 0 && (
          <Box sx={{ ml: 'auto' }}>
            <Button
              size="small"
              variant="text"
              onClick={handleToggleSelectAll}
              sx={{ textTransform: 'none', fontSize: '0.8rem' }}
            >
              {selectedIds.length === filteredClaims.length ? 'Deselect All' : 'Select All'}
            </Button>
          </Box>
        )}
      </Box>

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={filteredClaims}
        loading={loading}
        onRowClick={handleRowClick}
        defaultSortField="daysPending"
        defaultSortOrder="desc"
        rowKeyField="id"
        emptyMessage="No claims pending finance review."
        hover
        pagination
        ariaLabel="Finance review queue table"
      />

      {/* Approve Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDialogOpen}
        title="Approve Claims"
        message={
          confirmTargetIds.length === 1
            ? `Are you sure you want to approve this claim?`
            : `Are you sure you want to approve ${confirmTargetIds.length} claims?`
        }
        confirmLabel="Approve"
        cancelLabel="Cancel"
        onConfirm={handleConfirmApprove}
        onCancel={handleCancelConfirm}
        variant="success"
        loading={actionLoading}
      />

      {/* Action Dialog (Return / Reject) */}
      <Dialog
        open={actionDialogOpen}
        onClose={handleCloseActionDialog}
        maxWidth="sm"
        fullWidth
        aria-labelledby="finance-action-dialog-title"
      >
        <DialogTitle id="finance-action-dialog-title">
          {getActionDialogTitle()}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {getActionDialogDescription()}
          </Typography>
          {actionTargetIds.length === 1 && (
            <Typography variant="body2" sx={{ mb: 2 }}>
              <strong>Claim:</strong> {claims.find((c) => c.id === actionTargetIds[0])?.title || actionTargetIds[0]}
              {' — '}
              {formatAmount(claims.find((c) => c.id === actionTargetIds[0])?.amount)}
            </Typography>
          )}
          {actionTargetIds.length > 1 && (
            <Typography variant="body2" sx={{ mb: 2 }}>
              <strong>{actionTargetIds.length} claims selected</strong>
              {' — Total: '}
              {formatAmount(
                claims
                  .filter((c) => actionTargetIds.includes(c.id))
                  .reduce((sum, c) => sum + (c.amount || 0), 0),
              )}
            </Typography>
          )}
          <TextField
            label="Reason"
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
            fullWidth
            multiline
            rows={4}
            required
            disabled={actionLoading}
            placeholder={
              actionType === 'reject'
                ? 'Explain why this claim is being rejected...'
                : 'Describe what corrections are needed...'
            }
            aria-label="Action reason"
            error={!actionReason.trim() && actionReason.length > 0}
            helperText={!actionReason.trim() && actionReason.length > 0 ? 'Reason is required.' : ''}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseActionDialog}
            disabled={actionLoading}
            color="inherit"
            variant="outlined"
            sx={{ color: 'text.secondary', borderColor: 'divider' }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmitAction}
            disabled={actionLoading || !actionReason.trim()}
            color={actionType === 'reject' ? 'error' : 'warning'}
            variant="contained"
            startIcon={actionLoading ? <CircularProgress size={18} color="inherit" /> : null}
          >
            {actionLoading ? 'Processing...' : getActionDialogTitle()}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default FinanceReviewPage;