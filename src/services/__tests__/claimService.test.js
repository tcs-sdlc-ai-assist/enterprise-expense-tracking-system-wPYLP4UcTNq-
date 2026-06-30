import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createClaim,
  editClaim,
  deleteClaim,
  submitClaim,
  getClaims,
  getClaimById,
  getClaimsByUser,
  getClaimsByStatus,
  updateClaimStatus,
  getClaimCount,
  getClaimTotalAmount,
  isValidStatusTransition,
  getValidNextStatuses,
} from '../claimService.js';
import { EXPENSE_STATUS } from '../../constants.js';

// ---------------------------------------------------------------------------
// Mock storageService
// ---------------------------------------------------------------------------

let mockExpenses = [];
let mockCurrentUser = null;
let mockUsers = [];
let mockNotifications = [];

vi.mock('../storageService.js', () => ({
  getExpenses: vi.fn(() => mockExpenses),
  setExpenses: vi.fn((expenses) => {
    mockExpenses = expenses;
    return true;
  }),
  getCurrentUser: vi.fn(() => mockCurrentUser),
  getUsers: vi.fn(() => mockUsers),
  getNotifications: vi.fn(() => mockNotifications),
  setNotifications: vi.fn((notifs) => {
    mockNotifications = notifs;
    return true;
  }),
}));

// ---------------------------------------------------------------------------
// Mock accessControlService
// ---------------------------------------------------------------------------

vi.mock('../accessControlService.js', () => ({
  hasPermission: vi.fn((role, resource, action) => {
    // Admin can do everything
    if (role === 'Admin') return true;
    // Employee permissions
    if (role === 'Employee') {
      if (resource === 'expenses') {
        return ['view', 'create', 'edit', 'submit', 'cancel'].includes(action);
      }
      return false;
    }
    // Manager permissions
    if (role === 'Manager') {
      if (resource === 'expenses') {
        return ['view', 'create', 'edit', 'submit', 'cancel', 'approve', 'reject'].includes(action);
      }
      return false;
    }
    // Finance permissions
    if (role === 'Finance') {
      if (resource === 'expenses') {
        return ['view', 'approve', 'reject', 'reimburse'].includes(action);
      }
      return false;
    }
    return false;
  }),
}));

// ---------------------------------------------------------------------------
// Mock auditService
// ---------------------------------------------------------------------------

const mockAddLog = vi.fn(() => ({ id: 'audit-mock' }));

vi.mock('../auditService.js', () => ({
  addLog: (...args) => mockAddLog(...args),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeUser = (overrides = {}) => ({
  id: 'usr-001',
  email: 'john.doe@company.com',
  firstName: 'John',
  lastName: 'Doe',
  role: 'Employee',
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  managerId: 'usr-002',
  ...overrides,
});

const makeManager = (overrides = {}) => ({
  id: 'usr-002',
  email: 'jane.smith@company.com',
  firstName: 'Jane',
  lastName: 'Smith',
  role: 'Manager',
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  managerId: null,
  ...overrides,
});

const makeFinanceUser = (overrides = {}) => ({
  id: 'usr-003',
  email: 'alice.wong@company.com',
  firstName: 'Alice',
  lastName: 'Wong',
  role: 'Finance',
  department: 'Finance',
  costCentre: 'CC-FIN-200',
  managerId: null,
  ...overrides,
});

const makeAdmin = (overrides = {}) => ({
  id: 'usr-004',
  email: 'bob.admin@company.com',
  firstName: 'Bob',
  lastName: 'Martinez',
  role: 'Admin',
  department: 'IT',
  costCentre: 'CC-IT-300',
  managerId: null,
  ...overrides,
});

const makeClaimData = (overrides = {}) => ({
  title: 'Test Expense',
  description: 'A test expense claim.',
  amount: 100.0,
  currency: 'USD',
  category: 'Travel',
  expenseDate: '2026-06-15',
  receiptUrl: null,
  notes: '',
  ...overrides,
});

const makeDraftClaim = (overrides = {}) => ({
  id: 'exp-existing-001',
  title: 'Existing Draft Claim',
  description: 'An existing draft claim.',
  amount: 200.0,
  currency: 'USD',
  category: 'Travel',
  status: EXPENSE_STATUS.DRAFT,
  submittedBy: 'usr-001',
  submittedAt: null,
  expenseDate: '2026-06-10',
  receiptUrl: null,
  approvedBy: null,
  approvedAt: null,
  financeReviewedBy: null,
  financeReviewedAt: null,
  reimbursedAt: null,
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  notes: '',
  createdAt: '2026-06-10T08:00:00.000Z',
  updatedAt: '2026-06-10T08:00:00.000Z',
  ...overrides,
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('claimService', () => {
  beforeEach(() => {
    mockExpenses = [];
    mockCurrentUser = makeUser();
    mockUsers = [makeUser(), makeManager(), makeFinanceUser(), makeAdmin()];
    mockNotifications = [];
    mockAddLog.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // createClaim
  // =========================================================================

  describe('createClaim', () => {
    it('creates a new claim in Draft status with a unique ID', () => {
      const data = makeClaimData();
      const result = createClaim(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.id).toMatch(/^exp-/);
      expect(result.title).toBe('Test Expense');
      expect(result.amount).toBe(100.0);
      expect(result.currency).toBe('USD');
      expect(result.category).toBe('Travel');
      expect(result.status).toBe(EXPENSE_STATUS.DRAFT);
      expect(result.submittedBy).toBe('usr-001');
      expect(result.submittedAt).toBeNull();
      expect(result.department).toBe('Engineering');
      expect(result.costCentre).toBe('CC-ENG-100');
      expect(result.createdAt).toBeDefined();
      expect(result.updatedAt).toBeDefined();

      // Should be persisted
      expect(mockExpenses).toHaveLength(1);
      expect(mockExpenses[0].id).toBe(result.id);
    });

    it('generates unique IDs for each claim', () => {
      const claim1 = createClaim(makeClaimData({ title: 'Claim 1' }));
      const claim2 = createClaim(makeClaimData({ title: 'Claim 2' }));

      expect(claim1.id).not.toBe(claim2.id);
    });

    it('creates an audit log entry on creation', () => {
      createClaim(makeClaimData());

      expect(mockAddLog).toHaveBeenCalledTimes(1);
      expect(mockAddLog).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: 'usr-001',
          action: 'created',
          newStatus: EXPENSE_STATUS.DRAFT,
        }),
      );
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;

      expect(() => createClaim(makeClaimData())).toThrow('No authenticated user.');
    });

    it('throws when title is missing', () => {
      expect(() => createClaim(makeClaimData({ title: '' }))).toThrow('Validation error');
    });

    it('throws when title exceeds 200 characters', () => {
      const longTitle = 'A'.repeat(201);
      expect(() => createClaim(makeClaimData({ title: longTitle }))).toThrow('Validation error');
    });

    it('throws when amount is missing', () => {
      expect(() => createClaim(makeClaimData({ amount: undefined }))).toThrow('Validation error');
    });

    it('throws when amount is zero', () => {
      expect(() => createClaim(makeClaimData({ amount: 0 }))).toThrow('Validation error');
    });

    it('throws when amount is negative', () => {
      expect(() => createClaim(makeClaimData({ amount: -50 }))).toThrow('Validation error');
    });

    it('throws when amount is not a number', () => {
      expect(() => createClaim(makeClaimData({ amount: 'abc' }))).toThrow('Validation error');
    });

    it('throws when category is missing', () => {
      expect(() => createClaim(makeClaimData({ category: '' }))).toThrow('Validation error');
    });

    it('throws when expenseDate is missing', () => {
      expect(() => createClaim(makeClaimData({ expenseDate: '' }))).toThrow('Validation error');
    });

    it('throws when expenseDate is invalid', () => {
      expect(() => createClaim(makeClaimData({ expenseDate: 'not-a-date' }))).toThrow('Validation error');
    });

    it('throws when description exceeds 2000 characters', () => {
      const longDesc = 'B'.repeat(2001);
      expect(() => createClaim(makeClaimData({ description: longDesc }))).toThrow('Validation error');
    });

    it('uses default currency when not provided', () => {
      const result = createClaim(makeClaimData({ currency: undefined }));
      expect(result.currency).toBe('USD');
    });

    it('trims title and description', () => {
      const result = createClaim(makeClaimData({ title: '  Trimmed Title  ', description: '  Trimmed Desc  ' }));
      expect(result.title).toBe('Trimmed Title');
      expect(result.description).toBe('Trimmed Desc');
    });

    it('includes mileage fields when provided', () => {
      const result = createClaim(makeClaimData({ mileage: 100, mileageRate: 0.67 }));
      expect(result.mileage).toBe(100);
      expect(result.mileageRate).toBe(0.67);
    });
  });

  // =========================================================================
  // editClaim
  // =========================================================================

  describe('editClaim', () => {
    it('updates fields on a draft claim', () => {
      const draft = makeDraftClaim();
      mockExpenses = [draft];

      const result = editClaim(draft.id, { title: 'Updated Title', amount: 300 });

      expect(result.title).toBe('Updated Title');
      expect(result.amount).toBe(300);
      expect(result.updatedAt).not.toBe(draft.updatedAt);
    });

    it('creates an audit log entry on edit', () => {
      mockExpenses = [makeDraftClaim()];

      editClaim('exp-existing-001', { title: 'Edited' });

      expect(mockAddLog).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: 'usr-001',
          action: 'edited',
          target: 'exp-existing-001',
        }),
      );
    });

    it('allows editing claims in Returned for Correction status', () => {
      const returned = makeDraftClaim({ status: EXPENSE_STATUS.RETURNED_FOR_CORRECTION });
      mockExpenses = [returned];

      const result = editClaim(returned.id, { title: 'Fixed Title' });
      expect(result.title).toBe('Fixed Title');
    });

    it('allows editing claims in Clarification Required status', () => {
      const clarification = makeDraftClaim({ status: EXPENSE_STATUS.CLARIFICATION_REQUIRED });
      mockExpenses = [clarification];

      const result = editClaim(clarification.id, { notes: 'Clarification provided' });
      expect(result.notes).toBe('Clarification provided');
    });

    it('throws when editing a submitted claim', () => {
      const submitted = makeDraftClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [submitted];

      expect(() => editClaim(submitted.id, { title: 'Nope' })).toThrow('Cannot edit claim');
    });

    it('throws when claim is not found', () => {
      mockExpenses = [];

      expect(() => editClaim('nonexistent', { title: 'Nope' })).toThrow('Not found');
    });

    it('throws when another user tries to edit', () => {
      const otherUserClaim = makeDraftClaim({ submittedBy: 'usr-999' });
      mockExpenses = [otherUserClaim];

      expect(() => editClaim(otherUserClaim.id, { title: 'Nope' })).toThrow('Unauthorized');
    });

    it('does not allow changing protected fields (id, submittedBy, createdAt, status)', () => {
      const draft = makeDraftClaim();
      mockExpenses = [draft];

      const result = editClaim(draft.id, {
        id: 'hacked-id',
        submittedBy: 'hacked-user',
        createdAt: '1999-01-01T00:00:00.000Z',
        status: EXPENSE_STATUS.REIMBURSED,
        title: 'Legit Update',
      });

      expect(result.id).toBe(draft.id);
      expect(result.submittedBy).toBe(draft.submittedBy);
      expect(result.createdAt).toBe(draft.createdAt);
      expect(result.status).toBe(EXPENSE_STATUS.DRAFT);
      expect(result.title).toBe('Legit Update');
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeDraftClaim()];

      expect(() => editClaim('exp-existing-001', { title: 'Nope' })).toThrow('No authenticated user.');
    });

    it('throws when claimId is missing', () => {
      expect(() => editClaim('', { title: 'Nope' })).toThrow('Validation error');
    });

    it('throws when title is set to empty string', () => {
      mockExpenses = [makeDraftClaim()];

      expect(() => editClaim('exp-existing-001', { title: '' })).toThrow('Validation error');
    });
  });

  // =========================================================================
  // deleteClaim
  // =========================================================================

  describe('deleteClaim', () => {
    it('deletes a draft claim when user is Admin', () => {
      mockCurrentUser = makeAdmin();
      const draft = makeDraftClaim();
      mockExpenses = [draft];

      const result = deleteClaim(draft.id);

      expect(result).toBe(true);
      expect(mockExpenses).toHaveLength(0);
    });

    it('deletes a cancelled claim', () => {
      mockCurrentUser = makeAdmin();
      const cancelled = makeDraftClaim({ status: EXPENSE_STATUS.CANCELLED });
      mockExpenses = [cancelled];

      const result = deleteClaim(cancelled.id);
      expect(result).toBe(true);
      expect(mockExpenses).toHaveLength(0);
    });

    it('creates an audit log entry on deletion', () => {
      mockCurrentUser = makeAdmin();
      mockExpenses = [makeDraftClaim()];

      deleteClaim('exp-existing-001');

      expect(mockAddLog).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: 'usr-004',
          action: 'deleted',
          target: 'exp-existing-001',
        }),
      );
    });

    it('throws when trying to delete a submitted claim', () => {
      mockCurrentUser = makeAdmin();
      const submitted = makeDraftClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [submitted];

      expect(() => deleteClaim(submitted.id)).toThrow('Cannot delete claim');
    });

    it('throws when trying to delete a reimbursed claim', () => {
      mockCurrentUser = makeAdmin();
      const reimbursed = makeDraftClaim({ status: EXPENSE_STATUS.REIMBURSED });
      mockExpenses = [reimbursed];

      expect(() => deleteClaim(reimbursed.id)).toThrow('Cannot delete claim');
    });

    it('throws when claim is not found', () => {
      mockCurrentUser = makeAdmin();
      mockExpenses = [];

      expect(() => deleteClaim('nonexistent')).toThrow('Not found');
    });

    it('throws when Employee tries to delete (lacks permission)', () => {
      mockCurrentUser = makeUser();
      mockExpenses = [makeDraftClaim()];

      expect(() => deleteClaim('exp-existing-001')).toThrow('Unauthorized');
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;

      expect(() => deleteClaim('exp-existing-001')).toThrow('No authenticated user.');
    });
  });

  // =========================================================================
  // submitClaim
  // =========================================================================

  describe('submitClaim', () => {
    it('submits a draft claim and transitions to Submitted status', () => {
      const draft = makeDraftClaim();
      mockExpenses = [draft];

      const result = submitClaim(draft.id);

      expect(result.status).toBe(EXPENSE_STATUS.SUBMITTED);
      expect(result.submittedAt).toBeDefined();
      expect(result.submittedAt).not.toBeNull();
    });

    it('creates an audit log entry on submission', () => {
      mockExpenses = [makeDraftClaim()];

      submitClaim('exp-existing-001');

      expect(mockAddLog).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: 'usr-001',
          action: 'submitted',
          target: 'exp-existing-001',
          previousStatus: EXPENSE_STATUS.DRAFT,
          newStatus: EXPENSE_STATUS.SUBMITTED,
        }),
      );
    });

    it('submits a Returned for Correction claim', () => {
      const returned = makeDraftClaim({
        status: EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
        submittedAt: '2026-06-10T08:00:00.000Z',
      });
      mockExpenses = [returned];

      const result = submitClaim(returned.id);
      expect(result.status).toBe(EXPENSE_STATUS.SUBMITTED);
    });

    it('submits a Clarification Required claim', () => {
      const clarification = makeDraftClaim({
        status: EXPENSE_STATUS.CLARIFICATION_REQUIRED,
        submittedAt: '2026-06-10T08:00:00.000Z',
      });
      mockExpenses = [clarification];

      const result = submitClaim(clarification.id);
      expect(result.status).toBe(EXPENSE_STATUS.SUBMITTED);
    });

    it('throws when submitting an already submitted claim', () => {
      const submitted = makeDraftClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [submitted];

      expect(() => submitClaim(submitted.id)).toThrow('Cannot submit claim');
    });

    it('throws when claim has no title', () => {
      const noTitle = makeDraftClaim({ title: '' });
      mockExpenses = [noTitle];

      expect(() => submitClaim(noTitle.id)).toThrow('Validation error');
    });

    it('throws when claim has no amount', () => {
      const noAmount = makeDraftClaim({ amount: 0 });
      mockExpenses = [noAmount];

      expect(() => submitClaim(noAmount.id)).toThrow('Validation error');
    });

    it('throws when claim has no category', () => {
      const noCat = makeDraftClaim({ category: '' });
      mockExpenses = [noCat];

      expect(() => submitClaim(noCat.id)).toThrow('Validation error');
    });

    it('throws when claim has no expenseDate', () => {
      const noDate = makeDraftClaim({ expenseDate: '' });
      mockExpenses = [noDate];

      expect(() => submitClaim(noDate.id)).toThrow('Validation error');
    });

    it('throws when another user tries to submit', () => {
      const otherUserClaim = makeDraftClaim({ submittedBy: 'usr-999' });
      mockExpenses = [otherUserClaim];

      expect(() => submitClaim(otherUserClaim.id)).toThrow('Unauthorized');
    });

    it('throws when claim is not found', () => {
      mockExpenses = [];

      expect(() => submitClaim('nonexistent')).toThrow('Not found');
    });

    it('creates a notification for the manager on submission', () => {
      mockExpenses = [makeDraftClaim()];

      submitClaim('exp-existing-001');

      // Should have created a notification for the manager (usr-002)
      const managerNotifs = mockNotifications.filter((n) => n.userId === 'usr-002');
      expect(managerNotifs.length).toBeGreaterThanOrEqual(1);
      expect(managerNotifs[0].type).toBe('expense_submitted');
    });
  });

  // =========================================================================
  // getClaims
  // =========================================================================

  describe('getClaims', () => {
    const sampleClaims = [
      makeDraftClaim({ id: 'exp-1', category: 'Travel', department: 'Engineering', amount: 100, status: EXPENSE_STATUS.DRAFT, submittedBy: 'usr-001', expenseDate: '2026-06-01' }),
      makeDraftClaim({ id: 'exp-2', category: 'Meals & Entertainment', department: 'Marketing', amount: 50, status: EXPENSE_STATUS.SUBMITTED, submittedBy: 'usr-005', expenseDate: '2026-06-15' }),
      makeDraftClaim({ id: 'exp-3', category: 'Travel', department: 'Engineering', amount: 500, status: EXPENSE_STATUS.REIMBURSED, submittedBy: 'usr-001', expenseDate: '2026-06-20' }),
    ];

    beforeEach(() => {
      mockExpenses = [...sampleClaims];
    });

    it('returns all claims when no filters are provided', () => {
      const result = getClaims();
      expect(result).toHaveLength(3);
    });

    it('filters by status', () => {
      const result = getClaims({ status: EXPENSE_STATUS.DRAFT });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('exp-1');
    });

    it('filters by multiple statuses', () => {
      const result = getClaims({ statuses: [EXPENSE_STATUS.DRAFT, EXPENSE_STATUS.SUBMITTED] });
      expect(result).toHaveLength(2);
    });

    it('filters by category', () => {
      const result = getClaims({ category: 'Travel' });
      expect(result).toHaveLength(2);
    });

    it('filters by department', () => {
      const result = getClaims({ department: 'Marketing' });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('exp-2');
    });

    it('filters by submittedBy', () => {
      const result = getClaims({ submittedBy: 'usr-001' });
      expect(result).toHaveLength(2);
    });

    it('filters by amount range', () => {
      const result = getClaims({ minAmount: 60, maxAmount: 200 });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('exp-1');
    });

    it('searches in title', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-search-1', title: 'Flight to NYC' }),
        makeDraftClaim({ id: 'exp-search-2', title: 'Hotel stay' }),
      ];

      const result = getClaims({ search: 'flight' });
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('exp-search-1');
    });

    it('returns empty array when no claims match', () => {
      const result = getClaims({ status: 'NonexistentStatus' });
      expect(result).toHaveLength(0);
    });

    it('sorts by createdAt descending by default', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-old', createdAt: '2026-01-01T00:00:00.000Z' }),
        makeDraftClaim({ id: 'exp-new', createdAt: '2026-06-01T00:00:00.000Z' }),
      ];

      const result = getClaims({ sortBy: 'createdAt', sortOrder: 'desc' });
      expect(result[0].id).toBe('exp-new');
      expect(result[1].id).toBe('exp-old');
    });

    it('sorts ascending when specified', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-old', createdAt: '2026-01-01T00:00:00.000Z' }),
        makeDraftClaim({ id: 'exp-new', createdAt: '2026-06-01T00:00:00.000Z' }),
      ];

      const result = getClaims({ sortBy: 'createdAt', sortOrder: 'asc' });
      expect(result[0].id).toBe('exp-old');
      expect(result[1].id).toBe('exp-new');
    });
  });

  // =========================================================================
  // getClaimById
  // =========================================================================

  describe('getClaimById', () => {
    it('returns the claim when found', () => {
      const draft = makeDraftClaim();
      mockExpenses = [draft];

      const result = getClaimById(draft.id);
      expect(result).toBeDefined();
      expect(result.id).toBe(draft.id);
    });

    it('returns null when claim is not found', () => {
      mockExpenses = [];

      const result = getClaimById('nonexistent');
      expect(result).toBeNull();
    });

    it('returns null when claimId is empty', () => {
      const result = getClaimById('');
      expect(result).toBeNull();
    });

    it('returns null when claimId is undefined', () => {
      const result = getClaimById(undefined);
      expect(result).toBeNull();
    });
  });

  // =========================================================================
  // getClaimsByUser
  // =========================================================================

  describe('getClaimsByUser', () => {
    it('returns claims for a specific user', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-1', submittedBy: 'usr-001' }),
        makeDraftClaim({ id: 'exp-2', submittedBy: 'usr-005' }),
        makeDraftClaim({ id: 'exp-3', submittedBy: 'usr-001' }),
      ];

      const result = getClaimsByUser('usr-001');
      expect(result).toHaveLength(2);
      expect(result.every((c) => c.submittedBy === 'usr-001')).toBe(true);
    });

    it('returns empty array when user has no claims', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-1', submittedBy: 'usr-005' }),
      ];

      const result = getClaimsByUser('usr-001');
      expect(result).toHaveLength(0);
    });

    it('returns empty array when userId is empty', () => {
      const result = getClaimsByUser('');
      expect(result).toHaveLength(0);
    });
  });

  // =========================================================================
  // getClaimsByStatus
  // =========================================================================

  describe('getClaimsByStatus', () => {
    it('returns claims with the specified status', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-1', status: EXPENSE_STATUS.DRAFT }),
        makeDraftClaim({ id: 'exp-2', status: EXPENSE_STATUS.SUBMITTED }),
        makeDraftClaim({ id: 'exp-3', status: EXPENSE_STATUS.DRAFT }),
      ];

      const result = getClaimsByStatus(EXPENSE_STATUS.DRAFT);
      expect(result).toHaveLength(2);
    });

    it('returns empty array when no claims match the status', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-1', status: EXPENSE_STATUS.DRAFT }),
      ];

      const result = getClaimsByStatus(EXPENSE_STATUS.REIMBURSED);
      expect(result).toHaveLength(0);
    });
  });

  // =========================================================================
  // updateClaimStatus
  // =========================================================================

  describe('updateClaimStatus', () => {
    it('transitions from Draft to Submitted', () => {
      mockExpenses = [makeDraftClaim()];

      const result = updateClaimStatus('exp-existing-001', EXPENSE_STATUS.SUBMITTED);

      expect(result.status).toBe(EXPENSE_STATUS.SUBMITTED);
      expect(result.submittedAt).toBeDefined();
    });

    it('transitions from Submitted to Pending Manager Approval', () => {
      mockCurrentUser = makeManager();
      const submitted = makeDraftClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [submitted];

      const result = updateClaimStatus(submitted.id, EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
      expect(result.status).toBe(EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
    });

    it('transitions from Pending Manager Approval to Approved by Manager', () => {
      mockCurrentUser = makeManager();
      const pending = makeDraftClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [pending];

      const result = updateClaimStatus(pending.id, EXPENSE_STATUS.APPROVED_BY_MANAGER);
      expect(result.status).toBe(EXPENSE_STATUS.APPROVED_BY_MANAGER);
      expect(result.approvedBy).toBe('usr-002');
      expect(result.approvedAt).toBeDefined();
    });

    it('transitions from Pending Manager Approval to Rejected', () => {
      mockCurrentUser = makeManager();
      const pending = makeDraftClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [pending];

      const result = updateClaimStatus(pending.id, EXPENSE_STATUS.REJECTED, { reason: 'Not valid' });
      expect(result.status).toBe(EXPENSE_STATUS.REJECTED);
      expect(result.rejectedBy).toBe('usr-002');
      expect(result.rejectionReason).toBe('Not valid');
    });

    it('transitions from Pending Manager Approval to Clarification Required', () => {
      mockCurrentUser = makeManager();
      const pending = makeDraftClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [pending];

      const result = updateClaimStatus(pending.id, EXPENSE_STATUS.CLARIFICATION_REQUIRED, { reason: 'Need more info' });
      expect(result.status).toBe(EXPENSE_STATUS.CLARIFICATION_REQUIRED);
    });

    it('transitions from Pending Manager Approval to Returned for Correction', () => {
      mockCurrentUser = makeManager();
      const pending = makeDraftClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [pending];

      const result = updateClaimStatus(pending.id, EXPENSE_STATUS.RETURNED_FOR_CORRECTION, { reason: 'Fix amount' });
      expect(result.status).toBe(EXPENSE_STATUS.RETURNED_FOR_CORRECTION);
      expect(result.returnedBy).toBe('usr-002');
      expect(result.returnReason).toBe('Fix amount');
    });

    it('transitions from Pending Finance Review to Finance Approved', () => {
      mockCurrentUser = makeFinanceUser();
      const pending = makeDraftClaim({ status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW });
      mockExpenses = [pending];

      const result = updateClaimStatus(pending.id, EXPENSE_STATUS.FINANCE_APPROVED);
      expect(result.status).toBe(EXPENSE_STATUS.FINANCE_APPROVED);
      expect(result.financeReviewedBy).toBe('usr-003');
      expect(result.financeReviewedAt).toBeDefined();
    });

    it('transitions from Ready for Reimbursement to Reimbursed', () => {
      mockCurrentUser = makeFinanceUser();
      const ready = makeDraftClaim({ status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT });
      mockExpenses = [ready];

      const result = updateClaimStatus(ready.id, EXPENSE_STATUS.REIMBURSED);
      expect(result.status).toBe(EXPENSE_STATUS.REIMBURSED);
      expect(result.reimbursedAt).toBeDefined();
    });

    it('transitions to Cancelled status', () => {
      const draft = makeDraftClaim();
      mockExpenses = [draft];

      const result = updateClaimStatus(draft.id, EXPENSE_STATUS.CANCELLED, { reason: 'No longer needed' });
      expect(result.status).toBe(EXPENSE_STATUS.CANCELLED);
      expect(result.cancelledBy).toBe('usr-001');
      expect(result.cancellationReason).toBe('No longer needed');
    });

    it('creates an audit log entry on status change', () => {
      mockExpenses = [makeDraftClaim()];

      updateClaimStatus('exp-existing-001', EXPENSE_STATUS.SUBMITTED);

      expect(mockAddLog).toHaveBeenCalledWith(
        expect.objectContaining({
          actor: 'usr-001',
          action: 'submitted',
          target: 'exp-existing-001',
          previousStatus: EXPENSE_STATUS.DRAFT,
          newStatus: EXPENSE_STATUS.SUBMITTED,
        }),
      );
    });

    it('throws on invalid status transition (Draft to Reimbursed)', () => {
      mockExpenses = [makeDraftClaim()];

      expect(() => updateClaimStatus('exp-existing-001', EXPENSE_STATUS.REIMBURSED)).toThrow('Invalid status transition');
    });

    it('throws on invalid status transition (Rejected to Submitted)', () => {
      mockCurrentUser = makeManager();
      const rejected = makeDraftClaim({ status: EXPENSE_STATUS.REJECTED });
      mockExpenses = [rejected];

      expect(() => updateClaimStatus(rejected.id, EXPENSE_STATUS.SUBMITTED)).toThrow('Invalid status transition');
    });

    it('throws on invalid status transition (Reimbursed to anything)', () => {
      mockCurrentUser = makeFinanceUser();
      const reimbursed = makeDraftClaim({ status: EXPENSE_STATUS.REIMBURSED });
      mockExpenses = [reimbursed];

      expect(() => updateClaimStatus(reimbursed.id, EXPENSE_STATUS.CANCELLED)).toThrow('Invalid status transition');
    });

    it('throws when claim is not found', () => {
      mockExpenses = [];

      expect(() => updateClaimStatus('nonexistent', EXPENSE_STATUS.SUBMITTED)).toThrow('Not found');
    });

    it('throws when newStatus is not a valid status', () => {
      mockExpenses = [makeDraftClaim()];

      expect(() => updateClaimStatus('exp-existing-001', 'InvalidStatus')).toThrow('Validation error');
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeDraftClaim()];

      expect(() => updateClaimStatus('exp-existing-001', EXPENSE_STATUS.SUBMITTED)).toThrow('No authenticated user.');
    });

    it('throws when claimId is missing', () => {
      expect(() => updateClaimStatus('', EXPENSE_STATUS.SUBMITTED)).toThrow('Validation error');
    });

    it('throws when newStatus is missing', () => {
      mockExpenses = [makeDraftClaim()];

      expect(() => updateClaimStatus('exp-existing-001', '')).toThrow('Validation error');
    });

    it('throws when Employee tries to approve (lacks permission)', () => {
      mockCurrentUser = makeUser();
      const pending = makeDraftClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, submittedBy: 'usr-005' });
      mockExpenses = [pending];

      expect(() => updateClaimStatus(pending.id, EXPENSE_STATUS.APPROVED_BY_MANAGER)).toThrow('Unauthorized');
    });
  });

  // =========================================================================
  // isValidStatusTransition
  // =========================================================================

  describe('isValidStatusTransition', () => {
    it('returns true for valid transitions', () => {
      expect(isValidStatusTransition(EXPENSE_STATUS.DRAFT, EXPENSE_STATUS.SUBMITTED)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.SUBMITTED, EXPENSE_STATUS.PENDING_MANAGER_APPROVAL)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, EXPENSE_STATUS.APPROVED_BY_MANAGER)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, EXPENSE_STATUS.REJECTED)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.APPROVED_BY_MANAGER, EXPENSE_STATUS.PENDING_FINANCE_REVIEW)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.PENDING_FINANCE_REVIEW, EXPENSE_STATUS.FINANCE_APPROVED)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.FINANCE_APPROVED, EXPENSE_STATUS.READY_FOR_REIMBURSEMENT)).toBe(true);
      expect(isValidStatusTransition(EXPENSE_STATUS.READY_FOR_REIMBURSEMENT, EXPENSE_STATUS.REIMBURSED)).toBe(true);
    });

    it('returns false for invalid transitions', () => {
      expect(isValidStatusTransition(EXPENSE_STATUS.DRAFT, EXPENSE_STATUS.REIMBURSED)).toBe(false);
      expect(isValidStatusTransition(EXPENSE_STATUS.REJECTED, EXPENSE_STATUS.SUBMITTED)).toBe(false);
      expect(isValidStatusTransition(EXPENSE_STATUS.REIMBURSED, EXPENSE_STATUS.CANCELLED)).toBe(false);
    });

    it('returns false for null/undefined inputs', () => {
      expect(isValidStatusTransition(null, EXPENSE_STATUS.SUBMITTED)).toBe(false);
      expect(isValidStatusTransition(EXPENSE_STATUS.DRAFT, null)).toBe(false);
      expect(isValidStatusTransition(undefined, undefined)).toBe(false);
    });
  });

  // =========================================================================
  // getValidNextStatuses
  // =========================================================================

  describe('getValidNextStatuses', () => {
    it('returns valid next statuses for Draft', () => {
      const result = getValidNextStatuses(EXPENSE_STATUS.DRAFT);
      expect(result).toContain(EXPENSE_STATUS.SUBMITTED);
      expect(result).toContain(EXPENSE_STATUS.CANCELLED);
    });

    it('returns empty array for terminal statuses', () => {
      expect(getValidNextStatuses(EXPENSE_STATUS.REJECTED)).toEqual([]);
      expect(getValidNextStatuses(EXPENSE_STATUS.REIMBURSED)).toEqual([]);
      expect(getValidNextStatuses(EXPENSE_STATUS.CANCELLED)).toEqual([]);
    });

    it('returns empty array for null/undefined', () => {
      expect(getValidNextStatuses(null)).toEqual([]);
      expect(getValidNextStatuses(undefined)).toEqual([]);
    });
  });

  // =========================================================================
  // getClaimCount & getClaimTotalAmount
  // =========================================================================

  describe('getClaimCount', () => {
    it('returns the count of matching claims', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-1', status: EXPENSE_STATUS.DRAFT }),
        makeDraftClaim({ id: 'exp-2', status: EXPENSE_STATUS.DRAFT }),
        makeDraftClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      expect(getClaimCount({ status: EXPENSE_STATUS.DRAFT })).toBe(2);
      expect(getClaimCount()).toBe(3);
    });
  });

  describe('getClaimTotalAmount', () => {
    it('returns the total amount of matching claims', () => {
      mockExpenses = [
        makeDraftClaim({ id: 'exp-1', amount: 100 }),
        makeDraftClaim({ id: 'exp-2', amount: 250.50 }),
        makeDraftClaim({ id: 'exp-3', amount: 49.50 }),
      ];

      expect(getClaimTotalAmount()).toBe(400);
    });

    it('returns 0 when no claims match', () => {
      mockExpenses = [];
      expect(getClaimTotalAmount()).toBe(0);
    });
  });
});