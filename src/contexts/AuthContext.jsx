import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  getCurrentUser,
  setCurrentUser,
  getUsers,
  getItem,
  removeItem,
} from '../services/storageService.js';
import { initializeStorage } from '../services/storageService.js';
import { LOCAL_STORAGE_KEYS } from '../constants.js';

/**
 * @typedef {Object} AuthContextValue
 * @property {Object|null} user - The currently authenticated user object.
 * @property {string|null} role - The current user's role string.
 * @property {boolean} isAuthenticated - Whether a user is currently logged in.
 * @property {boolean} loading - Whether the auth state is still being initialized.
 * @property {function} login - Logs in a user by email or user ID.
 * @property {function} logout - Logs out the current user.
 * @property {function} switchUser - Switches to a different user by user ID.
 * @property {function} updateUser - Updates the current user's profile fields.
 */

const AuthContext = createContext(null);

/**
 * Custom hook to access the AuthContext value.
 *
 * @returns {AuthContextValue} The auth context value.
 * @throws {Error} If used outside of an AuthProvider.
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
};

/**
 * AuthProvider component that wraps the application and provides
 * authentication state and functions to all child components.
 *
 * On mount, it initializes storage (seeding mock data if needed)
 * and restores the current user session from localStorage.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children - Child components.
 * @returns {React.ReactElement}
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize storage and restore session on mount
  useEffect(() => {
    try {
      initializeStorage();
      const storedUser = getCurrentUser();
      if (storedUser && storedUser.id) {
        setUser(storedUser);
      }
    } catch (error) {
      console.error('[AuthContext] Error initializing auth state:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Logs in a user by email or user ID.
   *
   * @param {string} identifier - The user's email address or user ID.
   * @returns {{ success: boolean, user: Object|null, message: string }}
   */
  const login = useCallback((identifier) => {
    if (!identifier) {
      return { success: false, user: null, message: 'Email or user ID is required.' };
    }

    try {
      const users = getUsers();
      if (!users || users.length === 0) {
        return { success: false, user: null, message: 'No users available. Please reset the application.' };
      }

      const trimmedIdentifier = identifier.trim().toLowerCase();
      const matchedUser = users.find(
        (u) =>
          u.id === identifier ||
          (u.email && u.email.toLowerCase() === trimmedIdentifier),
      );

      if (!matchedUser) {
        return { success: false, user: null, message: `No user found with identifier "${identifier}".` };
      }

      setCurrentUser(matchedUser);
      setUser(matchedUser);

      return {
        success: true,
        user: matchedUser,
        message: `Logged in as ${matchedUser.firstName} ${matchedUser.lastName}.`,
      };
    } catch (error) {
      console.error('[AuthContext] Error during login:', error);
      return { success: false, user: null, message: `Login failed: ${error.message}` };
    }
  }, []);

  /**
   * Logs out the current user by clearing the session from state
   * and localStorage.
   *
   * @returns {{ success: boolean, message: string }}
   */
  const logout = useCallback(() => {
    try {
      removeItem(LOCAL_STORAGE_KEYS.USER);
      setUser(null);
      return { success: true, message: 'Logged out successfully.' };
    } catch (error) {
      console.error('[AuthContext] Error during logout:', error);
      return { success: false, message: `Logout failed: ${error.message}` };
    }
  }, []);

  /**
   * Switches to a different user by user ID.
   * Convenience wrapper around login that accepts a user ID directly.
   *
   * @param {string} userId - The user ID to switch to.
   * @returns {{ success: boolean, user: Object|null, message: string }}
   */
  const switchUser = useCallback((userId) => {
    if (!userId) {
      return { success: false, user: null, message: 'User ID is required.' };
    }

    return login(userId);
  }, [login]);

  /**
   * Updates the current user's profile fields in both state and localStorage.
   * Only non-protected fields can be updated (id and role are protected).
   *
   * @param {Object} updates - The fields to update on the user object.
   * @returns {{ success: boolean, user: Object|null, message: string }}
   */
  const updateUser = useCallback((updates) => {
    if (!updates || typeof updates !== 'object') {
      return { success: false, user: null, message: 'Updates object is required.' };
    }

    if (!user) {
      return { success: false, user: null, message: 'No user is currently logged in.' };
    }

    try {
      // Prevent changing protected fields
      const protectedFields = ['id', 'role', 'createdAt'];
      const sanitizedUpdates = {};
      Object.keys(updates).forEach((key) => {
        if (!protectedFields.includes(key)) {
          sanitizedUpdates[key] = updates[key];
        }
      });

      const updatedUser = {
        ...user,
        ...sanitizedUpdates,
        updatedAt: new Date().toISOString(),
      };

      setCurrentUser(updatedUser);
      setUser(updatedUser);

      return {
        success: true,
        user: updatedUser,
        message: 'User profile updated successfully.',
      };
    } catch (error) {
      console.error('[AuthContext] Error updating user:', error);
      return { success: false, user: null, message: `Update failed: ${error.message}` };
    }
  }, [user]);

  const isAuthenticated = !!user;
  const role = user ? user.role : null;

  const contextValue = useMemo(
    () => ({
      user,
      role,
      isAuthenticated,
      loading,
      login,
      logout,
      switchUser,
      updateUser,
    }),
    [user, role, isAuthenticated, loading, login, logout, switchUser, updateUser],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

AuthProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

export default AuthContext;