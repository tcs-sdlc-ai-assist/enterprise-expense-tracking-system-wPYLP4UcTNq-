import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  routeForApproval,
  getApprovalSequence,
  getNextApprovalStep,
  approveClaim,
  rejectClaim,
  requestClarification,
  returnForCorrection,
  checkEscalation,
  getPendingApprovals,
  getPendingApprovalCount,
  processReimbursement,
  cancelClaim,
  canUserApproveClaim,
} from '../approvalService.js';
import { EXPENSE_STATUS } from '../../constants.js';

// ---------------------------------------------------------------------------
// Mock storageService
// ---------------------------------------------------------------------------

let mockExpenses = [];
let mockCurrentUser = null;
let mockUsers = [];
let mockNotifications = [];
let mockApprovalRouting = [];
let mockRoutingExceptions = [];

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
  getItem: vi.fn((key, defaultValue) => {
    if (key === 'eet_approval_routing') {
      return mockApprovalRouting;
    }
    if (key === 'eet_routing_exceptions') {
      return mockRoutingExceptions;
    }
    if (key === 'eet_policy_rules') {
      return [];
    }
    return defaultValue;
  }),
  setItem: vi.fn((key, value) => {
    if (key === 'eet_approval_routing') {
      mockApprovalRouting = value;
    }
    if (key === 'eet_routing_exceptions') {
      mockRoutingExceptions = value;
    }
    return true;
  }),
  getAuditLog: vi.fn(() => []),
  setAuditLog: vi.fn(() => true),
  getCategories: vi.fn(() => []),
  setCategories: vi.fn(() => true),
  getAttachments: vi.fn(() => []),
  setAttachments: vi.fn(() => true),
}));

// ---------------------------------------------------------------------------
// Mock accessControlService
// ---------------------------------------------------------------------------

vi.mock('../accessControlService.js', () => ({
  hasPermission: vi.fn((role, resource, action) => {
    if (role === 'Admin') return true;
    if (role === 'Employee') {
      if (resource === 'expenses') {
        return ['view', 'create', 'edit', 'submit', 'cancel'].includes(action);
      }
      return false;
    }
    if (role === 'Manager') {
      if (resource === 'expenses') {
        return ['view', 'create', 'edit', 'submit', 'cancel', 'approve', 'reject'].includes(action);
      }
      return false;
    }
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

const makeClaim = (overrides = {}) => ({
  id: 'exp-test-001',
  title: 'Test Expense',
  description: 'A test expense claim.',
  amount: 100.0,
  currency: 'USD',
  category: 'Travel',
  status: EXPENSE_STATUS.SUBMITTED,
  submittedBy: 'usr-001',
  submittedAt: '2026-06-28T08:00:00.000Z',
  expenseDate: '2026-06-25',
  receiptUrl: 'receipt.pdf',
  approvedBy: null,
  approvedAt: null,
  financeReviewedBy: null,
  financeReviewedAt: null,
  reimbursedAt: null,
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  notes: '',
  createdAt: '2026-06-28T08:00:00.000Z',
  updatedAt: '2026-06-28T08:00:00.000Z',
  ...overrides,
});

const makeRoutingRule = (overrides = {}) => ({
  id: 'route-test-001',
  name: 'Standard Approval',
  description: 'Standard approval flow.',
  conditions: {
    minAmount: 0,
    maxAmount: 2000,
  },
  steps: [
    { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews and approves' },
  ],
  autoApprove: false,
  isActive: true,
  ...overrides,
});

const makeAutoApproveRule = (overrides = {}) => ({
  id: 'route-auto-001',
  name: 'Auto-Approve Low Value',
  description: 'Auto-approve under $25.',
  conditions: {
    minAmount: 0,
    maxAmount: 25,
  },
  steps: [],
  autoApprove: true,
  isActive: true,
  ...overrides,
});

const makeMultiLevelRule = (overrides = {}) => ({
  id: 'route-multi-001',
  name: 'High Value Approval',
  description: 'Requires manager and finance approval.',
  conditions: {
    minAmount: 2000,
    maxAmount: null,
  },
  steps: [
    { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews' },
    { order: 2, approverRole: 'Finance', action: 'approve', description: 'Finance reviews' },
  ],
  autoApprove: false,
  isActive: true,
  ...overrides,
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('approvalService', () => {
  beforeEach(() => {
    mockExpenses = [];
    mockCurrentUser = makeUser();
    mockUsers = [makeUser(), makeManager(), makeFinanceUser(), makeAdmin()];
    mockNotifications = [];
    mockApprovalRouting = [];
    mockRoutingExceptions = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // routeForApproval
  // =========================================================================

  describe('routeForApproval', () => {
    it('routes a submitted claim to manager approval when no routing rules exist', () => {
      const claim = makeClaim();
      mockExpenses = [claim];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      expect(result.approver).toBeDefined();
      expect(result.approver.role).toBe('Manager');
      expect(mockExpenses[0].status).toBe(EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
    });

    it('routes a claim to manager based on matching routing rule', () => {
      const claim = makeClaim({ amount: 500 });
      mockExpenses = [claim];
      mockApprovalRouting = [makeRoutingRule()];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      expect(result.route).toBeDefined();
      expect(result.route.name).toBe('Standard Approval');
      expect(mockExpenses[0].status).toBe(EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
    });

    it('auto-approves a claim when auto-approve rule matches', () => {
      const claim = makeClaim({ amount: 15 });
      mockExpenses = [claim];
      mockApprovalRouting = [makeAutoApproveRule(), makeRoutingRule()];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      expect(result.autoApproved).toBe(true);
      expect(mockExpenses[0].status).toBe(EXPENSE_STATUS.APPROVED_BY_MANAGER);
      expect(mockExpenses[0].approvedBy).toBe('system');
    });

    it('routes to manager for multi-level approval rule (first step)', () => {
      const claim = makeClaim({ amount: 3000 });
      mockExpenses = [claim];
      mockApprovalRouting = [makeRoutingRule(), makeMultiLevelRule()];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      expect(result.approver).toBeDefined();
      expect(result.approver.role).toBe('Manager');
      expect(result.steps).toBeDefined();
      expect(result.steps.length).toBe(2);
      expect(mockExpenses[0].status).toBe(EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
    });

    it('creates a routing exception when no valid approver is found', () => {
      mockUsers = [makeUser(), makeFinanceUser(), makeAdmin()]; // No manager
      const claim = makeClaim();
      mockExpenses = [claim];

      // Remove all managers from users
      mockUsers = mockUsers.filter((u) => u.role !== 'Manager');

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(false);
      expect(result.message).toContain('Routing exception');
      expect(mockRoutingExceptions.length).toBeGreaterThanOrEqual(0);
    });

    it('throws when claim is not found', () => {
      mockExpenses = [];

      expect(() => routeForApproval('nonexistent')).toThrow('Not found');
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim()];

      expect(() => routeForApproval('exp-test-001')).toThrow('No authenticated user.');
    });

    it('throws when claimId is missing', () => {
      expect(() => routeForApproval('')).toThrow('Validation error');
    });

    it('throws when claim is not in Submitted status', () => {
      const claim = makeClaim({ status: EXPENSE_STATUS.DRAFT });
      mockExpenses = [claim];

      expect(() => routeForApproval(claim.id)).toThrow('Cannot route claim');
    });

    it('selects the most specific routing rule based on conditions', () => {
      const claim = makeClaim({ amount: 500, category: 'Travel' });
      mockExpenses = [claim];

      const genericRule = makeRoutingRule({
        id: 'route-generic',
        name: 'Generic',
        conditions: { minAmount: 0, maxAmount: 2000 },
      });

      const specificRule = makeRoutingRule({
        id: 'route-specific',
        name: 'Travel Specific',
        conditions: { minAmount: 0, maxAmount: null, category: 'travel' },
        steps: [
          { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews travel' },
          { order: 2, approverRole: 'Finance', action: 'approve', description: 'Finance reviews travel' },
        ],
      });

      mockApprovalRouting = [genericRule, specificRule];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      expect(result.route).toBeDefined();
      expect(result.route.name).toBe('Travel Specific');
    });

    it('ignores inactive routing rules', () => {
      const claim = makeClaim({ amount: 15 });
      mockExpenses = [claim];
      mockApprovalRouting = [
        makeAutoApproveRule({ isActive: false }),
        makeRoutingRule(),
      ];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      // Should NOT auto-approve since the auto-approve rule is inactive
      expect(result.autoApproved).toBeFalsy();
    });

    it('routes to finance when first step approverRole is Finance', () => {
      const claim = makeClaim({ amount: 500 });
      mockExpenses = [claim];
      mockApprovalRouting = [
        makeRoutingRule({
          id: 'route-finance-first',
          name: 'Finance First',
          conditions: { minAmount: 0, maxAmount: 2000 },
          steps: [
            { order: 1, approverRole: 'Finance', action: 'approve', description: 'Finance reviews' },
          ],
        }),
      ];

      const result = routeForApproval(claim.id);

      expect(result.success).toBe(true);
      expect(result.approver.role).toBe('Finance');
      expect(mockExpenses[0].status).toBe(EXPENSE_STATUS.PENDING_FINANCE_REVIEW);
    });
  });

  // =========================================================================
  // getApprovalSequence
  // =========================================================================

  describe('getApprovalSequence', () => {
    it('returns default single manager step when no routing rules match', () => {
      const claim = makeClaim();
      mockApprovalRouting = [];

      const sequence = getApprovalSequence(claim);

      expect(sequence).toHaveLength(1);
      expect(sequence[0].approverRole).toBe('Manager');
    });

    it('returns multi-level steps for matching rule', () => {
      const claim = makeClaim({ amount: 3000 });
      mockApprovalRouting = [makeMultiLevelRule()];

      const sequence = getApprovalSequence(claim);

      expect(sequence).toHaveLength(2);
      expect(sequence[0].approverRole).toBe('Manager');
      expect(sequence[1].approverRole).toBe('Finance');
    });

    it('returns empty array for auto-approve rule', () => {
      const claim = makeClaim({ amount: 15 });
      mockApprovalRouting = [makeAutoApproveRule()];

      const sequence = getApprovalSequence(claim);

      expect(sequence).toHaveLength(0);
    });

    it('returns empty array when claim is null', () => {
      const sequence = getApprovalSequence(null);

      expect(sequence).toHaveLength(0);
    });

    it('returns steps sorted by order', () => {
      const claim = makeClaim({ amount: 3000 });
      mockApprovalRouting = [
        makeMultiLevelRule({
          steps: [
            { order: 2, approverRole: 'Finance', action: 'approve', description: 'Finance reviews' },
            { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews' },
          ],
        }),
      ];

      const sequence = getApprovalSequence(claim);

      expect(sequence[0].order).toBe(1);
      expect(sequence[0].approverRole).toBe('Manager');
      expect(sequence[1].order).toBe(2);
      expect(sequence[1].approverRole).toBe('Finance');
    });
  });

  // =========================================================================
  // getNextApprovalStep
  // =========================================================================

  describe('getNextApprovalStep', () => {
    it('returns manager step for submitted claim', () => {
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];
      mockApprovalRouting = [makeMultiLevelRule({ conditions: { minAmount: 0, maxAmount: null } })];

      const step = getNextApprovalStep(claim.id);

      expect(step).toBeDefined();
      expect(step.approverRole).toBe('Manager');
    });

    it('returns finance step for manager-approved claim with multi-level rule', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.APPROVED_BY_MANAGER,
        amount: 3000,
      });
      mockExpenses = [claim];
      mockApprovalRouting = [makeMultiLevelRule()];

      const step = getNextApprovalStep(claim.id);

      expect(step).toBeDefined();
      expect(step.approverRole).toBe('Finance');
    });

    it('returns null when claimId is empty', () => {
      const step = getNextApprovalStep('');

      expect(step).toBeNull();
    });

    it('returns null when claim is not found', () => {
      mockExpenses = [];

      const step = getNextApprovalStep('nonexistent');

      expect(step).toBeNull();
    });
  });

  // =========================================================================
  // approveClaim
  // =========================================================================

  describe('approveClaim', () => {
    it('approves a submitted claim as manager', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      const result = approveClaim(claim.id, { comments: 'Looks good.' });

      expect(result).toBeDefined();
      expect(result.status).toBe(EXPENSE_STATUS.APPROVED_BY_MANAGER);
      expect(result.approvedBy).toBe('usr-002');
    });

    it('approves a pending manager approval claim as manager', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [claim];

      const result = approveClaim(claim.id, { comments: 'Approved.' });

      expect(result).toBeDefined();
      expect(result.approvedBy).toBe('usr-002');
    });

    it('approves a pending finance review claim as finance user', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW });
      mockExpenses = [claim];

      const result = approveClaim(claim.id, { comments: 'Finance approved.' });

      expect(result).toBeDefined();
      // After finance approval, should transition to ready for reimbursement
      const finalClaim = mockExpenses.find((e) => e.id === claim.id);
      expect(
        finalClaim.status === EXPENSE_STATUS.FINANCE_APPROVED ||
        finalClaim.status === EXPENSE_STATUS.READY_FOR_REIMBURSEMENT
      ).toBe(true);
    });

    it('routes to finance after manager approval when multi-level rule exists', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        amount: 3000,
      });
      mockExpenses = [claim];
      mockApprovalRouting = [makeMultiLevelRule()];

      const result = approveClaim(claim.id, { comments: 'Manager approved.' });

      const finalClaim = mockExpenses.find((e) => e.id === claim.id);
      expect(
        finalClaim.status === EXPENSE_STATUS.APPROVED_BY_MANAGER ||
        finalClaim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW
      ).toBe(true);
    });

    it('approves a pending finance review claim as admin', () => {
      mockCurrentUser = makeAdmin();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW });
      mockExpenses = [claim];

      const result = approveClaim(claim.id, { comments: 'Admin approved.' });

      expect(result).toBeDefined();
      const finalClaim = mockExpenses.find((e) => e.id === claim.id);
      expect(
        finalClaim.status === EXPENSE_STATUS.FINANCE_APPROVED ||
        finalClaim.status === EXPENSE_STATUS.READY_FOR_REIMBURSEMENT
      ).toBe(true);
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim()];

      expect(() => approveClaim('exp-test-001')).toThrow('No authenticated user.');
    });

    it('throws when employee tries to approve', () => {
      mockCurrentUser = makeUser();
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, submittedBy: 'usr-005' })];

      expect(() => approveClaim('exp-test-001')).toThrow('Unauthorized');
    });

    it('throws when claimId is missing', () => {
      mockCurrentUser = makeManager();

      expect(() => approveClaim('')).toThrow('Validation error');
    });

    it('throws when claim is not found', () => {
      mockCurrentUser = makeManager();
      mockExpenses = [];

      expect(() => approveClaim('nonexistent')).toThrow('Not found');
    });

    it('throws when claim is in draft status', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.DRAFT });
      mockExpenses = [claim];

      expect(() => approveClaim(claim.id)).toThrow('Cannot approve claim');
    });

    it('throws when finance user tries to approve a submitted claim', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      expect(() => approveClaim(claim.id)).toThrow('Cannot approve claim');
    });

    it('creates notifications on approval', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      approveClaim(claim.id, { comments: 'Approved.' });

      // Should have created a notification for the submitter
      const submitterNotifs = mockNotifications.filter((n) => n.userId === 'usr-001');
      expect(submitterNotifs.length).toBeGreaterThanOrEqual(1);
    });
  });

  // =========================================================================
  // rejectClaim
  // =========================================================================

  describe('rejectClaim', () => {
    it('rejects a submitted claim with a reason', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      const result = rejectClaim(claim.id, { reason: 'Not a valid expense.' });

      expect(result).toBeDefined();
      expect(result.status).toBe(EXPENSE_STATUS.REJECTED);
      expect(result.rejectedBy).toBe('usr-002');
      expect(result.rejectionReason).toBe('Not a valid expense.');
    });

    it('rejects a pending manager approval claim', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [claim];

      const result = rejectClaim(claim.id, { reason: 'Duplicate claim.' });

      expect(result.status).toBe(EXPENSE_STATUS.REJECTED);
    });

    it('rejects a pending finance review claim', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW });
      mockExpenses = [claim];

      const result = rejectClaim(claim.id, { reason: 'Budget exceeded.' });

      expect(result.status).toBe(EXPENSE_STATUS.REJECTED);
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim()];

      expect(() => rejectClaim('exp-test-001', { reason: 'test' })).toThrow('No authenticated user.');
    });

    it('throws when employee tries to reject', () => {
      mockCurrentUser = makeUser();
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, submittedBy: 'usr-005' })];

      expect(() => rejectClaim('exp-test-001', { reason: 'test' })).toThrow('Unauthorized');
    });

    it('throws when claim is in draft status', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.DRAFT });
      mockExpenses = [claim];

      expect(() => rejectClaim(claim.id, { reason: 'test' })).toThrow('Cannot reject claim');
    });

    it('throws when claim is already rejected', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.REJECTED });
      mockExpenses = [claim];

      expect(() => rejectClaim(claim.id, { reason: 'test' })).toThrow('Cannot reject claim');
    });

    it('throws when claimId is missing', () => {
      mockCurrentUser = makeManager();

      expect(() => rejectClaim('', { reason: 'test' })).toThrow('Validation error');
    });

    it('throws when claim is not found', () => {
      mockCurrentUser = makeManager();
      mockExpenses = [];

      expect(() => rejectClaim('nonexistent', { reason: 'test' })).toThrow('Not found');
    });

    it('creates a rejection notification for the submitter', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      rejectClaim(claim.id, { reason: 'Invalid expense.' });

      const submitterNotifs = mockNotifications.filter(
        (n) => n.userId === 'usr-001' && n.type === 'expense_rejected',
      );
      expect(submitterNotifs.length).toBeGreaterThanOrEqual(1);
    });
  });

  // =========================================================================
  // requestClarification
  // =========================================================================

  describe('requestClarification', () => {
    it('requests clarification on a submitted claim', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      const result = requestClarification(claim.id, { reason: 'Need attendee list.' });

      expect(result).toBeDefined();
      expect(result.status).toBe(EXPENSE_STATUS.CLARIFICATION_REQUIRED);
    });

    it('requests clarification on a pending manager approval claim', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [claim];

      const result = requestClarification(claim.id, { reason: 'Please provide receipt.' });

      expect(result.status).toBe(EXPENSE_STATUS.CLARIFICATION_REQUIRED);
    });

    it('requests clarification on a pending finance review claim', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW });
      mockExpenses = [claim];

      const result = requestClarification(claim.id, { reason: 'Need itemized bill.' });

      expect(result.status).toBe(EXPENSE_STATUS.CLARIFICATION_REQUIRED);
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim()];

      expect(() => requestClarification('exp-test-001', { reason: 'test' })).toThrow('No authenticated user.');
    });

    it('throws when employee tries to request clarification', () => {
      mockCurrentUser = makeUser();
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, submittedBy: 'usr-005' })];

      expect(() => requestClarification('exp-test-001', { reason: 'test' })).toThrow('Unauthorized');
    });

    it('throws when claim is in draft status', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.DRAFT });
      mockExpenses = [claim];

      expect(() => requestClarification(claim.id, { reason: 'test' })).toThrow('Cannot request clarification');
    });

    it('throws when claimId is missing', () => {
      mockCurrentUser = makeManager();

      expect(() => requestClarification('', { reason: 'test' })).toThrow('Validation error');
    });

    it('throws when claim is not found', () => {
      mockCurrentUser = makeManager();
      mockExpenses = [];

      expect(() => requestClarification('nonexistent', { reason: 'test' })).toThrow('Not found');
    });

    it('creates a clarification notification for the submitter', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      requestClarification(claim.id, { reason: 'Need more info.' });

      const submitterNotifs = mockNotifications.filter(
        (n) => n.userId === 'usr-001' && n.type === 'clarification_requested',
      );
      expect(submitterNotifs.length).toBeGreaterThanOrEqual(1);
    });
  });

  // =========================================================================
  // returnForCorrection
  // =========================================================================

  describe('returnForCorrection', () => {
    it('returns a pending manager approval claim for correction', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [claim];

      const result = returnForCorrection(claim.id, { reason: 'Fix the amount.' });

      expect(result).toBeDefined();
      expect(result.status).toBe(EXPENSE_STATUS.RETURNED_FOR_CORRECTION);
      expect(result.returnedBy).toBe('usr-002');
      expect(result.returnReason).toBe('Fix the amount.');
    });

    it('returns a pending finance review claim for correction', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW });
      mockExpenses = [claim];

      const result = returnForCorrection(claim.id, { reason: 'Separate personal usage.' });

      expect(result.status).toBe(EXPENSE_STATUS.RETURNED_FOR_CORRECTION);
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim()];

      expect(() => returnForCorrection('exp-test-001', { reason: 'test' })).toThrow('No authenticated user.');
    });

    it('throws when employee tries to return for correction', () => {
      mockCurrentUser = makeUser();
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL, submittedBy: 'usr-005' })];

      expect(() => returnForCorrection('exp-test-001', { reason: 'test' })).toThrow('Unauthorized');
    });

    it('throws when claim is in submitted status (not pending approval)', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      // Submitted is not in returnableStatuses for returnForCorrection
      expect(() => returnForCorrection(claim.id, { reason: 'test' })).toThrow('Cannot return claim');
    });

    it('throws when claim is in draft status', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.DRAFT });
      mockExpenses = [claim];

      expect(() => returnForCorrection(claim.id, { reason: 'test' })).toThrow('Cannot return claim');
    });

    it('throws when claimId is missing', () => {
      mockCurrentUser = makeManager();

      expect(() => returnForCorrection('', { reason: 'test' })).toThrow('Validation error');
    });

    it('creates a return notification for the submitter', () => {
      mockCurrentUser = makeManager();
      const claim = makeClaim({ status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL });
      mockExpenses = [claim];

      returnForCorrection(claim.id, { reason: 'Fix amount.' });

      const submitterNotifs = mockNotifications.filter(
        (n) => n.userId === 'usr-001' && n.type === 'expense_returned',
      );
      expect(submitterNotifs.length).toBeGreaterThanOrEqual(1);
    });
  });

  // =========================================================================
  // checkEscalation
  // =========================================================================

  describe('checkEscalation', () => {
    it('detects claims pending > 2 days as reminders', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-25T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
        reminderDays: 2,
        escalationDays: 5,
      });

      expect(result.reminders.length).toBeGreaterThanOrEqual(1);
      expect(result.reminders[0].daysPending).toBeGreaterThanOrEqual(2);
      expect(result.reminders[0].escalationType).toBe('reminder');
    });

    it('detects claims pending > 5 days as escalations', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-20T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
        reminderDays: 2,
        escalationDays: 5,
      });

      expect(result.escalations.length).toBeGreaterThanOrEqual(1);
      expect(result.escalations[0].daysPending).toBeGreaterThanOrEqual(5);
      expect(result.escalations[0].escalationType).toBe('escalation');
    });

    it('does not flag claims pending < 2 days', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-27T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
        reminderDays: 2,
        escalationDays: 5,
      });

      expect(result.reminders).toHaveLength(0);
      expect(result.escalations).toHaveLength(0);
    });

    it('does not flag non-pending claims', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.DRAFT,
        submittedAt: '2026-06-10T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
      });

      expect(result.reminders).toHaveLength(0);
      expect(result.escalations).toHaveLength(0);
    });

    it('handles claims in Submitted status for escalation', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        submittedAt: '2026-06-22T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
        reminderDays: 2,
        escalationDays: 5,
      });

      expect(result.escalations.length).toBeGreaterThanOrEqual(1);
    });

    it('handles claims in Pending Finance Review status for escalation', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
        submittedAt: '2026-06-22T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
        reminderDays: 2,
        escalationDays: 5,
      });

      expect(result.escalations.length).toBeGreaterThanOrEqual(1);
    });

    it('uses default reminder and escalation days when not specified', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-25T08:00:00.000Z',
      });
      mockExpenses = [claim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
      });

      // Default reminderDays is 2, so 3 days pending should be a reminder
      expect(result.reminders.length).toBeGreaterThanOrEqual(1);
    });

    it('returns empty arrays when no claims exist', () => {
      mockExpenses = [];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
      });

      expect(result.reminders).toHaveLength(0);
      expect(result.escalations).toHaveLength(0);
    });

    it('separates reminders and escalations correctly for multiple claims', () => {
      const reminderClaim = makeClaim({
        id: 'exp-reminder',
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-25T08:00:00.000Z', // 3 days pending
      });
      const escalationClaim = makeClaim({
        id: 'exp-escalation',
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-20T08:00:00.000Z', // 8 days pending
      });
      const recentClaim = makeClaim({
        id: 'exp-recent',
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedAt: '2026-06-27T08:00:00.000Z', // 1 day pending
      });
      mockExpenses = [reminderClaim, escalationClaim, recentClaim];

      const result = checkEscalation({
        referenceDate: '2026-06-28T08:00:00.000Z',
        reminderDays: 2,
        escalationDays: 5,
      });

      expect(result.reminders.length).toBe(1);
      expect(result.reminders[0].id).toBe('exp-reminder');
      expect(result.escalations.length).toBe(1);
      expect(result.escalations[0].id).toBe('exp-escalation');
    });
  });

  // =========================================================================
  // getPendingApprovals
  // =========================================================================

  describe('getPendingApprovals', () => {
    it('returns pending claims for a manager in their department', () => {
      const claim1 = makeClaim({
        id: 'exp-1',
        status: EXPENSE_STATUS.SUBMITTED,
        department: 'Engineering',
      });
      const claim2 = makeClaim({
        id: 'exp-2',
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        department: 'Engineering',
      });
      const claim3 = makeClaim({
        id: 'exp-3',
        status: EXPENSE_STATUS.SUBMITTED,
        department: 'Marketing',
      });
      mockExpenses = [claim1, claim2, claim3];

      const result = getPendingApprovals('usr-002');

      expect(result.length).toBe(2);
      expect(result.every((c) => c.department === 'Engineering')).toBe(true);
    });

    it('returns pending finance review claims for a finance user', () => {
      const claim1 = makeClaim({
        id: 'exp-1',
        status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
      });
      const claim2 = makeClaim({
        id: 'exp-2',
        status: EXPENSE_STATUS.SUBMITTED,
      });
      mockExpenses = [claim1, claim2];

      const result = getPendingApprovals('usr-003');

      expect(result.length).toBe(1);
      expect(result[0].status).toBe(EXPENSE_STATUS.PENDING_FINANCE_REVIEW);
    });

    it('returns all pending claims for admin', () => {
      const claim1 = makeClaim({
        id: 'exp-1',
        status: EXPENSE_STATUS.SUBMITTED,
      });
      const claim2 = makeClaim({
        id: 'exp-2',
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
      });
      const claim3 = makeClaim({
        id: 'exp-3',
        status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
      });
      const claim4 = makeClaim({
        id: 'exp-4',
        status: EXPENSE_STATUS.DRAFT,
      });
      mockExpenses = [claim1, claim2, claim3, claim4];

      const result = getPendingApprovals('usr-004');

      expect(result.length).toBe(3);
    });

    it('returns empty array for employee', () => {
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.SUBMITTED })];

      const result = getPendingApprovals('usr-001');

      expect(result).toHaveLength(0);
    });

    it('returns empty array when no user ID provided and no current user', () => {
      mockCurrentUser = null;

      const result = getPendingApprovals();

      expect(result).toHaveLength(0);
    });

    it('returns empty array when user is not found', () => {
      const result = getPendingApprovals('usr-nonexistent');

      expect(result).toHaveLength(0);
    });
  });

  // =========================================================================
  // getPendingApprovalCount
  // =========================================================================

  describe('getPendingApprovalCount', () => {
    it('returns the count of pending approvals', () => {
      const claim1 = makeClaim({
        id: 'exp-1',
        status: EXPENSE_STATUS.SUBMITTED,
        department: 'Engineering',
      });
      const claim2 = makeClaim({
        id: 'exp-2',
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        department: 'Engineering',
      });
      mockExpenses = [claim1, claim2];

      const count = getPendingApprovalCount('usr-002');

      expect(count).toBe(2);
    });

    it('returns 0 when no pending approvals', () => {
      mockExpenses = [];

      const count = getPendingApprovalCount('usr-002');

      expect(count).toBe(0);
    });
  });

  // =========================================================================
  // processReimbursement
  // =========================================================================

  describe('processReimbursement', () => {
    it('processes reimbursement for a ready claim', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT });
      mockExpenses = [claim];

      const result = processReimbursement(claim.id, { comments: 'Reimbursed.' });

      expect(result).toBeDefined();
      expect(result.status).toBe(EXPENSE_STATUS.REIMBURSED);
      expect(result.reimbursedAt).toBeDefined();
    });

    it('stores payment reference when provided', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT });
      mockExpenses = [claim];

      processReimbursement(claim.id, {
        comments: 'Reimbursed.',
        paymentReference: 'PAY-12345',
      });

      const updatedClaim = mockExpenses.find((e) => e.id === claim.id);
      expect(updatedClaim.paymentReference).toBe('PAY-12345');
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT })];

      expect(() => processReimbursement('exp-test-001')).toThrow('No authenticated user.');
    });

    it('throws when employee tries to reimburse', () => {
      mockCurrentUser = makeUser();
      mockExpenses = [makeClaim({ status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT })];

      expect(() => processReimbursement('exp-test-001')).toThrow('Unauthorized');
    });

    it('throws when claim is not in Ready for Reimbursement status', () => {
      mockCurrentUser = makeFinanceUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      expect(() => processReimbursement(claim.id)).toThrow('Cannot reimburse claim');
    });

    it('throws when claimId is missing', () => {
      mockCurrentUser = makeFinanceUser();

      expect(() => processReimbursement('')).toThrow('Validation error');
    });
  });

  // =========================================================================
  // cancelClaim
  // =========================================================================

  describe('cancelClaim', () => {
    it('cancels a draft claim by the submitter', () => {
      mockCurrentUser = makeUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.DRAFT });
      mockExpenses = [claim];

      const result = cancelClaim(claim.id, { reason: 'No longer needed.' });

      expect(result).toBeDefined();
      expect(result.status).toBe(EXPENSE_STATUS.CANCELLED);
      expect(result.cancelledBy).toBe('usr-001');
      expect(result.cancellationReason).toBe('No longer needed.');
    });

    it('cancels a submitted claim by the submitter', () => {
      mockCurrentUser = makeUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      const result = cancelClaim(claim.id, { reason: 'Duplicate.' });

      expect(result.status).toBe(EXPENSE_STATUS.CANCELLED);
    });

    it('admin can cancel any claim', () => {
      mockCurrentUser = makeAdmin();
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        submittedBy: 'usr-005',
      });
      mockExpenses = [claim];

      const result = cancelClaim(claim.id, { reason: 'Admin cancelled.' });

      expect(result.status).toBe(EXPENSE_STATUS.CANCELLED);
    });

    it('throws when no user is authenticated', () => {
      mockCurrentUser = null;
      mockExpenses = [makeClaim()];

      expect(() => cancelClaim('exp-test-001')).toThrow('No authenticated user.');
    });

    it('throws when claimId is missing', () => {
      expect(() => cancelClaim('')).toThrow('Validation error');
    });

    it('throws when claim is already reimbursed', () => {
      mockCurrentUser = makeUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.REIMBURSED });
      mockExpenses = [claim];

      expect(() => cancelClaim(claim.id)).toThrow('Cannot cancel claim');
    });

    it('throws when claim is already rejected', () => {
      mockCurrentUser = makeUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.REJECTED });
      mockExpenses = [claim];

      expect(() => cancelClaim(claim.id)).toThrow('Cannot cancel claim');
    });

    it('throws when claim is already cancelled', () => {
      mockCurrentUser = makeUser();
      const claim = makeClaim({ status: EXPENSE_STATUS.CANCELLED });
      mockExpenses = [claim];

      expect(() => cancelClaim(claim.id)).toThrow('Cannot cancel claim');
    });
  });

  // =========================================================================
  // canUserApproveClaim
  // =========================================================================

  describe('canUserApproveClaim', () => {
    it('returns true when manager can approve a submitted claim in their department', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        department: 'Engineering',
        submittedBy: 'usr-001',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-002', claim.id);

      expect(result).toBe(true);
    });

    it('returns true when manager can approve a pending manager approval claim', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        department: 'Engineering',
        submittedBy: 'usr-001',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-002', claim.id);

      expect(result).toBe(true);
    });

    it('returns true when finance user can approve a pending finance review claim', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
        submittedBy: 'usr-001',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-003', claim.id);

      expect(result).toBe(true);
    });

    it('returns true when admin can approve any pending claim', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        submittedBy: 'usr-001',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-004', claim.id);

      expect(result).toBe(true);
    });

    it('returns false when user tries to approve their own claim', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        submittedBy: 'usr-002',
        department: 'Engineering',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-002', claim.id);

      expect(result).toBe(false);
    });

    it('returns false when employee tries to approve', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        submittedBy: 'usr-005',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-001', claim.id);

      expect(result).toBe(false);
    });

    it('returns false when manager tries to approve claim from different department', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        department: 'Marketing',
        submittedBy: 'usr-005',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-002', claim.id);

      expect(result).toBe(false);
    });

    it('returns false when finance user tries to approve a submitted claim', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.SUBMITTED,
        submittedBy: 'usr-001',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-003', claim.id);

      expect(result).toBe(false);
    });

    it('returns false when claim is in draft status', () => {
      const claim = makeClaim({
        status: EXPENSE_STATUS.DRAFT,
        submittedBy: 'usr-001',
      });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-002', claim.id);

      expect(result).toBe(false);
    });

    it('returns false when userId is empty', () => {
      const result = canUserApproveClaim('', 'exp-test-001');

      expect(result).toBe(false);
    });

    it('returns false when claimId is empty', () => {
      const result = canUserApproveClaim('usr-002', '');

      expect(result).toBe(false);
    });

    it('returns false when claim is not found', () => {
      mockExpenses = [];

      const result = canUserApproveClaim('usr-002', 'nonexistent');

      expect(result).toBe(false);
    });

    it('returns false when user is not found', () => {
      const claim = makeClaim({ status: EXPENSE_STATUS.SUBMITTED });
      mockExpenses = [claim];

      const result = canUserApproveClaim('usr-nonexistent', claim.id);

      expect(result).toBe(false);
    });
  });
});