/**
 * Configuration Service for Enterprise Expense Tracker
 *
 * Provides CRUD operations for admin configuration areas:
 * - Categories (add, update, deactivate)
 * - Policy Rules (add, update)
 * - Approval Routing (add, update)
 * - User Roles (update)
 * - Routing Exceptions (add, resolve)
 *
 * All changes are persisted to localStorage and audit-logged.
 */

import { v4 as uuidv4 } from 'uuid';
import {
  getCategories as storageGetCategories,
  setCategories,
  getItem,
  setItem,
  getUsers,
  getCurrentUser,
} from './storageService.js';
import { hasPermission } from './accessControlService.js';
import { addLog } from './auditService.js';
import { LOCAL_STORAGE_KEYS } from '../constants.js';

/**
 * localStorage keys for config data not covered by existing keys
 * @type {string}
 */
const POLICY_RULES_KEY = 'eet_policy_rules';
const APPROVAL_ROUTING_KEY = 'eet_approval_routing';
const ROUTING_EXCEPTIONS_KEY = 'eet_routing_exceptions';

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

/**
 * Retrieves all expense categories from localStorage.
 *
 * @param {Object} [options={}] - Optional filters.
 * @param {boolean} [options.activeOnly=false] - If true, return only active categories.
 * @returns {Array<Object>} Array of category objects.
 */
export const getCategories = (options = {}) => {
  try {
    const categories = storageGetCategories();
    if (options.activeOnly) {
      return categories.filter((cat) => cat.isActive !== false);
    }
    return categories;
  } catch (error) {
    console.error('[configService] Error getting categories:', error);
    return [];
  }
};

/**
 * Adds a new expense category.
 *
 * @param {Object} categoryData - The category data.
 * @param {string} categoryData.name - Category name (required, max 50 chars).
 * @param {string} [categoryData.icon='MoreHoriz'] - MUI icon name.
 * @param {boolean} [categoryData.requiresReceipt=true] - Whether receipts are required.
 * @param {number} [categoryData.maxAmount=1000] - Maximum amount for this category.
 * @returns {Object} The newly created category.
 * @throws {Error} If validation fails or user lacks permission.
 */
export const addCategory = (categoryData) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'categories', 'create')) {
    throw new Error('Unauthorized: insufficient permissions to create categories.');
  }

  if (!categoryData || !categoryData.name) {
    throw new Error('Validation error: category name is required.');
  }

  const name = categoryData.name.trim();
  if (name.length === 0) {
    throw new Error('Validation error: category name cannot be empty.');
  }
  if (name.length > 50) {
    throw new Error('Validation error: category name must be 50 characters or fewer.');
  }

  const categories = storageGetCategories();
  const duplicate = categories.find(
    (cat) => cat.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(`Conflict: a category with the name "${name}" already exists.`);
  }

  const id = `cat-${uuidv4()}`;
  const newCategory = {
    id,
    name,
    icon: categoryData.icon || 'MoreHoriz',
    isActive: true,
    requiresReceipt: categoryData.requiresReceipt !== undefined ? categoryData.requiresReceipt : true,
    maxAmount: categoryData.maxAmount !== undefined ? categoryData.maxAmount : 1000,
    createdAt: new Date().toISOString(),
  };

  categories.push(newCategory);
  const success = setCategories(categories);
  if (!success) {
    throw new Error('Storage error: failed to persist category.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'category_created',
      target: id,
      details: `Category created: "${name}".`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for addCategory:', logError);
  }

  return newCategory;
};

/**
 * Updates an existing expense category.
 *
 * @param {string} categoryId - The ID of the category to update.
 * @param {Object} updates - Fields to update.
 * @returns {Object} The updated category.
 * @throws {Error} If not found, validation fails, or user lacks permission.
 */
export const updateCategory = (categoryId, updates) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'categories', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to edit categories.');
  }

  if (!categoryId) {
    throw new Error('Validation error: categoryId is required.');
  }

  const categories = storageGetCategories();
  const index = categories.findIndex((cat) => cat.id === categoryId);
  if (index === -1) {
    throw new Error(`Not found: category with id "${categoryId}" does not exist.`);
  }

  if (updates.name !== undefined) {
    const name = updates.name.trim();
    if (name.length === 0) {
      throw new Error('Validation error: category name cannot be empty.');
    }
    if (name.length > 50) {
      throw new Error('Validation error: category name must be 50 characters or fewer.');
    }
    const duplicate = categories.find(
      (cat) => cat.id !== categoryId && cat.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(`Conflict: a category with the name "${name}" already exists.`);
    }
    updates.name = name;
  }

  const previousState = { ...categories[index] };
  categories[index] = {
    ...categories[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  const success = setCategories(categories);
  if (!success) {
    throw new Error('Storage error: failed to persist category update.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'category_updated',
      target: categoryId,
      details: `Category updated: "${categories[index].name}". Fields changed: ${Object.keys(updates).join(', ')}.`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for updateCategory:', logError);
  }

  return categories[index];
};

/**
 * Deactivates an expense category (soft delete).
 *
 * @param {string} categoryId - The ID of the category to deactivate.
 * @returns {Object} The deactivated category.
 * @throws {Error} If not found or user lacks permission.
 */
export const deactivateCategory = (categoryId) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'categories', 'delete')) {
    throw new Error('Unauthorized: insufficient permissions to deactivate categories.');
  }

  if (!categoryId) {
    throw new Error('Validation error: categoryId is required.');
  }

  const categories = storageGetCategories();
  const index = categories.findIndex((cat) => cat.id === categoryId);
  if (index === -1) {
    throw new Error(`Not found: category with id "${categoryId}" does not exist.`);
  }

  categories[index] = {
    ...categories[index],
    isActive: false,
    deactivatedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const success = setCategories(categories);
  if (!success) {
    throw new Error('Storage error: failed to persist category deactivation.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'category_deactivated',
      target: categoryId,
      details: `Category deactivated: "${categories[index].name}".`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for deactivateCategory:', logError);
  }

  return categories[index];
};

// ---------------------------------------------------------------------------
// Policy Rules
// ---------------------------------------------------------------------------

/**
 * Retrieves all policy rules from localStorage.
 *
 * @param {Object} [options={}] - Optional filters.
 * @param {boolean} [options.activeOnly=false] - If true, return only active rules.
 * @returns {Array<Object>} Array of policy rule objects.
 */
export const getPolicyRules = (options = {}) => {
  try {
    const rules = getItem(POLICY_RULES_KEY, []);
    if (options.activeOnly) {
      return rules.filter((rule) => rule.isActive !== false);
    }
    return rules;
  } catch (error) {
    console.error('[configService] Error getting policy rules:', error);
    return [];
  }
};

/**
 * Adds a new policy rule.
 *
 * @param {Object} ruleData - The policy rule data.
 * @param {string} ruleData.name - Rule name (required).
 * @param {string} [ruleData.description=''] - Rule description.
 * @param {string} ruleData.type - Rule type (required).
 * @param {number} [ruleData.threshold] - Threshold amount.
 * @param {string} [ruleData.currency='USD'] - Currency code.
 * @param {string} [ruleData.category] - Category ID the rule applies to.
 * @param {number} [ruleData.daysLimit] - Days limit for submission deadline rules.
 * @param {number} [ruleData.ratePerMile] - Rate per mile for mileage rules.
 * @returns {Object} The newly created policy rule.
 * @throws {Error} If validation fails or user lacks permission.
 */
export const addPolicyRule = (ruleData) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'policy_rules', 'create')) {
    throw new Error('Unauthorized: insufficient permissions to create policy rules.');
  }

  if (!ruleData || !ruleData.name) {
    throw new Error('Validation error: policy rule name is required.');
  }

  if (!ruleData.type) {
    throw new Error('Validation error: policy rule type is required.');
  }

  const name = ruleData.name.trim();
  if (name.length === 0) {
    throw new Error('Validation error: policy rule name cannot be empty.');
  }

  if (ruleData.threshold !== undefined && ruleData.threshold < 0) {
    throw new Error('Validation error: threshold must be zero or greater.');
  }

  const rules = getItem(POLICY_RULES_KEY, []);
  const id = `policy-${uuidv4()}`;

  const newRule = {
    id,
    name,
    description: ruleData.description || '',
    type: ruleData.type,
    threshold: ruleData.threshold !== undefined ? ruleData.threshold : null,
    currency: ruleData.currency || 'USD',
    category: ruleData.category || null,
    daysLimit: ruleData.daysLimit !== undefined ? ruleData.daysLimit : null,
    ratePerMile: ruleData.ratePerMile !== undefined ? ruleData.ratePerMile : null,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  rules.push(newRule);
  const success = setItem(POLICY_RULES_KEY, rules);
  if (!success) {
    throw new Error('Storage error: failed to persist policy rule.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'policy_rule_created',
      target: id,
      details: `Policy rule created: "${name}" (type: ${ruleData.type}).`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for addPolicyRule:', logError);
  }

  return newRule;
};

/**
 * Updates an existing policy rule.
 *
 * @param {string} ruleId - The ID of the policy rule to update.
 * @param {Object} updates - Fields to update.
 * @returns {Object} The updated policy rule.
 * @throws {Error} If not found, validation fails, or user lacks permission.
 */
export const updatePolicyRule = (ruleId, updates) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'policy_rules', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to edit policy rules.');
  }

  if (!ruleId) {
    throw new Error('Validation error: ruleId is required.');
  }

  const rules = getItem(POLICY_RULES_KEY, []);
  const index = rules.findIndex((rule) => rule.id === ruleId);
  if (index === -1) {
    throw new Error(`Not found: policy rule with id "${ruleId}" does not exist.`);
  }

  if (updates.threshold !== undefined && updates.threshold < 0) {
    throw new Error('Validation error: threshold must be zero or greater.');
  }

  if (updates.name !== undefined) {
    const name = updates.name.trim();
    if (name.length === 0) {
      throw new Error('Validation error: policy rule name cannot be empty.');
    }
    updates.name = name;
  }

  rules[index] = {
    ...rules[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  const success = setItem(POLICY_RULES_KEY, rules);
  if (!success) {
    throw new Error('Storage error: failed to persist policy rule update.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'policy_rule_updated',
      target: ruleId,
      details: `Policy rule updated: "${rules[index].name}". Fields changed: ${Object.keys(updates).join(', ')}.`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for updatePolicyRule:', logError);
  }

  return rules[index];
};

// ---------------------------------------------------------------------------
// Approval Routing
// ---------------------------------------------------------------------------

/**
 * Retrieves all approval routing rules from localStorage.
 *
 * @param {Object} [options={}] - Optional filters.
 * @param {boolean} [options.activeOnly=false] - If true, return only active rules.
 * @returns {Array<Object>} Array of approval routing rule objects.
 */
export const getApprovalRouting = (options = {}) => {
  try {
    const routes = getItem(APPROVAL_ROUTING_KEY, []);
    if (options.activeOnly) {
      return routes.filter((route) => route.isActive !== false);
    }
    return routes;
  } catch (error) {
    console.error('[configService] Error getting approval routing:', error);
    return [];
  }
};

/**
 * Adds a new approval routing rule.
 *
 * @param {Object} routeData - The routing rule data.
 * @param {string} routeData.name - Rule name (required).
 * @param {string} [routeData.description=''] - Rule description.
 * @param {Object} [routeData.conditions={}] - Conditions for the rule.
 * @param {Array<Object>} [routeData.steps=[]] - Approval steps.
 * @param {boolean} [routeData.autoApprove=false] - Whether to auto-approve.
 * @returns {Object} The newly created routing rule.
 * @throws {Error} If validation fails or user lacks permission.
 */
export const addRoutingRule = (routeData) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'approval_routing', 'create')) {
    throw new Error('Unauthorized: insufficient permissions to create approval routing rules.');
  }

  if (!routeData || !routeData.name) {
    throw new Error('Validation error: routing rule name is required.');
  }

  const name = routeData.name.trim();
  if (name.length === 0) {
    throw new Error('Validation error: routing rule name cannot be empty.');
  }

  const routes = getItem(APPROVAL_ROUTING_KEY, []);
  const id = `route-${uuidv4()}`;

  const newRoute = {
    id,
    name,
    description: routeData.description || '',
    conditions: routeData.conditions || {},
    steps: routeData.steps || [],
    autoApprove: routeData.autoApprove || false,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  routes.push(newRoute);
  const success = setItem(APPROVAL_ROUTING_KEY, routes);
  if (!success) {
    throw new Error('Storage error: failed to persist approval routing rule.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'routing_rule_created',
      target: id,
      details: `Approval routing rule created: "${name}".`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for addRoutingRule:', logError);
  }

  return newRoute;
};

/**
 * Updates an existing approval routing rule.
 *
 * @param {string} routeId - The ID of the routing rule to update.
 * @param {Object} updates - Fields to update.
 * @returns {Object} The updated routing rule.
 * @throws {Error} If not found, validation fails, or user lacks permission.
 */
export const updateRoutingRule = (routeId, updates) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'approval_routing', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to edit approval routing rules.');
  }

  if (!routeId) {
    throw new Error('Validation error: routeId is required.');
  }

  const routes = getItem(APPROVAL_ROUTING_KEY, []);
  const index = routes.findIndex((route) => route.id === routeId);
  if (index === -1) {
    throw new Error(`Not found: routing rule with id "${routeId}" does not exist.`);
  }

  if (updates.name !== undefined) {
    const name = updates.name.trim();
    if (name.length === 0) {
      throw new Error('Validation error: routing rule name cannot be empty.');
    }
    updates.name = name;
  }

  routes[index] = {
    ...routes[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  const success = setItem(APPROVAL_ROUTING_KEY, routes);
  if (!success) {
    throw new Error('Storage error: failed to persist routing rule update.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'routing_rule_updated',
      target: routeId,
      details: `Approval routing rule updated: "${routes[index].name}". Fields changed: ${Object.keys(updates).join(', ')}.`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for updateRoutingRule:', logError);
  }

  return routes[index];
};

// ---------------------------------------------------------------------------
// User Roles
// ---------------------------------------------------------------------------

/**
 * Retrieves all users with their roles from localStorage.
 *
 * @returns {Array<Object>} Array of user objects with role information.
 */
export const getUserRoles = () => {
  try {
    const users = getUsers();
    return users.map((user) => ({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      department: user.department,
      costCentre: user.costCentre,
      managerId: user.managerId,
      isActive: user.isActive !== false,
    }));
  } catch (error) {
    console.error('[configService] Error getting user roles:', error);
    return [];
  }
};

/**
 * Updates the role of an existing user.
 *
 * @param {string} userId - The ID of the user to update.
 * @param {Object} updates - Fields to update (role, department, managerId, etc.).
 * @returns {Object} The updated user object.
 * @throws {Error} If not found, validation fails, or user lacks permission.
 */
export const updateUserRole = (userId, updates) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'user_roles', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to edit user roles.');
  }

  if (!userId) {
    throw new Error('Validation error: userId is required.');
  }

  const users = getItem(LOCAL_STORAGE_KEYS.USERS, []);
  const index = users.findIndex((user) => user.id === userId);
  if (index === -1) {
    throw new Error(`Not found: user with id "${userId}" does not exist.`);
  }

  if (updates.role !== undefined) {
    const validRoles = ['Employee', 'Manager', 'Finance', 'Admin'];
    if (!validRoles.includes(updates.role)) {
      throw new Error(`Validation error: role must be one of ${validRoles.join(', ')}.`);
    }
  }

  const previousRole = users[index].role;
  users[index] = {
    ...users[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  const success = setItem(LOCAL_STORAGE_KEYS.USERS, users);
  if (!success) {
    throw new Error('Storage error: failed to persist user role update.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'user_role_updated',
      target: userId,
      details: `User role updated for "${users[index].firstName} ${users[index].lastName}". ${updates.role ? `Role changed from "${previousRole}" to "${updates.role}".` : `Fields changed: ${Object.keys(updates).join(', ')}.`}`,
      previousStatus: previousRole,
      newStatus: updates.role || previousRole,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for updateUserRole:', logError);
  }

  return users[index];
};

// ---------------------------------------------------------------------------
// Routing Exceptions
// ---------------------------------------------------------------------------

/**
 * Retrieves all routing exceptions from localStorage.
 *
 * @param {Object} [options={}] - Optional filters.
 * @param {boolean} [options.unresolvedOnly=false] - If true, return only unresolved exceptions.
 * @param {string} [options.claimId] - Filter by claim/expense ID.
 * @returns {Array<Object>} Array of routing exception objects.
 */
export const getRoutingExceptions = (options = {}) => {
  try {
    let exceptions = getItem(ROUTING_EXCEPTIONS_KEY, []);

    if (options.unresolvedOnly) {
      exceptions = exceptions.filter((exc) => !exc.resolved);
    }

    if (options.claimId) {
      exceptions = exceptions.filter((exc) => exc.claimId === options.claimId);
    }

    return exceptions;
  } catch (error) {
    console.error('[configService] Error getting routing exceptions:', error);
    return [];
  }
};

/**
 * Adds a new routing exception.
 *
 * @param {Object} exceptionData - The exception data.
 * @param {string} exceptionData.claimId - The claim/expense ID (required).
 * @param {string} exceptionData.reason - The reason for the exception (required).
 * @param {string} [exceptionData.details=''] - Additional details.
 * @returns {Object} The newly created routing exception.
 * @throws {Error} If validation fails.
 */
export const addRoutingException = (exceptionData) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!exceptionData || !exceptionData.claimId) {
    throw new Error('Validation error: claimId is required for routing exception.');
  }

  if (!exceptionData.reason) {
    throw new Error('Validation error: reason is required for routing exception.');
  }

  const exceptions = getItem(ROUTING_EXCEPTIONS_KEY, []);
  const id = `exc-${uuidv4()}`;

  const newException = {
    id,
    claimId: exceptionData.claimId,
    reason: exceptionData.reason,
    details: exceptionData.details || '',
    resolved: false,
    resolvedBy: null,
    resolvedAt: null,
    resolutionNotes: null,
    createdBy: currentUser.id,
    createdAt: new Date().toISOString(),
  };

  exceptions.push(newException);
  const success = setItem(ROUTING_EXCEPTIONS_KEY, exceptions);
  if (!success) {
    throw new Error('Storage error: failed to persist routing exception.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'routing_exception_created',
      target: exceptionData.claimId,
      details: `Routing exception created for claim "${exceptionData.claimId}": ${exceptionData.reason}.`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for addRoutingException:', logError);
  }

  return newException;
};

/**
 * Resolves a routing exception.
 *
 * @param {string} exceptionId - The ID of the exception to resolve.
 * @param {string} [resolutionNotes=''] - Notes about the resolution.
 * @returns {Object} The resolved exception.
 * @throws {Error} If not found or user lacks permission.
 */
export const resolveException = (exceptionId, resolutionNotes = '') => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'routing_exceptions', 'delete')) {
    throw new Error('Unauthorized: insufficient permissions to resolve routing exceptions.');
  }

  if (!exceptionId) {
    throw new Error('Validation error: exceptionId is required.');
  }

  const exceptions = getItem(ROUTING_EXCEPTIONS_KEY, []);
  const index = exceptions.findIndex((exc) => exc.id === exceptionId);
  if (index === -1) {
    throw new Error(`Not found: routing exception with id "${exceptionId}" does not exist.`);
  }

  if (exceptions[index].resolved) {
    throw new Error(`Conflict: routing exception "${exceptionId}" is already resolved.`);
  }

  exceptions[index] = {
    ...exceptions[index],
    resolved: true,
    resolvedBy: currentUser.id,
    resolvedAt: new Date().toISOString(),
    resolutionNotes: resolutionNotes || '',
    updatedAt: new Date().toISOString(),
  };

  const success = setItem(ROUTING_EXCEPTIONS_KEY, exceptions);
  if (!success) {
    throw new Error('Storage error: failed to persist routing exception resolution.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'routing_exception_resolved',
      target: exceptions[index].claimId,
      details: `Routing exception "${exceptionId}" resolved for claim "${exceptions[index].claimId}".${resolutionNotes ? ` Notes: ${resolutionNotes}` : ''}`,
      previousStatus: null,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[configService] Failed to write audit log for resolveException:', logError);
  }

  return exceptions[index];
};

// ---------------------------------------------------------------------------
// Initialization helpers
// ---------------------------------------------------------------------------

/**
 * Initializes config data in localStorage if not already present.
 * Seeds policy rules and approval routing from mock data if empty.
 *
 * @returns {boolean} true if initialization succeeded.
 */
export const initializeConfigData = () => {
  try {
    // Seed policy rules if not present
    const existingRules = getItem(POLICY_RULES_KEY, null);
    if (existingRules === null) {
      // Import mock data lazily to avoid circular deps at module level
      const { MOCK_POLICY_RULES } = require('../data/mockData.js');
      setItem(POLICY_RULES_KEY, MOCK_POLICY_RULES);
    }

    // Seed approval routing if not present
    const existingRoutes = getItem(APPROVAL_ROUTING_KEY, null);
    if (existingRoutes === null) {
      const { MOCK_APPROVAL_ROUTES } = require('../data/mockData.js');
      setItem(APPROVAL_ROUTING_KEY, MOCK_APPROVAL_ROUTES);
    }

    // Seed routing exceptions if not present
    const existingExceptions = getItem(ROUTING_EXCEPTIONS_KEY, null);
    if (existingExceptions === null) {
      setItem(ROUTING_EXCEPTIONS_KEY, []);
    }

    return true;
  } catch (error) {
    console.error('[configService] Error initializing config data:', error);
    return false;
  }
};