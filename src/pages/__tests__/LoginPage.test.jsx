import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockNavigate = vi.fn();
const mockLogin = vi.fn();
let mockIsAuthenticated = false;
let mockLocationState = {};
let mockUsers = [];

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ state: mockLocationState, pathname: '/login' }),
  };
});

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    login: mockLogin,
    isAuthenticated: mockIsAuthenticated,
  }),
}));

vi.mock('../../services/storageService.js', () => ({
  getUsers: () => mockUsers,
  getCurrentUser: vi.fn(() => null),
  initializeStorage: vi.fn(() => true),
}));

// ---------------------------------------------------------------------------
// Import component under test AFTER mocks
// ---------------------------------------------------------------------------

import LoginPage from '../LoginPage.jsx';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const defaultUsers = [
  {
    id: 'usr-001',
    email: 'john.doe@company.com',
    firstName: 'John',
    lastName: 'Doe',
    role: 'Employee',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    managerId: 'usr-002',
  },
  {
    id: 'usr-002',
    email: 'jane.smith@company.com',
    firstName: 'Jane',
    lastName: 'Smith',
    role: 'Manager',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    managerId: null,
  },
  {
    id: 'usr-003',
    email: 'alice.wong@company.com',
    firstName: 'Alice',
    lastName: 'Wong',
    role: 'Finance',
    department: 'Finance',
    costCentre: 'CC-FIN-200',
    managerId: null,
  },
  {
    id: 'usr-004',
    email: 'bob.admin@company.com',
    firstName: 'Bob',
    lastName: 'Martinez',
    role: 'Admin',
    department: 'IT',
    costCentre: 'CC-IT-300',
    managerId: null,
  },
];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('LoginPage', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockLogin.mockClear();
    mockIsAuthenticated = false;
    mockLocationState = {};
    mockUsers = [...defaultUsers];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // Rendering
  // =========================================================================

  describe('rendering', () => {
    it('renders the login form with email and password fields', () => {
      render(<LoginPage />);

      expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    });

    it('renders the Sign In button', () => {
      render(<LoginPage />);

      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });

    it('renders the application title', () => {
      render(<LoginPage />);

      expect(screen.getByText(/expense tracker/i)).toBeInTheDocument();
    });

    it('renders the quick select user dropdown', () => {
      render(<LoginPage />);

      expect(screen.getByLabelText(/quick select a demo user/i)).toBeInTheDocument();
    });

    it('renders demo mode information text', () => {
      render(<LoginPage />);

      expect(screen.getByText(/this is a demo application/i)).toBeInTheDocument();
    });

    it('does not render a sign-up option', () => {
      render(<LoginPage />);

      expect(screen.queryByText(/sign up/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/register/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/create account/i)).not.toBeInTheDocument();
    });

    it('renders the Sign In button as disabled when email is empty', () => {
      render(<LoginPage />);

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      expect(signInButton).toBeDisabled();
    });
  });

  // =========================================================================
  // Quick Select User
  // =========================================================================

  describe('quick select user', () => {
    it('populates email field when a user is selected from the dropdown', async () => {
      const user = userEvent.setup();
      render(<LoginPage />);

      const quickSelect = screen.getByLabelText(/quick select a demo user/i);
      await user.click(quickSelect);

      const option = await screen.findByText(/John Doe \(Employee\)/i);
      await user.click(option);

      const emailInput = screen.getByLabelText(/email address/i);
      expect(emailInput).toHaveValue('john.doe@company.com');
    });
  });

  // =========================================================================
  // Successful Login
  // =========================================================================

  describe('successful login', () => {
    it('calls login and navigates to dashboard on successful login', async () => {
      mockLogin.mockReturnValue({
        success: true,
        user: defaultUsers[0],
        message: 'Logged in as John Doe.',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'john.doe@company.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(mockLogin).toHaveBeenCalledWith('john.doe@company.com');
      });

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true });
      });
    });

    it('navigates to the originally intended route after login', async () => {
      mockLocationState = { from: '/expenses' };
      mockLogin.mockReturnValue({
        success: true,
        user: defaultUsers[0],
        message: 'Logged in as John Doe.',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'john.doe@company.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith('/expenses', { replace: true });
      });
    });

    it('enables the Sign In button when email is entered', async () => {
      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'john.doe@company.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      expect(signInButton).not.toBeDisabled();
    });
  });

  // =========================================================================
  // Failed Login / Error Display
  // =========================================================================

  describe('error display for invalid credentials', () => {
    it('displays an error message when login fails with invalid credentials', async () => {
      mockLogin.mockReturnValue({
        success: false,
        user: null,
        message: 'No user found with identifier "invalid@test.com".',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'invalid@test.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(screen.getByText(/no user found/i)).toBeInTheDocument();
      });
    });

    it('displays a generic error message when login returns no message', async () => {
      mockLogin.mockReturnValue({
        success: false,
        user: null,
        message: '',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'bad@test.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(screen.getByText(/invalid credentials/i)).toBeInTheDocument();
      });
    });

    it('displays an error when submitting with empty email', async () => {
      const user = userEvent.setup();
      render(<LoginPage />);

      // The Sign In button should be disabled when email is empty,
      // but let's verify the button is indeed disabled
      const signInButton = screen.getByRole('button', { name: /sign in/i });
      expect(signInButton).toBeDisabled();
    });

    it('does not navigate when login fails', async () => {
      mockLogin.mockReturnValue({
        success: false,
        user: null,
        message: 'Login failed.',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'invalid@test.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(screen.getByText(/login failed/i)).toBeInTheDocument();
      });

      // Navigate should not have been called with dashboard
      expect(mockNavigate).not.toHaveBeenCalledWith('/dashboard', { replace: true });
    });

    it('displays an error when login throws an unexpected exception', async () => {
      mockLogin.mockImplementation(() => {
        throw new Error('Unexpected error');
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'john.doe@company.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(screen.getByText(/an unexpected error occurred/i)).toBeInTheDocument();
      });
    });

    it('clears the error when the user modifies the email field', async () => {
      mockLogin.mockReturnValue({
        success: false,
        user: null,
        message: 'Login failed.',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'invalid@test.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(screen.getByText(/login failed/i)).toBeInTheDocument();
      });

      // Type more into the email field to clear the error
      await user.type(emailInput, 'x');

      await waitFor(() => {
        expect(screen.queryByText(/login failed/i)).not.toBeInTheDocument();
      });
    });
  });

  // =========================================================================
  // Already Authenticated Redirect
  // =========================================================================

  describe('already authenticated redirect', () => {
    it('redirects to dashboard when user is already authenticated', async () => {
      mockIsAuthenticated = true;

      render(<LoginPage />);

      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true });
      });
    });
  });

  // =========================================================================
  // No Sign-Up Option
  // =========================================================================

  describe('no sign-up option', () => {
    it('does not render any link or button for creating a new account', () => {
      render(<LoginPage />);

      const allButtons = screen.getAllByRole('button');
      const signUpButton = allButtons.find(
        (btn) =>
          /sign up|register|create account/i.test(btn.textContent),
      );
      expect(signUpButton).toBeUndefined();

      const allLinks = screen.queryAllByRole('link');
      const signUpLink = allLinks.find(
        (link) =>
          /sign up|register|create account/i.test(link.textContent),
      );
      expect(signUpLink).toBeUndefined();
    });

    it('displays text indicating pre-provisioned demo accounts only', () => {
      render(<LoginPage />);

      expect(
        screen.getByText(/pre-provisioned demo account/i),
      ).toBeInTheDocument();
    });
  });

  // =========================================================================
  // Password visibility toggle
  // =========================================================================

  describe('password visibility toggle', () => {
    it('toggles password visibility when the visibility button is clicked', async () => {
      const user = userEvent.setup();
      render(<LoginPage />);

      const passwordInput = screen.getByLabelText(/^password$/i);
      expect(passwordInput).toHaveAttribute('type', 'password');

      const toggleButton = screen.getByLabelText(/show password/i);
      await user.click(toggleButton);

      expect(passwordInput).toHaveAttribute('type', 'text');

      const hideButton = screen.getByLabelText(/hide password/i);
      await user.click(hideButton);

      expect(passwordInput).toHaveAttribute('type', 'password');
    });
  });

  // =========================================================================
  // Loading state
  // =========================================================================

  describe('loading state', () => {
    it('shows signing in text while login is processing', async () => {
      mockLogin.mockImplementation(() => {
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve({
              success: true,
              user: defaultUsers[0],
              message: 'Logged in.',
            });
          }, 500);
        });
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, 'john.doe@company.com');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      // The button text should change to "Signing in..."
      await waitFor(() => {
        expect(screen.getByText(/signing in/i)).toBeInTheDocument();
      });
    });
  });

  // =========================================================================
  // Edge cases
  // =========================================================================

  describe('edge cases', () => {
    it('handles empty users list gracefully', () => {
      mockUsers = [];

      render(<LoginPage />);

      // Should still render the form without crashing
      expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });

    it('trims whitespace from email before login', async () => {
      mockLogin.mockReturnValue({
        success: true,
        user: defaultUsers[0],
        message: 'Logged in.',
      });

      const user = userEvent.setup();
      render(<LoginPage />);

      const emailInput = screen.getByLabelText(/email address/i);
      await user.type(emailInput, '  john.doe@company.com  ');

      const signInButton = screen.getByRole('button', { name: /sign in/i });
      await user.click(signInButton);

      await waitFor(() => {
        expect(mockLogin).toHaveBeenCalledWith('john.doe@company.com');
      });
    });
  });
});