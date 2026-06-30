/**
 * LocalStorage abstraction layer for Enterprise Expense Tracker
 *
 * Provides JSON serialization/deserialization, quota checking,
 * data versioning, initialization from mock data on first load,
 * and error handling for storage full scenarios.
 */

import { LOCAL_STORAGE_KEYS } from '../constants.js';
import {
  MOCK_USERS,
  MOCK_EXPENSES,
  MOCK_CATEGORIES,
  MOCK_AUDIT_LOG,
  MOCK_COMMENTS,
  MOCK_NOTIFICATIONS,
  MOCK_BUDGETS,
  MOCK_SETTINGS,
} from '../data/mockData.js';

/**
 * Current data schema version. Increment when the shape of stored data changes.
 * @type {number}
 */
const DATA_VERSION = 1;

/**
 * Key used to persist the data version in localStorage
 * @type {string}
 */
const VERSION_KEY = 'eet_data_version';

/**
 * Key used to track whether initial seeding has occurred
 * @type {string}
 */
const INITIALIZED_KEY = 'eet_initialized';

/**
 * Safely retrieves and JSON-parses a value from localStorage.
 *
 * @param {string} key - The localStorage key to read.
 * @param {*} [defaultValue=null] - Value returned when the key does not exist
 *   or the stored JSON is unparseable.
 * @returns {*} The parsed value, or `defaultValue` on miss / error.
 */
export const getItem = (key, defaultValue = null) => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return defaultValue;
    }
    return JSON.parse(raw);
  } catch (error) {
    console.error(`[storageService] Error reading key "${key}":`, error);
    return defaultValue;
  }
};

/**
 * JSON-serializes a value and writes it to localStorage.
 *
 * @param {string} key - The localStorage key to write.
 * @param {*} value - Any JSON-serializable value.
 * @returns {boolean} `true` if the write succeeded, `false` otherwise
 *   (e.g. quota exceeded).
 */
export const setItem = (key, value) => {
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
    return true;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      console.error(
        `[storageService] Storage quota exceeded while writing key "${key}".`,
      );
    } else {
      console.error(`[storageService] Error writing key "${key}":`, error);
    }
    return false;
  }
};

/**
 * Removes a single key from localStorage.
 *
 * @param {string} key - The localStorage key to remove.
 * @returns {boolean} `true` if the removal succeeded.
 */
export const removeItem = (key) => {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.error(`[storageService] Error removing key "${key}":`, error);
    return false;
  }
};

/**
 * Removes all application-specific keys from localStorage.
 *
 * @returns {boolean} `true` if all removals succeeded.
 */
export const clearAll = () => {
  try {
    const allKeys = [
      ...Object.values(LOCAL_STORAGE_KEYS),
      VERSION_KEY,
      INITIALIZED_KEY,
    ];
    allKeys.forEach((key) => {
      localStorage.removeItem(key);
    });
    return true;
  } catch (error) {
    console.error('[storageService] Error clearing storage:', error);
    return false;
  }
};

/**
 * Determines whether an error is a QuotaExceededError (storage full).
 *
 * @param {Error} error
 * @returns {boolean}
 */
export const isQuotaExceededError = (error) => {
  if (error instanceof DOMException) {
    // Most modern browsers
    if (error.code === 22 || error.code === 1014) {
      return true;
    }
    // Name-based check
    if (
      error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    ) {
      return true;
    }
  }
  return false;
};

/**
 * Estimates the total bytes currently used by all application keys in
 * localStorage.
 *
 * @returns {number} Approximate byte count.
 */
export const getStorageUsage = () => {
  try {
    let total = 0;
    const appKeys = Object.values(LOCAL_STORAGE_KEYS);
    appKeys.forEach((key) => {
      const value = localStorage.getItem(key);
      if (value !== null) {
        // Each JS char is roughly 2 bytes in UTF-16
        total += (key.length + value.length) * 2;
      }
    });
    return total;
  } catch (error) {
    console.error('[storageService] Error calculating storage usage:', error);
    return 0;
  }
};

/**
 * Checks whether localStorage is available and writable.
 *
 * @returns {boolean}
 */
export const isStorageAvailable = () => {
  const testKey = '__eet_storage_test__';
  try {
    localStorage.setItem(testKey, 'test');
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
};

/**
 * Returns the persisted data version, or `0` if none is stored.
 *
 * @returns {number}
 */
export const getDataVersion = () => {
  return getItem(VERSION_KEY, 0);
};

/**
 * Persists the current data version number.
 *
 * @returns {boolean}
 */
export const setDataVersion = () => {
  return setItem(VERSION_KEY, DATA_VERSION);
};

/**
 * Runs any necessary migrations when the stored data version is older than
 * the current `DATA_VERSION`.
 *
 * @returns {boolean} `true` if migration succeeded or was unnecessary.
 */
export const migrateData = () => {
  const storedVersion = getDataVersion();

  if (storedVersion >= DATA_VERSION) {
    return true;
  }

  try {
    // Version 0 → 1: initial schema, nothing to transform.
    // Future migrations can be added here as additional version checks.

    setDataVersion();
    return true;
  } catch (error) {
    console.error('[storageService] Data migration failed:', error);
    return false;
  }
};

/**
 * Seeds localStorage with mock/demo data.  Called only on first load
 * (when the `INITIALIZED_KEY` flag is absent).
 *
 * @returns {boolean} `true` if seeding succeeded.
 */
export const seedMockData = () => {
  try {
    setItem(LOCAL_STORAGE_KEYS.USERS, MOCK_USERS);
    setItem(LOCAL_STORAGE_KEYS.EXPENSES, MOCK_EXPENSES);
    setItem(LOCAL_STORAGE_KEYS.CATEGORIES, MOCK_CATEGORIES);
    setItem(LOCAL_STORAGE_KEYS.AUDIT_LOG, MOCK_AUDIT_LOG);
    setItem(LOCAL_STORAGE_KEYS.COMMENTS, MOCK_COMMENTS);
    setItem(LOCAL_STORAGE_KEYS.NOTIFICATIONS, MOCK_NOTIFICATIONS);
    setItem(LOCAL_STORAGE_KEYS.BUDGETS, MOCK_BUDGETS);
    setItem(LOCAL_STORAGE_KEYS.SETTINGS, MOCK_SETTINGS);
    setItem(LOCAL_STORAGE_KEYS.ATTACHMENTS, []);

    // Default logged-in user (first employee)
    setItem(LOCAL_STORAGE_KEYS.USER, MOCK_USERS[0]);

    return true;
  } catch (error) {
    console.error('[storageService] Error seeding mock data:', error);
    return false;
  }
};

/**
 * Initializes the storage layer.
 *
 * 1. Verifies localStorage is available.
 * 2. On first load, seeds mock data and sets the version flag.
 * 3. On subsequent loads, runs any pending data migrations.
 *
 * @returns {boolean} `true` if initialization completed successfully.
 */
export const initializeStorage = () => {
  if (!isStorageAvailable()) {
    console.error(
      '[storageService] localStorage is not available. The application may not function correctly.',
    );
    return false;
  }

  const initialized = getItem(INITIALIZED_KEY, false);

  if (!initialized) {
    const seeded = seedMockData();
    if (!seeded) {
      return false;
    }
    setItem(INITIALIZED_KEY, true);
    setDataVersion();
    return true;
  }

  // Already initialized — run migrations if needed
  return migrateData();
};

/**
 * Resets the application data back to the original mock/seed state.
 * Useful for demo resets or troubleshooting.
 *
 * @returns {boolean} `true` if the reset succeeded.
 */
export const resetStorage = () => {
  const cleared = clearAll();
  if (!cleared) {
    return false;
  }
  return initializeStorage();
};

/**
 * Convenience: retrieves the list of expenses from storage.
 *
 * @returns {Array<Object>}
 */
export const getExpenses = () => {
  return getItem(LOCAL_STORAGE_KEYS.EXPENSES, []);
};

/**
 * Convenience: persists the full expenses array.
 *
 * @param {Array<Object>} expenses
 * @returns {boolean}
 */
export const setExpenses = (expenses) => {
  return setItem(LOCAL_STORAGE_KEYS.EXPENSES, expenses);
};

/**
 * Convenience: retrieves the current user object.
 *
 * @returns {Object|null}
 */
export const getCurrentUser = () => {
  return getItem(LOCAL_STORAGE_KEYS.USER, null);
};

/**
 * Convenience: persists the current user object.
 *
 * @param {Object} user
 * @returns {boolean}
 */
export const setCurrentUser = (user) => {
  return setItem(LOCAL_STORAGE_KEYS.USER, user);
};

/**
 * Convenience: retrieves all users.
 *
 * @returns {Array<Object>}
 */
export const getUsers = () => {
  return getItem(LOCAL_STORAGE_KEYS.USERS, []);
};

/**
 * Convenience: retrieves application settings.
 *
 * @returns {Object}
 */
export const getSettings = () => {
  return getItem(LOCAL_STORAGE_KEYS.SETTINGS, {});
};

/**
 * Convenience: persists application settings.
 *
 * @param {Object} settings
 * @returns {boolean}
 */
export const setSettings = (settings) => {
  return setItem(LOCAL_STORAGE_KEYS.SETTINGS, settings);
};

/**
 * Convenience: retrieves notifications.
 *
 * @returns {Array<Object>}
 */
export const getNotifications = () => {
  return getItem(LOCAL_STORAGE_KEYS.NOTIFICATIONS, []);
};

/**
 * Convenience: persists notifications.
 *
 * @param {Array<Object>} notifications
 * @returns {boolean}
 */
export const setNotifications = (notifications) => {
  return setItem(LOCAL_STORAGE_KEYS.NOTIFICATIONS, notifications);
};

/**
 * Convenience: retrieves the audit log.
 *
 * @returns {Array<Object>}
 */
export const getAuditLog = () => {
  return getItem(LOCAL_STORAGE_KEYS.AUDIT_LOG, []);
};

/**
 * Convenience: persists the audit log.
 *
 * @param {Array<Object>} auditLog
 * @returns {boolean}
 */
export const setAuditLog = (auditLog) => {
  return setItem(LOCAL_STORAGE_KEYS.AUDIT_LOG, auditLog);
};

/**
 * Convenience: retrieves comments.
 *
 * @returns {Array<Object>}
 */
export const getComments = () => {
  return getItem(LOCAL_STORAGE_KEYS.COMMENTS, []);
};

/**
 * Convenience: persists comments.
 *
 * @param {Array<Object>} comments
 * @returns {boolean}
 */
export const setComments = (comments) => {
  return setItem(LOCAL_STORAGE_KEYS.COMMENTS, comments);
};

/**
 * Convenience: retrieves budgets.
 *
 * @returns {Array<Object>}
 */
export const getBudgets = () => {
  return getItem(LOCAL_STORAGE_KEYS.BUDGETS, []);
};

/**
 * Convenience: persists budgets.
 *
 * @param {Array<Object>} budgets
 * @returns {boolean}
 */
export const setBudgets = (budgets) => {
  return setItem(LOCAL_STORAGE_KEYS.BUDGETS, budgets);
};

/**
 * Convenience: retrieves categories.
 *
 * @returns {Array<Object>}
 */
export const getCategories = () => {
  return getItem(LOCAL_STORAGE_KEYS.CATEGORIES, []);
};

/**
 * Convenience: persists categories.
 *
 * @param {Array<Object>} categories
 * @returns {boolean}
 */
export const setCategories = (categories) => {
  return setItem(LOCAL_STORAGE_KEYS.CATEGORIES, categories);
};

/**
 * Convenience: retrieves attachments metadata.
 *
 * @returns {Array<Object>}
 */
export const getAttachments = () => {
  return getItem(LOCAL_STORAGE_KEYS.ATTACHMENTS, []);
};

/**
 * Convenience: persists attachments metadata.
 *
 * @param {Array<Object>} attachments
 * @returns {boolean}
 */
export const setAttachments = (attachments) => {
  return setItem(LOCAL_STORAGE_KEYS.ATTACHMENTS, attachments);
};