import React, { useState, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import CircularProgress from '@mui/material/CircularProgress';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import PersonIcon from '@mui/icons-material/Person';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import LoginIcon from '@mui/icons-material/Login';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import { useAuth } from '../contexts/AuthContext.jsx';
import { getUsers } from '../services/storageService.js';

/**
 * Pre-provisioned demo users for the login page quick-select.
 * @type {Array<{id: string, email: string, name: string, role: string}>}
 */
const getAvailableUsers = () => {
  try {
    const users = getUsers();
    if (users && users.length > 0) {
      return users.map((u) => ({
        id: u.id,
        email: u.email,
        name: `${u.firstName} ${u.lastName}`,
        role: u.role,
      }));
    }
  } catch (error) {
    console.error('[LoginPage] Error loading users:', error);
  }
  return [];
};

/**
 * LoginPage component that renders a Material UI Card with email/password
 * fields for pre-provisioned users. On successful login, sets the user in
 * AuthContext and redirects to the dashboard (or the originally intended route).
 *
 * No sign-up option is provided — only pre-provisioned demo users can log in.
 *
 * @returns {React.ReactElement}
 */
const LoginPage = () => {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState('');

  const availableUsers = React.useMemo(() => getAvailableUsers(), []);

  // Determine where to redirect after login
  const from = location.state?.from || '/dashboard';

  // If already authenticated, redirect immediately
  React.useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  /**
   * Handles the quick-select user dropdown change.
   * Populates the email field with the selected user's email.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleUserSelect = useCallback((event) => {
    const userId = event.target.value;
    setSelectedUser(userId);
    setError('');

    if (userId) {
      const user = availableUsers.find((u) => u.id === userId);
      if (user) {
        setEmail(user.email);
        setPassword('demo');
      }
    } else {
      setEmail('');
      setPassword('');
    }
  }, [availableUsers]);

  /**
   * Handles email input change.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handleEmailChange = useCallback((event) => {
    setEmail(event.target.value);
    setError('');
    setSelectedUser('');
  }, []);

  /**
   * Handles password input change.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} event - The change event.
   */
  const handlePasswordChange = useCallback((event) => {
    setPassword(event.target.value);
    setError('');
  }, []);

  /**
   * Toggles password visibility.
   */
  const handleTogglePasswordVisibility = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  /**
   * Handles form submission. Validates input, attempts login via AuthContext,
   * and redirects on success or displays an error on failure.
   *
   * @param {React.FormEvent<HTMLFormElement>} event - The form submit event.
   */
  const handleSubmit = useCallback(async (event) => {
    event.preventDefault();
    setError('');

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError('Please enter an email address or select a user.');
      return;
    }

    setLoading(true);

    try {
      // Simulate a brief delay for realistic UX
      await new Promise((resolve) => setTimeout(resolve, 300));

      const result = login(trimmedEmail);

      if (result.success) {
        navigate(from, { replace: true });
      } else {
        setError(result.message || 'Invalid credentials. Please try again.');
      }
    } catch (err) {
      console.error('[LoginPage] Login error:', err);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [email, login, navigate, from]);

  /**
   * Handles keydown on the form to submit on Enter.
   *
   * @param {React.KeyboardEvent} event - The keyboard event.
   */
  const handleKeyDown = useCallback((event) => {
    if (event.key === 'Enter' && !loading) {
      handleSubmit(event);
    }
  }, [handleSubmit, loading]);

  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '100vh',
        backgroundColor: 'background.default',
        p: 2,
      }}
    >
      <Card
        elevation={3}
        sx={{
          maxWidth: 440,
          width: '100%',
          borderRadius: 3,
        }}
      >
        <CardContent sx={{ p: 4 }}>
          {/* Logo / Header */}
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              mb: 3,
            }}
          >
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                backgroundColor: 'primary.main',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mb: 2,
              }}
            >
              <AccountBalanceWalletIcon sx={{ fontSize: 32, color: 'white' }} />
            </Box>
            <Typography variant="h4" component="h1" gutterBottom sx={{ fontWeight: 700 }}>
              Expense Tracker
            </Typography>
            <Typography variant="body2" color="text.secondary" textAlign="center">
              Sign in with a pre-provisioned demo account to continue.
            </Typography>
          </Box>

          {/* Error Alert */}
          {error && (
            <Alert
              severity="error"
              sx={{ mb: 2 }}
              onClose={() => setError('')}
              aria-live="assertive"
            >
              {error}
            </Alert>
          )}

          {/* Login Form */}
          <Box
            component="form"
            onSubmit={handleSubmit}
            noValidate
            sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            {/* Quick Select User */}
            {availableUsers.length > 0 && (
              <TextField
                select
                label="Quick Select User"
                value={selectedUser}
                onChange={handleUserSelect}
                fullWidth
                size="small"
                disabled={loading}
                aria-label="Quick select a demo user"
                helperText="Select a demo user to auto-fill credentials"
              >
                <MenuItem value="">
                  <em>— Select a user —</em>
                </MenuItem>
                {availableUsers.map((user) => (
                  <MenuItem key={user.id} value={user.id}>
                    {user.name} ({user.role})
                  </MenuItem>
                ))}
              </TextField>
            )}

            {/* Email Field */}
            <TextField
              label="Email Address"
              type="email"
              value={email}
              onChange={handleEmailChange}
              onKeyDown={handleKeyDown}
              fullWidth
              required
              disabled={loading}
              autoComplete="email"
              autoFocus
              placeholder="e.g. john.doe@company.com"
              aria-label="Email address"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <PersonIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              }}
            />

            {/* Password Field */}
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={handlePasswordChange}
              onKeyDown={handleKeyDown}
              fullWidth
              required
              disabled={loading}
              autoComplete="current-password"
              placeholder="Any password (demo mode)"
              aria-label="Password"
              helperText="Password is not validated in demo mode"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <LockOutlinedIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={handleTogglePasswordVisibility}
                      edge="end"
                      size="small"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      disabled={loading}
                    >
                      {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            {/* Login Button */}
            <Button
              type="submit"
              variant="contained"
              color="primary"
              fullWidth
              size="large"
              disabled={loading || !email.trim()}
              startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <LoginIcon />}
              aria-label="Sign in"
              sx={{
                mt: 1,
                py: 1.25,
                fontWeight: 600,
                fontSize: '1rem',
              }}
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </Box>

          {/* Footer Info */}
          <Box sx={{ mt: 3, textAlign: 'center' }}>
            <Typography variant="caption" color="text.secondary">
              This is a demo application. No real authentication is performed.
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default LoginPage;