/**
 * Policy Validation Service (PolicyValidator) for Enterprise Expense Tracker
 *
 * Validates expense claims against configured policy rules, category limits,
 * and receipt requirements. Returns structured validation results with
 * hard-block errors and soft-exception warnings (requiring justification).
 * Also provides policy guidance for display during claim creation.
 */

import dayjs from 'dayjs';
import {
  getCategories as storageGetCategories,
  getItem,
} from './storageService.js';
import {
  SUPPORTED_MIME_TYPES,
  SUPPORTED_FILE_EXTENSIONS,
  MAX_FILE_SIZE,
  DEFAULT_CURRENCY,
  CATEGORY_NAMES,
  REFERENCE_DATE,
} from '../constants.js';

/**
 * localStorage key for policy rules (matches configService)
 * @type {string}
 */
const POLICY_RULES_KEY = 'eet_policy_rules';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Retrieves policy rules from localStorage.
 *
 * @param {boolean} [activeOnly=true] - If true, return only active rules.
 * @returns {Array<Object>} Array of policy rule objects.
 */
const loadPolicyRules = (activeOnly = true) => {
  try {
    const rules = getItem(POLICY_RULES_KEY, []);
    if (activeOnly) {
      return rules.filter((rule) => rule.isActive !== false);
    }
    return rules;
  } catch (error) {
    console.error('[policyService] Error loading policy rules:', error);
    return [];
  }
};

/**
 * Retrieves categories from localStorage.
 *
 * @param {boolean} [activeOnly=true] - If true, return only active categories.
 * @returns {Array<Object>} Array of category objects.
 */
const loadCategories = (activeOnly = true) => {
  try {
    const categories = storageGetCategories();
    if (activeOnly) {
      return categories.filter((cat) => cat.isActive !== false);
    }
    return categories;
  } catch (error) {
    console.error('[policyService] Error loading categories:', error);
    return [];
  }
};

/**
 * Finds a category object by name (case-insensitive).
 *
 * @param {string} categoryName - The category name to look up.
 * @param {Array<Object>} categories - Array of category objects.
 * @returns {Object|null} The matching category, or null.
 */
const findCategoryByName = (categoryName, categories) => {
  if (!categoryName || !categories || categories.length === 0) {
    return null;
  }
  const lowerName = categoryName.toLowerCase();
  return categories.find((cat) => cat.name && cat.name.toLowerCase() === lowerName) || null;
};

/**
 * Finds a category object by ID.
 *
 * @param {string} categoryId - The category ID to look up.
 * @param {Array<Object>} categories - Array of category objects.
 * @returns {Object|null} The matching category, or null.
 */
const findCategoryById = (categoryId, categories) => {
  if (!categoryId || !categories || categories.length === 0) {
    return null;
  }
  return categories.find((cat) => cat.id === categoryId) || null;
};

/**
 * Finds a policy rule by type.
 *
 * @param {string} type - The rule type to look up.
 * @param {Array<Object>} rules - Array of policy rule objects.
 * @returns {Object|null} The matching rule, or null.
 */
const findRuleByType = (type, rules) => {
  if (!type || !rules || rules.length === 0) {
    return null;
  }
  return rules.find((rule) => rule.type === type) || null;
};

/**
 * Finds all policy rules matching a given type.
 *
 * @param {string} type - The rule type to look up.
 * @param {Array<Object>} rules - Array of policy rule objects.
 * @returns {Array<Object>} Matching rules.
 */
const findRulesByType = (type, rules) => {
  if (!type || !rules || rules.length === 0) {
    return [];
  }
  return rules.filter((rule) => rule.type === type);
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Validates an expense claim against policy rules, category limits,
 * and receipt requirements.
 *
 * @param {Object} claim - The claim data to validate.
 * @param {string} claim.title - Claim title.
 * @param {number} claim.amount - Expense amount.
 * @param {string} claim.currency - Currency code.
 * @param {string} claim.category - Expense category name.
 * @param {string} claim.expenseDate - Date of expense (YYYY-MM-DD).
 * @param {string} [claim.description] - Claim description.
 * @param {string} [claim.receiptUrl] - Receipt file reference.
 * @param {string} [claim.justification] - Justification for policy exceptions.
 * @param {string} [claim.notes] - Additional notes.
 * @param {number} [claim.mileage] - Mileage (for mileage claims).
 * @param {number} [claim.mileageRate] - Mileage rate per mile.
 * @param {Array<Object>} [categories] - Optional categories array; loaded from storage if not provided.
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {{ valid: boolean, errors: Array<{code: string, message: string}>, warnings: Array<{code: string, message: string}> }}
 *   Validation result with errors (hard blocks) and warnings (soft exceptions requiring justification).
 */
export const validateClaim = (claim, categories, policyRules) => {
  const errors = [];
  const warnings = [];

  if (!claim) {
    errors.push({ code: 'MISSING_CLAIM', message: 'Claim data is required.' });
    return { valid: false, errors, warnings };
  }

  // Load categories and rules from storage if not provided
  const cats = categories || loadCategories(true);
  const rules = policyRules || loadPolicyRules(true);

  // -----------------------------------------------------------------------
  // 1. Required field validation
  // -----------------------------------------------------------------------

  if (!claim.title || (typeof claim.title === 'string' && claim.title.trim().length === 0)) {
    errors.push({ code: 'MISSING_TITLE', message: 'Title is required.' });
  } else if (typeof claim.title === 'string' && claim.title.trim().length > 200) {
    errors.push({ code: 'TITLE_TOO_LONG', message: 'Title must be 200 characters or fewer.' });
  }

  if (claim.amount === undefined || claim.amount === null) {
    errors.push({ code: 'MISSING_AMOUNT', message: 'Amount is required.' });
  } else if (typeof claim.amount !== 'number' || isNaN(claim.amount)) {
    errors.push({ code: 'INVALID_AMOUNT', message: 'Amount must be a valid number.' });
  } else if (claim.amount <= 0) {
    errors.push({ code: 'AMOUNT_NOT_POSITIVE', message: 'Amount must be greater than zero.' });
  }

  if (!claim.category || (typeof claim.category === 'string' && claim.category.trim().length === 0)) {
    errors.push({ code: 'MISSING_CATEGORY', message: 'Category is required.' });
  }

  if (!claim.expenseDate) {
    errors.push({ code: 'MISSING_EXPENSE_DATE', message: 'Expense date is required.' });
  } else {
    const parsed = dayjs(claim.expenseDate);
    if (!parsed.isValid()) {
      errors.push({ code: 'INVALID_EXPENSE_DATE', message: 'Expense date must be a valid date.' });
    }
  }

  if (claim.description !== undefined && claim.description !== null) {
    if (typeof claim.description !== 'string') {
      errors.push({ code: 'INVALID_DESCRIPTION', message: 'Description must be a string.' });
    } else if (claim.description.length > 2000) {
      errors.push({ code: 'DESCRIPTION_TOO_LONG', message: 'Description must be 2000 characters or fewer.' });
    }
  }

  // If we already have hard errors on required fields, return early
  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  // -----------------------------------------------------------------------
  // 2. Category validation
  // -----------------------------------------------------------------------

  const matchedCategory = findCategoryByName(claim.category, cats);

  if (!matchedCategory) {
    warnings.push({
      code: 'UNKNOWN_CATEGORY',
      message: `Category "${claim.category}" is not recognized. Please select a valid category.`,
    });
  } else if (matchedCategory.isActive === false) {
    errors.push({
      code: 'INACTIVE_CATEGORY',
      message: `Category "${claim.category}" is no longer active. Please select a different category.`,
    });
  }

  // -----------------------------------------------------------------------
  // 3. Receipt requirement validation
  // -----------------------------------------------------------------------

  const receiptThresholdRule = findRuleByType('receipt_threshold', rules);
  const receiptThreshold = receiptThresholdRule ? receiptThresholdRule.threshold : 25;

  const hasReceipt = !!(claim.receiptUrl);

  // Check if category requires receipt
  if (matchedCategory && matchedCategory.requiresReceipt && !hasReceipt) {
    if (claim.amount > receiptThreshold) {
      errors.push({
        code: 'RECEIPT_REQUIRED',
        message: `A receipt is required for "${claim.category}" expenses over $${receiptThreshold.toFixed(2)}.`,
      });
    } else {
      warnings.push({
        code: 'RECEIPT_RECOMMENDED',
        message: `A receipt is recommended for "${claim.category}" expenses. Receipts are required for amounts over $${receiptThreshold.toFixed(2)}.`,
      });
    }
  } else if (!hasReceipt && claim.amount > receiptThreshold) {
    // Even if category doesn't require receipt, policy may still require it above threshold
    warnings.push({
      code: 'RECEIPT_POLICY_WARNING',
      message: `Receipts are required for expenses over $${receiptThreshold.toFixed(2)}. Please attach a receipt.`,
    });
  }

  // -----------------------------------------------------------------------
  // 4. Category amount limit validation
  // -----------------------------------------------------------------------

  if (matchedCategory && matchedCategory.maxAmount !== undefined && matchedCategory.maxAmount !== null) {
    if (typeof claim.amount === 'number' && claim.amount > matchedCategory.maxAmount) {
      const justification = claim.justification || claim.notes || '';
      if (justification.trim().length > 0) {
        warnings.push({
          code: 'CATEGORY_LIMIT_EXCEEDED_WITH_JUSTIFICATION',
          message: `Amount $${claim.amount.toFixed(2)} exceeds the category limit of $${matchedCategory.maxAmount.toFixed(2)} for "${claim.category}". Justification provided and will be reviewed.`,
        });
      } else {
        warnings.push({
          code: 'CATEGORY_LIMIT_EXCEEDED',
          message: `Amount $${claim.amount.toFixed(2)} exceeds the category limit of $${matchedCategory.maxAmount.toFixed(2)} for "${claim.category}". Please provide a justification.`,
        });
      }
    }
  }

  // -----------------------------------------------------------------------
  // 5. Daily meal limit validation
  // -----------------------------------------------------------------------

  const dailyLimitRules = findRulesByType('daily_limit', rules);
  dailyLimitRules.forEach((rule) => {
    if (matchedCategory && matchedCategory.id === rule.category) {
      if (typeof claim.amount === 'number' && claim.amount > rule.threshold) {
        const justification = claim.justification || claim.notes || '';
        if (justification.trim().length > 0) {
          warnings.push({
            code: 'DAILY_LIMIT_EXCEEDED_WITH_JUSTIFICATION',
            message: `Amount $${claim.amount.toFixed(2)} exceeds the daily limit of $${rule.threshold.toFixed(2)} for "${claim.category}". Justification provided and will be reviewed.`,
          });
        } else {
          warnings.push({
            code: 'DAILY_LIMIT_EXCEEDED',
            message: `Amount $${claim.amount.toFixed(2)} exceeds the daily limit of $${rule.threshold.toFixed(2)} for "${claim.category}". Please provide a justification.`,
          });
        }
      }
    }
  });

  // -----------------------------------------------------------------------
  // 6. Submission deadline validation
  // -----------------------------------------------------------------------

  const submissionDeadlineRule = findRuleByType('submission_deadline', rules);
  if (submissionDeadlineRule && claim.expenseDate) {
    const expenseDate = dayjs(claim.expenseDate);
    const today = dayjs(REFERENCE_DATE);
    const daysLimit = submissionDeadlineRule.daysLimit || 90;

    if (expenseDate.isValid()) {
      const daysDiff = today.diff(expenseDate, 'day');
      if (daysDiff > daysLimit) {
        errors.push({
          code: 'SUBMISSION_DEADLINE_EXCEEDED',
          message: `Expense date is ${daysDiff} days ago, which exceeds the ${daysLimit}-day submission deadline. Expenses must be submitted within ${daysLimit} days of the transaction date.`,
        });
      } else if (daysDiff > daysLimit * 0.8) {
        warnings.push({
          code: 'SUBMISSION_DEADLINE_APPROACHING',
          message: `Expense date is ${daysDiff} days ago. The submission deadline is ${daysLimit} days. Please submit soon.`,
        });
      }
    }
  }

  // -----------------------------------------------------------------------
  // 7. Future date validation
  // -----------------------------------------------------------------------

  if (claim.expenseDate) {
    const expenseDate = dayjs(claim.expenseDate);
    const today = dayjs(REFERENCE_DATE);
    if (expenseDate.isValid() && expenseDate.isAfter(today, 'day')) {
      errors.push({
        code: 'FUTURE_EXPENSE_DATE',
        message: 'Expense date cannot be in the future.',
      });
    }
  }

  // -----------------------------------------------------------------------
  // 8. Approval threshold warnings
  // -----------------------------------------------------------------------

  const approvalThresholdRule = findRuleByType('approval_threshold', rules);
  if (approvalThresholdRule && typeof claim.amount === 'number') {
    if (claim.amount > approvalThresholdRule.threshold) {
      warnings.push({
        code: 'REQUIRES_MANAGER_APPROVAL',
        message: `This expense ($${claim.amount.toFixed(2)}) exceeds $${approvalThresholdRule.threshold.toFixed(2)} and will require manager approval.`,
      });
    }
  }

  const financeReviewRule = findRuleByType('finance_review_threshold', rules);
  if (financeReviewRule && typeof claim.amount === 'number') {
    if (claim.amount > financeReviewRule.threshold) {
      warnings.push({
        code: 'REQUIRES_FINANCE_REVIEW',
        message: `This expense ($${claim.amount.toFixed(2)}) exceeds $${financeReviewRule.threshold.toFixed(2)} and will require finance review after manager approval.`,
      });
    }
  }

  // -----------------------------------------------------------------------
  // 9. Mileage validation
  // -----------------------------------------------------------------------

  if (matchedCategory && matchedCategory.id === 'mileage') {
    const mileageRateRule = findRuleByType('mileage_rate', rules);

    if (claim.mileage !== undefined && claim.mileage !== null) {
      if (typeof claim.mileage !== 'number' || claim.mileage <= 0) {
        errors.push({
          code: 'INVALID_MILEAGE',
          message: 'Mileage must be a positive number.',
        });
      } else if (mileageRateRule) {
        const expectedAmount = claim.mileage * mileageRateRule.ratePerMile;
        const tolerance = 0.01;
        if (typeof claim.amount === 'number' && Math.abs(claim.amount - expectedAmount) > tolerance) {
          warnings.push({
            code: 'MILEAGE_AMOUNT_MISMATCH',
            message: `Expected amount for ${claim.mileage} miles at $${mileageRateRule.ratePerMile}/mile is $${expectedAmount.toFixed(2)}, but claim amount is $${claim.amount.toFixed(2)}.`,
          });
        }
      }
    } else {
      warnings.push({
        code: 'MISSING_MILEAGE',
        message: 'Mileage value is recommended for mileage category expenses.',
      });
    }
  }

  // -----------------------------------------------------------------------
  // Determine overall validity
  // -----------------------------------------------------------------------

  const valid = errors.length === 0;

  return { valid, errors, warnings };
};

/**
 * Validates a receipt file against policy rules.
 *
 * @param {Object} fileData - The file data to validate.
 * @param {string} fileData.fileName - The file name.
 * @param {string} fileData.fileType - The MIME type of the file.
 * @param {number} fileData.fileSize - The file size in bytes.
 * @returns {{ valid: boolean, errors: Array<{code: string, message: string}> }}
 *   Validation result with errors.
 */
export const validateReceipt = (fileData) => {
  const errors = [];

  if (!fileData) {
    errors.push({ code: 'MISSING_FILE_DATA', message: 'File data is required.' });
    return { valid: false, errors };
  }

  if (!fileData.fileName) {
    errors.push({ code: 'MISSING_FILE_NAME', message: 'File name is required.' });
  }

  if (!fileData.fileType) {
    errors.push({ code: 'MISSING_FILE_TYPE', message: 'File type is required.' });
  } else if (!SUPPORTED_MIME_TYPES.includes(fileData.fileType)) {
    errors.push({
      code: 'UNSUPPORTED_FILE_TYPE',
      message: `File type "${fileData.fileType}" is not supported. Supported types: ${SUPPORTED_FILE_EXTENSIONS.join(', ')}.`,
    });
  }

  if (fileData.fileSize === undefined || fileData.fileSize === null) {
    errors.push({ code: 'MISSING_FILE_SIZE', message: 'File size is required.' });
  } else if (typeof fileData.fileSize !== 'number' || fileData.fileSize <= 0) {
    errors.push({ code: 'INVALID_FILE_SIZE', message: 'File size must be a positive number.' });
  } else if (fileData.fileSize > MAX_FILE_SIZE) {
    const maxMB = (MAX_FILE_SIZE / (1024 * 1024)).toFixed(0);
    const fileMB = (fileData.fileSize / (1024 * 1024)).toFixed(2);
    errors.push({
      code: 'FILE_TOO_LARGE',
      message: `File size (${fileMB} MB) exceeds the maximum allowed size of ${maxMB} MB.`,
    });
  }

  return { valid: errors.length === 0, errors };
};

/**
 * Provides policy guidance for a given category, including limits,
 * receipt requirements, and applicable policy rules.
 *
 * @param {string} categoryId - The category ID to get guidance for.
 * @param {Array<Object>} [categories] - Optional categories array; loaded from storage if not provided.
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {{ category: Object|null, guidance: Array<string>, rules: Array<Object> }}
 *   Policy guidance object with category info, human-readable guidance strings,
 *   and applicable policy rules.
 */
export const getPolicyGuidance = (categoryId, categories, policyRules) => {
  const guidance = [];
  const applicableRules = [];

  const cats = categories || loadCategories(true);
  const rules = policyRules || loadPolicyRules(true);

  // Try to find category by ID first, then by name
  let category = findCategoryById(categoryId, cats);
  if (!category) {
    category = findCategoryByName(categoryId, cats);
  }

  if (!category) {
    return {
      category: null,
      guidance: ['No specific policy guidance available for this category.'],
      rules: [],
    };
  }

  // Category-specific guidance
  if (category.maxAmount !== undefined && category.maxAmount !== null) {
    guidance.push(`Maximum amount for "${category.name}": $${category.maxAmount.toFixed(2)}. Amounts exceeding this limit require justification.`);
  }

  if (category.requiresReceipt) {
    guidance.push(`Receipts are required for "${category.name}" expenses.`);
  } else {
    guidance.push(`Receipts are optional for "${category.name}" expenses, but recommended.`);
  }

  // Receipt threshold rule
  const receiptThresholdRule = findRuleByType('receipt_threshold', rules);
  if (receiptThresholdRule) {
    guidance.push(`Receipts are required for all expenses over $${receiptThresholdRule.threshold.toFixed(2)}.`);
    applicableRules.push(receiptThresholdRule);
  }

  // Approval threshold rule
  const approvalThresholdRule = findRuleByType('approval_threshold', rules);
  if (approvalThresholdRule) {
    guidance.push(`Expenses over $${approvalThresholdRule.threshold.toFixed(2)} require manager approval.`);
    applicableRules.push(approvalThresholdRule);
  }

  // Finance review threshold rule
  const financeReviewRule = findRuleByType('finance_review_threshold', rules);
  if (financeReviewRule) {
    guidance.push(`Expenses over $${financeReviewRule.threshold.toFixed(2)} require finance review after manager approval.`);
    applicableRules.push(financeReviewRule);
  }

  // Daily limit rules for this category
  const dailyLimitRules = findRulesByType('daily_limit', rules);
  dailyLimitRules.forEach((rule) => {
    if (rule.category === category.id) {
      guidance.push(`Daily limit for "${category.name}": $${rule.threshold.toFixed(2)} per person.`);
      applicableRules.push(rule);
    }
  });

  // Submission deadline rule
  const submissionDeadlineRule = findRuleByType('submission_deadline', rules);
  if (submissionDeadlineRule) {
    guidance.push(`Expenses must be submitted within ${submissionDeadlineRule.daysLimit} days of the transaction date.`);
    applicableRules.push(submissionDeadlineRule);
  }

  // Mileage rate rule (for mileage category)
  if (category.id === 'mileage') {
    const mileageRateRule = findRuleByType('mileage_rate', rules);
    if (mileageRateRule) {
      guidance.push(`Mileage reimbursement rate: $${mileageRateRule.ratePerMile} per mile.`);
      applicableRules.push(mileageRateRule);
    }
  }

  // Supported file types guidance
  guidance.push(`Supported receipt file types: ${SUPPORTED_FILE_EXTENSIONS.join(', ')}. Maximum file size: ${(MAX_FILE_SIZE / (1024 * 1024)).toFixed(0)} MB.`);

  return {
    category,
    guidance,
    rules: applicableRules,
  };
};

/**
 * Returns policy guidance for all active categories.
 *
 * @param {Array<Object>} [categories] - Optional categories array; loaded from storage if not provided.
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {Array<{ category: Object, guidance: Array<string>, rules: Array<Object> }>}
 *   Array of policy guidance objects for each active category.
 */
export const getAllPolicyGuidance = (categories, policyRules) => {
  const cats = categories || loadCategories(true);
  const rules = policyRules || loadPolicyRules(true);

  return cats
    .filter((cat) => cat.isActive !== false)
    .map((cat) => getPolicyGuidance(cat.id, cats, rules));
};

/**
 * Checks whether a receipt is required for a given category and amount.
 *
 * @param {string} categoryName - The category name.
 * @param {number} amount - The expense amount.
 * @param {Array<Object>} [categories] - Optional categories array; loaded from storage if not provided.
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {boolean} true if a receipt is required.
 */
export const isReceiptRequired = (categoryName, amount, categories, policyRules) => {
  const cats = categories || loadCategories(true);
  const rules = policyRules || loadPolicyRules(true);

  const category = findCategoryByName(categoryName, cats);

  // Check receipt threshold rule
  const receiptThresholdRule = findRuleByType('receipt_threshold', rules);
  const threshold = receiptThresholdRule ? receiptThresholdRule.threshold : 25;

  if (typeof amount === 'number' && amount > threshold) {
    return true;
  }

  if (category && category.requiresReceipt) {
    return true;
  }

  return false;
};

/**
 * Checks whether a claim amount exceeds the category limit.
 *
 * @param {string} categoryName - The category name.
 * @param {number} amount - The expense amount.
 * @param {Array<Object>} [categories] - Optional categories array; loaded from storage if not provided.
 * @returns {{ exceeded: boolean, limit: number|null, isSoftLimit: boolean }}
 *   Result indicating whether the limit is exceeded and whether it's a soft limit
 *   (allowing justification) or a hard limit.
 */
export const checkCategoryLimit = (categoryName, amount, categories) => {
  const cats = categories || loadCategories(true);
  const category = findCategoryByName(categoryName, cats);

  if (!category || category.maxAmount === undefined || category.maxAmount === null) {
    return { exceeded: false, limit: null, isSoftLimit: false };
  }

  if (typeof amount === 'number' && amount > category.maxAmount) {
    // All category limits are soft limits (require justification, not hard blocks)
    return { exceeded: true, limit: category.maxAmount, isSoftLimit: true };
  }

  return { exceeded: false, limit: category.maxAmount, isSoftLimit: false };
};

/**
 * Returns the mileage rate from policy rules.
 *
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {number} The mileage rate per mile, or 0.67 as default.
 */
export const getMileageRate = (policyRules) => {
  const rules = policyRules || loadPolicyRules(true);
  const mileageRateRule = findRuleByType('mileage_rate', rules);
  return mileageRateRule ? mileageRateRule.ratePerMile : 0.67;
};

/**
 * Returns the receipt threshold amount from policy rules.
 *
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {number} The receipt threshold amount, or 25 as default.
 */
export const getReceiptThreshold = (policyRules) => {
  const rules = policyRules || loadPolicyRules(true);
  const receiptThresholdRule = findRuleByType('receipt_threshold', rules);
  return receiptThresholdRule ? receiptThresholdRule.threshold : 25;
};

/**
 * Returns the submission deadline in days from policy rules.
 *
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {number} The submission deadline in days, or 90 as default.
 */
export const getSubmissionDeadline = (policyRules) => {
  const rules = policyRules || loadPolicyRules(true);
  const submissionDeadlineRule = findRuleByType('submission_deadline', rules);
  return submissionDeadlineRule ? submissionDeadlineRule.daysLimit : 90;
};

/**
 * Returns the approval threshold amount from policy rules.
 *
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {number} The approval threshold amount, or 500 as default.
 */
export const getApprovalThreshold = (policyRules) => {
  const rules = policyRules || loadPolicyRules(true);
  const approvalThresholdRule = findRuleByType('approval_threshold', rules);
  return approvalThresholdRule ? approvalThresholdRule.threshold : 500;
};

/**
 * Returns the finance review threshold amount from policy rules.
 *
 * @param {Array<Object>} [policyRules] - Optional policy rules array; loaded from storage if not provided.
 * @returns {number} The finance review threshold amount, or 2000 as default.
 */
export const getFinanceReviewThreshold = (policyRules) => {
  const rules = policyRules || loadPolicyRules(true);
  const financeReviewRule = findRuleByType('finance_review_threshold', rules);
  return financeReviewRule ? financeReviewRule.threshold : 2000;
};