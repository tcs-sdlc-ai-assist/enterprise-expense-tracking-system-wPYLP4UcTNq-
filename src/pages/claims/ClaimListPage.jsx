import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import VisibilityIcon from '@mui/icons-material/Visibility';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import dayjs from 'dayjs';
import DataTable from '../../components/common/DataTable.jsx';
import FilterBar from '../../components/common/FilterBar.jsx';
import StatusChip from '../../components/common/StatusChip.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getClaimsByUser, deleteClaim } from '../../services/claimService.js';
import { EXPENSE_STATUS, DATE_FORMATS } from '../../constants.js';

/**
 * Statuses in which a claim can be edited by the submitter.
 * @type {string[]}
 */
const EDITABLE_STATUSES = [
  EXPENSE_STATUS.DRAFT,
  EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
  EXPENSE_STATUS.CLARIFICATION_REQUIRED,
];

/**
 * Statuses in which a claim can be deleted.
 * @type {string[]}
 */
const DELETABLE_STATUSES = [
  EXPENSE_STATUS.DRAFT,
  EXPENSE_STATUS.CANCELLED,
];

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
 * Returns the rejection/return reason for a claim, if applicable.
 *
 * @param {Object} claim - The claim object.
 * @returns {string|null} The reason string, or null.
 */
const getClaimReason = (claim) => {
  if (!claim) {
    return null;
  }

  if (claim.status === EXPENSE_STATUS.REJECTED && claim.rejectionReason) {
    return claim.rejectionReason;
  }

  if (claim.status === EXPENSE_STATUS.RETURNED_FOR_CORRECTION && claim.returnReason) {
    return claim.returnReason;
  }

  if (claim.status === EXPENSE_STATUS.CLARIFICATION_REQUIRED && claim.notes) {
    return claim.notes;
  }

  if (claim.status === EXPENSE_STATUS.CANCELLED && claim.cancellationReason) {
    return claim.cancellationReason;
  }

  return null;
};

/**
 * ClaimListPage component that renders the employee's claims list.
 *
 * Displays all of the current user's expense claims in a DataTable with
 * columns for Claim ID, Date, Category, Amount, Status, and Submitted Date.
 * Supports filtering by status. Provides action buttons for Edit (draft/returned/
 * clarification only), Delete (draft/cancelled only), and View. Includes a
 * 'New Claim' button to navigate to the ClaimFormPage. Shows returned/rejected
 * claims with their reason.
 *
 * @returns {React.ReactElement}
 */
const ClaimListPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    category: '',
    startDate: '',
    endDate: '',
  });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [claimToDelete, setClaimToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  /**
   * Loads claims for the current user from the claim service.
   */
  const loadClaims = useCallback(() => {
    if (!user || !user.id) {
      setClaims([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const userClaims = getClaimsByUser(user.id, {
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      setClaims(userClaims);
    } catch (err) {
      console.error('[ClaimListPage] Error loading claims:', err);
      setError('Failed to load claims. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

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
        const descMatch = claim.description && claim.description.toLowerCase().includes(searchLower);
        const idMatch = claim.id && claim.id.toLowerCase().includes(searchLower);
        return titleMatch || descMatch || idMatch;
      });
    }

    if (filters.startDate) {
      const start = dayjs(filters.startDate).startOf('day');
      result = result.filter((claim) => {
        const expDate = dayjs(claim.expenseDate);
        return expDate.isAfter(start) || expDate.isSame(start, 'day');
      });
    }

    if (filters.endDate) {
      const end = dayjs(filters.endDate).endOf('day');
      result = result.filter((claim) => {
        const expDate = dayjs(claim.expenseDate);
        return expDate.isBefore(end) || expDate.isSame(end, 'day');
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
   * Navigates to the new claim form.
   */
  const handleNewClaim = useCallback(() => {
    navigate('/expenses/new');
  }, [navigate]);

  /**
   * Navigates to the claim detail/view page.
   *
   * @param {Object} claim - The claim to view.
   */
  const handleViewClaim = useCallback((claim) => {
    navigate(`/expenses/${claim.id}`);
  }, [navigate]);

  /**
   * Navigates to the claim edit form.
   *
   * @param {Object} claim - The claim to edit.
   */
  const handleEditClaim = useCallback((claim) => {
    navigate(`/expenses/${claim.id}`);
  }, [navigate]);

  /**
   * Opens the delete confirmation dialog.
   *
   * @param {Object} claim - The claim to delete.
   */
  const handleDeleteClick = useCallback((claim) => {
    setClaimToDelete(claim);
    setDeleteDialogOpen(true);
  }, []);

  /**
   * Closes the delete confirmation dialog.
   */
  const handleDeleteCancel = useCallback(() => {
    setDeleteDialogOpen(false);
    setClaimToDelete(null);
  }, []);

  /**
   * Confirms and executes the claim deletion.
   */
  const handleDeleteConfirm = useCallback(() => {
    if (!claimToDelete) {
      return;
    }

    setDeleting(true);
    setError('');
    setSuccessMessage('');

    try {
      deleteClaim(claimToDelete.id);
      setSuccessMessage(`Claim "${claimToDelete.title}" has been deleted.`);
      setDeleteDialogOpen(false);
      setClaimToDelete(null);
      loadClaims();
    } catch (err) {
      console.error('[ClaimListPage] Error deleting claim:', err);
      setError(err.message || 'Failed to delete claim. Please try again.');
      setDeleteDialogOpen(false);
      setClaimToDelete(null);
    } finally {
      setDeleting(false);
    }
  }, [claimToDelete, loadClaims]);

  /**
   * Handles row click to navigate to claim detail.
   *
   * @param {Object} row - The clicked row data.
   */
  const handleRowClick = useCallback((row) => {
    handleViewClaim(row);
  }, [handleViewClaim]);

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
      id: 'expenseDate',
      label: 'Date',
      minWidth: 110,
      format: (value) => {
        if (!value) return '—';
        return dayjs(value).format(DATE_FORMATS.DISPLAY);
      },
    },
    {
      id: 'title',
      label: 'Title',
      minWidth: 200,
      render: (row) => {
        const reason = getClaimReason(row);
        return (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {row.title}
            </Typography>
            {reason && (
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mt: 0.5 }}>
                <InfoOutlinedIcon sx={{ fontSize: 14, color: 'warning.main', mt: 0.25, flexShrink: 0 }} />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    lineHeight: 1.4,
                  }}
                >
                  {reason}
                </Typography>
              </Box>
            )}
          </Box>
        );
      },
    },
    {
      id: 'category',
      label: 'Category',
      minWidth: 140,
      format: (value) => value || '—',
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
      id: 'status',
      label: 'Status',
      minWidth: 160,
      render: (row) => <StatusChip status={row.status} />,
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
      id: 'actions',
      label: 'Actions',
      sortable: false,
      align: 'center',
      minWidth: 130,
      render: (row) => {
        const isEditable = EDITABLE_STATUSES.includes(row.status);
        const isDeletable = DELETABLE_STATUSES.includes(row.status);

        return (
          <Box
            sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip title="View">
              <IconButton
                size="small"
                onClick={() => handleViewClaim(row)}
                aria-label={`View claim ${row.id}`}
              >
                <VisibilityIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {isEditable && (
              <Tooltip title="Edit">
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => handleEditClaim(row)}
                  aria-label={`Edit claim ${row.id}`}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {isDeletable && (
              <Tooltip title="Delete">
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => handleDeleteClick(row)}
                  aria-label={`Delete claim ${row.id}`}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        );
      },
    },
  ], [handleViewClaim, handleEditClaim, handleDeleteClick]);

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
            My Claims
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            View and manage your expense claims.
          </Typography>
        </Box>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={handleNewClaim}
          aria-label="Create new claim"
        >
          New Claim
        </Button>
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

      {/* Summary Chips */}
      {!loading && claims.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip
            label={`Total: ${claims.length}`}
            size="small"
            variant="outlined"
          />
          <Chip
            label={`Draft: ${claims.filter((c) => c.status === EXPENSE_STATUS.DRAFT).length}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#757575', color: '#757575' }}
          />
          <Chip
            label={`Pending: ${claims.filter((c) =>
              c.status === EXPENSE_STATUS.SUBMITTED ||
              c.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL ||
              c.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW
            ).length}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#ed6c02', color: '#ed6c02' }}
          />
          <Chip
            label={`Approved: ${claims.filter((c) =>
              c.status === EXPENSE_STATUS.APPROVED_BY_MANAGER ||
              c.status === EXPENSE_STATUS.FINANCE_APPROVED ||
              c.status === EXPENSE_STATUS.READY_FOR_REIMBURSEMENT ||
              c.status === EXPENSE_STATUS.REIMBURSED
            ).length}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#2e7d32', color: '#2e7d32' }}
          />
          <Chip
            label={`Rejected: ${claims.filter((c) => c.status === EXPENSE_STATUS.REJECTED).length}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#d32f2f', color: '#d32f2f' }}
          />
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
        searchPlaceholder="Search by title, description, or ID..."
        collapsible
        defaultExpanded={false}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={filteredClaims}
        loading={loading}
        onRowClick={handleRowClick}
        defaultSortField="createdAt"
        defaultSortOrder="desc"
        rowKeyField="id"
        emptyMessage="No claims found. Click 'New Claim' to create your first expense claim."
        hover
        pagination
        ariaLabel="My expense claims table"
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete Claim"
        message={
          claimToDelete
            ? `Are you sure you want to delete the claim "${claimToDelete.title}"? This action cannot be undone.`
            : 'Are you sure you want to delete this claim?'
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        variant="danger"
        loading={deleting}
      />
    </Box>
  );
};

export default ClaimListPage;