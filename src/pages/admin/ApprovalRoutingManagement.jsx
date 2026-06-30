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
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import BlockIcon from '@mui/icons-material/Block';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import RefreshIcon from '@mui/icons-material/Refresh';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import DataTable from '../../components/common/DataTable.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  getApprovalRouting,
  addRoutingRule,
  updateRoutingRule,
  getCategories,
} from '../../services/configService.js';
import { getUsers } from '../../services/storageService.js';

/**
 * Available approver role options for approval steps.
 * @type {Array<{value: string, label: string}>}
 */
const APPROVER_ROLE_OPTIONS = [
  { value: 'Manager', label: 'Manager' },
  { value: 'Finance', label: 'Finance' },
  { value: 'Admin', label: 'Admin' },
];

/**
 * Default empty form state for a new routing rule.
 * @type {Object}
 */
const DEFAULT_FORM_STATE = {
  name: '',
  description: '',
  conditionCategory: '',
  conditionDepartment: '',
  conditionCostCentre: '',
  conditionMinAmount: '',
  conditionMaxAmount: '',
  autoApprove: false,
  steps: [],
};

/**
 * Default empty step state.
 * @type {Object}
 */
const DEFAULT_STEP_STATE = {
  approverRole: '',
  action: 'approve',
  description: '',
};

/**
 * ApprovalRoutingManagement component that renders the admin panel for managing
 * approval routing rules.
 *
 * Lists routing rules with criteria (manager, cost centre, amount threshold,
 * department). Provides add new rule form, edit existing rules, and
 * activate/deactivate toggle. Configures multi-level approval sequences.
 * All changes are persisted via configService and audit logged.
 *
 * @returns {React.ReactElement}
 */
const ApprovalRoutingManagement = () => {
  const { user } = useAuth();

  const [rules, setRules] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [costCentres, setCostCentres] = useState([]);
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

  // Step dialog state
  const [stepDialogOpen, setStepDialogOpen] = useState(false);
  const [stepFormData, setStepFormData] = useState({ ...DEFAULT_STEP_STATE });
  const [stepFormErrors, setStepFormErrors] = useState({});
  const [editingStepIndex, setEditingStepIndex] = useState(null);

  // Deactivate/Reactivate confirm dialog state
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  /**
   * Loads routing rules from the config service.
   */
  const loadRules = useCallback(() => {
    setLoading(true);
    setError('');

    try {
      const allRules = getApprovalRouting({ activeOnly: false });
      setRules(allRules);
    } catch (err) {
      console.error('[ApprovalRoutingManagement] Error loading routing rules:', err);
      setError('Failed to load approval routing rules. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Loads categories, departments, and cost centres for dropdowns.
   */
  const loadDropdownData = useCallback(() => {
    try {
      const cats = getCategories({ activeOnly: true });
      setCategories(cats);
    } catch (err) {
      console.error('[ApprovalRoutingManagement] Error loading categories:', err);
    }

    try {
      const users = getUsers();
      const deptSet = new Set();
      const ccSet = new Set();
      users.forEach((u) => {
        if (u.department) deptSet.add(u.department);
        if (u.costCentre) ccSet.add(u.costCentre);
      });
      setDepartments(Array.from(deptSet).sort());
      setCostCentres(Array.from(ccSet).sort());
    } catch (err) {
      console.error('[ApprovalRoutingManagement] Error loading users for dropdowns:', err);
    }
  }, []);

  useEffect(() => {
    loadRules();
    loadDropdownData();
  }, [loadRules, loadDropdownData]);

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
   * Formats conditions for display.
   *
   * @param {Object} conditions - The conditions object.
   * @returns {string} Formatted conditions string.
   */
  const formatConditions = (conditions) => {
    if (!conditions) return '—';
    const parts = [];

    if (conditions.category) {
      const cat = categories.find((c) => c.id === conditions.category);
      parts.push(`Category: ${cat ? cat.name : conditions.category}`);
    }

    if (conditions.department) {
      parts.push(`Dept: ${conditions.department}`);
    }

    if (conditions.costCentre) {
      parts.push(`CC: ${conditions.costCentre}`);
    }

    if (conditions.minAmount !== undefined && conditions.minAmount !== null) {
      parts.push(`Min: $${conditions.minAmount}`);
    }

    if (conditions.maxAmount !== undefined && conditions.maxAmount !== null) {
      parts.push(`Max: $${conditions.maxAmount}`);
    }

    return parts.length > 0 ? parts.join(', ') : 'All claims';
  };

  /**
   * Formats approval steps for display.
   *
   * @param {Array<Object>} steps - The steps array.
   * @param {boolean} autoApprove - Whether auto-approve is enabled.
   * @returns {string} Formatted steps string.
   */
  const formatSteps = (steps, autoApprove) => {
    if (autoApprove) return 'Auto-Approve';
    if (!steps || steps.length === 0) return 'Default (Manager)';
    return steps
      .sort((a, b) => a.order - b.order)
      .map((step) => `${step.order}. ${step.approverRole}`)
      .join(' → ');
  };

  /**
   * Opens the add rule dialog.
   */
  const handleOpenAddDialog = useCallback(() => {
    setDialogMode('add');
    setFormData({ ...DEFAULT_FORM_STATE, steps: [] });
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
    const conditions = rule.conditions || {};
    setFormData({
      name: rule.name || '',
      description: rule.description || '',
      conditionCategory: conditions.category || '',
      conditionDepartment: conditions.department || '',
      conditionCostCentre: conditions.costCentre || '',
      conditionMinAmount: conditions.minAmount !== undefined && conditions.minAmount !== null
        ? String(conditions.minAmount)
        : '',
      conditionMaxAmount: conditions.maxAmount !== undefined && conditions.maxAmount !== null
        ? String(conditions.maxAmount)
        : '',
      autoApprove: rule.autoApprove || false,
      steps: rule.steps ? [...rule.steps].sort((a, b) => a.order - b.order) : [],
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
    setFormData({ ...DEFAULT_FORM_STATE, steps: [] });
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
   * Handles the auto-approve switch change.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleAutoApproveSwitchChange = useCallback((event) => {
    setFormData((prev) => ({ ...prev, autoApprove: event.target.checked }));
  }, []);

  /**
   * Opens the step add/edit dialog.
   *
   * @param {number|null} stepIndex - The index of the step to edit, or null for add.
   */
  const handleOpenStepDialog = useCallback((stepIndex = null) => {
    if (stepIndex !== null && formData.steps[stepIndex]) {
      const step = formData.steps[stepIndex];
      setStepFormData({
        approverRole: step.approverRole || '',
        action: step.action || 'approve',
        description: step.description || '',
      });
      setEditingStepIndex(stepIndex);
    } else {
      setStepFormData({ ...DEFAULT_STEP_STATE });
      setEditingStepIndex(null);
    }
    setStepFormErrors({});
    setStepDialogOpen(true);
  }, [formData.steps]);

  /**
   * Closes the step dialog.
   */
  const handleCloseStepDialog = useCallback(() => {
    setStepDialogOpen(false);
    setStepFormData({ ...DEFAULT_STEP_STATE });
    setStepFormErrors({});
    setEditingStepIndex(null);
  }, []);

  /**
   * Handles step form field changes.
   *
   * @param {string} field - The field name.
   * @returns {function} Event handler function.
   */
  const handleStepFieldChange = useCallback(
    (field) => (event) => {
      setStepFormData((prev) => ({ ...prev, [field]: event.target.value }));
      setStepFormErrors((prev) => {
        const updated = { ...prev };
        delete updated[field];
        return updated;
      });
    },
    [],
  );

  /**
   * Validates the step form data.
   *
   * @returns {Object} Errors object with field names as keys.
   */
  const validateStepForm = useCallback(() => {
    const newErrors = {};

    if (!stepFormData.approverRole) {
      newErrors.approverRole = 'Approver role is required.';
    }

    return newErrors;
  }, [stepFormData]);

  /**
   * Saves the step (add or edit).
   */
  const handleSaveStep = useCallback(() => {
    const errors = validateStepForm();
    if (Object.keys(errors).length > 0) {
      setStepFormErrors(errors);
      return;
    }

    setFormData((prev) => {
      const updatedSteps = [...prev.steps];

      if (editingStepIndex !== null) {
        updatedSteps[editingStepIndex] = {
          ...updatedSteps[editingStepIndex],
          approverRole: stepFormData.approverRole,
          action: stepFormData.action || 'approve',
          description: stepFormData.description || `${stepFormData.approverRole} reviews and approves`,
        };
      } else {
        const nextOrder = updatedSteps.length > 0
          ? Math.max(...updatedSteps.map((s) => s.order || 0)) + 1
          : 1;
        updatedSteps.push({
          order: nextOrder,
          approverRole: stepFormData.approverRole,
          action: stepFormData.action || 'approve',
          description: stepFormData.description || `${stepFormData.approverRole} reviews and approves`,
        });
      }

      return { ...prev, steps: updatedSteps };
    });

    handleCloseStepDialog();
  }, [stepFormData, editingStepIndex, validateStepForm, handleCloseStepDialog]);

  /**
   * Removes a step from the steps list.
   *
   * @param {number} stepIndex - The index of the step to remove.
   */
  const handleRemoveStep = useCallback((stepIndex) => {
    setFormData((prev) => {
      const updatedSteps = prev.steps.filter((_, idx) => idx !== stepIndex);
      // Re-order steps
      const reordered = updatedSteps.map((step, idx) => ({
        ...step,
        order: idx + 1,
      }));
      return { ...prev, steps: reordered };
    });
  }, []);

  /**
   * Moves a step up in the order.
   *
   * @param {number} stepIndex - The index of the step to move up.
   */
  const handleMoveStepUp = useCallback((stepIndex) => {
    if (stepIndex <= 0) return;
    setFormData((prev) => {
      const updatedSteps = [...prev.steps];
      const temp = updatedSteps[stepIndex];
      updatedSteps[stepIndex] = updatedSteps[stepIndex - 1];
      updatedSteps[stepIndex - 1] = temp;
      const reordered = updatedSteps.map((step, idx) => ({
        ...step,
        order: idx + 1,
      }));
      return { ...prev, steps: reordered };
    });
  }, []);

  /**
   * Moves a step down in the order.
   *
   * @param {number} stepIndex - The index of the step to move down.
   */
  const handleMoveStepDown = useCallback((stepIndex) => {
    setFormData((prev) => {
      if (stepIndex >= prev.steps.length - 1) return prev;
      const updatedSteps = [...prev.steps];
      const temp = updatedSteps[stepIndex];
      updatedSteps[stepIndex] = updatedSteps[stepIndex + 1];
      updatedSteps[stepIndex + 1] = temp;
      const reordered = updatedSteps.map((step, idx) => ({
        ...step,
        order: idx + 1,
      }));
      return { ...prev, steps: reordered };
    });
  }, []);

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

    if (formData.conditionMinAmount !== '' && formData.conditionMinAmount !== undefined) {
      const minAmt = parseFloat(formData.conditionMinAmount);
      if (isNaN(minAmt)) {
        newErrors.conditionMinAmount = 'Minimum amount must be a valid number.';
      } else if (minAmt < 0) {
        newErrors.conditionMinAmount = 'Minimum amount cannot be negative.';
      }
    }

    if (formData.conditionMaxAmount !== '' && formData.conditionMaxAmount !== undefined) {
      const maxAmt = parseFloat(formData.conditionMaxAmount);
      if (isNaN(maxAmt)) {
        newErrors.conditionMaxAmount = 'Maximum amount must be a valid number.';
      } else if (maxAmt < 0) {
        newErrors.conditionMaxAmount = 'Maximum amount cannot be negative.';
      }
    }

    if (
      formData.conditionMinAmount !== '' &&
      formData.conditionMaxAmount !== '' &&
      formData.conditionMinAmount !== undefined &&
      formData.conditionMaxAmount !== undefined
    ) {
      const minAmt = parseFloat(formData.conditionMinAmount);
      const maxAmt = parseFloat(formData.conditionMaxAmount);
      if (!isNaN(minAmt) && !isNaN(maxAmt) && minAmt > maxAmt) {
        newErrors.conditionMaxAmount = 'Maximum amount must be greater than or equal to minimum amount.';
      }
    }

    if (!formData.autoApprove && formData.steps.length === 0) {
      newErrors.steps = 'At least one approval step is required unless auto-approve is enabled.';
    }

    return newErrors;
  }, [formData]);

  /**
   * Handles saving the routing rule (add or edit).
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
      const conditions = {};

      if (formData.conditionCategory) {
        conditions.category = formData.conditionCategory;
      }

      if (formData.conditionDepartment) {
        conditions.department = formData.conditionDepartment;
      }

      if (formData.conditionCostCentre) {
        conditions.costCentre = formData.conditionCostCentre;
      }

      if (formData.conditionMinAmount !== '' && formData.conditionMinAmount !== undefined) {
        const minAmt = parseFloat(formData.conditionMinAmount);
        if (!isNaN(minAmt) && minAmt >= 0) {
          conditions.minAmount = minAmt;
        }
      }

      if (formData.conditionMaxAmount !== '' && formData.conditionMaxAmount !== undefined) {
        const maxAmt = parseFloat(formData.conditionMaxAmount);
        if (!isNaN(maxAmt) && maxAmt >= 0) {
          conditions.maxAmount = maxAmt;
        }
      }

      const ruleData = {
        name: formData.name.trim(),
        description: formData.description ? formData.description.trim() : '',
        conditions,
        steps: formData.autoApprove ? [] : formData.steps.map((step, idx) => ({
          order: idx + 1,
          approverRole: step.approverRole,
          action: step.action || 'approve',
          description: step.description || `${step.approverRole} reviews and approves`,
        })),
        autoApprove: formData.autoApprove,
      };

      if (dialogMode === 'add') {
        addRoutingRule(ruleData);
        setSuccessMessage(`Approval routing rule "${ruleData.name}" created successfully.`);
      } else if (dialogMode === 'edit' && editingRuleId) {
        updateRoutingRule(editingRuleId, ruleData);
        setSuccessMessage(`Approval routing rule "${ruleData.name}" updated successfully.`);
      }

      handleCloseDialog();
      loadRules();
    } catch (err) {
      console.error('[ApprovalRoutingManagement] Error saving routing rule:', err);
      setError(err.message || 'Failed to save routing rule. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [formData, dialogMode, editingRuleId, validateForm, handleCloseDialog, loadRules]);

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
        updateRoutingRule(confirmAction.rule.id, { isActive: false });
        setSuccessMessage(`Routing rule "${confirmAction.rule.name}" has been deactivated.`);
      } else if (confirmAction.type === 'reactivate') {
        updateRoutingRule(confirmAction.rule.id, { isActive: true });
        setSuccessMessage(`Routing rule "${confirmAction.rule.name}" has been reactivated.`);
      }

      setConfirmDialogOpen(false);
      setConfirmAction(null);
      loadRules();
    } catch (err) {
      console.error('[ApprovalRoutingManagement] Error toggling rule status:', err);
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
    loadDropdownData();
  }, [loadRules, loadDropdownData]);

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
   * Formats an amount value for display.
   *
   * @param {number|null|undefined} value - The value to format.
   * @returns {string} Formatted value string.
   */
  const formatAmount = (value) => {
    if (value === undefined || value === null) {
      return '—';
    }
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(value);
    } catch {
      return `$${value.toFixed(2)}`;
    }
  };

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
          <AltRouteIcon fontSize="small" color={row.isActive !== false ? 'primary' : 'disabled'} />
          <Box>
            <Typography
              variant="body2"
              sx={{
                fontWeight: 500,
                color: row.isActive !== false ? 'text.primary' : 'text.disabled',
              }}
            >
              {row.name}
            </Typography>
            {row.description && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  display: '-webkit-box',
                  WebkitLineClamp: 1,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {row.description}
              </Typography>
            )}
          </Box>
        </Box>
      ),
    },
    {
      id: 'conditions',
      label: 'Conditions',
      minWidth: 220,
      sortable: false,
      render: (row) => {
        const conditions = row.conditions || {};
        const chips = [];

        if (conditions.category) {
          chips.push(
            <Chip
              key="cat"
              label={`Cat: ${resolveCategoryName(conditions.category)}`}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.7rem', height: 20, mr: 0.5, mb: 0.5 }}
            />,
          );
        }

        if (conditions.department) {
          chips.push(
            <Chip
              key="dept"
              label={`Dept: ${conditions.department}`}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.7rem', height: 20, mr: 0.5, mb: 0.5 }}
            />,
          );
        }

        if (conditions.costCentre) {
          chips.push(
            <Chip
              key="cc"
              label={`CC: ${conditions.costCentre}`}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.7rem', height: 20, mr: 0.5, mb: 0.5 }}
            />,
          );
        }

        if (conditions.minAmount !== undefined && conditions.minAmount !== null) {
          chips.push(
            <Chip
              key="min"
              label={`Min: ${formatAmount(conditions.minAmount)}`}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.7rem', height: 20, mr: 0.5, mb: 0.5 }}
            />,
          );
        }

        if (conditions.maxAmount !== undefined && conditions.maxAmount !== null) {
          chips.push(
            <Chip
              key="max"
              label={`Max: ${formatAmount(conditions.maxAmount)}`}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.7rem', height: 20, mr: 0.5, mb: 0.5 }}
            />,
          );
        }

        if (chips.length === 0) {
          return (
            <Typography variant="body2" color="text.secondary">
              All claims
            </Typography>
          );
        }

        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap' }}>
            {chips}
          </Box>
        );
      },
    },
    {
      id: 'steps',
      label: 'Approval Sequence',
      minWidth: 200,
      sortable: false,
      render: (row) => {
        if (row.autoApprove) {
          return (
            <Chip
              label="Auto-Approve"
              size="small"
              color="success"
              variant="filled"
              sx={{ fontSize: '0.75rem', height: 22, fontWeight: 600 }}
            />
          );
        }

        const steps = row.steps || [];
        if (steps.length === 0) {
          return (
            <Typography variant="body2" color="text.secondary">
              Default (Manager)
            </Typography>
          );
        }

        const sortedSteps = [...steps].sort((a, b) => a.order - b.order);
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5 }}>
            {sortedSteps.map((step, idx) => (
              <React.Fragment key={idx}>
                <Chip
                  label={`${step.order}. ${step.approverRole}`}
                  size="small"
                  variant="outlined"
                  color="primary"
                  sx={{ fontSize: '0.7rem', height: 20 }}
                />
                {idx < sortedSteps.length - 1 && (
                  <Typography variant="caption" color="text.secondary">
                    →
                  </Typography>
                )}
              </React.Fragment>
            ))}
          </Box>
        );
      },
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
  ], [handleOpenEditDialog, handleToggleActiveClick, resolveCategoryName, categories]);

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
            Approval Routing Management
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Configure approval routing rules to determine how expense claims are routed for approval. Rules define conditions (category, department, amount) and multi-level approval sequences.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Tooltip title="Refresh">
            <IconButton
              onClick={handleRefresh}
              size="small"
              color="primary"
              disabled={loading}
              aria-label="Refresh routing rules"
            >
              {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
            </IconButton>
          </Tooltip>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={handleOpenAddDialog}
            aria-label="Add new routing rule"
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
            ? 'No approval routing rules found.'
            : 'No active approval routing rules found. Toggle "Show inactive" to see deactivated rules.'
        }
        hover
        pagination
        ariaLabel="Approval routing management table"
      />

      {/* Add / Edit Routing Rule Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="md"
        fullWidth
        aria-labelledby="routing-rule-dialog-title"
      >
        <DialogTitle id="routing-rule-dialog-title">
          {dialogMode === 'add' ? 'Add New Approval Routing Rule' : 'Edit Approval Routing Rule'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {dialogMode === 'add'
              ? 'Create a new approval routing rule. Define conditions that determine when this rule applies and configure the approval sequence.'
              : 'Update the routing rule details. Changes will take effect immediately for new expense submissions.'}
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
                placeholder="e.g. High Value Approval, Travel Approval"
                inputProps={{ maxLength: 100 }}
                aria-label="Rule name"
              />
            </Grid>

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
                placeholder="Describe when this routing rule applies"
                aria-label="Rule description"
              />
            </Grid>

            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
                Conditions
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Define the conditions under which this routing rule applies. Leave fields empty to match all claims.
              </Typography>
            </Grid>

            {/* Category Condition */}
            <Grid item xs={12} sm={6}>
              <TextField
                select
                label="Category"
                value={formData.conditionCategory}
                onChange={handleFieldChange('conditionCategory')}
                fullWidth
                disabled={saving}
                aria-label="Category condition"
                helperText="Apply to a specific category"
              >
                <MenuItem value="">
                  <em>All Categories</em>
                </MenuItem>
                {categories.map((cat) => (
                  <MenuItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {/* Department Condition */}
            <Grid item xs={12} sm={6}>
              <TextField
                select
                label="Department"
                value={formData.conditionDepartment}
                onChange={handleFieldChange('conditionDepartment')}
                fullWidth
                disabled={saving}
                aria-label="Department condition"
                helperText="Apply to a specific department"
              >
                <MenuItem value="">
                  <em>All Departments</em>
                </MenuItem>
                {departments.map((dept) => (
                  <MenuItem key={dept} value={dept}>
                    {dept}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {/* Cost Centre Condition */}
            <Grid item xs={12} sm={4}>
              <TextField
                select
                label="Cost Centre"
                value={formData.conditionCostCentre}
                onChange={handleFieldChange('conditionCostCentre')}
                fullWidth
                disabled={saving}
                aria-label="Cost centre condition"
                helperText="Apply to a specific cost centre"
              >
                <MenuItem value="">
                  <em>All Cost Centres</em>
                </MenuItem>
                {costCentres.map((cc) => (
                  <MenuItem key={cc} value={cc}>
                    {cc}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {/* Min Amount Condition */}
            <Grid item xs={12} sm={4}>
              <TextField
                label="Minimum Amount"
                type="number"
                value={formData.conditionMinAmount}
                onChange={handleFieldChange('conditionMinAmount')}
                fullWidth
                disabled={saving}
                error={!!formErrors.conditionMinAmount}
                helperText={formErrors.conditionMinAmount || 'Minimum claim amount'}
                InputProps={{
                  startAdornment: <InputAdornment position="start">$</InputAdornment>,
                  inputProps: { min: 0, step: 0.01 },
                }}
                aria-label="Minimum amount condition"
              />
            </Grid>

            {/* Max Amount Condition */}
            <Grid item xs={12} sm={4}>
              <TextField
                label="Maximum Amount"
                type="number"
                value={formData.conditionMaxAmount}
                onChange={handleFieldChange('conditionMaxAmount')}
                fullWidth
                disabled={saving}
                error={!!formErrors.conditionMaxAmount}
                helperText={formErrors.conditionMaxAmount || 'Maximum claim amount (leave empty for no limit)'}
                InputProps={{
                  startAdornment: <InputAdornment position="start">$</InputAdornment>,
                  inputProps: { min: 0, step: 0.01 },
                }}
                aria-label="Maximum amount condition"
              />
            </Grid>

            <Grid item xs={12}>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
                Approval Configuration
              </Typography>
            </Grid>

            {/* Auto-Approve */}
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.autoApprove}
                    onChange={handleAutoApproveSwitchChange}
                    disabled={saving}
                    color="success"
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      Auto-Approve
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      When enabled, matching claims are automatically approved without manual review.
                    </Typography>
                  </Box>
                }
              />
            </Grid>

            {/* Auto-Approve Info */}
            {formData.autoApprove && (
              <Grid item xs={12}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.5,
                    backgroundColor: 'success.50',
                    border: 1,
                    borderColor: 'success.200',
                    borderRadius: 1,
                  }}
                >
                  <Typography variant="caption" color="success.main">
                    ✅ Auto-Approve: Claims matching these conditions will be automatically approved without requiring manual review. No approval steps are needed.
                  </Typography>
                </Paper>
              </Grid>
            )}

            {/* Approval Steps */}
            {!formData.autoApprove && (
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    Approval Steps
                  </Typography>
                  <Button
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => handleOpenStepDialog(null)}
                    disabled={saving}
                    aria-label="Add approval step"
                  >
                    Add Step
                  </Button>
                </Box>

                {formErrors.steps && (
                  <Alert severity="error" sx={{ mb: 1 }}>
                    {formErrors.steps}
                  </Alert>
                )}

                {formData.steps.length === 0 ? (
                  <Paper
                    elevation={0}
                    sx={{
                      p: 2,
                      textAlign: 'center',
                      border: 1,
                      borderColor: 'divider',
                      borderRadius: 1,
                      borderStyle: 'dashed',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      No approval steps configured. Click "Add Step" to define the approval sequence.
                    </Typography>
                  </Paper>
                ) : (
                  <List
                    disablePadding
                    sx={{
                      border: 1,
                      borderColor: 'divider',
                      borderRadius: 1,
                    }}
                  >
                    {formData.steps.map((step, idx) => (
                      <ListItem
                        key={idx}
                        sx={{
                          borderBottom: idx < formData.steps.length - 1 ? 1 : 0,
                          borderColor: 'divider',
                          py: 1,
                          px: 2,
                        }}
                      >
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Chip
                                label={`Step ${step.order || idx + 1}`}
                                size="small"
                                color="primary"
                                variant="outlined"
                                sx={{ fontSize: '0.7rem', height: 20, fontWeight: 600 }}
                              />
                              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                {step.approverRole}
                              </Typography>
                            </Box>
                          }
                          secondary={
                            <Typography variant="caption" color="text.secondary">
                              {step.description || `${step.approverRole} reviews and approves`}
                            </Typography>
                          }
                        />
                        <ListItemSecondaryAction>
                          <Box sx={{ display: 'flex', gap: 0.25 }}>
                            <Tooltip title="Move up">
                              <span>
                                <IconButton
                                  size="small"
                                  onClick={() => handleMoveStepUp(idx)}
                                  disabled={idx === 0 || saving}
                                  aria-label={`Move step ${idx + 1} up`}
                                >
                                  <ArrowUpwardIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Move down">
                              <span>
                                <IconButton
                                  size="small"
                                  onClick={() => handleMoveStepDown(idx)}
                                  disabled={idx === formData.steps.length - 1 || saving}
                                  aria-label={`Move step ${idx + 1} down`}
                                >
                                  <ArrowDownwardIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Edit">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => handleOpenStepDialog(idx)}
                                disabled={saving}
                                aria-label={`Edit step ${idx + 1}`}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Remove">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleRemoveStep(idx)}
                                disabled={saving}
                                aria-label={`Remove step ${idx + 1}`}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </ListItemSecondaryAction>
                      </ListItem>
                    ))}
                  </List>
                )}

                {formData.steps.length > 0 && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Approval flow: {formData.steps.map((s) => s.approverRole).join(' → ')}
                    </Typography>
                  </Box>
                )}
              </Grid>
            )}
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
                ? 'Add Rule'
                : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add / Edit Step Dialog */}
      <Dialog
        open={stepDialogOpen}
        onClose={handleCloseStepDialog}
        maxWidth="sm"
        fullWidth
        aria-labelledby="step-dialog-title"
      >
        <DialogTitle id="step-dialog-title">
          {editingStepIndex !== null ? 'Edit Approval Step' : 'Add Approval Step'}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {editingStepIndex !== null
              ? 'Update the approval step details.'
              : 'Add a new step to the approval sequence. Steps are executed in order.'}
          </Typography>

          <Grid container spacing={2}>
            {/* Approver Role */}
            <Grid item xs={12}>
              <TextField
                select
                label="Approver Role"
                value={stepFormData.approverRole}
                onChange={handleStepFieldChange('approverRole')}
                fullWidth
                required
                error={!!stepFormErrors.approverRole}
                helperText={stepFormErrors.approverRole || 'The role responsible for this approval step'}
                aria-label="Approver role"
              >
                <MenuItem value="">
                  <em>Select a role</em>
                </MenuItem>
                {APPROVER_ROLE_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>

            {/* Action */}
            <Grid item xs={12}>
              <TextField
                select
                label="Action"
                value={stepFormData.action}
                onChange={handleStepFieldChange('action')}
                fullWidth
                aria-label="Step action"
              >
                <MenuItem value="approve">Approve</MenuItem>
                <MenuItem value="review">Review</MenuItem>
              </TextField>
            </Grid>

            {/* Description */}
            <Grid item xs={12}>
              <TextField
                label="Step Description"
                value={stepFormData.description}
                onChange={handleStepFieldChange('description')}
                fullWidth
                placeholder={stepFormData.approverRole ? `${stepFormData.approverRole} reviews and approves` : 'Describe what happens in this step'}
                aria-label="Step description"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseStepDialog}
            color="inherit"
            variant="outlined"
            sx={{ color: 'text.secondary', borderColor: 'divider' }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSaveStep}
            disabled={!stepFormData.approverRole}
            color="primary"
            variant="contained"
          >
            {editingStepIndex !== null ? 'Update Step' : 'Add Step'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Deactivate / Reactivate Confirmation Dialog */}
      <ConfirmDialog
        open={confirmDialogOpen}
        title={
          confirmAction
            ? confirmAction.type === 'deactivate'
              ? 'Deactivate Routing Rule'
              : 'Reactivate Routing Rule'
            : 'Confirm Action'
        }
        message={
          confirmAction
            ? confirmAction.type === 'deactivate'
              ? `Are you sure you want to deactivate the routing rule "${confirmAction.rule.name}"? It will no longer be used to route new expense claims.`
              : `Are you sure you want to reactivate the routing rule "${confirmAction.rule.name}"? It will be used to route new expense claims.`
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

export default ApprovalRoutingManagement;