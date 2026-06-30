import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import InputAdornment from '@mui/material/InputAdornment';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Collapse from '@mui/material/Collapse';
import SaveIcon from '@mui/icons-material/Save';
import SendIcon from '@mui/icons-material/Send';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import DescriptionIcon from '@mui/icons-material/Description';
import ImageIcon from '@mui/icons-material/Image';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { createClaim, editClaim, submitClaim, getClaimById } from '../../services/claimService.js';
import { validateClaim, getPolicyGuidance, isReceiptRequired, getMileageRate } from '../../services/policyService.js';
import { attachReceipt, getReceiptsByClaimId, removeReceipt, validateReceiptFile } from '../../services/receiptService.js';
import { getCategories } from '../../services/configService.js';
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  EXPENSE_STATUS,
  SUPPORTED_FILE_EXTENSIONS,
  SUPPORTED_MIME_TYPES,
  MAX_FILE_SIZE,
} from '../../constants.js';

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
 * Default empty form state for a new claim.
 * @type {Object}
 */
const DEFAULT_FORM_STATE = {
  title: '',
  description: '',
  amount: '',
  currency: DEFAULT_CURRENCY,
  category: '',
  expenseDate: '',
  costCentre: '',
  projectCode: '',
  merchant: '',
  businessPurpose: '',
  taxAmount: '',
  notes: '',
  justification: '',
  mileage: '',
  mileageRate: '',
};

/**
 * ClaimFormPage component that renders a full expense claim creation/editing form.
 *
 * Includes Material UI form fields for expense date, amount, currency, category,
 * cost centre, project code, merchant, business purpose, and tax amount.
 * Features a receipt upload section with drag-and-drop and file type validation,
 * a policy guidance panel that updates based on selected category, and
 * Save as Draft / Submit buttons with full validation.
 * Shows a justification field when a policy exception is detected.
 *
 * @returns {React.ReactElement}
 */
const ClaimFormPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { id: claimId } = useParams();
  const fileInputRef = useRef(null);

  const isEditMode = !!claimId;

  const [formData, setFormData] = useState({ ...DEFAULT_FORM_STATE });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditMode);
  const [categories, setCategories] = useState([]);
  const [policyGuidance, setPolicyGuidance] = useState(null);
  const [guidanceExpanded, setGuidanceExpanded] = useState(true);
  const [validationResult, setValidationResult] = useState(null);
  const [showJustification, setShowJustification] = useState(false);
  const [receipts, setReceipts] = useState([]);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [receiptError, setReceiptError] = useState('');
  const [claimStatus, setClaimStatus] = useState(null);

  /**
   * Loads categories from config service.
   */
  useEffect(() => {
    try {
      const cats = getCategories({ activeOnly: true });
      setCategories(cats);
    } catch (error) {
      console.error('[ClaimFormPage] Error loading categories:', error);
    }
  }, []);

  /**
   * Loads existing claim data when in edit mode.
   */
  useEffect(() => {
    if (isEditMode && claimId) {
      setInitialLoading(true);
      try {
        const claim = getClaimById(claimId);
        if (!claim) {
          setSubmitError('Claim not found.');
          setInitialLoading(false);
          return;
        }

        // Check if the claim is editable
        const editableStatuses = [
          EXPENSE_STATUS.DRAFT,
          EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
          EXPENSE_STATUS.CLARIFICATION_REQUIRED,
        ];

        if (!editableStatuses.includes(claim.status)) {
          setSubmitError(`Cannot edit claim in "${claim.status}" status.`);
          setInitialLoading(false);
          return;
        }

        // Check ownership
        if (claim.submittedBy !== user?.id && user?.role !== 'Admin') {
          setSubmitError('You can only edit your own claims.');
          setInitialLoading(false);
          return;
        }

        setClaimStatus(claim.status);
        setFormData({
          title: claim.title || '',
          description: claim.description || '',
          amount: claim.amount !== undefined && claim.amount !== null ? String(claim.amount) : '',
          currency: claim.currency || DEFAULT_CURRENCY,
          category: claim.category || '',
          expenseDate: claim.expenseDate || '',
          costCentre: claim.costCentre || '',
          projectCode: claim.projectCode || '',
          merchant: claim.merchant || '',
          businessPurpose: claim.businessPurpose || '',
          taxAmount: claim.taxAmount !== undefined && claim.taxAmount !== null ? String(claim.taxAmount) : '',
          notes: claim.notes || '',
          justification: claim.justification || '',
          mileage: claim.mileage !== undefined && claim.mileage !== null ? String(claim.mileage) : '',
          mileageRate: claim.mileageRate !== undefined && claim.mileageRate !== null ? String(claim.mileageRate) : '',
        });

        // Load receipts
        try {
          const claimReceipts = getReceiptsByClaimId(claimId);
          setReceipts(claimReceipts);
        } catch (receiptErr) {
          console.error('[ClaimFormPage] Error loading receipts:', receiptErr);
        }
      } catch (error) {
        console.error('[ClaimFormPage] Error loading claim:', error);
        setSubmitError(`Failed to load claim: ${error.message}`);
      } finally {
        setInitialLoading(false);
      }
    }
  }, [isEditMode, claimId, user]);

  /**
   * Updates policy guidance when category changes.
   */
  useEffect(() => {
    if (formData.category) {
      try {
        const guidance = getPolicyGuidance(formData.category);
        setPolicyGuidance(guidance);
      } catch (error) {
        console.error('[ClaimFormPage] Error loading policy guidance:', error);
        setPolicyGuidance(null);
      }
    } else {
      setPolicyGuidance(null);
    }
  }, [formData.category]);

  /**
   * Runs validation when form data changes to detect policy exceptions.
   */
  useEffect(() => {
    if (formData.title && formData.amount && formData.category && formData.expenseDate) {
      try {
        const amount = parseFloat(formData.amount);
        if (!isNaN(amount) && amount > 0) {
          const result = validateClaim({
            title: formData.title,
            amount,
            currency: formData.currency,
            category: formData.category,
            expenseDate: formData.expenseDate,
            description: formData.description,
            receiptUrl: receipts.length > 0 ? receipts[0].fileName : null,
            justification: formData.justification,
            notes: formData.notes,
            mileage: formData.mileage ? parseFloat(formData.mileage) : undefined,
            mileageRate: formData.mileageRate ? parseFloat(formData.mileageRate) : undefined,
          });
          setValidationResult(result);

          // Show justification field if there are warnings about limits
          const needsJustification = result.warnings.some(
            (w) =>
              w.code === 'CATEGORY_LIMIT_EXCEEDED' ||
              w.code === 'DAILY_LIMIT_EXCEEDED' ||
              w.code === 'CATEGORY_LIMIT_EXCEEDED_WITH_JUSTIFICATION' ||
              w.code === 'DAILY_LIMIT_EXCEEDED_WITH_JUSTIFICATION',
          );
          setShowJustification(needsJustification);
        } else {
          setValidationResult(null);
          setShowJustification(false);
        }
      } catch (error) {
        console.error('[ClaimFormPage] Error validating claim:', error);
      }
    } else {
      setValidationResult(null);
      setShowJustification(false);
    }
  }, [
    formData.title,
    formData.amount,
    formData.currency,
    formData.category,
    formData.expenseDate,
    formData.description,
    formData.justification,
    formData.notes,
    formData.mileage,
    formData.mileageRate,
    receipts,
  ]);

  /**
   * Auto-fill mileage rate when mileage category is selected.
   */
  useEffect(() => {
    const matchedCat = categories.find(
      (cat) => cat.name && cat.name.toLowerCase() === (formData.category || '').toLowerCase(),
    );
    if (matchedCat && matchedCat.id === 'mileage' && !formData.mileageRate) {
      try {
        const rate = getMileageRate();
        setFormData((prev) => ({ ...prev, mileageRate: String(rate) }));
      } catch (error) {
        console.error('[ClaimFormPage] Error getting mileage rate:', error);
      }
    }
  }, [formData.category, formData.mileageRate, categories]);

  /**
   * Auto-fill cost centre from user profile if empty.
   */
  useEffect(() => {
    if (!isEditMode && user && !formData.costCentre && user.costCentre) {
      setFormData((prev) => ({ ...prev, costCentre: user.costCentre }));
    }
  }, [user, isEditMode, formData.costCentre]);

  /**
   * Determines if the selected category is mileage.
   */
  const isMileageCategory = useMemo(() => {
    const matchedCat = categories.find(
      (cat) => cat.name && cat.name.toLowerCase() === (formData.category || '').toLowerCase(),
    );
    return matchedCat && matchedCat.id === 'mileage';
  }, [formData.category, categories]);

  /**
   * Category names for the dropdown.
   */
  const categoryNames = useMemo(() => {
    return categories.map((cat) => cat.name);
  }, [categories]);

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
      setErrors((prev) => {
        const updated = { ...prev };
        delete updated[field];
        return updated;
      });
      setSubmitError('');
      setSubmitSuccess('');
    },
    [],
  );

  /**
   * Auto-calculate mileage amount when mileage or rate changes.
   */
  useEffect(() => {
    if (isMileageCategory && formData.mileage && formData.mileageRate) {
      const miles = parseFloat(formData.mileage);
      const rate = parseFloat(formData.mileageRate);
      if (!isNaN(miles) && !isNaN(rate) && miles > 0 && rate > 0) {
        const calculatedAmount = (miles * rate).toFixed(2);
        setFormData((prev) => ({ ...prev, amount: calculatedAmount }));
      }
    }
  }, [formData.mileage, formData.mileageRate, isMileageCategory]);

  /**
   * Validates form fields for client-side errors.
   *
   * @returns {Object} Errors object with field names as keys.
   */
  const validateForm = useCallback(() => {
    const newErrors = {};

    if (!formData.title || formData.title.trim().length === 0) {
      newErrors.title = 'Title is required.';
    } else if (formData.title.trim().length > 200) {
      newErrors.title = 'Title must be 200 characters or fewer.';
    }

    const amount = parseFloat(formData.amount);
    if (!formData.amount || formData.amount === '') {
      newErrors.amount = 'Amount is required.';
    } else if (isNaN(amount)) {
      newErrors.amount = 'Amount must be a valid number.';
    } else if (amount <= 0) {
      newErrors.amount = 'Amount must be greater than zero.';
    }

    if (!formData.category || formData.category.trim().length === 0) {
      newErrors.category = 'Category is required.';
    }

    if (!formData.expenseDate) {
      newErrors.expenseDate = 'Expense date is required.';
    }

    if (!formData.currency) {
      newErrors.currency = 'Currency is required.';
    }

    if (formData.taxAmount && formData.taxAmount !== '') {
      const tax = parseFloat(formData.taxAmount);
      if (isNaN(tax)) {
        newErrors.taxAmount = 'Tax amount must be a valid number.';
      } else if (tax < 0) {
        newErrors.taxAmount = 'Tax amount cannot be negative.';
      }
    }

    if (formData.description && formData.description.length > 2000) {
      newErrors.description = 'Description must be 2000 characters or fewer.';
    }

    if (isMileageCategory) {
      if (formData.mileage) {
        const miles = parseFloat(formData.mileage);
        if (isNaN(miles) || miles <= 0) {
          newErrors.mileage = 'Mileage must be a positive number.';
        }
      }
      if (formData.mileageRate) {
        const rate = parseFloat(formData.mileageRate);
        if (isNaN(rate) || rate <= 0) {
          newErrors.mileageRate = 'Mileage rate must be a positive number.';
        }
      }
    }

    return newErrors;
  }, [formData, isMileageCategory]);

  /**
   * Builds the claim data object from form state.
   *
   * @returns {Object} Claim data object.
   */
  const buildClaimData = useCallback(() => {
    const data = {
      title: formData.title.trim(),
      description: formData.description ? formData.description.trim() : '',
      amount: parseFloat(formData.amount),
      currency: formData.currency,
      category: formData.category.trim(),
      expenseDate: formData.expenseDate,
      notes: formData.notes ? formData.notes.trim() : '',
      receiptUrl: receipts.length > 0 ? receipts[0].fileName : null,
    };

    if (formData.costCentre) {
      data.costCentre = formData.costCentre.trim();
    }

    if (formData.department) {
      data.department = formData.department.trim();
    }

    if (formData.justification && formData.justification.trim()) {
      data.justification = formData.justification.trim();
      if (data.notes) {
        data.notes = `${data.notes}\nJustification: ${data.justification}`;
      } else {
        data.notes = `Justification: ${data.justification}`;
      }
    }

    if (formData.merchant && formData.merchant.trim()) {
      if (data.notes) {
        data.notes = `Merchant: ${formData.merchant.trim()}\n${data.notes}`;
      } else {
        data.notes = `Merchant: ${formData.merchant.trim()}`;
      }
    }

    if (formData.businessPurpose && formData.businessPurpose.trim()) {
      if (data.description) {
        data.description = `${data.description}\nBusiness Purpose: ${formData.businessPurpose.trim()}`;
      } else {
        data.description = `Business Purpose: ${formData.businessPurpose.trim()}`;
      }
    }

    if (formData.projectCode && formData.projectCode.trim()) {
      if (data.notes) {
        data.notes = `Project Code: ${formData.projectCode.trim()}\n${data.notes}`;
      } else {
        data.notes = `Project Code: ${formData.projectCode.trim()}`;
      }
    }

    if (formData.taxAmount && formData.taxAmount !== '') {
      const tax = parseFloat(formData.taxAmount);
      if (!isNaN(tax) && tax >= 0) {
        if (data.notes) {
          data.notes = `Tax Amount: $${tax.toFixed(2)}\n${data.notes}`;
        } else {
          data.notes = `Tax Amount: $${tax.toFixed(2)}`;
        }
      }
    }

    if (isMileageCategory) {
      if (formData.mileage) {
        data.mileage = parseFloat(formData.mileage);
      }
      if (formData.mileageRate) {
        data.mileageRate = parseFloat(formData.mileageRate);
      }
    }

    return data;
  }, [formData, receipts, isMileageCategory]);

  /**
   * Handles saving the claim as a draft.
   */
  const handleSaveDraft = useCallback(async () => {
    setSubmitError('');
    setSubmitSuccess('');

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }

    setSaving(true);

    try {
      const claimData = buildClaimData();

      if (isEditMode && claimId) {
        editClaim(claimId, claimData);
        setSubmitSuccess('Claim updated successfully.');
      } else {
        const newClaim = createClaim(claimData);
        setSubmitSuccess('Claim saved as draft.');
        // Navigate to edit mode for the new claim
        navigate(`/expenses/${newClaim.id}`, { replace: true });
      }
    } catch (error) {
      console.error('[ClaimFormPage] Error saving draft:', error);
      setSubmitError(error.message || 'Failed to save claim.');
    } finally {
      setSaving(false);
    }
  }, [validateForm, buildClaimData, isEditMode, claimId, navigate]);

  /**
   * Handles submitting the claim for approval.
   */
  const handleSubmit = useCallback(async () => {
    setSubmitError('');
    setSubmitSuccess('');

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }

    // Run policy validation
    const claimData = buildClaimData();
    const result = validateClaim(claimData);

    if (!result.valid) {
      const errorMessages = result.errors.map((e) => e.message).join(' ');
      setSubmitError(`Validation failed: ${errorMessages}`);
      return;
    }

    // Check if justification is needed but not provided
    const needsJustification = result.warnings.some(
      (w) =>
        w.code === 'CATEGORY_LIMIT_EXCEEDED' ||
        w.code === 'DAILY_LIMIT_EXCEEDED',
    );

    if (needsJustification && (!formData.justification || formData.justification.trim().length === 0)) {
      setErrors((prev) => ({
        ...prev,
        justification: 'Justification is required when policy limits are exceeded.',
      }));
      setShowJustification(true);
      return;
    }

    setSubmitting(true);

    try {
      let targetClaimId = claimId;

      if (isEditMode && claimId) {
        editClaim(claimId, claimData);
      } else {
        const newClaim = createClaim(claimData);
        targetClaimId = newClaim.id;
      }

      // Submit the claim
      submitClaim(targetClaimId);
      setSubmitSuccess('Claim submitted for approval.');

      // Navigate back to claims list after a brief delay
      setTimeout(() => {
        navigate('/expenses');
      }, 1500);
    } catch (error) {
      console.error('[ClaimFormPage] Error submitting claim:', error);
      setSubmitError(error.message || 'Failed to submit claim.');
    } finally {
      setSubmitting(false);
    }
  }, [validateForm, buildClaimData, formData.justification, isEditMode, claimId, navigate]);

  /**
   * Handles file selection from the file input.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleFileSelect = useCallback(
    async (event) => {
      const files = event.target.files;
      if (!files || files.length === 0) return;

      const file = files[0];
      await processFileUpload(file);

      // Reset the file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [],
  );

  /**
   * Processes a file upload (from file input or drag-and-drop).
   *
   * @param {File} file - The file to upload.
   */
  const processFileUpload = useCallback(
    async (file) => {
      setReceiptError('');

      // Validate the file
      const validation = validateReceiptFile(file);
      if (!validation.valid) {
        const errorMessages = validation.errors.map((e) => e.message).join(' ');
        setReceiptError(errorMessages);
        return;
      }

      // If we don't have a claim ID yet, we need to save the draft first
      let targetClaimId = claimId;

      if (!targetClaimId) {
        // Validate minimum fields before saving
        if (!formData.title || !formData.amount || !formData.category || !formData.expenseDate) {
          setReceiptError('Please fill in the required fields (title, amount, category, expense date) before uploading a receipt.');
          return;
        }

        const formErrors = validateForm();
        if (Object.keys(formErrors).length > 0) {
          setErrors(formErrors);
          setReceiptError('Please fix form errors before uploading a receipt.');
          return;
        }

        try {
          const claimData = buildClaimData();
          const newClaim = createClaim(claimData);
          targetClaimId = newClaim.id;
          navigate(`/expenses/${newClaim.id}`, { replace: true });
        } catch (error) {
          setReceiptError(`Failed to save claim before uploading receipt: ${error.message}`);
          return;
        }
      }

      setUploadingReceipt(true);

      try {
        await attachReceipt(targetClaimId, file);

        // Reload receipts
        const updatedReceipts = getReceiptsByClaimId(targetClaimId);
        setReceipts(updatedReceipts);
      } catch (error) {
        console.error('[ClaimFormPage] Error uploading receipt:', error);
        setReceiptError(error.message || 'Failed to upload receipt.');
      } finally {
        setUploadingReceipt(false);
      }
    },
    [claimId, formData, validateForm, buildClaimData, navigate],
  );

  /**
   * Handles removing a receipt attachment.
   *
   * @param {string} receiptId - The receipt ID to remove.
   */
  const handleRemoveReceipt = useCallback(
    async (receiptId) => {
      if (!claimId) return;

      try {
        removeReceipt(claimId, receiptId);
        const updatedReceipts = getReceiptsByClaimId(claimId);
        setReceipts(updatedReceipts);
      } catch (error) {
        console.error('[ClaimFormPage] Error removing receipt:', error);
        setReceiptError(error.message || 'Failed to remove receipt.');
      }
    },
    [claimId],
  );

  /**
   * Handles drag over event for the drop zone.
   *
   * @param {React.DragEvent} event - The drag event.
   */
  const handleDragOver = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(true);
  }, []);

  /**
   * Handles drag leave event for the drop zone.
   *
   * @param {React.DragEvent} event - The drag event.
   */
  const handleDragLeave = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
  }, []);

  /**
   * Handles drop event for the drop zone.
   *
   * @param {React.DragEvent} event - The drag event.
   */
  const handleDrop = useCallback(
    async (event) => {
      event.preventDefault();
      event.stopPropagation();
      setDragOver(false);

      const files = event.dataTransfer.files;
      if (files && files.length > 0) {
        await processFileUpload(files[0]);
      }
    },
    [processFileUpload],
  );

  /**
   * Opens the file input dialog.
   */
  const handleBrowseClick = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  }, []);

  /**
   * Toggles the policy guidance panel.
   */
  const handleToggleGuidance = useCallback(() => {
    setGuidanceExpanded((prev) => !prev);
  }, []);

  /**
   * Navigates back to the claims list.
   */
  const handleBack = useCallback(() => {
    navigate('/expenses');
  }, [navigate]);

  const isProcessing = saving || submitting;
  const pageTitle = isEditMode ? 'Edit Expense Claim' : 'New Expense Claim';

  if (initialLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '40vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 1 }}>
        <IconButton onClick={handleBack} aria-label="Go back" size="small">
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
          {pageTitle}
        </Typography>
        {claimStatus && (
          <Chip
            label={claimStatus}
            size="small"
            variant="outlined"
            sx={{ ml: 1 }}
          />
        )}
      </Box>

      {/* Error / Success Alerts */}
      {submitError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSubmitError('')}>
          {submitError}
        </Alert>
      )}

      {submitSuccess && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSubmitSuccess('')}>
          {submitSuccess}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Main Form */}
        <Grid item xs={12} md={8}>
          <Paper elevation={1} sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
              Expense Details
            </Typography>

            <Grid container spacing={2}>
              {/* Title */}
              <Grid item xs={12}>
                <TextField
                  label="Title"
                  value={formData.title}
                  onChange={handleFieldChange('title')}
                  fullWidth
                  required
                  disabled={isProcessing}
                  error={!!errors.title}
                  helperText={errors.title}
                  placeholder="e.g. Flight to NYC for client meeting"
                  inputProps={{ maxLength: 200 }}
                  aria-label="Expense title"
                />
              </Grid>

              {/* Expense Date */}
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Expense Date"
                  type="date"
                  value={formData.expenseDate}
                  onChange={handleFieldChange('expenseDate')}
                  fullWidth
                  required
                  disabled={isProcessing}
                  error={!!errors.expenseDate}
                  helperText={errors.expenseDate}
                  InputLabelProps={{ shrink: true }}
                  aria-label="Expense date"
                />
              </Grid>

              {/* Category */}
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Category"
                  value={formData.category}
                  onChange={handleFieldChange('category')}
                  fullWidth
                  required
                  disabled={isProcessing}
                  error={!!errors.category}
                  helperText={errors.category}
                  aria-label="Expense category"
                >
                  <MenuItem value="">
                    <em>Select a category</em>
                  </MenuItem>
                  {categoryNames.map((name) => (
                    <MenuItem key={name} value={name}>
                      {name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>

              {/* Amount */}
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Amount"
                  type="number"
                  value={formData.amount}
                  onChange={handleFieldChange('amount')}
                  fullWidth
                  required
                  disabled={isProcessing || (isMileageCategory && !!formData.mileage && !!formData.mileageRate)}
                  error={!!errors.amount}
                  helperText={errors.amount || (isMileageCategory ? 'Auto-calculated from mileage' : '')}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">$</InputAdornment>,
                    inputProps: { min: 0, step: 0.01 },
                  }}
                  aria-label="Expense amount"
                />
              </Grid>

              {/* Currency */}
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  label="Currency"
                  value={formData.currency}
                  onChange={handleFieldChange('currency')}
                  fullWidth
                  required
                  disabled={isProcessing}
                  error={!!errors.currency}
                  helperText={errors.currency}
                  aria-label="Currency"
                >
                  {CURRENCIES.map((curr) => (
                    <MenuItem key={curr.code} value={curr.code}>
                      {curr.code} - {curr.name} ({curr.symbol})
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>

              {/* Mileage fields (conditional) */}
              {isMileageCategory && (
                <>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Mileage (miles)"
                      type="number"
                      value={formData.mileage}
                      onChange={handleFieldChange('mileage')}
                      fullWidth
                      disabled={isProcessing}
                      error={!!errors.mileage}
                      helperText={errors.mileage}
                      InputProps={{
                        inputProps: { min: 0, step: 1 },
                      }}
                      aria-label="Mileage in miles"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Rate per mile"
                      type="number"
                      value={formData.mileageRate}
                      onChange={handleFieldChange('mileageRate')}
                      fullWidth
                      disabled={isProcessing}
                      error={!!errors.mileageRate}
                      helperText={errors.mileageRate}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">$</InputAdornment>,
                        inputProps: { min: 0, step: 0.01 },
                      }}
                      aria-label="Mileage rate per mile"
                    />
                  </Grid>
                </>
              )}

              {/* Cost Centre */}
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Cost Centre"
                  value={formData.costCentre}
                  onChange={handleFieldChange('costCentre')}
                  fullWidth
                  disabled={isProcessing}
                  placeholder="e.g. CC-ENG-100"
                  aria-label="Cost centre"
                />
              </Grid>

              {/* Project Code */}
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Project Code"
                  value={formData.projectCode}
                  onChange={handleFieldChange('projectCode')}
                  fullWidth
                  disabled={isProcessing}
                  placeholder="e.g. PRJ-2026-001"
                  aria-label="Project code"
                />
              </Grid>

              {/* Merchant */}
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Merchant / Vendor"
                  value={formData.merchant}
                  onChange={handleFieldChange('merchant')}
                  fullWidth
                  disabled={isProcessing}
                  placeholder="e.g. Delta Airlines"
                  aria-label="Merchant or vendor"
                />
              </Grid>

              {/* Tax Amount */}
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Tax Amount"
                  type="number"
                  value={formData.taxAmount}
                  onChange={handleFieldChange('taxAmount')}
                  fullWidth
                  disabled={isProcessing}
                  error={!!errors.taxAmount}
                  helperText={errors.taxAmount}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">$</InputAdornment>,
                    inputProps: { min: 0, step: 0.01 },
                  }}
                  aria-label="Tax amount"
                />
              </Grid>

              {/* Business Purpose */}
              <Grid item xs={12}>
                <TextField
                  label="Business Purpose"
                  value={formData.businessPurpose}
                  onChange={handleFieldChange('businessPurpose')}
                  fullWidth
                  multiline
                  rows={2}
                  disabled={isProcessing}
                  placeholder="Describe the business purpose for this expense"
                  aria-label="Business purpose"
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
                  rows={3}
                  disabled={isProcessing}
                  error={!!errors.description}
                  helperText={errors.description || `${formData.description.length}/2000`}
                  placeholder="Provide additional details about this expense"
                  inputProps={{ maxLength: 2000 }}
                  aria-label="Expense description"
                />
              </Grid>

              {/* Notes */}
              <Grid item xs={12}>
                <TextField
                  label="Notes"
                  value={formData.notes}
                  onChange={handleFieldChange('notes')}
                  fullWidth
                  multiline
                  rows={2}
                  disabled={isProcessing}
                  placeholder="Any additional notes"
                  aria-label="Additional notes"
                />
              </Grid>

              {/* Justification (conditional) */}
              {showJustification && (
                <Grid item xs={12}>
                  <Alert severity="warning" sx={{ mb: 1 }}>
                    This expense exceeds policy limits. Please provide a justification.
                  </Alert>
                  <TextField
                    label="Justification"
                    value={formData.justification}
                    onChange={handleFieldChange('justification')}
                    fullWidth
                    multiline
                    rows={3}
                    required
                    disabled={isProcessing}
                    error={!!errors.justification}
                    helperText={errors.justification || 'Required when policy limits are exceeded'}
                    placeholder="Explain why this expense exceeds the policy limit"
                    aria-label="Policy exception justification"
                  />
                </Grid>
              )}
            </Grid>

            <Divider sx={{ my: 3 }} />

            {/* Receipt Upload Section */}
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
              Receipt / Attachments
            </Typography>

            {receiptError && (
              <Alert severity="error" sx={{ mb: 2 }} onClose={() => setReceiptError('')}>
                {receiptError}
              </Alert>
            )}

            {/* Drop Zone */}
            <Box
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={handleBrowseClick}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  handleBrowseClick();
                }
              }}
              aria-label="Upload receipt - click or drag and drop"
              sx={{
                border: 2,
                borderStyle: 'dashed',
                borderColor: dragOver ? 'primary.main' : 'divider',
                borderRadius: 2,
                p: 3,
                textAlign: 'center',
                cursor: 'pointer',
                backgroundColor: dragOver ? 'action.hover' : 'transparent',
                transition: 'all 0.2s ease',
                '&:hover': {
                  borderColor: 'primary.light',
                  backgroundColor: 'action.hover',
                },
              }}
            >
              {uploadingReceipt ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                  <CircularProgress size={32} />
                  <Typography variant="body2" color="text.secondary">
                    Uploading...
                  </Typography>
                </Box>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                  <CloudUploadIcon sx={{ fontSize: 40, color: 'text.secondary' }} />
                  <Typography variant="body1" color="text.secondary">
                    Drag & drop a receipt here, or click to browse
                  </Typography>
                  <Typography variant="caption" color="text.disabled">
                    Supported: {SUPPORTED_FILE_EXTENSIONS.join(', ')} — Max {(MAX_FILE_SIZE / (1024 * 1024)).toFixed(0)} MB
                  </Typography>
                </Box>
              )}
            </Box>

            <input
              ref={fileInputRef}
              type="file"
              accept={SUPPORTED_MIME_TYPES.join(',')}
              onChange={handleFileSelect}
              style={{ display: 'none' }}
              aria-hidden="true"
            />

            {/* Uploaded Receipts List */}
            {receipts.length > 0 && (
              <List sx={{ mt: 1 }}>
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
                      <Tooltip title="Remove receipt">
                        <IconButton
                          edge="end"
                          size="small"
                          onClick={() => handleRemoveReceipt(receipt.id)}
                          disabled={isProcessing}
                          aria-label={`Remove receipt ${receipt.fileName}`}
                        >
                          <DeleteOutlineIcon fontSize="small" color="error" />
                        </IconButton>
                      </Tooltip>
                    }
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      {getFileIcon(receipt.fileType)}
                    </ListItemIcon>
                    <ListItemText
                      primary={receipt.fileName}
                      secondary={formatFileSize(receipt.fileSize)}
                      primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                      secondaryTypographyProps={{ variant: 'caption' }}
                    />
                  </ListItem>
                ))}
              </List>
            )}

            <Divider sx={{ my: 3 }} />

            {/* Action Buttons */}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
              <Button
                variant="outlined"
                color="inherit"
                onClick={handleBack}
                disabled={isProcessing}
                sx={{ color: 'text.secondary', borderColor: 'divider' }}
              >
                Cancel
              </Button>
              <Button
                variant="outlined"
                color="primary"
                startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
                onClick={handleSaveDraft}
                disabled={isProcessing}
                aria-label="Save as draft"
              >
                {saving ? 'Saving...' : 'Save as Draft'}
              </Button>
              <Button
                variant="contained"
                color="primary"
                startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <SendIcon />}
                onClick={handleSubmit}
                disabled={isProcessing}
                aria-label="Submit for approval"
              >
                {submitting ? 'Submitting...' : 'Submit'}
              </Button>
            </Box>
          </Paper>
        </Grid>

        {/* Policy Guidance Panel */}
        <Grid item xs={12} md={4}>
          {/* Validation Warnings/Errors */}
          {validationResult && (validationResult.errors.length > 0 || validationResult.warnings.length > 0) && (
            <Paper elevation={1} sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
                Validation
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

          {/* Policy Guidance */}
          <Paper elevation={1} sx={{ p: 2 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                mb: guidanceExpanded ? 1 : 0,
              }}
              onClick={handleToggleGuidance}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  handleToggleGuidance();
                }
              }}
              aria-expanded={guidanceExpanded}
              aria-label="Toggle policy guidance"
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <InfoOutlinedIcon fontSize="small" color="primary" />
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  Policy Guidance
                </Typography>
              </Box>
              <IconButton size="small" aria-label={guidanceExpanded ? 'Collapse' : 'Expand'}>
                {guidanceExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
              </IconButton>
            </Box>

            <Collapse in={guidanceExpanded}>
              {policyGuidance && policyGuidance.guidance && policyGuidance.guidance.length > 0 ? (
                <List dense disablePadding>
                  {policyGuidance.guidance.map((item, idx) => (
                    <ListItem key={idx} disableGutters sx={{ py: 0.25, alignItems: 'flex-start' }}>
                      <ListItemIcon sx={{ minWidth: 24, mt: 0.5 }}>
                        <CheckCircleOutlineIcon sx={{ fontSize: 14, color: 'success.main' }} />
                      </ListItemIcon>
                      <ListItemText
                        primary={item}
                        primaryTypographyProps={{
                          variant: 'caption',
                          color: 'text.secondary',
                          lineHeight: 1.4,
                        }}
                      />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="caption" color="text.disabled">
                  {formData.category
                    ? 'No specific policy guidance available for this category.'
                    : 'Select a category to see policy guidance.'}
                </Typography>
              )}

              {/* Receipt requirement indicator */}
              {formData.category && formData.amount && (
                <Box sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}>
                  {(() => {
                    const amount = parseFloat(formData.amount);
                    if (!isNaN(amount) && amount > 0) {
                      const required = isReceiptRequired(formData.category, amount);
                      return (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <AttachFileIcon sx={{ fontSize: 14, color: required ? 'warning.main' : 'success.main' }} />
                          <Typography variant="caption" color={required ? 'warning.main' : 'text.secondary'}>
                            {required
                              ? 'Receipt is required for this expense.'
                              : 'Receipt is optional but recommended.'}
                          </Typography>
                        </Box>
                      );
                    }
                    return null;
                  })()}
                </Box>
              )}
            </Collapse>
          </Paper>

          {/* Quick Info */}
          <Paper elevation={1} sx={{ p: 2, mt: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
              Quick Info
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
              • <strong>Save as Draft</strong> saves your progress without submitting.
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
              • <strong>Submit</strong> sends the claim for approval.
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
              • Submitted claims cannot be edited until returned.
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div">
              • Attach receipts for expenses over $25.
            </Typography>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default ClaimFormPage;