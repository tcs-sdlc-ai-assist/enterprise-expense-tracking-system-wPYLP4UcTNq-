import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockNavigate = vi.fn();
const mockParams = { id: undefined };

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => mockParams,
  };
});

let mockCurrentUser = {
  id: 'usr-001',
  email: 'john.doe@company.com',
  firstName: 'John',
  lastName: 'Doe',
  role: 'Employee',
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  managerId: 'usr-002',
};

vi.mock('../../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: mockCurrentUser,
    isAuthenticated: true,
    loading: false,
  }),
}));

let mockCategories = [
  { id: 'travel', name: 'Travel', icon: 'Flight', isActive: true, requiresReceipt: true, maxAmount: 5000 },
  { id: 'meals', name: 'Meals & Entertainment', icon: 'Restaurant', isActive: true, requiresReceipt: true, maxAmount: 200 },
  { id: 'mileage', name: 'Mileage', icon: 'Speed', isActive: true, requiresReceipt: false, maxAmount: 1000 },
  { id: 'other', name: 'Other', icon: 'MoreHoriz', isActive: true, requiresReceipt: false, maxAmount: 1000 },
];

vi.mock('../../../services/configService.js', () => ({
  getCategories: vi.fn(() => mockCategories),
}));

const mockCreateClaim = vi.fn();
const mockEditClaim = vi.fn();
const mockSubmitClaim = vi.fn();
const mockGetClaimById = vi.fn(() => null);

vi.mock('../../../services/claimService.js', () => ({
  createClaim: (...args) => mockCreateClaim(...args),
  editClaim: (...args) => mockEditClaim(...args),
  submitClaim: (...args) => mockSubmitClaim(...args),
  getClaimById: (...args) => mockGetClaimById(...args),
}));

const mockValidateClaim = vi.fn(() => ({ valid: true, errors: [], warnings: [] }));
const mockGetPolicyGuidance = vi.fn(() => ({
  category: null,
  guidance: [],
  rules: [],
}));
const mockIsReceiptRequired = vi.fn(() => false);
const mockGetMileageRate = vi.fn(() => 0.67);

vi.mock('../../../services/policyService.js', () => ({
  validateClaim: (...args) => mockValidateClaim(...args),
  getPolicyGuidance: (...args) => mockGetPolicyGuidance(...args),
  isReceiptRequired: (...args) => mockIsReceiptRequired(...args),
  getMileageRate: (...args) => mockGetMileageRate(...args),
}));

const mockAttachReceipt = vi.fn();
const mockGetReceiptsByClaimId = vi.fn(() => []);
const mockRemoveReceipt = vi.fn();
const mockValidateReceiptFile = vi.fn(() => ({ valid: true, errors: [] }));

vi.mock('../../../services/receiptService.js', () => ({
  attachReceipt: (...args) => mockAttachReceipt(...args),
  getReceiptsByClaimId: (...args) => mockGetReceiptsByClaimId(...args),
  removeReceipt: (...args) => mockRemoveReceipt(...args),
  validateReceiptFile: (...args) => mockValidateReceiptFile(...args),
}));

// ---------------------------------------------------------------------------
// Import component under test AFTER mocks
// ---------------------------------------------------------------------------

import ClaimFormPage from '../ClaimFormPage.jsx';

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('ClaimFormPage', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockCreateClaim.mockClear();
    mockEditClaim.mockClear();
    mockSubmitClaim.mockClear();
    mockGetClaimById.mockClear();
    mockValidateClaim.mockClear();
    mockGetPolicyGuidance.mockClear();
    mockIsReceiptRequired.mockClear();
    mockGetMileageRate.mockClear();
    mockAttachReceipt.mockClear();
    mockGetReceiptsByClaimId.mockClear();
    mockRemoveReceipt.mockClear();
    mockValidateReceiptFile.mockClear();
    mockParams.id = undefined;

    mockCurrentUser = {
      id: 'usr-001',
      email: 'john.doe@company.com',
      firstName: 'John',
      lastName: 'Doe',
      role: 'Employee',
      department: 'Engineering',
      costCentre: 'CC-ENG-100',
      managerId: 'usr-002',
    };

    mockValidateClaim.mockReturnValue({ valid: true, errors: [], warnings: [] });
    mockGetPolicyGuidance.mockReturnValue({
      category: null,
      guidance: [],
      rules: [],
    });
    mockGetClaimById.mockReturnValue(null);
    mockGetReceiptsByClaimId.mockReturnValue([]);
    mockValidateReceiptFile.mockReturnValue({ valid: true, errors: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // Rendering
  // =========================================================================

  describe('rendering', () => {
    it('renders the new claim form with required fields', () => {
      render(<ClaimFormPage />);

      expect(screen.getByLabelText(/expense title/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/expense date/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/expense category/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/expense amount/i)).toBeInTheDocument();
    });

    it('renders the page title for new claim', () => {
      render(<ClaimFormPage />);

      expect(screen.getByText(/new expense claim/i)).toBeInTheDocument();
    });

    it('renders Save as Draft and Submit buttons', () => {
      render(<ClaimFormPage />);

      expect(screen.getByRole('button', { name: /save as draft/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /submit for approval/i })).toBeInTheDocument();
    });

    it('renders the receipt upload section', () => {
      render(<ClaimFormPage />);

      expect(screen.getByText(/receipt/i)).toBeInTheDocument();
      expect(screen.getByText(/drag & drop/i)).toBeInTheDocument();
    });

    it('renders the policy guidance panel', () => {
      render(<ClaimFormPage />);

      expect(screen.getByText(/policy guidance/i)).toBeInTheDocument();
    });

    it('renders the cancel button', () => {
      render(<ClaimFormPage />);

      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    });

    it('renders optional fields like cost centre, merchant, description', () => {
      render(<ClaimFormPage />);

      expect(screen.getByLabelText(/cost centre/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/merchant or vendor/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/expense description/i)).toBeInTheDocument();
    });
  });

  // =========================================================================
  // Field validation on submit
  // =========================================================================

  describe('field validation on submit', () => {
    it('shows validation error when title is empty on save draft', async () => {
      const user = userEvent.setup();
      render(<ClaimFormPage />);

      // Fill amount, category, date but leave title empty
      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '100');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      // Select category
      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(screen.getByText(/title is required/i)).toBeInTheDocument();
      });

      expect(mockCreateClaim).not.toHaveBeenCalled();
    });

    it('shows validation error when amount is empty on save draft', async () => {
      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Test Expense');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(screen.getByText(/amount is required/i)).toBeInTheDocument();
      });

      expect(mockCreateClaim).not.toHaveBeenCalled();
    });

    it('shows validation error when category is empty on save draft', async () => {
      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Test Expense');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '100');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(screen.getByText(/category is required/i)).toBeInTheDocument();
      });

      expect(mockCreateClaim).not.toHaveBeenCalled();
    });

    it('shows validation error when expense date is empty on save draft', async () => {
      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Test Expense');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '100');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(screen.getByText(/expense date is required/i)).toBeInTheDocument();
      });

      expect(mockCreateClaim).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // Draft save
  // =========================================================================

  describe('draft save', () => {
    it('saves a valid claim as draft and calls createClaim', async () => {
      mockCreateClaim.mockReturnValue({
        id: 'exp-new-001',
        title: 'Flight to NYC',
        amount: 500,
        currency: 'USD',
        category: 'Travel',
        status: 'Draft',
        submittedBy: 'usr-001',
        submittedAt: null,
        expenseDate: '2026-06-15',
        department: 'Engineering',
        costCentre: 'CC-ENG-100',
        createdAt: '2026-06-28T08:00:00.000Z',
        updatedAt: '2026-06-28T08:00:00.000Z',
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Flight to NYC');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '500');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(mockCreateClaim).toHaveBeenCalledTimes(1);
      });

      expect(mockCreateClaim).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Flight to NYC',
          amount: 500,
          category: 'Travel',
          expenseDate: '2026-06-15',
        }),
      );
    });

    it('shows success message after saving draft', async () => {
      mockCreateClaim.mockReturnValue({
        id: 'exp-new-001',
        title: 'Flight to NYC',
        status: 'Draft',
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Flight to NYC');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '500');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(screen.getByText(/claim saved as draft/i)).toBeInTheDocument();
      });
    });

    it('shows error message when createClaim throws', async () => {
      mockCreateClaim.mockImplementation(() => {
        throw new Error('Storage error: failed to persist new claim.');
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Flight to NYC');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '500');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const saveDraftButton = screen.getByRole('button', { name: /save as draft/i });
      await user.click(saveDraftButton);

      await waitFor(() => {
        expect(screen.getByText(/failed to persist new claim/i)).toBeInTheDocument();
      });
    });
  });

  // =========================================================================
  // Submit for approval
  // =========================================================================

  describe('submit for approval', () => {
    it('validates claim via policy service before submitting', async () => {
      mockValidateClaim.mockReturnValue({ valid: true, errors: [], warnings: [] });
      mockCreateClaim.mockReturnValue({
        id: 'exp-new-001',
        title: 'Flight to NYC',
        status: 'Draft',
      });
      mockSubmitClaim.mockReturnValue({
        id: 'exp-new-001',
        status: 'Submitted',
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Flight to NYC');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '500');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const submitButton = screen.getByRole('button', { name: /submit for approval/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockSubmitClaim).toHaveBeenCalledTimes(1);
      });
    });

    it('shows validation error when policy validation fails on submit', async () => {
      mockValidateClaim.mockReturnValue({
        valid: false,
        errors: [{ code: 'RECEIPT_REQUIRED', message: 'A receipt is required for Travel expenses over $25.00.' }],
        warnings: [],
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Flight to NYC');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '500');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const submitButton = screen.getByRole('button', { name: /submit for approval/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/validation failed/i)).toBeInTheDocument();
      });

      expect(mockSubmitClaim).not.toHaveBeenCalled();
    });

    it('shows success message after successful submission', async () => {
      mockValidateClaim.mockReturnValue({ valid: true, errors: [], warnings: [] });
      mockCreateClaim.mockReturnValue({
        id: 'exp-new-001',
        title: 'Flight to NYC',
        status: 'Draft',
      });
      mockSubmitClaim.mockReturnValue({
        id: 'exp-new-001',
        status: 'Submitted',
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Flight to NYC');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '500');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const submitButton = screen.getByRole('button', { name: /submit for approval/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/claim submitted for approval/i)).toBeInTheDocument();
      });
    });
  });

  // =========================================================================
  // Receipt upload
  // =========================================================================

  describe('receipt upload', () => {
    it('validates receipt file type before upload', async () => {
      mockValidateReceiptFile.mockReturnValue({
        valid: false,
        errors: [{ code: 'UNSUPPORTED_FILE_TYPE', message: 'File type "application/msword" is not supported.' }],
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      // Fill required fields first
      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Test Expense');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '100');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      // Create an invalid file
      const invalidFile = new File(['content'], 'document.doc', { type: 'application/msword' });

      // Find the hidden file input
      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).not.toBeNull();

      await user.upload(fileInput, invalidFile);

      await waitFor(() => {
        expect(screen.getByText(/not supported/i)).toBeInTheDocument();
      });
    });

    it('accepts valid receipt file types', async () => {
      mockValidateReceiptFile.mockReturnValue({ valid: true, errors: [] });
      mockCreateClaim.mockReturnValue({
        id: 'exp-new-001',
        title: 'Test Expense',
        status: 'Draft',
      });
      mockAttachReceipt.mockResolvedValue({
        id: 'receipt-001',
        claimId: 'exp-new-001',
        fileName: 'receipt.pdf',
        fileType: 'application/pdf',
        fileSize: 1024,
        uploadedBy: 'usr-001',
        uploadedAt: '2026-06-28T08:00:00.000Z',
      });
      mockGetReceiptsByClaimId.mockReturnValue([
        {
          id: 'receipt-001',
          claimId: 'exp-new-001',
          fileName: 'receipt.pdf',
          fileType: 'application/pdf',
          fileSize: 1024,
          uploadedBy: 'usr-001',
          uploadedAt: '2026-06-28T08:00:00.000Z',
        },
      ]);

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      // Fill required fields
      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Test Expense');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '100');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      const validFile = new File(['pdf content'], 'receipt.pdf', { type: 'application/pdf' });

      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).not.toBeNull();

      await user.upload(fileInput, validFile);

      await waitFor(() => {
        expect(mockAttachReceipt).toHaveBeenCalled();
      });
    });
  });

  // =========================================================================
  // Policy guidance display on category selection
  // =========================================================================

  describe('policy guidance display', () => {
    it('shows policy guidance when a category is selected', async () => {
      mockGetPolicyGuidance.mockReturnValue({
        category: { id: 'travel', name: 'Travel', maxAmount: 5000 },
        guidance: [
          'Maximum amount for "Travel": $5,000.00. Amounts exceeding this limit require justification.',
          'Receipts are required for "Travel" expenses.',
          'Receipts are required for all expenses over $25.00.',
        ],
        rules: [],
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      await waitFor(() => {
        expect(mockGetPolicyGuidance).toHaveBeenCalledWith('Travel');
      });
    });

    it('shows default message when no category is selected', () => {
      render(<ClaimFormPage />);

      expect(screen.getByText(/select a category to see policy guidance/i)).toBeInTheDocument();
    });
  });

  // =========================================================================
  // Justification prompt for policy exceptions
  // =========================================================================

  describe('justification prompt for exceptions', () => {
    it('shows justification field when policy limit is exceeded', async () => {
      // First call returns no warnings (before category selection)
      // Subsequent calls return category limit exceeded warning
      let callCount = 0;
      mockValidateClaim.mockImplementation(() => {
        callCount++;
        if (callCount >= 3) {
          return {
            valid: true,
            errors: [],
            warnings: [
              {
                code: 'CATEGORY_LIMIT_EXCEEDED',
                message: 'Amount $250.00 exceeds the category limit of $200.00 for "Meals & Entertainment".',
              },
            ],
          };
        }
        return { valid: true, errors: [], warnings: [] };
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Team Dinner');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '250');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const mealsOption = await screen.findByText('Meals & Entertainment');
      await user.click(mealsOption);

      await waitFor(() => {
        expect(screen.getByLabelText(/policy exception justification/i)).toBeInTheDocument();
      });
    });

    it('shows warning alert when justification is needed', async () => {
      let callCount = 0;
      mockValidateClaim.mockImplementation(() => {
        callCount++;
        if (callCount >= 3) {
          return {
            valid: true,
            errors: [],
            warnings: [
              {
                code: 'CATEGORY_LIMIT_EXCEEDED',
                message: 'Amount exceeds the category limit.',
              },
            ],
          };
        }
        return { valid: true, errors: [], warnings: [] };
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Team Dinner');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '250');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const mealsOption = await screen.findByText('Meals & Entertainment');
      await user.click(mealsOption);

      await waitFor(() => {
        expect(screen.getByText(/exceeds policy limits/i)).toBeInTheDocument();
      });
    });

    it('blocks submit when justification is required but not provided', async () => {
      mockValidateClaim.mockReturnValue({
        valid: true,
        errors: [],
        warnings: [
          {
            code: 'CATEGORY_LIMIT_EXCEEDED',
            message: 'Amount exceeds the category limit.',
          },
        ],
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Team Dinner');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '250');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const mealsOption = await screen.findByText('Meals & Entertainment');
      await user.click(mealsOption);

      // Wait for justification field to appear
      await waitFor(() => {
        expect(screen.getByLabelText(/policy exception justification/i)).toBeInTheDocument();
      });

      const submitButton = screen.getByRole('button', { name: /submit for approval/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/justification is required/i)).toBeInTheDocument();
      });

      expect(mockSubmitClaim).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // Navigation
  // =========================================================================

  describe('navigation', () => {
    it('navigates back to claims list when cancel is clicked', async () => {
      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);

      expect(mockNavigate).toHaveBeenCalledWith('/expenses');
    });

    it('navigates back when back button is clicked', async () => {
      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const backButton = screen.getByRole('button', { name: /go back/i });
      await user.click(backButton);

      expect(mockNavigate).toHaveBeenCalledWith('/expenses');
    });
  });

  // =========================================================================
  // Edit mode
  // =========================================================================

  describe('edit mode', () => {
    it('loads existing claim data in edit mode', () => {
      mockParams.id = 'exp-existing-001';
      mockGetClaimById.mockReturnValue({
        id: 'exp-existing-001',
        title: 'Existing Draft Claim',
        description: 'An existing draft claim.',
        amount: 200.0,
        currency: 'USD',
        category: 'Travel',
        status: 'Draft',
        submittedBy: 'usr-001',
        submittedAt: null,
        expenseDate: '2026-06-10',
        receiptUrl: null,
        department: 'Engineering',
        costCentre: 'CC-ENG-100',
        notes: '',
        createdAt: '2026-06-10T08:00:00.000Z',
        updatedAt: '2026-06-10T08:00:00.000Z',
      });

      render(<ClaimFormPage />);

      expect(screen.getByText(/edit expense claim/i)).toBeInTheDocument();

      const titleInput = screen.getByLabelText(/expense title/i);
      expect(titleInput).toHaveValue('Existing Draft Claim');

      const amountInput = screen.getByLabelText(/expense amount/i);
      expect(amountInput).toHaveValue(200);
    });

    it('shows error when claim is not found in edit mode', () => {
      mockParams.id = 'exp-nonexistent';
      mockGetClaimById.mockReturnValue(null);

      render(<ClaimFormPage />);

      expect(screen.getByText(/claim not found/i)).toBeInTheDocument();
    });

    it('shows error when claim is not in editable status', () => {
      mockParams.id = 'exp-submitted';
      mockGetClaimById.mockReturnValue({
        id: 'exp-submitted',
        title: 'Submitted Claim',
        status: 'Submitted',
        submittedBy: 'usr-001',
      });

      render(<ClaimFormPage />);

      expect(screen.getByText(/cannot edit claim/i)).toBeInTheDocument();
    });
  });

  // =========================================================================
  // Validation warnings display
  // =========================================================================

  describe('validation warnings display', () => {
    it('displays validation warnings in the sidebar', async () => {
      let callCount = 0;
      mockValidateClaim.mockImplementation(() => {
        callCount++;
        if (callCount >= 3) {
          return {
            valid: true,
            errors: [],
            warnings: [
              {
                code: 'REQUIRES_MANAGER_APPROVAL',
                message: 'This expense ($600.00) exceeds $500.00 and will require manager approval.',
              },
            ],
          };
        }
        return { valid: true, errors: [], warnings: [] };
      });

      const user = userEvent.setup();
      render(<ClaimFormPage />);

      const titleInput = screen.getByLabelText(/expense title/i);
      await user.type(titleInput, 'Expensive Item');

      const amountInput = screen.getByLabelText(/expense amount/i);
      await user.type(amountInput, '600');

      const dateInput = screen.getByLabelText(/expense date/i);
      await user.type(dateInput, '2026-06-15');

      const categorySelect = screen.getByLabelText(/expense category/i);
      await user.click(categorySelect);
      const travelOption = await screen.findByText('Travel');
      await user.click(travelOption);

      await waitFor(() => {
        expect(screen.getByText(/require manager approval/i)).toBeInTheDocument();
      });
    });
  });
});