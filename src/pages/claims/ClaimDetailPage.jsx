import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Timeline from '@mui/material/List';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import ReplayIcon from '@mui/icons-material/Replay';
import DownloadIcon from '@mui/icons-material/Download';
import VisibilityIcon from '@mui/icons-material/Visibility';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import DescriptionIcon from '@mui/icons-material/Description';
import ImageIcon from '@mui/icons-material/Image';
import PersonIcon from '@mui/icons-material/Person';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import CategoryIcon from '@mui/icons-material/Category';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import BusinessIcon from '@mui/icons-material/Business';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import SendIcon from '@mui/icons-material/Send';
import ThumbUpAltOutlinedIcon from '@mui/icons-material/ThumbUpAltOutlined';
import ThumbDownAltOutlinedIcon from '@mui/icons-material/ThumbDownAltOutlined';
import dayjs from 'dayjs';
import StatusChip from '../../components/common/StatusChip.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getClaimById } from '../../services/claimService.js';
import { approveClaim, rejectClaim, requestClarification, returnForCorrection, canUserApproveClaim } from '../../services/approvalService.js';
import { getLogsByClaimId, enrichLogsWithUserNames } from '../../services/auditService.js';
import { getReceiptsByClaimId, getReceiptById } from '../../services/receiptService.js';
import { validateClaim } from '../../services/policyService.js';
import { getUsers } from '../../services/storageService.js';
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
 * Formats file size in bytes to a human-readable string.
 *
 * @param {number} bytes - The file size in bytes.
 * @returns {string} Formatted file size string.
 */
const formatFileSize = (bytes) => {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

/**
 * Returns an icon component based on file MIME type.
 *
 * @param {string} fileType - The MIME type of the file.
 * @returns {React.ReactElement} The icon element.
 */
const getFileIcon = (fileType) => {
  if (fileType && fileType.startsWith('image/')) {
    return <ImageIcon fontSize="small" color="primary" />;
  }
  return <DescriptionIcon fontSize="small" color="primary" />;
};

/**
 * Returns an icon and color for an audit log action.
 *
 * @param {string} action - The audit action string.
 * @returns {{ icon: React.ReactElement, color: string }}
 */
const getAuditActionConfig = (action) => {
  switch (action) {
    case 'created':
      return { icon: <ReceiptLongIcon fontSize="small" />, color: 'text.secondary' };
    case 'submitted':
      return { icon: <SendIcon fontSize="small" />, color: 'info.main' };
    case 'edited':
      return { icon: <EditIcon fontSize="small" />, color: 'text.secondary' };
    case 'manager_approved':
    case 'finance_approved':
    case 'auto_approved':
      return { icon: <ThumbUpAltOutlinedIcon fontSize="small" />, color: 'success.main' };
    case 'rejected':
      return { icon: <ThumbDownAltOutlinedIcon fontSize="small" />, color: 'error.main' };
    case 'clarification_requested':
      return { icon: <HelpOutlineIcon fontSize="small" />, color: 'warning.main' };
    case 'returned':
      return { icon: <ReplayIcon fontSize="small" />, color: 'warning.main' };
    case 'routed_to_manager':
    case 'routed_to_finance':
      return { icon: <PersonIcon fontSize="small" />, color: 'info.main' };
    case 'ready_for_reimbursement':
      return { icon: <AccountBalanceWalletIcon fontSize="small" />, color: 'success.main' };
    case 'reimbursed':
      return { icon: <CheckCircleOutlineIcon fontSize="small" />, color: 'success.main' };
    case 'cancelled':
      return { icon: <CancelOutlinedIcon fontSize="small" />, color: 'text.disabled' };
    case 'receipt_attached':
    case 'receipt_removed':
      return { icon: <AttachFileIcon fontSize="small" />, color: 'text.secondary' };
    case 'routing_exception':
      return { icon: <WarningAmberIcon fontSize="small" />, color: 'error.main' };
    default:
      return { icon: <InfoOutlinedIcon fontSize="small" />, color: 'text.secondary' };
  }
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
 * ClaimDetailPage component that renders a full expense claim detail view.
 *
 * Shows all claim fields, attached receipts with download/preview,
 * policy validation status, current status with StatusChip, and full
 * audit trail/timeline. For managers: approve/reject/request clarification
 * action buttons with reason dialog. For finance: approve/return buttons.
 * Read-only for employees (except draft claims which can be edited).
 *
 * @returns {React.ReactElement}
 */
const ClaimDetailPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id: claimId } = useParams();

  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [validationResult, setValidationResult] = useState(null);
  const [userMap, setUserMap] = useState({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState(null);

  // Action dialog state
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [actionType, setActionType] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Confirm dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);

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
      console.error('[ClaimDetailPage] Error loading users:', err);
    }
  }, []);

  /**
   * Loads claim data, audit logs, receipts, and validation.
   */
  const loadClaimData = useCallback(() => {
    if (!claimId) {
      setError('No claim ID provided.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const claimData = getClaimById(claimId);
      if (!claimData) {
        setError('Claim not found.');
        setLoading(false);
        return;
      }

      setClaim(claimData);

      // Load audit logs
      try {
        const logs = getLogsByClaimId(claimId);
        const enrichedLogs = enrichLogsWithUserNames(logs);
        setAuditLogs(enrichedLogs);
      } catch (logErr) {
        console.error('[ClaimDetailPage] Error loading audit logs:', logErr);
      }

      // Load receipts
      try {
        const claimReceipts = getReceiptsByClaimId(claimId);
        setReceipts(claimReceipts);
      } catch (receiptErr) {
        console.error('[ClaimDetailPage] Error loading receipts:', receiptErr);
      }

      // Run policy validation
      try {
        const result = validateClaim({
          title: claimData.title,
          amount: claimData.amount,
          currency: claimData.currency,
          category: claimData.category,
          expenseDate: claimData.expenseDate,
          description: claimData.description,
          receiptUrl: claimData.receiptUrl,
          notes: claimData.notes,
          mileage: claimData.mileage,
          mileageRate: claimData.mileageRate,
        });
        setValidationResult(result);
      } catch (valErr) {
        console.error('[ClaimDetailPage] Error validating claim:', valErr);
      }
    } catch (err) {
      console.error('[ClaimDetailPage] Error loading claim:', err);
      setError(`Failed to load claim: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [claimId]);

  useEffect(() => {
    loadClaimData();
  }, [loadClaimData]);

  /**
   * Determines if the current user can edit this claim.
   */
  const canEdit = useMemo(() => {
    if (!claim || !user) return false;
    if (claim.submittedBy !== user.id && user.role !== 'Admin') return false;
    return EDITABLE_STATUSES.includes(claim.status);
  }, [claim, user]);

  /**
   * Determines if the current user can approve this claim.
   */
  const canApprove = useMemo(() => {
    if (!claim || !user) return false;
    return canUserApproveClaim(user.id, claimId);
  }, [claim, user, claimId]);

  /**
   * Determines if the current user is a finance reviewer for this claim.
   */
  const isFinanceReviewer = useMemo(() => {
    if (!claim || !user) return false;
    return (user.role === 'Finance' || user.role === 'Admin') &&
      claim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW;
  }, [claim, user]);

  /**
   * Determines if the current user is a manager reviewer for this claim.
   */
  const isManagerReviewer = useMemo(() => {
    if (!claim || !user) return false;
    return (user.role === 'Manager' || user.role === 'Admin') &&
      (claim.status === EXPENSE_STATUS.SUBMITTED ||
        claim.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
  }, [claim, user]);

  /**
   * Navigates back to the claims list or approvals page.
   */
  const handleBack = useCallback(() => {
    if (isManagerReviewer || isFinanceReviewer) {
      navigate(-1);
    } else {
      navigate('/expenses');
    }
  }, [navigate, isManagerReviewer, isFinanceReviewer]);

  /**
   * Navigates to the edit form.
   */
  const handleEdit = useCallback(() => {
    navigate(`/expenses/${claimId}`);
  }, [navigate, claimId]);

  /**
   * Opens the action dialog for approve/reject/clarification/return.
   *
   * @param {string} type - The action type.
   */
  const handleOpenActionDialog = useCallback((type) => {
    setActionType(type);
    setActionReason('');
    if (type === 'approve') {
      setConfirmAction('approve');
      setConfirmDialogOpen(true);
    } else {
      setActionDialogOpen(true);
    }
  }, []);

  /**
   * Closes the action dialog.
   */
  const handleCloseActionDialog = useCallback(() => {
    setActionDialogOpen(false);
    setActionType('');
    setActionReason('');
  }, []);

  /**
   * Handles the approve confirmation.
   */
  const handleConfirmApprove = useCallback(() => {
    setConfirmDialogOpen(false);
    setActionLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      approveClaim(claimId, { comments: 'Approved.' });
      setSuccessMessage('Claim approved successfully.');
      loadClaimData();
    } catch (err) {
      console.error('[ClaimDetailPage] Error approving claim:', err);
      setError(err.message || 'Failed to approve claim.');
    } finally {
      setActionLoading(false);
    }
  }, [claimId, loadClaimData]);

  /**
   * Handles the cancel of approve confirmation.
   */
  const handleCancelConfirm = useCallback(() => {
    setConfirmDialogOpen(false);
    setConfirmAction(null);
  }, []);

  /**
   * Submits the action (reject, clarification, return).
   */
  const handleSubmitAction = useCallback(() => {
    if (!actionReason.trim() && actionType !== 'approve') {
      return;
    }

    setActionLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      if (actionType === 'reject') {
        rejectClaim(claimId, { reason: actionReason.trim() });
        setSuccessMessage('Claim rejected.');
      } else if (actionType === 'clarification') {
        requestClarification(claimId, { reason: actionReason.trim() });
        setSuccessMessage('Clarification requested.');
      } else if (actionType === 'return') {
        returnForCorrection(claimId, { reason: actionReason.trim() });
        setSuccessMessage('Claim returned for correction.');
      }

      handleCloseActionDialog();
      loadClaimData();
    } catch (err) {
      console.error(`[ClaimDetailPage] Error performing ${actionType}:`, err);
      setError(err.message || `Failed to ${actionType} claim.`);
    } finally {
      setActionLoading(false);
    }
  }, [actionType, actionReason, claimId, handleCloseActionDialog, loadClaimData]);

  /**
   * Opens receipt preview dialog.
   *
   * @param {Object} receipt - The receipt to preview.
   */
  const handlePreviewReceipt = useCallback((receipt) => {
    try {
      const fullReceipt = getReceiptById(receipt.id);
      if (fullReceipt && fullReceipt.fileContent) {
        setPreviewReceipt(fullReceipt);
        setPreviewOpen(true);
      } else {
        setError('Receipt content not available for preview.');
      }
    } catch (err) {
      console.error('[ClaimDetailPage] Error loading receipt for preview:', err);
      setError('Failed to load receipt preview.');
    }
  }, []);

  /**
   * Closes receipt preview dialog.
   */
  const handleClosePreview = useCallback(() => {
    setPreviewOpen(false);
    setPreviewReceipt(null);
  }, []);

  /**
   * Downloads a receipt file.
   *
   * @param {Object} receipt - The receipt to download.
   */
  const handleDownloadReceipt = useCallback((receipt) => {
    try {
      const fullReceipt = getReceiptById(receipt.id);
      if (fullReceipt && fullReceipt.fileContent) {
        const link = document.createElement('a');
        link.href = fullReceipt.fileContent;
        link.download = fullReceipt.fileName || 'receipt';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        setError('Receipt content not available for download.');
      }
    } catch (err) {
      console.error('[ClaimDetailPage] Error downloading receipt:', err);
      setError('Failed to download receipt.');
    }
  }, []);

  /**
   * Returns the action dialog title based on action type.
   *
   * @returns {string}
   */
  const getActionDialogTitle = () => {
    switch (actionType) {
      case 'reject':
        return 'Reject Claim';
      case 'clarification':
        return 'Request Clarification';
      case 'return':
        return 'Return for Correction';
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
    switch (actionType) {
      case 'reject':
        return 'Please provide a reason for rejecting this claim. The submitter will be notified.';
      case 'clarification':
        return 'Please describe what clarification is needed. The submitter will be notified.';
      case 'return':
        return 'Please describe what corrections are needed. The submitter will be able to edit and resubmit.';
      default:
        return '';
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '40vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!claim) {
    return (
      <Box sx={{ maxWidth: 900, mx: 'auto' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 1 }}>
          <IconButton onClick={() => navigate('/expenses')} aria-label="Go back" size="small">
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
            Claim Detail
          </Typography>
        </Box>
        <Alert severity="error">{error || 'Claim not found.'}</Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1100, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton onClick={handleBack} aria-label="Go back" size="small">
            <ArrowBackIcon />
          </IconButton>
          <Box>
            <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
              {claim.title}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontFamily: 'monospace' }}>
              {claim.id}
            </Typography>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <StatusChip status={claim.status} size="medium" />
          {canEdit && (
            <Button
              variant="outlined"
              color="primary"
              startIcon={<EditIcon />}
              onClick={handleEdit}
              size="small"
              aria-label="Edit claim"
            >
              Edit
            </Button>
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

      {/* Rejection / Return / Clarification Reason */}
      {claim.status === EXPENSE_STATUS.REJECTED && claim.rejectionReason && (
        <Alert severity="error" sx={{ mb: 2 }} icon={<ThumbDownAltOutlinedIcon />}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Rejection Reason</Typography>
          <Typography variant="body2">{claim.rejectionReason}</Typography>
        </Alert>
      )}

      {claim.status === EXPENSE_STATUS.RETURNED_FOR_CORRECTION && claim.returnReason && (
        <Alert severity="warning" sx={{ mb: 2 }} icon={<ReplayIcon />}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Return Reason</Typography>
          <Typography variant="body2">{claim.returnReason}</Typography>
        </Alert>
      )}

      {claim.status === EXPENSE_STATUS.CLARIFICATION_REQUIRED && claim.notes && (
        <Alert severity="warning" sx={{ mb: 2 }} icon={<HelpOutlineIcon />}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Clarification Requested</Typography>
          <Typography variant="body2">{claim.notes}</Typography>
        </Alert>
      )}

      {claim.status === EXPENSE_STATUS.CANCELLED && claim.cancellationReason && (
        <Alert severity="info" sx={{ mb: 2 }} icon={<CancelOutlinedIcon />}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Cancellation Reason</Typography>
          <Typography variant="body2">{claim.cancellationReason}</Typography>
        </Alert>
      )}

      {/* Action Buttons for Approvers */}
      {(canApprove || isFinanceReviewer) && (
        <Paper elevation={1} sx={{ p: 2, mb: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>
            Actions
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button
              variant="contained"
              color="success"
              startIcon={actionLoading ? <CircularProgress size={18} color="inherit" /> : <CheckCircleOutlineIcon />}
              onClick={() => handleOpenActionDialog('approve')}
              disabled={actionLoading}
              aria-label="Approve claim"
            >
              Approve
            </Button>
            {isManagerReviewer && (
              <Button
                variant="outlined"
                color="warning"
                startIcon={<HelpOutlineIcon />}
                onClick={() => handleOpenActionDialog('clarification')}
                disabled={actionLoading}
                aria-label="Request clarification"
              >
                Request Clarification
              </Button>
            )}
            {(isManagerReviewer || isFinanceReviewer) && (
              <Button
                variant="outlined"
                color="warning"
                startIcon={<ReplayIcon />}
                onClick={() => handleOpenActionDialog('return')}
                disabled={actionLoading}
                aria-label="Return for correction"
              >
                Return for Correction
              </Button>
            )}
            <Button
              variant="outlined"
              color="error"
              startIcon={<CancelOutlinedIcon />}
              onClick={() => handleOpenActionDialog('reject')}
              disabled={actionLoading}
              aria-label="Reject claim"
            >
              Reject
            </Button>
          </Box>
        </Paper>
      )}

      <Grid container spacing={3}>
        {/* Main Details */}
        <Grid item xs={12} md={8}>
          <Paper elevation={1} sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
              Expense Details
            </Typography>

            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <AccountBalanceWalletIcon fontSize="small" color="action" />
                  <Typography variant="caption" color="text.secondary">Amount</Typography>
                </Box>
                <Typography variant="h5" sx={{ fontWeight: 600 }}>
                  {formatAmount(claim.amount, claim.currency)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {claim.currency}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <CalendarTodayIcon fontSize="small" color="action" />
                  <Typography variant="caption" color="text.secondary">Expense Date</Typography>
                </Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {claim.expenseDate ? dayjs(claim.expenseDate).format(DATE_FORMATS.DISPLAY) : '—'}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <CategoryIcon fontSize="small" color="action" />
                  <Typography variant="caption" color="text.secondary">Category</Typography>
                </Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {claim.category || '—'}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <BusinessIcon fontSize="small" color="action" />
                  <Typography variant="caption" color="text.secondary">Department</Typography>
                </Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {claim.department || '—'}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <BusinessIcon fontSize="small" color="action" />
                  <Typography variant="caption" color="text.secondary">Cost Centre</Typography>
                </Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {claim.costCentre || '—'}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <PersonIcon fontSize="small" color="action" />
                  <Typography variant="caption" color="text.secondary">Submitted By</Typography>
                </Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {resolveUserName(claim.submittedBy, userMap)}
                </Typography>
              </Grid>

              {claim.submittedAt && (
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <CalendarTodayIcon fontSize="small" color="action" />
                    <Typography variant="caption" color="text.secondary">Submitted At</Typography>
                  </Box>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {dayjs(claim.submittedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)}
                  </Typography>
                </Grid>
              )}

              {claim.approvedBy && (
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <PersonIcon fontSize="small" color="action" />
                    <Typography variant="caption" color="text.secondary">Approved By</Typography>
                  </Box>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {resolveUserName(claim.approvedBy, userMap)}
                  </Typography>
                  {claim.approvedAt && (
                    <Typography variant="caption" color="text.secondary">
                      {dayjs(claim.approvedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)}
                    </Typography>
                  )}
                </Grid>
              )}

              {claim.financeReviewedBy && (
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <PersonIcon fontSize="small" color="action" />
                    <Typography variant="caption" color="text.secondary">Finance Reviewed By</Typography>
                  </Box>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {resolveUserName(claim.financeReviewedBy, userMap)}
                  </Typography>
                  {claim.financeReviewedAt && (
                    <Typography variant="caption" color="text.secondary">
                      {dayjs(claim.financeReviewedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)}
                    </Typography>
                  )}
                </Grid>
              )}

              {claim.reimbursedAt && (
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <AccountBalanceWalletIcon fontSize="small" color="action" />
                    <Typography variant="caption" color="text.secondary">Reimbursed At</Typography>
                  </Box>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {dayjs(claim.reimbursedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)}
                  </Typography>
                </Grid>
              )}

              {claim.mileage !== undefined && claim.mileage !== null && (
                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">Mileage</Typography>
                  <Typography variant="body1" sx={{ fontWeight: 500 }}>
                    {claim.mileage} miles @ ${claim.mileageRate}/mile
                  </Typography>
                </Grid>
              )}
            </Grid>

            {/* Description */}
            {claim.description && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" sx={{ mb: 0.5, fontWeight: 600 }}>
                  Description
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                  {claim.description}
                </Typography>
              </>
            )}

            {/* Notes */}
            {claim.notes && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" sx={{ mb: 0.5, fontWeight: 600 }}>
                  Notes
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                  {claim.notes}
                </Typography>
              </>
            )}
          </Paper>

          {/* Receipts / Attachments */}
          <Paper elevation={1} sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
              Receipts / Attachments
            </Typography>

            {receipts.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 3 }}>
                <AttachFileIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  No receipts attached.
                </Typography>
              </Box>
            ) : (
              <List disablePadding>
                {receipts.map((receipt) => (
                  <ListItem
                    key={receipt.id}
                    sx={{
                      border: 1,
                      borderColor: 'divider',
                      borderRadius: 1,
                      mb: 0.5,
                      px: 2,
                    }}
                    secondaryAction={
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <Tooltip title="Preview">
                          <IconButton
                            edge="end"
                            size="small"
                            onClick={() => handlePreviewReceipt(receipt)}
                            aria-label={`Preview receipt ${receipt.fileName}`}
                          >
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Download">
                          <IconButton
                            edge="end"
                            size="small"
                            onClick={() => handleDownloadReceipt(receipt)}
                            aria-label={`Download receipt ${receipt.fileName}`}
                          >
                            <DownloadIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    }
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      {getFileIcon(receipt.fileType)}
                    </ListItemIcon>
                    <ListItemText
                      primary={receipt.fileName}
                      secondary={`${formatFileSize(receipt.fileSize)} • Uploaded ${dayjs(receipt.uploadedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)}`}
                      primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                      secondaryTypographyProps={{ variant: 'caption' }}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>

          {/* Audit Trail / Timeline */}
          <Paper elevation={1} sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
              Audit Trail
            </Typography>

            {auditLogs.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No audit log entries found.
              </Typography>
            ) : (
              <List disablePadding>
                {auditLogs.map((log, index) => {
                  const config = getAuditActionConfig(log.action);
                  return (
                    <React.Fragment key={log.id}>
                      <ListItem
                        alignItems="flex-start"
                        sx={{ px: 0, py: 1 }}
                      >
                        <ListItemIcon sx={{ minWidth: 36, mt: 0.5, color: config.color }}>
                          {config.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                {log.actorName || resolveUserName(log.performedBy, userMap)}
                              </Typography>
                              <Chip
                                label={log.action.replace(/_/g, ' ')}
                                size="small"
                                variant="outlined"
                                sx={{ fontSize: '0.7rem', height: 20, textTransform: 'capitalize' }}
                              />
                              <Typography variant="caption" color="text.secondary">
                                {dayjs(log.performedAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)}
                              </Typography>
                            </Box>
                          }
                          secondary={
                            <Box sx={{ mt: 0.5 }}>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {log.details}
                              </Typography>
                              {log.previousStatus && log.newStatus && (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                                  <StatusChip status={log.previousStatus} size="small" variant="outlined" />
                                  <Typography variant="caption" color="text.secondary">→</Typography>
                                  <StatusChip status={log.newStatus} size="small" />
                                </Box>
                              )}
                            </Box>
                          }
                        />
                      </ListItem>
                      {index < auditLogs.length - 1 && (
                        <Divider component="li" variant="inset" sx={{ ml: 4.5 }} />
                      )}
                    </React.Fragment>
                  );
                })}
              </List>
            )}
          </Paper>
        </Grid>

        {/* Sidebar */}
        <Grid item xs={12} md={4}>
          {/* Status Summary */}
          <Paper elevation={1} sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>
              Status
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.5 }}>
              <StatusChip status={claim.status} size="medium" />
            </Box>
            <Divider sx={{ my: 1.5 }} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="text.secondary">Created</Typography>
                <Typography variant="caption" sx={{ fontWeight: 500 }}>
                  {claim.createdAt ? dayjs(claim.createdAt).format(DATE_FORMATS.DISPLAY) : '—'}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="text.secondary">Last Updated</Typography>
                <Typography variant="caption" sx={{ fontWeight: 500 }}>
                  {claim.updatedAt ? dayjs(claim.updatedAt).format(DATE_FORMATS.DISPLAY) : '—'}
                </Typography>
              </Box>
            </Box>
          </Paper>

          {/* Policy Validation */}
          {validationResult && (validationResult.errors.length > 0 || validationResult.warnings.length > 0) && (
            <Paper elevation={1} sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                Policy Validation
              </Typography>

              {validationResult.errors.length > 0 && (
                <Box sx={{ mb: 1 }}>
                  {validationResult.errors.map((err, idx) => (
                    <Box
                      key={`err-${idx}`}
                      sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mb: 0.5 }}
                    >
                      <ErrorOutlineIcon sx={{ fontSize: 16, color: 'error.main', mt: 0.25 }} />
                      <Typography variant="caption" color="error.main">
                        {err.message}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}

              {validationResult.warnings.length > 0 && (
                <Box>
                  {validationResult.warnings.map((warn, idx) => (
                    <Box
                      key={`warn-${idx}`}
                      sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mb: 0.5 }}
                    >
                      <WarningAmberIcon sx={{ fontSize: 16, color: 'warning.main', mt: 0.25 }} />
                      <Typography variant="caption" color="text.secondary">
                        {warn.message}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Paper>
          )}

          {validationResult && validationResult.errors.length === 0 && validationResult.warnings.length === 0 && (
            <Paper elevation={1} sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                Policy Validation
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <CheckCircleOutlineIcon sx={{ fontSize: 16, color: 'success.main' }} />
                <Typography variant="caption" color="success.main">
                  All policy checks passed.
                </Typography>
              </Box>
            </Paper>
          )}

          {/* Claim Summary */}
          <Paper elevation={1} sx={{ p: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
              Summary
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
              <Typography variant="caption" color="text.secondary" component="div">
                <strong>Amount:</strong> {formatAmount(claim.amount, claim.currency)}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div">
                <strong>Category:</strong> {claim.category || '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div">
                <strong>Department:</strong> {claim.department || '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div">
                <strong>Cost Centre:</strong> {claim.costCentre || '—'}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div">
                <strong>Receipts:</strong> {receipts.length}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="div">
                <strong>Audit Entries:</strong> {auditLogs.length}
              </Typography>
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* Approve Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDialogOpen}
        title="Approve Claim"
        message={`Are you sure you want to approve "${claim.title}" for ${formatAmount(claim.amount, claim.currency)}?`}
        confirmLabel="Approve"
        cancelLabel="Cancel"
        onConfirm={handleConfirmApprove}
        onCancel={handleCancelConfirm}
        variant="success"
        loading={actionLoading}
      />

      {/* Action Dialog (Reject / Clarification / Return) */}
      <Dialog
        open={actionDialogOpen}
        onClose={handleCloseActionDialog}
        maxWidth="sm"
        fullWidth
        aria-labelledby="action-dialog-title"
      >
        <DialogTitle id="action-dialog-title">
          {getActionDialogTitle()}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {getActionDialogDescription()}
          </Typography>
          <Typography variant="body2" sx={{ mb: 2 }}>
            <strong>Claim:</strong> {claim.title} — {formatAmount(claim.amount, claim.currency)}
          </Typography>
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
                : actionType === 'clarification'
                  ? 'Describe what information is needed...'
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

      {/* Receipt Preview Dialog */}
      <Dialog
        open={previewOpen}
        onClose={handleClosePreview}
        maxWidth="md"
        fullWidth
        aria-labelledby="receipt-preview-title"
      >
        <DialogTitle id="receipt-preview-title" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6" component="span">
            {previewReceipt ? previewReceipt.fileName : 'Receipt Preview'}
          </Typography>
          <Button onClick={handleClosePreview} size="small" color="inherit">
            Close
          </Button>
        </DialogTitle>
        <DialogContent>
          {previewReceipt && previewReceipt.fileContent && (
            <Box sx={{ textAlign: 'center' }}>
              {previewReceipt.fileType && previewReceipt.fileType.startsWith('image/') ? (
                <Box
                  component="img"
                  src={previewReceipt.fileContent}
                  alt={previewReceipt.fileName}
                  sx={{
                    maxWidth: '100%',
                    maxHeight: '70vh',
                    objectFit: 'contain',
                    borderRadius: 1,
                  }}
                />
              ) : previewReceipt.fileType === 'application/pdf' ? (
                <Box
                  component="iframe"
                  src={previewReceipt.fileContent}
                  title={previewReceipt.fileName}
                  sx={{
                    width: '100%',
                    height: '70vh',
                    border: 'none',
                    borderRadius: 1,
                  }}
                />
              ) : (
                <Box sx={{ py: 4 }}>
                  <DescriptionIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
                  <Typography variant="body2" color="text.secondary">
                    Preview not available for this file type. Please download the file to view it.
                  </Typography>
                  <Button
                    variant="outlined"
                    startIcon={<DownloadIcon />}
                    onClick={() => handleDownloadReceipt(previewReceipt)}
                    sx={{ mt: 2 }}
                  >
                    Download
                  </Button>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
};

export default ClaimDetailPage;