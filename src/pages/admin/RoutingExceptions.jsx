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
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Divider from '@mui/material/Divider';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import RefreshIcon from '@mui/icons-material/Refresh';
import PersonIcon from '@mui/icons-material/Person';
import VisibilityIcon from '@mui/icons-material/Visibility';
import dayjs from 'dayjs';
import DataTable from '../../components/common/DataTable.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  getRoutingExceptions,
  resolveException,
} from '../../services/configService.js';
import { getUsers } from '../../services/storageService.js';
import { getClaimById } from '../../services/claimService.js';
import { DATE_FORMATS } from '../../constants.js';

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
 * RoutingExceptions component that renders the admin panel for viewing
 * and resolving routing exceptions.
 *
 * Lists claims with no valid approver, showing claim ID, employee,
 * department, reason, detected date. Admin can manually assign approver
 * or resolve exception. All actions are audit logged.
 *
 * @returns {React.ReactElement}
 */
const RoutingExceptions = () => {
  const { user } = useAuth();

  const [exceptions, setExceptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [userMap, setUserMap] = useState({});
  const [showResolved, setShowResolved] = useState(false);

  // Resolve dialog state
  const [resolveDialogOpen, setResolveDialogOpen] = useState(false);
  const [resolvingException, setResolvingException] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [selectedApprover, setSelectedApprover] = useState('');
  const [resolving, setResolving] = useState(false);

  // Detail dialog state
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [detailException, setDetailException] = useState(null);
  const [detailClaim, setDetailClaim] = useState(null);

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
      console.error('[RoutingExceptions] Error loading users:', err);
    }
  }, []);

  /**
   * Loads routing exceptions from the config service.
   */
  const loadExceptions = useCallback(() => {
    setLoading(true);
    setError('');

    try {
      const allExceptions = getRoutingExceptions({ unresolvedOnly: false });

      // Enrich exceptions with claim and user data
      const enriched = allExceptions.map((exc) => {
        let claim = null;
        try {
          claim = getClaimById(exc.claimId);
        } catch (claimErr) {
          console.error('[RoutingExceptions] Error loading claim for exception:', claimErr);
        }

        return {
          ...exc,
          claimTitle: claim ? claim.title : '—',
          claimAmount: claim ? claim.amount : null,
          claimCurrency: claim ? claim.currency : 'USD',
          claimDepartment: claim ? claim.department : '—',
          claimCostCentre: claim ? claim.costCentre : '—',
          claimStatus: claim ? claim.status : '—',
          submittedBy: claim ? claim.submittedBy : null,
          employeeName: claim ? resolveUserName(claim.submittedBy, userMap) : '—',
          createdByName: resolveUserName(exc.createdBy, userMap),
          resolvedByName: exc.resolvedBy ? resolveUserName(exc.resolvedBy, userMap) : '—',
        };
      });

      setExceptions(enriched);
    } catch (err) {
      console.error('[RoutingExceptions] Error loading routing exceptions:', err);
      setError('Failed to load routing exceptions. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [userMap]);

  useEffect(() => {
    if (Object.keys(userMap).length > 0) {
      loadExceptions();
    }
  }, [loadExceptions, userMap]);

  /**
   * Filters exceptions based on the showResolved toggle.
   */
  const filteredExceptions = useMemo(() => {
    if (showResolved) {
      return exceptions;
    }
    return exceptions.filter((exc) => !exc.resolved);
  }, [exceptions, showResolved]);

  /**
   * Counts of resolved and unresolved exceptions.
   */
  const exceptionCounts = useMemo(() => {
    const unresolved = exceptions.filter((exc) => !exc.resolved).length;
    const resolved = exceptions.filter((exc) => exc.resolved).length;
    return { unresolved, resolved, total: exceptions.length };
  }, [exceptions]);

  /**
   * Gets manager/admin users for the approver dropdown.
   */
  const approverOptions = useMemo(() => {
    const users = Object.values(userMap);
    return users.filter(
      (u) => u.role === 'Manager' || u.role === 'Finance' || u.role === 'Admin',
    );
  }, [userMap]);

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
   * Opens the resolve dialog for an exception.
   *
   * @param {Object} exception - The exception to resolve.
   */
  const handleOpenResolveDialog = useCallback((exception) => {
    setResolvingException(exception);
    setResolutionNotes('');
    setSelectedApprover('');
    setResolveDialogOpen(true);
  }, []);

  /**
   * Closes the resolve dialog.
   */
  const handleCloseResolveDialog = useCallback(() => {
    setResolveDialogOpen(false);
    setResolvingException(null);
    setResolutionNotes('');
    setSelectedApprover('');
  }, []);

  /**
   * Handles resolving the exception.
   */
  const handleResolve = useCallback(() => {
    if (!resolvingException) {
      return;
    }

    setResolving(true);
    setError('');
    setSuccessMessage('');

    try {
      let notes = resolutionNotes.trim();

      if (selectedApprover) {
        const approver = userMap[selectedApprover];
        const approverName = approver
          ? `${approver.firstName} ${approver.lastName} (${approver.role})`
          : selectedApprover;
        notes = notes
          ? `Manually assigned approver: ${approverName}. ${notes}`
          : `Manually assigned approver: ${approverName}.`;
      }

      resolveException(resolvingException.id, notes);
      setSuccessMessage(
        `Routing exception for claim "${resolvingException.claimId}" has been resolved.`,
      );

      handleCloseResolveDialog();
      loadExceptions();
    } catch (err) {
      console.error('[RoutingExceptions] Error resolving exception:', err);
      setError(err.message || 'Failed to resolve routing exception. Please try again.');
    } finally {
      setResolving(false);
    }
  }, [resolvingException, resolutionNotes, selectedApprover, userMap, handleCloseResolveDialog, loadExceptions]);

  /**
   * Opens the detail dialog for an exception.
   *
   * @param {Object} exception - The exception to view details for.
   */
  const handleOpenDetailDialog = useCallback((exception) => {
    setDetailException(exception);

    let claim = null;
    try {
      claim = getClaimById(exception.claimId);
    } catch (err) {
      console.error('[RoutingExceptions] Error loading claim for detail:', err);
    }
    setDetailClaim(claim);
    setDetailDialogOpen(true);
  }, []);

  /**
   * Closes the detail dialog.
   */
  const handleCloseDetailDialog = useCallback(() => {
    setDetailDialogOpen(false);
    setDetailException(null);
    setDetailClaim(null);
  }, []);

  /**
   * Handles the show resolved toggle.
   */
  const handleToggleShowResolved = useCallback(() => {
    setShowResolved((prev) => !prev);
  }, []);

  /**
   * Handles manual refresh.
   */
  const handleRefresh = useCallback(() => {
    loadExceptions();
  }, [loadExceptions]);

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(
    () => [
      {
        id: 'claimId',
        label: 'Claim ID',
        minWidth: 130,
        render: (row) => (
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              fontFamily: 'monospace',
              fontSize: '0.8rem',
              color: row.resolved ? 'text.disabled' : 'primary.main',
            }}
          >
            {row.claimId}
          </Typography>
        ),
      },
      {
        id: 'employeeName',
        label: 'Employee',
        minWidth: 150,
        render: (row) => (
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              color: row.resolved ? 'text.disabled' : 'text.primary',
            }}
          >
            {row.employeeName || resolveUserName(row.submittedBy, userMap)}
          </Typography>
        ),
      },
      {
        id: 'claimTitle',
        label: 'Claim Title',
        minWidth: 200,
        render: (row) => (
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              color: row.resolved ? 'text.disabled' : 'text.primary',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {row.claimTitle || '—'}
          </Typography>
        ),
      },
      {
        id: 'claimDepartment',
        label: 'Department',
        minWidth: 130,
        render: (row) => (
          <Typography
            variant="body2"
            color={row.resolved ? 'text.disabled' : 'text.secondary'}
          >
            {row.claimDepartment || '—'}
          </Typography>
        ),
      },
      {
        id: 'claimAmount',
        label: 'Amount',
        minWidth: 110,
        align: 'right',
        render: (row) => (
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              color: row.resolved ? 'text.disabled' : 'text.primary',
            }}
          >
            {formatAmount(row.claimAmount, row.claimCurrency)}
          </Typography>
        ),
      },
      {
        id: 'reason',
        label: 'Reason',
        minWidth: 220,
        sortable: false,
        render: (row) => (
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5 }}>
            <WarningAmberIcon
              sx={{
                fontSize: 16,
                color: row.resolved ? 'text.disabled' : 'warning.main',
                mt: 0.25,
                flexShrink: 0,
              }}
            />
            <Typography
              variant="body2"
              color={row.resolved ? 'text.disabled' : 'text.secondary'}
              sx={{
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                lineHeight: 1.4,
                fontSize: '0.8rem',
              }}
            >
              {row.reason || '—'}
            </Typography>
          </Box>
        ),
      },
      {
        id: 'createdAt',
        label: 'Detected',
        minWidth: 140,
        render: (row) => (
          <Typography
            variant="body2"
            sx={{
              fontSize: '0.8rem',
              color: row.resolved ? 'text.disabled' : 'text.secondary',
            }}
          >
            {row.createdAt
              ? dayjs(row.createdAt).format(DATE_FORMATS.DISPLAY_WITH_TIME)
              : '—'}
          </Typography>
        ),
      },
      {
        id: 'resolved',
        label: 'Status',
        minWidth: 120,
        align: 'center',
        render: (row) => {
          if (row.resolved) {
            return (
              <Chip
                label="Resolved"
                size="small"
                color="success"
                variant="filled"
                sx={{
                  fontSize: '0.75rem',
                  height: 22,
                  fontWeight: 600,
                }}
              />
            );
          }
          return (
            <Chip
              label="Unresolved"
              size="small"
              color="error"
              variant="outlined"
              sx={{
                fontSize: '0.75rem',
                height: 22,
                fontWeight: 600,
              }}
            />
          );
        },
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
            <Tooltip title="View Details">
              <IconButton
                size="small"
                color="default"
                onClick={() => handleOpenDetailDialog(row)}
                aria-label={`View details for exception ${row.id}`}
              >
                <VisibilityIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {!row.resolved && (
              <Tooltip title="Resolve Exception">
                <IconButton
                  size="small"
                  color="success"
                  onClick={() => handleOpenResolveDialog(row)}
                  aria-label={`Resolve exception for claim ${row.claimId}`}
                >
                  <CheckCircleOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        ),
      },
    ],
    [userMap, handleOpenDetailDialog, handleOpenResolveDialog],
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
            Routing Exceptions
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            View and resolve routing exceptions where claims could not be
            automatically routed to an approver. Manually assign an approver or
            resolve the exception with notes.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Refresh">
            <IconButton
              onClick={handleRefresh}
              size="small"
              color="primary"
              disabled={loading}
              aria-label="Refresh routing exceptions"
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

      {/* Unresolved Alert */}
      {!loading && exceptionCounts.unresolved > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }} icon={<ErrorOutlineIcon />}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {exceptionCounts.unresolved} unresolved routing exception
            {exceptionCounts.unresolved !== 1 ? 's' : ''} require
            {exceptionCounts.unresolved === 1 ? 's' : ''} attention. Claims
            with routing exceptions cannot proceed through the approval workflow
            until resolved.
          </Typography>
        </Alert>
      )}

      {/* Summary Chips and Controls */}
      {!loading && exceptions.length > 0 && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            mb: 2,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Chip
              label={`Total: ${exceptionCounts.total}`}
              size="small"
              variant="outlined"
            />
            <Chip
              label={`Unresolved: ${exceptionCounts.unresolved}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#d32f2f', color: '#d32f2f' }}
            />
            {exceptionCounts.resolved > 0 && (
              <Chip
                label={`Resolved: ${exceptionCounts.resolved}`}
                size="small"
                variant="outlined"
                sx={{ borderColor: '#2e7d32', color: '#2e7d32' }}
              />
            )}
          </Box>
          <FormControlLabel
            control={
              <Switch
                checked={showResolved}
                onChange={handleToggleShowResolved}
                size="small"
                color="primary"
              />
            }
            label={
              <Typography variant="body2" color="text.secondary">
                Show resolved
              </Typography>
            }
            sx={{ mr: 0 }}
          />
        </Box>
      )}

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={filteredExceptions}
        loading={loading}
        defaultSortField="createdAt"
        defaultSortOrder="desc"
        rowKeyField="id"
        emptyMessage={
          showResolved
            ? 'No routing exceptions found.'
            : 'No unresolved routing exceptions. Toggle "Show resolved" to see past exceptions.'
        }
        hover
        pagination
        ariaLabel="Routing exceptions table"
      />

      {/* Resolve Exception Dialog */}
      <Dialog
        open={resolveDialogOpen}
        onClose={handleCloseResolveDialog}
        maxWidth="sm"
        fullWidth
        aria-labelledby="resolve-exception-dialog-title"
      >
        <DialogTitle id="resolve-exception-dialog-title">
          Resolve Routing Exception
        </DialogTitle>
        <DialogContent>
          {resolvingException && (
            <>
              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  mb: 2,
                  backgroundColor: 'action.hover',
                  borderRadius: 1,
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  Claim: {resolvingException.claimId}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {resolvingException.claimTitle}
                  {resolvingException.claimAmount !== null &&
                    ` — ${formatAmount(resolvingException.claimAmount, resolvingException.claimCurrency)}`}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mt: 0.5 }}
                >
                  Employee: {resolvingException.employeeName} • Department:{' '}
                  {resolvingException.claimDepartment}
                </Typography>
              </Paper>

              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  mb: 2,
                  backgroundColor: 'warning.50',
                  border: 1,
                  borderColor: 'warning.200',
                  borderRadius: 1,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5 }}>
                  <WarningAmberIcon
                    sx={{ fontSize: 16, color: 'warning.main', mt: 0.25 }}
                  />
                  <Typography variant="caption" color="warning.main">
                    <strong>Exception Reason:</strong>{' '}
                    {resolvingException.reason}
                  </Typography>
                </Box>
              </Paper>

              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mb: 2 }}
              >
                Optionally assign an approver and provide resolution notes.
                Resolving this exception will mark it as handled in the audit
                log.
              </Typography>

              <Grid container spacing={2}>
                {/* Assign Approver */}
                <Grid item xs={12}>
                  <TextField
                    select
                    label="Assign Approver (Optional)"
                    value={selectedApprover}
                    onChange={(e) => setSelectedApprover(e.target.value)}
                    fullWidth
                    disabled={resolving}
                    aria-label="Assign approver"
                    helperText="Manually assign an approver for this claim"
                  >
                    <MenuItem value="">
                      <em>No approver assignment</em>
                    </MenuItem>
                    {approverOptions.map((approver) => (
                      <MenuItem key={approver.id} value={approver.id}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                          }}
                        >
                          <PersonIcon fontSize="small" color="action" />
                          <Typography variant="body2">
                            {approver.firstName} {approver.lastName} (
                            {approver.role}
                            {approver.department
                              ? ` — ${approver.department}`
                              : ''}
                            )
                          </Typography>
                        </Box>
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>

                {/* Resolution Notes */}
                <Grid item xs={12}>
                  <TextField
                    label="Resolution Notes"
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    fullWidth
                    multiline
                    rows={3}
                    disabled={resolving}
                    placeholder="Describe how this exception was resolved..."
                    aria-label="Resolution notes"
                  />
                </Grid>
              </Grid>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseResolveDialog}
            disabled={resolving}
            color="inherit"
            variant="outlined"
            sx={{ color: 'text.secondary', borderColor: 'divider' }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleResolve}
            disabled={resolving}
            color="success"
            variant="contained"
            startIcon={
              resolving ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <CheckCircleOutlineIcon />
              )
            }
          >
            {resolving ? 'Resolving...' : 'Resolve Exception'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog
        open={detailDialogOpen}
        onClose={handleCloseDetailDialog}
        maxWidth="md"
        fullWidth
        aria-labelledby="exception-detail-dialog-title"
      >
        <DialogTitle id="exception-detail-dialog-title">
          Routing Exception Details
        </DialogTitle>
        <DialogContent>
          {detailException && (
            <Grid container spacing={2}>
              {/* Exception Info */}
              <Grid item xs={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 600, mb: 1 }}
                >
                  Exception Information
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">
                  Exception ID
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 500, fontFamily: 'monospace', fontSize: '0.8rem' }}
                >
                  {detailException.id}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">
                  Status
                </Typography>
                <Box sx={{ mt: 0.25 }}>
                  {detailException.resolved ? (
                    <Chip
                      label="Resolved"
                      size="small"
                      color="success"
                      variant="filled"
                      sx={{ fontSize: '0.75rem', height: 22, fontWeight: 600 }}
                    />
                  ) : (
                    <Chip
                      label="Unresolved"
                      size="small"
                      color="error"
                      variant="outlined"
                      sx={{ fontSize: '0.75rem', height: 22, fontWeight: 600 }}
                    />
                  )}
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary">
                  Reason
                </Typography>
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.5,
                    mt: 0.5,
                    backgroundColor: 'warning.50',
                    border: 1,
                    borderColor: 'warning.200',
                    borderRadius: 1,
                  }}
                >
                  <Typography variant="body2">
                    {detailException.reason || '—'}
                  </Typography>
                </Paper>
              </Grid>

              {detailException.details && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">
                    Details
                  </Typography>
                  <Typography variant="body2" sx={{ mt: 0.25 }}>
                    {detailException.details}
                  </Typography>
                </Grid>
              )}

              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">
                  Detected At
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {detailException.createdAt
                    ? dayjs(detailException.createdAt).format(
                        DATE_FORMATS.DISPLAY_WITH_TIME,
                      )
                    : '—'}
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">
                  Created By
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {detailException.createdByName || '—'}
                </Typography>
              </Grid>

              {/* Resolution Info */}
              {detailException.resolved && (
                <>
                  <Grid item xs={12}>
                    <Divider sx={{ my: 1 }} />
                    <Typography
                      variant="subtitle2"
                      sx={{ fontWeight: 600, mb: 1 }}
                    >
                      Resolution Information
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Resolved By
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailException.resolvedByName || '—'}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Resolved At
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailException.resolvedAt
                        ? dayjs(detailException.resolvedAt).format(
                            DATE_FORMATS.DISPLAY_WITH_TIME,
                          )
                        : '—'}
                    </Typography>
                  </Grid>

                  {detailException.resolutionNotes && (
                    <Grid item xs={12}>
                      <Typography variant="caption" color="text.secondary">
                        Resolution Notes
                      </Typography>
                      <Paper
                        elevation={0}
                        sx={{
                          p: 1.5,
                          mt: 0.5,
                          backgroundColor: 'success.50',
                          border: 1,
                          borderColor: 'success.200',
                          borderRadius: 1,
                        }}
                      >
                        <Typography variant="body2">
                          {detailException.resolutionNotes}
                        </Typography>
                      </Paper>
                    </Grid>
                  )}
                </>
              )}

              {/* Claim Info */}
              {detailClaim && (
                <>
                  <Grid item xs={12}>
                    <Divider sx={{ my: 1 }} />
                    <Typography
                      variant="subtitle2"
                      sx={{ fontWeight: 600, mb: 1 }}
                    >
                      Associated Claim
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Claim ID
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 500,
                        fontFamily: 'monospace',
                        fontSize: '0.8rem',
                      }}
                    >
                      {detailClaim.id}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Title
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailClaim.title || '—'}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Employee
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {resolveUserName(detailClaim.submittedBy, userMap)}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Amount
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {formatAmount(detailClaim.amount, detailClaim.currency)}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Department
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailClaim.department || '—'}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Category
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailClaim.category || '—'}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Status
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailClaim.status || '—'}
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography variant="caption" color="text.secondary">
                      Cost Centre
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {detailClaim.costCentre || '—'}
                    </Typography>
                  </Grid>
                </>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {detailException && !detailException.resolved && (
            <Button
              onClick={() => {
                handleCloseDetailDialog();
                handleOpenResolveDialog(detailException);
              }}
              color="success"
              variant="contained"
              startIcon={<CheckCircleOutlineIcon />}
            >
              Resolve
            </Button>
          )}
          <Button
            onClick={handleCloseDetailDialog}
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

export default RoutingExceptions;