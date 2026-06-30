import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  validateClaim,
  validateReceipt,
  getPolicyGuidance,
  getAllPolicyGuidance,
  isReceiptRequired,
  checkCategoryLimit,
  getMileageRate,
  getReceiptThreshold,
  getSubmissionDeadline,
  getApprovalThreshold,
  getFinanceReviewThreshold,
} from '../policyService.js';
import {
  SUPPORTED_MIME_TYPES,
  SUPPORTED_FILE_EXTENSIONS,
  MAX_FILE_SIZE,
} from '../../constants.js';

// ---------------------------------------------------------------------------
// Mock storageService
// ---------------------------------------------------------------------------

let mockCategories = [];
let mockPolicyRules = [];

vi.mock('../storageService.js', () => ({
  getCategories: vi.fn(() => mockCategories),
  getItem: vi.fn((key, defaultValue) => {
    if (key === 'eet_policy_rules') {
      return mockPolicyRules;
    }
    return defaultValue;
  }),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeCategory = (overrides = {}) => ({
  id: 'travel',
  name: 'Travel',
  icon: 'Flight',
  isActive: true,
  requiresReceipt: true,
  maxAmount: 5000,
  ...overrides,
});

const makeMealsCategory = (overrides = {}) => ({
  id: 'meals',
  name: 'Meals & Entertainment',
  icon: 'Restaurant',
  isActive: true,
  requiresReceipt: true,
  maxAmount: 200,
  ...overrides,
});

const makeMileageCategory = (overrides = {}) => ({
  id: 'mileage',
  name: 'Mileage',
  icon: 'Speed',
  isActive: true,
  requiresReceipt: false,
  maxAmount: 1000,
  ...overrides,
});

const makeReceiptThresholdRule = (overrides = {}) => ({
  id: 'policy-001',
  name: 'Receipt Required',
  description: 'Receipts are required for all expenses over $25.',
  type: 'receipt_threshold',
  threshold: 25,
  currency: 'USD',
  isActive: true,
  ...overrides,
});

const makeApprovalThresholdRule = (overrides = {}) => ({
  id: 'policy-002',
  name: 'Manager Approval Threshold',
  description: 'Expenses over $500 require manager approval.',
  type: 'approval_threshold',
  threshold: 500,
  currency: 'USD',
  isActive: true,
  ...overrides,
});

const makeFinanceReviewRule = (overrides = {}) => ({
  id: 'policy-003',
  name: 'Finance Review Threshold',
  description: 'Expenses over $2000 require finance review.',
  type: 'finance_review_threshold',
  threshold: 2000,
  currency: 'USD',
  isActive: true,
  ...overrides,
});

const makeDailyLimitRule = (overrides = {}) => ({
  id: 'policy-004',
  name: 'Daily Meal Limit',
  description: 'Maximum daily meal expense is $75 per person.',
  type: 'daily_limit',
  category: 'meals',
  threshold: 75,
  currency: 'USD',
  isActive: true,
  ...overrides,
});

const makeSubmissionDeadlineRule = (overrides = {}) => ({
  id: 'policy-005',
  name: 'Submission Deadline',
  description: 'Expenses must be submitted within 90 days.',
  type: 'submission_deadline',
  daysLimit: 90,
  isActive: true,
  ...overrides,
});

const makeMileageRateRule = (overrides = {}) => ({
  id: 'policy-006',
  name: 'Mileage Rate',
  description: 'Mileage reimbursement rate is $0.67 per mile.',
  type: 'mileage_rate',
  ratePerMile: 0.67,
  currency: 'USD',
  isActive: true,
  ...overrides,
});

const makeValidClaim = (overrides = {}) => ({
  title: 'Flight to NYC',
  amount: 100,
  currency: 'USD',
  category: 'Travel',
  expenseDate: '2026-06-15',
  description: 'Business trip.',
  receiptUrl: 'receipt.pdf',
  notes: '',
  ...overrides,
});

const defaultCategories = () => [
  makeCategory(),
  makeMealsCategory(),
  makeMileageCategory(),
  makeCategory({ id: 'accommodation', name: 'Accommodation', maxAmount: 3000 }),
  makeCategory({ id: 'other', name: 'Other', icon: 'MoreHoriz', requiresReceipt: false, maxAmount: 1000 }),
];

const defaultRules = () => [
  makeReceiptThresholdRule(),
  makeApprovalThresholdRule(),
  makeFinanceReviewRule(),
  makeDailyLimitRule(),
  makeSubmissionDeadlineRule(),
  makeMileageRateRule(),
];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('policyService', () => {
  beforeEach(() => {
    mockCategories = defaultCategories();
    mockPolicyRules = defaultRules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // validateClaim
  // =========================================================================

  describe('validateClaim', () => {
    // -----------------------------------------------------------------------
    // Happy path
    // -----------------------------------------------------------------------

    it('returns valid for a fully valid claim with receipt', () => {
      const result = validateClaim(makeValidClaim());

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('returns valid with warnings for a claim requiring manager approval', () => {
      const result = validateClaim(makeValidClaim({ amount: 600 }));

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings.some((w) => w.code === 'REQUIRES_MANAGER_APPROVAL')).toBe(true);
    });

    it('returns valid with warnings for a claim requiring finance review', () => {
      const result = validateClaim(makeValidClaim({ amount: 2500 }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'REQUIRES_FINANCE_REVIEW')).toBe(true);
    });

    // -----------------------------------------------------------------------
    // Missing required fields
    // -----------------------------------------------------------------------

    it('returns error when claim data is null', () => {
      const result = validateClaim(null);

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_CLAIM')).toBe(true);
    });

    it('returns error when title is missing', () => {
      const result = validateClaim(makeValidClaim({ title: '' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_TITLE')).toBe(true);
    });

    it('returns error when title is undefined', () => {
      const result = validateClaim(makeValidClaim({ title: undefined }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_TITLE')).toBe(true);
    });

    it('returns error when title exceeds 200 characters', () => {
      const longTitle = 'A'.repeat(201);
      const result = validateClaim(makeValidClaim({ title: longTitle }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'TITLE_TOO_LONG')).toBe(true);
    });

    it('returns error when amount is missing', () => {
      const result = validateClaim(makeValidClaim({ amount: undefined }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_AMOUNT')).toBe(true);
    });

    it('returns error when amount is null', () => {
      const result = validateClaim(makeValidClaim({ amount: null }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_AMOUNT')).toBe(true);
    });

    it('returns error when amount is not a number', () => {
      const result = validateClaim(makeValidClaim({ amount: 'abc' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INVALID_AMOUNT')).toBe(true);
    });

    it('returns error when amount is zero', () => {
      const result = validateClaim(makeValidClaim({ amount: 0 }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'AMOUNT_NOT_POSITIVE')).toBe(true);
    });

    it('returns error when amount is negative', () => {
      const result = validateClaim(makeValidClaim({ amount: -50 }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'AMOUNT_NOT_POSITIVE')).toBe(true);
    });

    it('returns error when category is missing', () => {
      const result = validateClaim(makeValidClaim({ category: '' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_CATEGORY')).toBe(true);
    });

    it('returns error when expenseDate is missing', () => {
      const result = validateClaim(makeValidClaim({ expenseDate: '' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_EXPENSE_DATE')).toBe(true);
    });

    it('returns error when expenseDate is invalid', () => {
      const result = validateClaim(makeValidClaim({ expenseDate: 'not-a-date' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INVALID_EXPENSE_DATE')).toBe(true);
    });

    it('returns error when description exceeds 2000 characters', () => {
      const longDesc = 'B'.repeat(2001);
      const result = validateClaim(makeValidClaim({ description: longDesc }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'DESCRIPTION_TOO_LONG')).toBe(true);
    });

    it('returns error when description is not a string', () => {
      const result = validateClaim(makeValidClaim({ description: 12345 }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INVALID_DESCRIPTION')).toBe(true);
    });

    // -----------------------------------------------------------------------
    // Receipt requirements
    // -----------------------------------------------------------------------

    it('returns error when receipt is required by category and amount exceeds threshold', () => {
      const result = validateClaim(makeValidClaim({ amount: 50, receiptUrl: null }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'RECEIPT_REQUIRED')).toBe(true);
    });

    it('returns warning when receipt is recommended but not required (below threshold)', () => {
      const result = validateClaim(makeValidClaim({ amount: 20, receiptUrl: null }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'RECEIPT_RECOMMENDED')).toBe(true);
    });

    it('does not return receipt error when receipt is provided', () => {
      const result = validateClaim(makeValidClaim({ amount: 50, receiptUrl: 'receipt.pdf' }));

      expect(result.errors.some((e) => e.code === 'RECEIPT_REQUIRED')).toBe(false);
    });

    it('returns receipt policy warning for non-receipt-required category above threshold without receipt', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Other',
        amount: 50,
        receiptUrl: null,
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'RECEIPT_POLICY_WARNING')).toBe(true);
    });

    // -----------------------------------------------------------------------
    // Category limits (soft exceptions)
    // -----------------------------------------------------------------------

    it('returns warning when amount exceeds category limit without justification', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 250,
        receiptUrl: 'receipt.jpg',
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'CATEGORY_LIMIT_EXCEEDED')).toBe(true);
    });

    it('returns different warning when amount exceeds category limit with justification', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 250,
        receiptUrl: 'receipt.jpg',
        justification: 'Client dinner with 5 attendees.',
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'CATEGORY_LIMIT_EXCEEDED_WITH_JUSTIFICATION')).toBe(true);
    });

    it('does not return category limit warning when amount is within limit', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 150,
        receiptUrl: 'receipt.jpg',
      }));

      expect(result.warnings.some((w) => w.code === 'CATEGORY_LIMIT_EXCEEDED')).toBe(false);
      expect(result.warnings.some((w) => w.code === 'CATEGORY_LIMIT_EXCEEDED_WITH_JUSTIFICATION')).toBe(false);
    });

    // -----------------------------------------------------------------------
    // Daily limit (soft exceptions)
    // -----------------------------------------------------------------------

    it('returns warning when amount exceeds daily limit for meals without justification', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 100,
        receiptUrl: 'receipt.jpg',
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'DAILY_LIMIT_EXCEEDED')).toBe(true);
    });

    it('returns different warning when daily limit exceeded with justification', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 100,
        receiptUrl: 'receipt.jpg',
        justification: 'Team dinner for project completion.',
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'DAILY_LIMIT_EXCEEDED_WITH_JUSTIFICATION')).toBe(true);
    });

    it('does not return daily limit warning when amount is within daily limit', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 50,
        receiptUrl: 'receipt.jpg',
      }));

      expect(result.warnings.some((w) => w.code === 'DAILY_LIMIT_EXCEEDED')).toBe(false);
    });

    // -----------------------------------------------------------------------
    // Submission deadline
    // -----------------------------------------------------------------------

    it('returns error when expense date exceeds submission deadline', () => {
      // Reference date is 2026-06-30, 90 days before is ~2026-04-01
      // An expense from 2025-01-01 is well over 90 days
      const result = validateClaim(makeValidClaim({ expenseDate: '2025-01-01' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'SUBMISSION_DEADLINE_EXCEEDED')).toBe(true);
    });

    it('returns warning when expense date is approaching submission deadline', () => {
      // 90 * 0.8 = 72 days. An expense ~80 days ago should trigger approaching warning.
      // Reference date is 2026-06-30, 80 days before is ~2026-04-11
      const result = validateClaim(makeValidClaim({ expenseDate: '2026-04-11' }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'SUBMISSION_DEADLINE_APPROACHING')).toBe(true);
    });

    it('does not return submission deadline warning for recent expenses', () => {
      const result = validateClaim(makeValidClaim({ expenseDate: '2026-06-20' }));

      expect(result.errors.some((e) => e.code === 'SUBMISSION_DEADLINE_EXCEEDED')).toBe(false);
      expect(result.warnings.some((w) => w.code === 'SUBMISSION_DEADLINE_APPROACHING')).toBe(false);
    });

    // -----------------------------------------------------------------------
    // Future date validation
    // -----------------------------------------------------------------------

    it('returns error when expense date is in the future', () => {
      const result = validateClaim(makeValidClaim({ expenseDate: '2026-07-15' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'FUTURE_EXPENSE_DATE')).toBe(true);
    });

    it('does not return future date error for today (reference date)', () => {
      const result = validateClaim(makeValidClaim({ expenseDate: '2026-06-30' }));

      expect(result.errors.some((e) => e.code === 'FUTURE_EXPENSE_DATE')).toBe(false);
    });

    // -----------------------------------------------------------------------
    // Unknown / inactive category
    // -----------------------------------------------------------------------

    it('returns warning for unknown category', () => {
      const result = validateClaim(makeValidClaim({ category: 'NonexistentCategory' }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'UNKNOWN_CATEGORY')).toBe(true);
    });

    it('returns error for inactive category', () => {
      mockCategories = [makeCategory({ isActive: false })];

      const result = validateClaim(makeValidClaim({ category: 'Travel' }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INACTIVE_CATEGORY')).toBe(true);
    });

    // -----------------------------------------------------------------------
    // Mileage validation
    // -----------------------------------------------------------------------

    it('returns warning when mileage is missing for mileage category', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Mileage',
        amount: 67,
        receiptUrl: null,
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'MISSING_MILEAGE')).toBe(true);
    });

    it('returns error when mileage is not a positive number', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Mileage',
        amount: 67,
        mileage: -10,
        mileageRate: 0.67,
        receiptUrl: null,
      }));

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INVALID_MILEAGE')).toBe(true);
    });

    it('returns warning when mileage amount does not match expected calculation', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Mileage',
        amount: 100,
        mileage: 100,
        mileageRate: 0.67,
        receiptUrl: null,
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'MILEAGE_AMOUNT_MISMATCH')).toBe(true);
    });

    it('does not return mileage mismatch warning when amount matches calculation', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Mileage',
        amount: 67,
        mileage: 100,
        mileageRate: 0.67,
        receiptUrl: null,
      }));

      expect(result.warnings.some((w) => w.code === 'MILEAGE_AMOUNT_MISMATCH')).toBe(false);
    });

    // -----------------------------------------------------------------------
    // Approval threshold warnings
    // -----------------------------------------------------------------------

    it('returns manager approval warning when amount exceeds approval threshold', () => {
      const result = validateClaim(makeValidClaim({ amount: 600 }));

      expect(result.warnings.some((w) => w.code === 'REQUIRES_MANAGER_APPROVAL')).toBe(true);
    });

    it('does not return manager approval warning when amount is below threshold', () => {
      const result = validateClaim(makeValidClaim({ amount: 400 }));

      expect(result.warnings.some((w) => w.code === 'REQUIRES_MANAGER_APPROVAL')).toBe(false);
    });

    it('returns finance review warning when amount exceeds finance threshold', () => {
      const result = validateClaim(makeValidClaim({ amount: 2500 }));

      expect(result.warnings.some((w) => w.code === 'REQUIRES_FINANCE_REVIEW')).toBe(true);
    });

    it('does not return finance review warning when amount is below threshold', () => {
      const result = validateClaim(makeValidClaim({ amount: 1500 }));

      expect(result.warnings.some((w) => w.code === 'REQUIRES_FINANCE_REVIEW')).toBe(false);
    });

    // -----------------------------------------------------------------------
    // Multiple errors at once
    // -----------------------------------------------------------------------

    it('returns multiple errors when multiple fields are invalid', () => {
      const result = validateClaim({
        title: '',
        amount: -5,
        category: '',
        expenseDate: '',
      });

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(4);
    });

    // -----------------------------------------------------------------------
    // Edge cases
    // -----------------------------------------------------------------------

    it('accepts categories and rules passed as parameters', () => {
      const customCategories = [makeCategory({ maxAmount: 50 })];
      const customRules = [makeReceiptThresholdRule({ threshold: 10 })];

      const result = validateClaim(
        makeValidClaim({ amount: 60, receiptUrl: 'receipt.pdf' }),
        customCategories,
        customRules,
      );

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'CATEGORY_LIMIT_EXCEEDED')).toBe(true);
    });

    it('handles empty policy rules gracefully', () => {
      mockPolicyRules = [];

      const result = validateClaim(makeValidClaim({ amount: 50, receiptUrl: null }));

      // Without receipt threshold rule, default threshold of 25 is used
      // Category still requires receipt
      expect(result.valid).toBe(true);
    });

    it('handles empty categories gracefully', () => {
      mockCategories = [];

      const result = validateClaim(makeValidClaim());

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'UNKNOWN_CATEGORY')).toBe(true);
    });

    it('ignores inactive policy rules', () => {
      mockPolicyRules = [
        makeApprovalThresholdRule({ isActive: false }),
      ];

      const result = validateClaim(makeValidClaim({ amount: 600 }));

      expect(result.warnings.some((w) => w.code === 'REQUIRES_MANAGER_APPROVAL')).toBe(false);
    });

    it('allows valid description of exactly 2000 characters', () => {
      const exactDesc = 'C'.repeat(2000);
      const result = validateClaim(makeValidClaim({ description: exactDesc }));

      expect(result.errors.some((e) => e.code === 'DESCRIPTION_TOO_LONG')).toBe(false);
    });

    it('allows title of exactly 200 characters', () => {
      const exactTitle = 'D'.repeat(200);
      const result = validateClaim(makeValidClaim({ title: exactTitle }));

      expect(result.errors.some((e) => e.code === 'TITLE_TOO_LONG')).toBe(false);
    });

    it('allows null description without error', () => {
      const result = validateClaim(makeValidClaim({ description: null }));

      expect(result.errors.some((e) => e.code === 'INVALID_DESCRIPTION')).toBe(false);
    });

    it('allows undefined description without error', () => {
      const result = validateClaim(makeValidClaim({ description: undefined }));

      expect(result.errors.some((e) => e.code === 'INVALID_DESCRIPTION')).toBe(false);
    });

    it('uses justification from notes field when justification is not provided', () => {
      const result = validateClaim(makeValidClaim({
        category: 'Meals & Entertainment',
        amount: 250,
        receiptUrl: 'receipt.jpg',
        justification: '',
        notes: 'Client dinner with 5 attendees.',
      }));

      expect(result.valid).toBe(true);
      expect(result.warnings.some((w) => w.code === 'CATEGORY_LIMIT_EXCEEDED_WITH_JUSTIFICATION')).toBe(true);
    });
  });

  // =========================================================================
  // validateReceipt
  // =========================================================================

  describe('validateReceipt', () => {
    it('returns valid for a supported file type and size', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
        fileSize: 1024 * 1024,
      });

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('returns valid for JPEG image', () => {
      const result = validateReceipt({
        fileName: 'receipt.jpg',
        fileType: 'image/jpeg',
        fileSize: 500 * 1024,
      });

      expect(result.valid).toBe(true);
    });

    it('returns valid for PNG image', () => {
      const result = validateReceipt({
        fileName: 'receipt.png',
        fileType: 'image/png',
        fileSize: 500 * 1024,
      });

      expect(result.valid).toBe(true);
    });

    it('returns error when file data is null', () => {
      const result = validateReceipt(null);

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_FILE_DATA')).toBe(true);
    });

    it('returns error when file name is missing', () => {
      const result = validateReceipt({
        fileType: 'application/pdf',
        fileSize: 1024,
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_FILE_NAME')).toBe(true);
    });

    it('returns error when file type is missing', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileSize: 1024,
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_FILE_TYPE')).toBe(true);
    });

    it('returns error for unsupported file type', () => {
      const result = validateReceipt({
        fileName: 'receipt.doc',
        fileType: 'application/msword',
        fileSize: 1024,
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'UNSUPPORTED_FILE_TYPE')).toBe(true);
    });

    it('returns error when file size is missing', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'MISSING_FILE_SIZE')).toBe(true);
    });

    it('returns error when file size is zero', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
        fileSize: 0,
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INVALID_FILE_SIZE')).toBe(true);
    });

    it('returns error when file size is negative', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
        fileSize: -100,
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'INVALID_FILE_SIZE')).toBe(true);
    });

    it('returns error when file exceeds max size', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
        fileSize: MAX_FILE_SIZE + 1,
      });

      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.code === 'FILE_TOO_LARGE')).toBe(true);
    });

    it('accepts file at exactly max size', () => {
      const result = validateReceipt({
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
        fileSize: MAX_FILE_SIZE,
      });

      expect(result.valid).toBe(true);
    });
  });

  // =========================================================================
  // getPolicyGuidance
  // =========================================================================

  describe('getPolicyGuidance', () => {
    it('returns guidance for a known category by ID', () => {
      const result = getPolicyGuidance('travel');

      expect(result.category).toBeDefined();
      expect(result.category.id).toBe('travel');
      expect(result.guidance).toBeDefined();
      expect(result.guidance.length).toBeGreaterThan(0);
    });

    it('returns guidance for a known category by name', () => {
      const result = getPolicyGuidance('Travel');

      expect(result.category).toBeDefined();
      expect(result.category.name).toBe('Travel');
    });

    it('returns max amount guidance for category with maxAmount', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('Maximum amount'))).toBe(true);
      expect(result.guidance.some((g) => g.includes('$5,000.00') || g.includes('$5000.00'))).toBe(true);
    });

    it('returns receipt requirement guidance', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('Receipts are required'))).toBe(true);
    });

    it('returns receipt optional guidance for non-receipt-required category', () => {
      const result = getPolicyGuidance('mileage');

      expect(result.guidance.some((g) => g.includes('optional'))).toBe(true);
    });

    it('returns receipt threshold guidance from policy rules', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('$25.00'))).toBe(true);
    });

    it('returns approval threshold guidance', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('$500.00'))).toBe(true);
    });

    it('returns finance review threshold guidance', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('$2,000.00') || g.includes('$2000.00'))).toBe(true);
    });

    it('returns submission deadline guidance', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('90 days'))).toBe(true);
    });

    it('returns mileage rate guidance for mileage category', () => {
      const result = getPolicyGuidance('mileage');

      expect(result.guidance.some((g) => g.includes('$0.67'))).toBe(true);
    });

    it('returns daily limit guidance for meals category', () => {
      const result = getPolicyGuidance('meals');

      expect(result.guidance.some((g) => g.includes('Daily limit'))).toBe(true);
      expect(result.guidance.some((g) => g.includes('$75.00'))).toBe(true);
    });

    it('returns supported file types guidance', () => {
      const result = getPolicyGuidance('travel');

      expect(result.guidance.some((g) => g.includes('Supported receipt file types'))).toBe(true);
    });

    it('returns applicable rules array', () => {
      const result = getPolicyGuidance('travel');

      expect(result.rules).toBeDefined();
      expect(Array.isArray(result.rules)).toBe(true);
      expect(result.rules.length).toBeGreaterThan(0);
    });

    it('returns fallback guidance for unknown category', () => {
      const result = getPolicyGuidance('nonexistent');

      expect(result.category).toBeNull();
      expect(result.guidance).toHaveLength(1);
      expect(result.guidance[0]).toContain('No specific policy guidance');
    });

    it('accepts custom categories and rules as parameters', () => {
      const customCategories = [makeCategory({ maxAmount: 100 })];
      const customRules = [makeReceiptThresholdRule({ threshold: 50 })];

      const result = getPolicyGuidance('travel', customCategories, customRules);

      expect(result.category).toBeDefined();
      expect(result.guidance.some((g) => g.includes('$100.00'))).toBe(true);
      expect(result.guidance.some((g) => g.includes('$50.00'))).toBe(true);
    });
  });

  // =========================================================================
  // getAllPolicyGuidance
  // =========================================================================

  describe('getAllPolicyGuidance', () => {
    it('returns guidance for all active categories', () => {
      const result = getAllPolicyGuidance();

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(mockCategories.filter((c) => c.isActive !== false).length);
    });

    it('excludes inactive categories', () => {
      mockCategories = [
        makeCategory({ isActive: true }),
        makeMealsCategory({ isActive: false }),
      ];

      const result = getAllPolicyGuidance();

      expect(result).toHaveLength(1);
      expect(result[0].category.name).toBe('Travel');
    });

    it('each entry has category, guidance, and rules', () => {
      const result = getAllPolicyGuidance();

      result.forEach((entry) => {
        expect(entry.category).toBeDefined();
        expect(entry.guidance).toBeDefined();
        expect(entry.rules).toBeDefined();
        expect(Array.isArray(entry.guidance)).toBe(true);
        expect(Array.isArray(entry.rules)).toBe(true);
      });
    });
  });

  // =========================================================================
  // isReceiptRequired
  // =========================================================================

  describe('isReceiptRequired', () => {
    it('returns true when amount exceeds receipt threshold', () => {
      const result = isReceiptRequired('Other', 50);

      expect(result).toBe(true);
    });

    it('returns true when category requires receipt', () => {
      const result = isReceiptRequired('Travel', 10);

      expect(result).toBe(true);
    });

    it('returns false when amount is below threshold and category does not require receipt', () => {
      const result = isReceiptRequired('Other', 10);

      expect(result).toBe(false);
    });

    it('returns true when amount is exactly at threshold + 1', () => {
      const result = isReceiptRequired('Other', 26);

      expect(result).toBe(true);
    });

    it('returns false for unknown category below threshold', () => {
      const result = isReceiptRequired('UnknownCategory', 10);

      expect(result).toBe(false);
    });
  });

  // =========================================================================
  // checkCategoryLimit
  // =========================================================================

  describe('checkCategoryLimit', () => {
    it('returns exceeded true when amount exceeds category limit', () => {
      const result = checkCategoryLimit('Meals & Entertainment', 250);

      expect(result.exceeded).toBe(true);
      expect(result.limit).toBe(200);
      expect(result.isSoftLimit).toBe(true);
    });

    it('returns exceeded false when amount is within limit', () => {
      const result = checkCategoryLimit('Meals & Entertainment', 150);

      expect(result.exceeded).toBe(false);
      expect(result.limit).toBe(200);
    });

    it('returns exceeded false for unknown category', () => {
      const result = checkCategoryLimit('UnknownCategory', 5000);

      expect(result.exceeded).toBe(false);
      expect(result.limit).toBeNull();
    });

    it('returns exceeded false when category has no maxAmount', () => {
      mockCategories = [makeCategory({ maxAmount: undefined })];

      const result = checkCategoryLimit('Travel', 10000);

      expect(result.exceeded).toBe(false);
      expect(result.limit).toBeNull();
    });

    it('returns exceeded true at exactly one over the limit', () => {
      const result = checkCategoryLimit('Meals & Entertainment', 200.01);

      expect(result.exceeded).toBe(true);
    });

    it('returns exceeded false at exactly the limit', () => {
      const result = checkCategoryLimit('Meals & Entertainment', 200);

      expect(result.exceeded).toBe(false);
    });
  });

  // =========================================================================
  // getMileageRate
  // =========================================================================

  describe('getMileageRate', () => {
    it('returns the mileage rate from policy rules', () => {
      const result = getMileageRate();

      expect(result).toBe(0.67);
    });

    it('returns default rate when no mileage rule exists', () => {
      mockPolicyRules = [];

      const result = getMileageRate();

      expect(result).toBe(0.67);
    });

    it('accepts custom rules as parameter', () => {
      const customRules = [makeMileageRateRule({ ratePerMile: 0.75 })];

      const result = getMileageRate(customRules);

      expect(result).toBe(0.75);
    });
  });

  // =========================================================================
  // getReceiptThreshold
  // =========================================================================

  describe('getReceiptThreshold', () => {
    it('returns the receipt threshold from policy rules', () => {
      const result = getReceiptThreshold();

      expect(result).toBe(25);
    });

    it('returns default threshold when no receipt rule exists', () => {
      mockPolicyRules = [];

      const result = getReceiptThreshold();

      expect(result).toBe(25);
    });

    it('accepts custom rules as parameter', () => {
      const customRules = [makeReceiptThresholdRule({ threshold: 50 })];

      const result = getReceiptThreshold(customRules);

      expect(result).toBe(50);
    });
  });

  // =========================================================================
  // getSubmissionDeadline
  // =========================================================================

  describe('getSubmissionDeadline', () => {
    it('returns the submission deadline from policy rules', () => {
      const result = getSubmissionDeadline();

      expect(result).toBe(90);
    });

    it('returns default deadline when no submission rule exists', () => {
      mockPolicyRules = [];

      const result = getSubmissionDeadline();

      expect(result).toBe(90);
    });

    it('accepts custom rules as parameter', () => {
      const customRules = [makeSubmissionDeadlineRule({ daysLimit: 60 })];

      const result = getSubmissionDeadline(customRules);

      expect(result).toBe(60);
    });
  });

  // =========================================================================
  // getApprovalThreshold
  // =========================================================================

  describe('getApprovalThreshold', () => {
    it('returns the approval threshold from policy rules', () => {
      const result = getApprovalThreshold();

      expect(result).toBe(500);
    });

    it('returns default threshold when no approval rule exists', () => {
      mockPolicyRules = [];

      const result = getApprovalThreshold();

      expect(result).toBe(500);
    });

    it('accepts custom rules as parameter', () => {
      const customRules = [makeApprovalThresholdRule({ threshold: 1000 })];

      const result = getApprovalThreshold(customRules);

      expect(result).toBe(1000);
    });
  });

  // =========================================================================
  // getFinanceReviewThreshold
  // =========================================================================

  describe('getFinanceReviewThreshold', () => {
    it('returns the finance review threshold from policy rules', () => {
      const result = getFinanceReviewThreshold();

      expect(result).toBe(2000);
    });

    it('returns default threshold when no finance review rule exists', () => {
      mockPolicyRules = [];

      const result = getFinanceReviewThreshold();

      expect(result).toBe(2000);
    });

    it('accepts custom rules as parameter', () => {
      const customRules = [makeFinanceReviewRule({ threshold: 5000 })];

      const result = getFinanceReviewThreshold(customRules);

      expect(result).toBe(5000);
    });
  });
});