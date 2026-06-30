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
import InputAdornment from '@mui/material/InputAdornment';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import BlockIcon from '@mui/icons-material/Block';
import CategoryIcon from '@mui/icons-material/Category';
import RefreshIcon from '@mui/icons-material/Refresh';
import DataTable from '../../components/common/DataTable.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  getCategories,
  addCategory,
  updateCategory,
  deactivateCategory,
} from '../../services/configService.js';

/**
 * Default empty form state for a new category.
 * @type {Object}
 */
const DEFAULT_FORM_STATE = {
  name: '',
  icon: 'MoreHoriz',
  requiresReceipt: true,
  maxAmount: '',
};

/**
 * Available icon options for categories.
 * @type {Array<{value: string, label: string}>}
 */
const ICON_OPTIONS = [
  { value: 'Flight', label: 'Flight' },
  { value: 'Hotel', label: 'Hotel' },
  { value: 'Restaurant', label: 'Restaurant' },
  { value: 'DirectionsCar', label: 'Car' },
  { value: 'BusinessCenter', label: 'Business Center' },
  { value: 'Computer', label: 'Computer' },
  { value: 'Phone', label: 'Phone' },
  { value: 'School', label: 'School' },
  { value: 'Build', label: 'Build' },
  { value: 'LocalHospital', label: 'Hospital' },
  { value: 'LocalParking', label: 'Parking' },
  { value: 'Speed', label: 'Speed' },
  { value: 'MoreHoriz', label: 'Other' },
];

/**
 * CategoryManagement component that renders the admin panel for managing
 * expense categories.
 *
 * Lists all categories with status (active/inactive). Provides an add new
 * category form, edit existing categories, and deactivate/reactivate toggle.
 * Deactivated categories are not selectable in claim forms. All changes are
 * persisted via configService and audit logged.
 *
 * @returns {React.ReactElement}
 */
const CategoryManagement = () => {
  const { user } = useAuth();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState('add'); // 'add' or 'edit'
  const [formData, setFormData] = useState({ ...DEFAULT_FORM_STATE });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState(null);

  // Deactivate/Reactivate confirm dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'deactivate' | 'reactivate', category: Object }
  const [confirmLoading, setConfirmLoading] = useState(false);

  /**
   * Loads categories from the config service.
   */
  const loadCategories = useCallback(() => {
    setLoading(true);
    setError('');

    try {
      const allCategories = getCategories({ activeOnly: false });
      setCategories(allCategories);
    } catch (err) {
      console.error('[CategoryManagement] Error loading categories:', err);
      setError('Failed to load categories. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  /**
   * Filters categories based on the showInactive toggle.
   */
  const filteredCategories = useMemo(() => {
    if (showInactive) {
      return categories;
    }
    return categories.filter((cat) => cat.isActive !== false);
  }, [categories, showInactive]);

  /**
   * Counts of active and inactive categories.
   */
  const categoryCounts = useMemo(() => {
    const active = categories.filter((cat) => cat.isActive !== false).length;
    const inactive = categories.filter((cat) => cat.isActive === false).length;
    return { active, inactive, total: categories.length };
  }, [categories]);

  /**
   * Opens the add category dialog.
   */
  const handleOpenAddDialog = useCallback(() => {
    setDialogMode('add');
    setFormData({ ...DEFAULT_FORM_STATE });
    setFormErrors({});
    setEditingCategoryId(null);
    setDialogOpen(true);
  }, []);

  /**
   * Opens the edit category dialog.
   *
   * @param {Object} category - The category to edit.
   */
  const handleOpenEditDialog = useCallback((category) => {
    setDialogMode('edit');
    setFormData({
      name: category.name || '',
      icon: category.icon || 'MoreHoriz',
      requiresReceipt: category.requiresReceipt !== undefined ? category.requiresReceipt : true,
      maxAmount: category.maxAmount !== undefined && category.maxAmount !== null
        ? String(category.maxAmount)
        : '',
    });
    setFormErrors({});
    setEditingCategoryId(category.id);
    setDialogOpen(true);
  }, []);

  /**
   * Closes the add/edit dialog.
   */
  const handleCloseDialog = useCallback(() => {
    setDialogOpen(false);
    setDialogMode('add');
    setFormData({ ...DEFAULT_FORM_STATE });
    setFormErrors({});
    setEditingCategoryId(null);
  }, []);

  /**
   * Handles form field changes.
   *
   * @param {string} field - The field name.
   * @returns {function} Event handler function.
   */
  const handleFieldChange = useCallback(
    (field) => (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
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
   * Handles the requires receipt switch change.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleReceiptSwitchChange = useCallback((event) => {
    setFormData((prev) => ({ ...prev, requiresReceipt: event.target.checked }));
  }, []);

  /**
   * Validates the form data.
   *
   * @returns {Object} Errors object with field names as keys.
   */
  const validateForm = useCallback(() => {
    const newErrors = {};

    if (!formData.name || formData.name.trim().length === 0) {
      newErrors.name = 'Category name is required.';
    } else if (formData.name.trim().length > 50) {
      newErrors.name = 'Category name must be 50 characters or fewer.';
    }

    if (formData.maxAmount !== '' && formData.maxAmount !== undefined) {
      const maxAmt = parseFloat(formData.maxAmount);
      if (isNaN(maxAmt)) {
        newErrors.maxAmount = 'Max amount must be a valid number.';
      } else if (maxAmt < 0) {
        newErrors.maxAmount = 'Max amount cannot be negative.';
      }
    }

    return newErrors;
  }, [formData]);

  /**
   * Handles saving the category (add or edit).
   */
  const handleSave = useCallback(() => {
    setError('');
    setSuccessMessage('');

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSaving(true);

    try {
      const categoryData = {
        name: formData.name.trim(),
        icon: formData.icon || 'MoreHoriz',
        requiresReceipt: formData.requiresReceipt,
      };

      if (formData.maxAmount !== '' && formData.maxAmount !== undefined) {
        const maxAmt = parseFloat(formData.maxAmount);
        if (!isNaN(maxAmt) && maxAmt >= 0) {
          categoryData.maxAmount = maxAmt;
        }
      } else {
        categoryData.maxAmount = 1000;
      }

      if (dialogMode === 'add') {
        addCategory(categoryData);
        setSuccessMessage(`Category "${categoryData.name}" created successfully.`);
      } else if (dialogMode === 'edit' && editingCategoryId) {
        updateCategory(editingCategoryId, categoryData);
        setSuccessMessage(`Category "${categoryData.name}" updated successfully.`);
      }

      handleCloseDialog();
      loadCategories();
    } catch (err) {
      console.error('[CategoryManagement] Error saving category:', err);
      setError(err.message || 'Failed to save category. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [formData, dialogMode, editingCategoryId, validateForm, handleCloseDialog, loadCategories]);

  /**
   * Opens the deactivate/reactivate confirmation dialog.
   *
   * @param {Object} category - The category to deactivate or reactivate.
   */
  const handleToggleActiveClick = useCallback((category) => {
    const isActive = category.isActive !== false;
    setConfirmAction({
      type: isActive ? 'deactivate' : 'reactivate',
      category,
    });
    setConfirmDialogOpen(true);
  }, []);

  /**
   * Confirms the deactivate/reactivate action.
   */
  const handleConfirmToggleActive = useCallback(() => {
    if (!confirmAction) {
      return;
    }

    setConfirmLoading(true);
    setError('');
    setSuccessMessage('');

    try {
      if (confirmAction.type === 'deactivate') {
        deactivateCategory(confirmAction.category.id);
        setSuccessMessage(`Category "${confirmAction.category.name}" has been deactivated.`);
      } else if (confirmAction.type === 'reactivate') {
        updateCategory(confirmAction.category.id, { isActive: true });
        setSuccessMessage(`Category "${confirmAction.category.name}" has been reactivated.`);
      }

      setConfirmDialogOpen(false);
      setConfirmAction(null);
      loadCategories();
    } catch (err) {
      console.error('[CategoryManagement] Error toggling category status:', err);
      setError(err.message || 'Failed to update category status. Please try again.');
      setConfirmDialogOpen(false);
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  }, [confirmAction, loadCategories]);

  /**
   * Cancels the deactivate/reactivate confirmation.
   */
  const handleCancelConfirm = useCallback(() => {
    setConfirmDialogOpen(false);
    setConfirmAction(null);
  }, []);

  /**
   * Handles the show inactive toggle.
   */
  const handleToggleShowInactive = useCallback(() => {
    setShowInactive((prev) => !prev);
  }, []);

  /**
   * Handles manual refresh.
   */
  const handleRefresh = useCallback(() => {
    loadCategories();
  }, [loadCategories]);

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(() => [
    {
      id: 'name',
      label: 'Category Name',
      minWidth: 200,
      render: (row) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CategoryIcon fontSize="small" color={row.isActive !== false ? 'primary' : 'disabled'} />
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              color: row.isActive !== false ? 'text.primary' : 'text.disabled',
            }}
          >
            {row.name}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'icon',
      label: 'Icon',
      minWidth: 100,
      render: (row) => {
        const iconOption = ICON_OPTIONS.find((opt) => opt.value === row.icon);
        return (
          <Typography variant="body2" color="text.secondary">
            {iconOption ? iconOption.label : row.icon || '—'}
          </Typography>
        );
      },
    },
    {
      id: 'maxAmount',
      label: 'Max Amount',
      minWidth: 120,
      align: 'right',
      render: (row) => {
        if (row.maxAmount === undefined || row.maxAmount === null) {
          return (
            <Typography variant="body2" color="text.secondary">
              —
            </Typography>
          );
        }
        try {
          return (
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {new Intl.NumberFormat('en-US', {
                style: 'currency',
                currency: 'USD',
              }).format(row.maxAmount)}
            </Typography>
          );
        } catch {
          return (
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              ${row.maxAmount.toFixed(2)}
            </Typography>
          );
        }
      },
    },
    {
      id: 'requiresReceipt',
      label: 'Receipt Required',
      minWidth: 130,
      align: 'center',
      render: (row) => (
        <Chip
          label={row.requiresReceipt ? 'Yes' : 'No'}
          size="small"
          color={row.requiresReceipt ? 'info' : 'default'}
          variant="outlined"
          sx={{ fontSize: '0.75rem', height: 22 }}
        />
      ),
    },
    {
      id: 'isActive',
      label: 'Status',
      minWidth: 120,
      align: 'center',
      render: (row) => {
        const isActive = row.isActive !== false;
        return (
          <Chip
            label={isActive ? 'Active' : 'Inactive'}
            size="small"
            color={isActive ? 'success' : 'default'}
            variant={isActive ? 'filled' : 'outlined'}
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
      minWidth: 140,
      render: (row) => {
        const isActive = row.isActive !== false;
        return (
          <Box
            sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}
            onClick={(e) => e.stopPropagation()}
          >
            <Tooltip title="Edit">
              <IconButton
                size="small"
                color="primary"
                onClick={() => handleOpenEditDialog(row)}
                aria-label={`Edit category ${row.name}`}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title={isActive ? 'Deactivate' : 'Reactivate'}>
              <IconButton
                size="small"
                color={isActive ? 'warning' : 'success'}
                onClick={() => handleToggleActiveClick(row)}
                aria-label={isActive ? `Deactivate category ${row.name}` : `Reactivate category ${row.name}`}
              >
                {isActive ? <BlockIcon fontSize="small" /> : <CheckCircleOutlineIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Box>
        );
      },
    },
  ], [handleOpenEditDialog, handleToggleActiveClick]);

  return (
    <Box sx={{ maxWidth: 1100, mx: 'auto' }}>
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
            Category Management
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Manage expense categories. Deactivated categories will not be available for selection in claim forms.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Refresh">
            <IconButton
              onClick={handleRefresh}
              size="small"
              color="primary"
              disabled={loading}
              aria-label="Refresh categories"
            >
              {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
            </IconButton>
          </Tooltip>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={handleOpenAddDialog}
            aria-label="Add new category"
          >
            Add Category
          </Button>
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

      {/* Summary Chips and Controls */}
      {!loading && categories.length > 0 && (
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
              label={`Total: ${categoryCounts.total}`}
              size="small"
              variant="outlined"
            />
            <Chip
              label={`Active: ${categoryCounts.active}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#2e7d32', color: '#2e7d32' }}
            />
            {categoryCounts.inactive > 0 && (
              <Chip
                label={`Inactive: ${categoryCounts.inactive}`}
                size="small"
                variant="outlined"
                sx={{ borderColor: '#757575', color: '#757575' }}
              />
            )}
          </Box>
          <FormControlLabel
            control={
              <Switch
                checked={showInactive}
                onChange={handleToggleShowInactive}
                size="small"
                color="primary"
              />
            }
            label={
              <Typography variant="body2" color="text.secondary">
                Show inactive
              </Typography>
            }
            sx={{ mr: 0 }}
          />
        </Box>
      )}

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={filteredCategories}
        loading={loading}
        defaultSortField="name"
        defaultSortOrder="asc"
        rowKeyField="id"
        emptyMessage={
          showInactive
            ? 'No categories found.'
            : 'No active categories found. Toggle "Show inactive" to see deactivated categories.'
        }
        hover
        pagination
        ariaLabel="Category management table"
      />

      {/* Add / Edit Category Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="sm"
        fullWidth
        aria-labelledby="category-dialog-title"
      >
        <DialogTitle id="category-dialog-title">
          {dialogMode === 'add' ? 'Add New Category' : 'Edit Category'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {dialogMode === 'add'
              ? 'Create a new expense category. It will be immediately available for use in claim forms.'
              : 'Update the category details. Changes will take effect immediately.'}
          </Typography>

          <Grid container spacing={2}>
            {/* Category Name */}
            <Grid item xs={12}>
              <TextField
                label="Category Name"
                value={formData.name}
                onChange={handleFieldChange('name')}
                fullWidth
                required
                disabled={saving}
                error={!!formErrors.name}
                helperText={formErrors.name}
                placeholder="e.g. Travel, Meals & Entertainment"
                inputProps={{ maxLength: 50 }}
                aria-label="Category name"
              />
            </Grid>

            {/* Icon */}
            <Grid item xs={12} sm={6}>
              <TextField
                select
                label="Icon"
                value={formData.icon}
                onChange={handleFieldChange('icon')}
                fullWidth
                disabled={saving}
                aria-label="Category icon"
              >
                {ICON_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {/* Max Amount */}
            <Grid item xs={12} sm={6}>
              <TextField
                label="Max Amount"
                type="number"
                value={formData.maxAmount}
                onChange={handleFieldChange('maxAmount')}
                fullWidth
                disabled={saving}
                error={!!formErrors.maxAmount}
                helperText={formErrors.maxAmount || 'Maximum allowed amount for this category'}
                InputProps={{
                  startAdornment: <InputAdornment position="start">$</InputAdornment>,
                  inputProps: { min: 0, step: 0.01 },
                }}
                aria-label="Maximum amount"
              />
            </Grid>

            {/* Requires Receipt */}
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.requiresReceipt}
                    onChange={handleReceiptSwitchChange}
                    disabled={saving}
                    color="primary"
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      Receipt Required
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      When enabled, receipts will be required for expenses in this category.
                    </Typography>
                  </Box>
                }
              />
            </Grid>
          </Grid>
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
            onClick={handleSave}
            disabled={saving || !formData.name.trim()}
            color="primary"
            variant="contained"
            startIcon={saving ? <CircularProgress size={18} color="inherit" /> : null}
          >
            {saving
              ? 'Saving...'
              : dialogMode === 'add'
                ? 'Add Category'
                : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Deactivate / Reactivate Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDialogOpen}
        title={
          confirmAction
            ? confirmAction.type === 'deactivate'
              ? 'Deactivate Category'
              : 'Reactivate Category'
            : 'Confirm Action'
        }
        message={
          confirmAction
            ? confirmAction.type === 'deactivate'
              ? `Are you sure you want to deactivate the category "${confirmAction.category.name}"? It will no longer be available for selection in new expense claims.`
              : `Are you sure you want to reactivate the category "${confirmAction.category.name}"? It will become available for selection in new expense claims.`
            : 'Are you sure you want to proceed?'
        }
        confirmLabel={
          confirmAction
            ? confirmAction.type === 'deactivate'
              ? 'Deactivate'
              : 'Reactivate'
            : 'Confirm'
        }
        cancelLabel="Cancel"
        onConfirm={handleConfirmToggleActive}
        onCancel={handleCancelConfirm}
        variant={
          confirmAction && confirmAction.type === 'deactivate' ? 'warning' : 'success'
        }
        loading={confirmLoading}
      />
    </Box>
  );
};

export default CategoryManagement;