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
import Grid from '@mui/material/Grid';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import BlockIcon from '@mui/icons-material/Block';
import GavelIcon from '@mui/icons-material/Gavel';
import RefreshIcon from '@mui/icons-material/Refresh';
import DataTable from '../../components/common/DataTable.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  getPolicyRules,
  addPolicyRule,
  updatePolicyRule,
  getCategories,
} from '../../services/configService.js';

/**
 * Available policy rule types.
 * @type {Array<{value: string, label: string, description: string}>}
 */
const RULE_TYPE_OPTIONS = [
  { value: 'receipt_threshold', label: 'Receipt Threshold', description: 'Require receipts above a certain amount' },
  { value: 'approval_threshold', label: 'Approval Threshold', description: 'Require manager approval above a certain amount' },
  { value: 'finance_review_threshold', label: 'Finance Review Threshold', description: 'Require finance review above a certain amount' },
  { value: 'daily_limit', label: 'Daily Limit', description: 'Maximum daily expense for a category' },
  { value: 'submission_deadline', label: 'Submission Deadline', description: 'Days limit for submitting expenses' },
  { value: 'mileage_rate', label: 'Mileage Rate', description: 'Reimbursement rate per mile' },
];

/**
 * Default empty form state for a new policy rule.
 * @type {Object}
 */
const DEFAULT_FORM_STATE = {
  name: '',
  description: '',
  type: '',
  threshold: '',
  currency: 'USD',
  category: '',
  daysLimit: '',
  ratePerMile: '',
  receiptRequired: false,
  justificationRequired: false,
  isHardBlock: false,
};

/**
 * Maps a rule type to a human-readable label.
 *
 * @param {string} type - The rule type string.
 * @returns {string} Human-readable label.
 */
const formatRuleType = (type) => {
  if (!type) return '—';
  const option = RULE_TYPE_OPTIONS.find((opt) => opt.value === type);
  if (option) return option.label;
  return type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

/**
 * PolicyRuleManagement component that renders the admin panel for managing
 * policy rules.
 *
 * Lists all policy rules with type, category, limit amount, receipt required
 * flag, justification required flag, and hard block vs soft exception
 * configuration. Provides add new rule form, edit existing rules, and
 * activate/deactivate toggle. All changes are persisted via configService
 * and audit logged.
 *
 * @returns {React.ReactElement}
 */
const PolicyRuleManagement = () => {
  const { user } = useAuth();

  const [rules, setRules] = useState([]);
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
  const [editingRuleId, setEditingRuleId] = useState(null);

  // Deactivate/Reactivate confirm dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  /**
   * Loads policy rules from the config service.
   */
  const loadRules = useCallback(() => {
    setLoading(true);
    setError('');

    try {
      const allRules = getPolicyRules({ activeOnly: false });
      setRules(allRules);
    } catch (err) {
      console.error('[PolicyRuleManagement] Error loading policy rules:', err);
      setError('Failed to load policy rules. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Loads categories for the category dropdown.
   */
  const loadCategories = useCallback(() => {
    try {
      const cats = getCategories({ activeOnly: true });
      setCategories(cats);
    } catch (err) {
      console.error('[PolicyRuleManagement] Error loading categories:', err);
    }
  }, []);

  useEffect(() => {
    loadRules();
    loadCategories();
  }, [loadRules, loadCategories]);

  /**
   * Filters rules based on the showInactive toggle.
   */
  const filteredRules = useMemo(() => {
    if (showInactive) {
      return rules;
    }
    return rules.filter((rule) => rule.isActive !== false);
  }, [rules, showInactive]);

  /**
   * Counts of active and inactive rules.
   */
  const ruleCounts = useMemo(() => {
    const active = rules.filter((rule) => rule.isActive !== false).length;
    const inactive = rules.filter((rule) => rule.isActive === false).length;
    return { active, inactive, total: rules.length };
  }, [rules]);

  /**
   * Determines whether the selected rule type uses a threshold field.
   *
   * @param {string} type - The rule type.
   * @returns {boolean}
   */
  const typeUsesThreshold = useCallback((type) => {
    return ['receipt_threshold', 'approval_threshold', 'finance_review_threshold', 'daily_limit'].includes(type);
  }, []);

  /**
   * Determines whether the selected rule type uses a days limit field.
   *
   * @param {string} type - The rule type.
   * @returns {boolean}
   */
  const typeUsesDaysLimit = useCallback((type) => {
    return type === 'submission_deadline';
  }, []);

  /**
   * Determines whether the selected rule type uses a mileage rate field.
   *
   * @param {string} type - The rule type.
   * @returns {boolean}
   */
  const typeUsesMileageRate = useCallback((type) => {
    return type === 'mileage_rate';
  }, []);

  /**
   * Determines whether the selected rule type uses a category field.
   *
   * @param {string} type - The rule type.
   * @returns {boolean}
   */
  const typeUsesCategory = useCallback((type) => {
    return type === 'daily_limit';
  }, []);

  /**
   * Opens the add rule dialog.
   */
  const handleOpenAddDialog = useCallback(() => {
    setDialogMode('add');
    setFormData({ ...DEFAULT_FORM_STATE });
    setFormErrors({});
    setEditingRuleId(null);
    setDialogOpen(true);
  }, []);

  /**
   * Opens the edit rule dialog.
   *
   * @param {Object} rule - The rule to edit.
   */
  const handleOpenEditDialog = useCallback((rule) => {
    setDialogMode('edit');
    setFormData({
      name: rule.name || '',
      description: rule.description || '',
      type: rule.type || '',
      threshold: rule.threshold !== undefined && rule.threshold !== null ? String(rule.threshold) : '',
      currency: rule.currency || 'USD',
      category: rule.category || '',
      daysLimit: rule.daysLimit !== undefined && rule.daysLimit !== null ? String(rule.daysLimit) : '',
      ratePerMile: rule.ratePerMile !== undefined && rule.ratePerMile !== null ? String(rule.ratePerMile) : '',
      receiptRequired: rule.receiptRequired || false,
      justificationRequired: rule.justificationRequired || false,
      isHardBlock: rule.isHardBlock || false,
    });
    setFormErrors({});
    setEditingRuleId(rule.id);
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
    setEditingRuleId(null);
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
   * Handles switch changes for boolean fields.
   *
   * @param {string} field - The field name.
   * @returns {function} Event handler function.
   */
  const handleSwitchChange = useCallback(
    (field) => (event) => {
      setFormData((prev) => ({ ...prev, [field]: event.target.checked }));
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

    if (!formData.name || formData.name.trim().length === 0) {
      newErrors.name = 'Rule name is required.';
    } else if (formData.name.trim().length > 100) {
      newErrors.name = 'Rule name must be 100 characters or fewer.';
    }

    if (!formData.type) {
      newErrors.type = 'Rule type is required.';
    }

    if (typeUsesThreshold(formData.type)) {
      if (formData.threshold === '' || formData.threshold === undefined) {
        newErrors.threshold = 'Threshold amount is required for this rule type.';
      } else {
        const thresholdVal = parseFloat(formData.threshold);
        if (isNaN(thresholdVal)) {
          newErrors.threshold = 'Threshold must be a valid number.';
        } else if (thresholdVal < 0) {
          newErrors.threshold = 'Threshold cannot be negative.';
        }
      }
    }

    if (typeUsesDaysLimit(formData.type)) {
      if (formData.daysLimit === '' || formData.daysLimit === undefined) {
        newErrors.daysLimit = 'Days limit is required for this rule type.';
      } else {
        const daysVal = parseInt(formData.daysLimit, 10);
        if (isNaN(daysVal)) {
          newErrors.daysLimit = 'Days limit must be a valid number.';
        } else if (daysVal <= 0) {
          newErrors.daysLimit = 'Days limit must be greater than zero.';
        }
      }
    }

    if (typeUsesMileageRate(formData.type)) {
      if (formData.ratePerMile === '' || formData.ratePerMile === undefined) {
        newErrors.ratePerMile = 'Rate per mile is required for this rule type.';
      } else {
        const rateVal = parseFloat(formData.ratePerMile);
        if (isNaN(rateVal)) {
          newErrors.ratePerMile = 'Rate per mile must be a valid number.';
        } else if (rateVal <= 0) {
          newErrors.ratePerMile = 'Rate per mile must be greater than zero.';
        }
      }
    }

    if (typeUsesCategory(formData.type) && !formData.category) {
      newErrors.category = 'Category is required for this rule type.';
    }

    return newErrors;
  }, [formData, typeUsesThreshold, typeUsesDaysLimit, typeUsesMileageRate, typeUsesCategory]);

  /**
   * Handles saving the rule (add or edit).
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
      const ruleData = {
        name: formData.name.trim(),
        description: formData.description ? formData.description.trim() : '',
        type: formData.type,
        currency: formData.currency || 'USD',
      };

      if (typeUsesThreshold(formData.type) && formData.threshold !== '' && formData.threshold !== undefined) {
        const thresholdVal = parseFloat(formData.threshold);
        if (!isNaN(thresholdVal) && thresholdVal >= 0) {
          ruleData.threshold = thresholdVal;
        }
      }

      if (typeUsesDaysLimit(formData.type) && formData.daysLimit !== '' && formData.daysLimit !== undefined) {
        const daysVal = parseInt(formData.daysLimit, 10);
        if (!isNaN(daysVal) && daysVal > 0) {
          ruleData.daysLimit = daysVal;
        }
      }

      if (typeUsesMileageRate(formData.type) && formData.ratePerMile !== '' && formData.ratePerMile !== undefined) {
        const rateVal = parseFloat(formData.ratePerMile);
        if (!isNaN(rateVal) && rateVal > 0) {
          ruleData.ratePerMile = rateVal;
        }
      }

      if (typeUsesCategory(formData.type) && formData.category) {
        ruleData.category = formData.category;
      }

      // Store additional metadata fields
      ruleData.receiptRequired = formData.receiptRequired;
      ruleData.justificationRequired = formData.justificationRequired;
      ruleData.isHardBlock = formData.isHardBlock;

      if (dialogMode === 'add') {
        addPolicyRule(ruleData);
        setSuccessMessage(`Policy rule "${ruleData.name}" created successfully.`);
      } else if (dialogMode === 'edit' && editingRuleId) {
        updatePolicyRule(editingRuleId, ruleData);
        setSuccessMessage(`Policy rule "${ruleData.name}" updated successfully.`);
      }

      handleCloseDialog();
      loadRules();
    } catch (err) {
      console.error('[PolicyRuleManagement] Error saving policy rule:', err);
      setError(err.message || 'Failed to save policy rule. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [formData, dialogMode, editingRuleId, validateForm, handleCloseDialog, loadRules, typeUsesThreshold, typeUsesDaysLimit, typeUsesMileageRate, typeUsesCategory]);

  /**
   * Opens the deactivate/reactivate confirmation dialog.
   *
   * @param {Object} rule - The rule to deactivate or reactivate.
   */
  const handleToggleActiveClick = useCallback((rule) => {
    const isActive = rule.isActive !== false;
    setConfirmAction({
      type: isActive ? 'deactivate' : 'reactivate',
      rule,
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
        updatePolicyRule(confirmAction.rule.id, { isActive: false });
        setSuccessMessage(`Policy rule "${confirmAction.rule.name}" has been deactivated.`);
      } else if (confirmAction.type === 'reactivate') {
        updatePolicyRule(confirmAction.rule.id, { isActive: true });
        setSuccessMessage(`Policy rule "${confirmAction.rule.name}" has been reactivated.`);
      }

      setConfirmDialogOpen(false);
      setConfirmAction(null);
      loadRules();
    } catch (err) {
      console.error('[PolicyRuleManagement] Error toggling rule status:', err);
      setError(err.message || 'Failed to update rule status. Please try again.');
      setConfirmDialogOpen(false);
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  }, [confirmAction, loadRules]);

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
    loadRules();
    loadCategories();
  }, [loadRules, loadCategories]);

  /**
   * Formats a threshold/amount value for display.
   *
   * @param {number|null|undefined} value - The value to format.
   * @param {string} [currency='USD'] - The currency code.
   * @returns {string} Formatted value string.
   */
  const formatAmount = (value, currency = 'USD') => {
    if (value === undefined || value === null) {
      return '—';
    }
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency || 'USD',
      }).format(value);
    } catch {
      return `$${value.toFixed(2)}`;
    }
  };

  /**
   * Resolves a category ID to its display name.
   *
   * @param {string} categoryId - The category ID.
   * @returns {string} The category name.
   */
  const resolveCategoryName = useCallback((categoryId) => {
    if (!categoryId) return '—';
    const cat = categories.find((c) => c.id === categoryId);
    if (cat) return cat.name;
    return categoryId;
  }, [categories]);

  /**
   * Table column configuration.
   * @type {Array<Object>}
   */
  const columns = useMemo(() => [
    {
      id: 'name',
      label: 'Rule Name',
      minWidth: 200,
      render: (row) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <GavelIcon fontSize="small" color={row.isActive !== false ? 'primary' : 'disabled'} />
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
      id: 'type',
      label: 'Type',
      minWidth: 160,
      render: (row) => (
        <Chip
          label={formatRuleType(row.type)}
          size="small"
          variant="outlined"
          sx={{ fontSize: '0.75rem', height: 22 }}
        />
      ),
    },
    {
      id: 'category',
      label: 'Category',
      minWidth: 140,
      render: (row) => (
        <Typography variant="body2" color="text.secondary">
          {row.category ? resolveCategoryName(row.category) : 'All'}
        </Typography>
      ),
    },
    {
      id: 'threshold',
      label: 'Limit / Value',
      minWidth: 130,
      align: 'right',
      render: (row) => {
        if (row.type === 'submission_deadline' && row.daysLimit !== undefined && row.daysLimit !== null) {
          return (
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {row.daysLimit} days
            </Typography>
          );
        }
        if (row.type === 'mileage_rate' && row.ratePerMile !== undefined && row.ratePerMile !== null) {
          return (
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              ${row.ratePerMile}/mile
            </Typography>
          );
        }
        if (row.threshold !== undefined && row.threshold !== null) {
          return (
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {formatAmount(row.threshold, row.currency)}
            </Typography>
          );
        }
        return (
          <Typography variant="body2" color="text.secondary">
            —
          </Typography>
        );
      },
    },
    {
      id: 'receiptRequired',
      label: 'Receipt Required',
      minWidth: 130,
      align: 'center',
      render: (row) => (
        <Chip
          label={row.receiptRequired ? 'Yes' : 'No'}
          size="small"
          color={row.receiptRequired ? 'info' : 'default'}
          variant="outlined"
          sx={{ fontSize: '0.75rem', height: 22 }}
        />
      ),
    },
    {
      id: 'justificationRequired',
      label: 'Justification',
      minWidth: 130,
      align: 'center',
      render: (row) => (
        <Chip
          label={row.justificationRequired ? 'Required' : 'Optional'}
          size="small"
          color={row.justificationRequired ? 'warning' : 'default'}
          variant="outlined"
          sx={{ fontSize: '0.75rem', height: 22 }}
        />
      ),
    },
    {
      id: 'isHardBlock',
      label: 'Enforcement',
      minWidth: 130,
      align: 'center',
      render: (row) => (
        <Chip
          label={row.isHardBlock ? 'Hard Block' : 'Soft Exception'}
          size="small"
          color={row.isHardBlock ? 'error' : 'success'}
          variant={row.isHardBlock ? 'filled' : 'outlined'}
          sx={{ fontSize: '0.75rem', height: 22, fontWeight: 600 }}
        />
      ),
    },
    {
      id: 'isActive',
      label: 'Status',
      minWidth: 100,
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
                aria-label={`Edit rule ${row.name}`}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title={isActive ? 'Deactivate' : 'Reactivate'}>
              <IconButton
                size="small"
                color={isActive ? 'warning' : 'success'}
                onClick={() => handleToggleActiveClick(row)}
                aria-label={isActive ? `Deactivate rule ${row.name}` : `Reactivate rule ${row.name}`}
              >
                {isActive ? <BlockIcon fontSize="small" /> : <CheckCircleOutlineIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          </Box>
        );
      },
    },
  ], [handleOpenEditDialog, handleToggleActiveClick, resolveCategoryName]);

  /**
   * Gets the description for the currently selected rule type.
   *
   * @returns {string} The description string.
   */
  const getTypeDescription = () => {
    if (!formData.type) return '';
    const option = RULE_TYPE_OPTIONS.find((opt) => opt.value === formData.type);
    return option ? option.description : '';
  };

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
            Policy Rule Management
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Configure policy rules for expense validation. Rules can enforce hard blocks (prevent submission) or soft exceptions (require justification).
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Refresh">
            <IconButton
              onClick={handleRefresh}
              size="small"
              color="primary"
              disabled={loading}
              aria-label="Refresh policy rules"
            >
              {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
            </IconButton>
          </Tooltip>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={handleOpenAddDialog}
            aria-label="Add new policy rule"
          >
            Add Rule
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
      {!loading && rules.length > 0 && (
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
              label={`Total: ${ruleCounts.total}`}
              size="small"
              variant="outlined"
            />
            <Chip
              label={`Active: ${ruleCounts.active}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#2e7d32', color: '#2e7d32' }}
            />
            {ruleCounts.inactive > 0 && (
              <Chip
                label={`Inactive: ${ruleCounts.inactive}`}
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
        rows={filteredRules}
        loading={loading}
        defaultSortField="name"
        defaultSortOrder="asc"
        rowKeyField="id"
        emptyMessage={
          showInactive
            ? 'No policy rules found.'
            : 'No active policy rules found. Toggle "Show inactive" to see deactivated rules.'
        }
        hover
        pagination
        ariaLabel="Policy rule management table"
      />

      {/* Add / Edit Policy Rule Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="md"
        fullWidth
        aria-labelledby="policy-rule-dialog-title"
      >
        <DialogTitle id="policy-rule-dialog-title">
          {dialogMode === 'add' ? 'Add New Policy Rule' : 'Edit Policy Rule'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {dialogMode === 'add'
              ? 'Create a new policy rule to enforce expense validation. Configure whether it acts as a hard block or a soft exception requiring justification.'
              : 'Update the policy rule details. Changes will take effect immediately for new expense submissions.'}
          </Typography>

          <Grid container spacing={2}>
            {/* Rule Name */}
            <Grid item xs={12}>
              <TextField
                label="Rule Name"
                value={formData.name}
                onChange={handleFieldChange('name')}
                fullWidth
                required
                disabled={saving}
                error={!!formErrors.name}
                helperText={formErrors.name}
                placeholder="e.g. Receipt Required Above $25"
                inputProps={{ maxLength: 100 }}
                aria-label="Rule name"
              />
            </Grid>

            {/* Rule Type */}
            <Grid item xs={12} sm={6}>
              <TextField
                select
                label="Rule Type"
                value={formData.type}
                onChange={handleFieldChange('type')}
                fullWidth
                required
                disabled={saving || dialogMode === 'edit'}
                error={!!formErrors.type}
                helperText={formErrors.type || getTypeDescription()}
                aria-label="Rule type"
              >
                <MenuItem value="">
                  <em>Select a rule type</em>
                </MenuItem>
                {RULE_TYPE_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {/* Currency */}
            <Grid item xs={12} sm={6}>
              <TextField
                label="Currency"
                value={formData.currency}
                onChange={handleFieldChange('currency')}
                fullWidth
                disabled={saving}
                aria-label="Currency"
              />
            </Grid>

            {/* Threshold Amount (conditional) */}
            {typeUsesThreshold(formData.type) && (
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Threshold Amount"
                  type="number"
                  value={formData.threshold}
                  onChange={handleFieldChange('threshold')}
                  fullWidth
                  required
                  disabled={saving}
                  error={!!formErrors.threshold}
                  helperText={formErrors.threshold || 'Amount at which this rule triggers'}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">$</InputAdornment>,
                    inputProps: { min: 0, step: 0.01 },
                  }}
                  aria-label="Threshold amount"
                />
              </Grid>
            )}

            {/* Category (conditional) */}
            {typeUsesCategory(formData.type) && (
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Category"
                  value={formData.category}
                  onChange={handleFieldChange('category')}
                  fullWidth
                  required
                  disabled={saving}
                  error={!!formErrors.category}
                  helperText={formErrors.category || 'Category this rule applies to'}
                  aria-label="Category"
                >
                  <MenuItem value="">
                    <em>Select a category</em>
                  </MenuItem>
                  {categories.map((cat) => (
                    <MenuItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
            )}

            {/* Days Limit (conditional) */}
            {typeUsesDaysLimit(formData.type) && (
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Days Limit"
                  type="number"
                  value={formData.daysLimit}
                  onChange={handleFieldChange('daysLimit')}
                  fullWidth
                  required
                  disabled={saving}
                  error={!!formErrors.daysLimit}
                  helperText={formErrors.daysLimit || 'Maximum number of days after expense date to submit'}
                  InputProps={{
                    inputProps: { min: 1, step: 1 },
                  }}
                  aria-label="Days limit"
                />
              </Grid>
            )}

            {/* Rate Per Mile (conditional) */}
            {typeUsesMileageRate(formData.type) && (
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Rate Per Mile"
                  type="number"
                  value={formData.ratePerMile}
                  onChange={handleFieldChange('ratePerMile')}
                  fullWidth
                  required
                  disabled={saving}
                  error={!!formErrors.ratePerMile}
                  helperText={formErrors.ratePerMile || 'Reimbursement rate per mile'}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">$</InputAdornment>,
                    inputProps: { min: 0, step: 0.01 },
                  }}
                  aria-label="Rate per mile"
                />
              </Grid>
            )}

            {/* Description */}
            <Grid item xs={12}>
              <TextField
                label="Description"
                value={formData.description}
                onChange={handleFieldChange('description')}
                fullWidth
                multiline
                rows={2}
                disabled={saving}
                placeholder="Describe what this rule enforces"
                aria-label="Rule description"
              />
            </Grid>

            {/* Receipt Required */}
            <Grid item xs={12} sm={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.receiptRequired}
                    onChange={handleSwitchChange('receiptRequired')}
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
                      Require receipt when this rule triggers
                    </Typography>
                  </Box>
                }
              />
            </Grid>

            {/* Justification Required */}
            <Grid item xs={12} sm={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.justificationRequired}
                    onChange={handleSwitchChange('justificationRequired')}
                    disabled={saving}
                    color="warning"
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      Justification Required
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Require justification when limit exceeded
                    </Typography>
                  </Box>
                }
              />
            </Grid>

            {/* Hard Block vs Soft Exception */}
            <Grid item xs={12} sm={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.isHardBlock}
                    onChange={handleSwitchChange('isHardBlock')}
                    disabled={saving}
                    color="error"
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      Hard Block
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {formData.isHardBlock
                        ? 'Prevents submission when triggered'
                        : 'Allows submission with justification'}
                    </Typography>
                  </Box>
                }
              />
            </Grid>

            {/* Enforcement Info */}
            <Grid item xs={12}>
              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  backgroundColor: formData.isHardBlock ? 'error.50' : 'success.50',
                  border: 1,
                  borderColor: formData.isHardBlock ? 'error.200' : 'success.200',
                  borderRadius: 1,
                }}
              >
                <Typography variant="caption" color={formData.isHardBlock ? 'error.main' : 'success.main'}>
                  {formData.isHardBlock
                    ? '⛔ Hard Block: This rule will prevent expense submission when triggered. The employee cannot proceed without resolving the violation.'
                    : '✅ Soft Exception: This rule will flag the expense but allow submission with justification. The approver will see the exception flag.'}
                </Typography>
              </Paper>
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
            disabled={saving || !formData.name.trim() || !formData.type}
            color="primary"
            variant="contained"
            startIcon={saving ? <CircularProgress size={18} color="inherit" /> : null}
          >
            {saving
              ? 'Saving...'
              : dialogMode === 'add'
                ? 'Add Rule'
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
              ? 'Deactivate Policy Rule'
              : 'Reactivate Policy Rule'
            : 'Confirm Action'
        }
        message={
          confirmAction
            ? confirmAction.type === 'deactivate'
              ? `Are you sure you want to deactivate the policy rule "${confirmAction.rule.name}"? It will no longer be enforced during expense validation.`
              : `Are you sure you want to reactivate the policy rule "${confirmAction.rule.name}"? It will be enforced during expense validation.`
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

export default PolicyRuleManagement;