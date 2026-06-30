import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import RefreshIcon from '@mui/icons-material/Refresh';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import dayjs from 'dayjs';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import FilterBar from '../../components/common/FilterBar.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  getMetrics,
  getUserMetrics,
  refreshCache,
  getDistinctDepartments,
  getDistinctCostCentres,
} from '../../services/dashboardService.js';
import { DATE_FORMATS, USER_ROLES, STATUS_COLORS } from '../../constants.js';

/**
 * Color palette for chart segments.
 * @type {string[]}
 */
const CHART_COLORS = [
  '#1976d2',
  '#2e7d32',
  '#ed6c02',
  '#9c27b0',
  '#0288d1',
  '#d32f2f',
  '#388e3c',
  '#ff9800',
  '#7b1fa2',
  '#01579b',
  '#c62828',
  '#e65100',
  '#4caf50',
];

/**
 * Formats a currency amount to a display string.
 *
 * @param {number} amount - The amount to format.
 * @param {string} [currency='USD'] - The currency code.
 * @returns {string} Formatted amount string.
 */
const formatAmount = (amount, currency = 'USD') => {
  if (amount === null || amount === undefined) {
    return '$0.00';
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `$${Math.round(amount).toLocaleString()}`;
  }
};

/**
 * Formats a currency amount with decimals.
 *
 * @param {number} amount - The amount to format.
 * @returns {string} Formatted amount string.
 */
const formatAmountFull = (amount) => {
  if (amount === null || amount === undefined) {
    return '$0.00';
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
};

/**
 * Custom tooltip for Recharts charts.
 *
 * @param {Object} props - Tooltip props from Recharts.
 * @returns {React.ReactElement|null}
 */
const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <Paper elevation={3} sx={{ p: 1.5, maxWidth: 220 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
          {label || payload[0].name}
        </Typography>
        {payload.map((entry, index) => (
          <Typography key={index} variant="caption" color="text.secondary" component="div">
            {entry.name}: {typeof entry.value === 'number' && entry.name === 'Amount'
              ? formatAmountFull(entry.value)
              : entry.value}
          </Typography>
        ))}
      </Paper>
    );
  }
  return null;
};

/**
 * Custom label renderer for pie chart.
 *
 * @param {Object} props - Label props from Recharts.
 * @returns {React.ReactElement}
 */
const renderCustomPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, name }) => {
  if (percent < 0.05) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 1.3;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text
      x={x}
      y={y}
      fill="#666"
      textAnchor={x > cx ? 'start' : 'end'}
      dominantBaseline="central"
      fontSize={11}
    >
      {`${name} (${(percent * 100).toFixed(0)}%)`}
    </text>
  );
};

/**
 * DashboardPage component that renders the main dashboard with key metrics,
 * charts, and filters.
 *
 * Role-aware: employees see their own metrics, managers see team metrics,
 * finance/admin see all metrics. Data refreshes from localStorage within
 * 15 minutes via the dashboardService cache.
 *
 * @returns {React.ReactElement}
 */
const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastRefresh, setLastRefresh] = useState(null);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [costCentreOptions, setCostCentreOptions] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    category: '',
    department: '',
    costCentre: '',
    startDate: '',
    endDate: '',
  });

  /**
   * Loads department and cost centre options for filters.
   */
  useEffect(() => {
    try {
      const depts = getDistinctDepartments();
      setDepartmentOptions(depts);
    } catch (err) {
      console.error('[DashboardPage] Error loading departments:', err);
    }

    try {
      const ccs = getDistinctCostCentres();
      setCostCentreOptions(ccs);
    } catch (err) {
      console.error('[DashboardPage] Error loading cost centres:', err);
    }
  }, []);

  /**
   * Loads dashboard metrics based on user role and filters.
   */
  const loadMetrics = useCallback(() => {
    if (!user || !user.id) {
      setMetrics(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const metricsFilters = {};

      if (filters.department) {
        metricsFilters.department = filters.department;
      }

      if (filters.costCentre) {
        metricsFilters.costCentre = filters.costCentre;
      }

      if (filters.category) {
        metricsFilters.category = filters.category;
      }

      if (filters.startDate) {
        metricsFilters.startDate = filters.startDate;
      }

      if (filters.endDate) {
        metricsFilters.endDate = filters.endDate;
      }

      let result;

      if (user.role === USER_ROLES.EMPLOYEE) {
        result = getUserMetrics(user.id, metricsFilters);
      } else if (user.role === USER_ROLES.MANAGER) {
        if (!metricsFilters.department) {
          metricsFilters.department = user.department;
        }
        result = getMetrics(metricsFilters);
      } else {
        result = getMetrics(metricsFilters);
      }

      setMetrics(result);
      setLastRefresh(new Date().toISOString());
    } catch (err) {
      console.error('[DashboardPage] Error loading metrics:', err);
      setError('Failed to load dashboard metrics. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user, filters]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  /**
   * Handles manual refresh of metrics.
   */
  const handleRefresh = useCallback(() => {
    try {
      refreshCache();
    } catch (err) {
      console.error('[DashboardPage] Error refreshing cache:', err);
    }
    loadMetrics();
  }, [loadMetrics]);

  /**
   * Handles filter changes from the FilterBar.
   *
   * @param {Object} newFilters - The updated filters object.
   */
  const handleFilterChange = useCallback((newFilters) => {
    setFilters(newFilters);
  }, []);

  /**
   * Transforms byCategory data into chart-ready format.
   */
  const categoryChartData = useMemo(() => {
    if (!metrics || !metrics.byCategory) return [];

    return Object.entries(metrics.byCategory)
      .map(([name, data]) => ({
        name: name.length > 18 ? `${name.substring(0, 16)}...` : name,
        fullName: name,
        Count: data.count,
        Amount: data.amount,
      }))
      .sort((a, b) => b.Amount - a.Amount)
      .slice(0, 10);
  }, [metrics]);

  /**
   * Transforms byStatus data into chart-ready format.
   */
  const statusChartData = useMemo(() => {
    if (!metrics || !metrics.byStatus) return [];

    return Object.entries(metrics.byStatus)
      .map(([name, data]) => ({
        name: name.length > 20 ? `${name.substring(0, 18)}...` : name,
        fullName: name,
        value: data.count,
        amount: data.amount,
        color: STATUS_COLORS[name] || '#9e9e9e',
      }))
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [metrics]);

  /**
   * Transforms byDepartment data into chart-ready format.
   */
  const departmentChartData = useMemo(() => {
    if (!metrics || !metrics.byDepartment) return [];

    return Object.entries(metrics.byDepartment)
      .map(([name, data]) => ({
        name,
        Count: data.count,
        Amount: data.amount,
      }))
      .sort((a, b) => b.Amount - a.Amount);
  }, [metrics]);

  /**
   * Determines the greeting based on user role.
   *
   * @returns {string}
   */
  const getGreeting = () => {
    if (!user) return 'Dashboard';
    const firstName = user.firstName || '';

    if (user.role === USER_ROLES.EMPLOYEE) {
      return `Welcome, ${firstName}`;
    }
    if (user.role === USER_ROLES.MANAGER) {
      return `Team Dashboard — ${firstName}`;
    }
    if (user.role === USER_ROLES.FINANCE) {
      return `Finance Dashboard — ${firstName}`;
    }
    if (user.role === USER_ROLES.ADMIN) {
      return `Admin Dashboard — ${firstName}`;
    }
    return `Dashboard — ${firstName}`;
  };

  /**
   * Returns the subtitle based on user role.
   *
   * @returns {string}
   */
  const getSubtitle = () => {
    if (!user) return '';

    if (user.role === USER_ROLES.EMPLOYEE) {
      return 'Your expense claims overview.';
    }
    if (user.role === USER_ROLES.MANAGER) {
      return `Overview of ${user.department || 'team'} expense claims.`;
    }
    if (user.role === USER_ROLES.FINANCE) {
      return 'Organization-wide expense claims overview.';
    }
    if (user.role === USER_ROLES.ADMIN) {
      return 'Organization-wide expense claims and system overview.';
    }
    return 'Expense claims overview.';
  };

  /**
   * Whether to show department-level data.
   */
  const showDepartmentData = useMemo(() => {
    if (!user) return false;
    return user.role === USER_ROLES.FINANCE || user.role === USER_ROLES.ADMIN;
  }, [user]);

  if (loading && !metrics) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '40vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1400, mx: 'auto' }}>
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 3,
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
            {getGreeting()}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {getSubtitle()}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {lastRefresh && (
            <Typography variant="caption" color="text.secondary">
              Last updated: {dayjs(lastRefresh).format(DATE_FORMATS.DISPLAY_WITH_TIME)}
            </Typography>
          )}
          <Tooltip title="Refresh data">
            <IconButton
              onClick={handleRefresh}
              size="small"
              color="primary"
              disabled={loading}
              aria-label="Refresh dashboard data"
            >
              {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Filter Bar */}
      <FilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        showSearch={false}
        showStatus={false}
        showCategory
        showDepartment={showDepartmentData}
        showCostCentre={showDepartmentData}
        showDateRange
        showAmountRange={false}
        departmentOptions={departmentOptions}
        costCentreOptions={costCentreOptions}
        collapsible
        defaultExpanded={false}
        searchPlaceholder="Search..."
      />

      {/* Metric Cards */}
      {metrics && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {/* Total Claims */}
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <Card
              elevation={1}
              sx={{
                height: '100%',
                cursor: 'pointer',
                '&:hover': { boxShadow: 3 },
                transition: 'box-shadow 0.2s ease',
              }}
              onClick={() => navigate('/expenses')}
            >
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <ReceiptLongIcon sx={{ color: 'primary.main', fontSize: 28 }} />
                  <Chip
                    label={metrics.recentClaims > 0 ? `+${metrics.recentClaims} this week` : 'This week'}
                    size="small"
                    variant="outlined"
                    sx={{ fontSize: '0.65rem', height: 20 }}
                  />
                </Box>
                <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  {metrics.totalClaims}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Total Claims
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Total Amount */}
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <Card elevation={1} sx={{ height: '100%' }}>
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <AccountBalanceWalletIcon sx={{ color: 'success.main', fontSize: 28 }} />
                  <TrendingUpIcon sx={{ color: 'text.disabled', fontSize: 18 }} />
                </Box>
                <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  {formatAmount(metrics.totalAmount)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Total Claimed
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Pending Approvals */}
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <Card
              elevation={1}
              sx={{
                height: '100%',
                cursor: user && (user.role === USER_ROLES.MANAGER || user.role === USER_ROLES.ADMIN) ? 'pointer' : 'default',
                '&:hover': user && (user.role === USER_ROLES.MANAGER || user.role === USER_ROLES.ADMIN) ? { boxShadow: 3 } : {},
                transition: 'box-shadow 0.2s ease',
                borderLeft: metrics.pendingApprovals > 0 ? '3px solid' : 'none',
                borderColor: 'warning.main',
              }}
              onClick={() => {
                if (user && (user.role === USER_ROLES.MANAGER || user.role === USER_ROLES.ADMIN)) {
                  navigate('/approvals');
                }
              }}
            >
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <PendingActionsIcon sx={{ color: 'warning.main', fontSize: 28 }} />
                  {metrics.pendingApprovals > 0 && (
                    <Chip
                      label="Action needed"
                      size="small"
                      color="warning"
                      variant="outlined"
                      sx={{ fontSize: '0.6rem', height: 18 }}
                    />
                  )}
                </Box>
                <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.2, color: metrics.pendingApprovals > 0 ? 'warning.main' : 'text.primary' }}>
                  {metrics.pendingApprovals}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Pending Approvals
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Overdue Claims */}
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <Card
              elevation={1}
              sx={{
                height: '100%',
                borderLeft: metrics.overdueClaims > 0 ? '3px solid' : 'none',
                borderColor: 'error.main',
              }}
            >
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <ErrorOutlineIcon sx={{ color: metrics.overdueClaims > 0 ? 'error.main' : 'text.disabled', fontSize: 28 }} />
                </Box>
                <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.2, color: metrics.overdueClaims > 0 ? 'error.main' : 'text.primary' }}>
                  {metrics.overdueClaims}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Overdue Claims
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Policy Exceptions */}
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <Card elevation={1} sx={{ height: '100%' }}>
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <WarningAmberIcon sx={{ color: metrics.policyExceptions > 0 ? 'warning.main' : 'text.disabled', fontSize: 28 }} />
                </Box>
                <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  {metrics.policyExceptions}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Policy Exceptions
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Finance Queue */}
          <Grid item xs={12} sm={6} md={4} lg={2}>
            <Card
              elevation={1}
              sx={{
                height: '100%',
                cursor: user && (user.role === USER_ROLES.FINANCE || user.role === USER_ROLES.ADMIN) ? 'pointer' : 'default',
                '&:hover': user && (user.role === USER_ROLES.FINANCE || user.role === USER_ROLES.ADMIN) ? { boxShadow: 3 } : {},
                transition: 'box-shadow 0.2s ease',
              }}
              onClick={() => {
                if (user && (user.role === USER_ROLES.FINANCE || user.role === USER_ROLES.ADMIN)) {
                  navigate('/reports');
                }
              }}
            >
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <AccountBalanceIcon sx={{ color: 'info.main', fontSize: 28 }} />
                  {metrics.financeQueueVolume > 0 && (
                    <ArrowForwardIcon sx={{ color: 'text.disabled', fontSize: 16 }} />
                  )}
                </Box>
                <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  {metrics.financeQueueVolume}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Finance Queue
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Summary Row */}
      {metrics && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}>
          <Chip
            label={`Reimbursed: ${formatAmount(metrics.totalReimbursed)} (${metrics.reimbursedCount})`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#388e3c', color: '#388e3c' }}
          />
          <Chip
            label={`Approved: ${metrics.approvedCount}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#2e7d32', color: '#2e7d32' }}
          />
          <Chip
            label={`Rejected: ${metrics.rejectedCount}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#d32f2f', color: '#d32f2f' }}
          />
          <Chip
            label={`Draft: ${metrics.draftCount}`}
            size="small"
            variant="outlined"
            sx={{ borderColor: '#757575', color: '#757575' }}
          />
          {metrics.clarificationCount > 0 && (
            <Chip
              label={`Clarification: ${metrics.clarificationCount}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#ff9800', color: '#ff9800' }}
            />
          )}
          {metrics.returnedCount > 0 && (
            <Chip
              label={`Returned: ${metrics.returnedCount}`}
              size="small"
              variant="outlined"
              sx={{ borderColor: '#ff9800', color: '#ff9800' }}
            />
          )}
          <Chip
            label={`Avg Claim: ${formatAmountFull(metrics.averageAmount)}`}
            size="small"
            variant="outlined"
          />
        </Box>
      )}

      {/* Charts */}
      {metrics && (
        <Grid container spacing={3}>
          {/* Claims by Category - Bar Chart */}
          <Grid item xs={12} md={showDepartmentData ? 6 : 7}>
            <Paper elevation={1} sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
                Claims by Category
              </Typography>
              {categoryChartData.length === 0 ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
                  <Typography variant="body2" color="text.secondary">
                    No category data available.
                  </Typography>
                </Box>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart
                    data={categoryChartData}
                    margin={{ top: 5, right: 20, left: 10, bottom: 60 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11 }}
                      angle={-35}
                      textAnchor="end"
                      height={80}
                      interval={0}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11 }}
                      label={{ value: 'Count', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                      label={{ value: 'Amount', angle: 90, position: 'insideRight', style: { fontSize: 11 } }}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="left" dataKey="Count" fill="#1976d2" radius={[4, 4, 0, 0]} barSize={20} />
                    <Bar yAxisId="right" dataKey="Amount" fill="#4caf50" radius={[4, 4, 0, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Paper>
          </Grid>

          {/* Claims by Status - Pie Chart */}
          <Grid item xs={12} md={showDepartmentData ? 6 : 5}>
            <Paper elevation={1} sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
                Claims by Status
              </Typography>
              {statusChartData.length === 0 ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
                  <Typography variant="body2" color="text.secondary">
                    No status data available.
                  </Typography>
                </Box>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <PieChart>
                    <Pie
                      data={statusChartData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={renderCustomPieLabel}
                      outerRadius={100}
                      innerRadius={40}
                      dataKey="value"
                      paddingAngle={2}
                    >
                      {statusChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      formatter={(value, name, props) => {
                        const item = props.payload;
                        return [
                          `${value} claims (${formatAmountFull(item.amount)})`,
                          item.fullName,
                        ];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}

              {/* Status Legend */}
              {statusChartData.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1, justifyContent: 'center' }}>
                  {statusChartData.map((item, index) => (
                    <Chip
                      key={index}
                      label={`${item.fullName}: ${item.value}`}
                      size="small"
                      sx={{
                        fontSize: '0.65rem',
                        height: 20,
                        backgroundColor: `${item.color}18`,
                        color: item.color,
                        borderColor: item.color,
                        border: '1px solid',
                      }}
                    />
                  ))}
                </Box>
              )}
            </Paper>
          </Grid>

          {/* Claims by Department - Bar Chart (Finance/Admin only) */}
          {showDepartmentData && departmentChartData.length > 0 && (
            <Grid item xs={12}>
              <Paper elevation={1} sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 500 }}>
                  Claims by Department
                </Typography>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart
                    data={departmentChartData}
                    margin={{ top: 5, right: 20, left: 10, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12 }}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11 }}
                      label={{ value: 'Count', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                      label={{ value: 'Amount', angle: 90, position: 'insideRight', style: { fontSize: 11 } }}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="left" dataKey="Count" fill="#0288d1" radius={[4, 4, 0, 0]} barSize={30} />
                    <Bar yAxisId="right" dataKey="Amount" fill="#ed6c02" radius={[4, 4, 0, 0]} barSize={30} />
                  </BarChart>
                </ResponsiveContainer>
              </Paper>
            </Grid>
          )}
        </Grid>
      )}

      {/* Quick Actions */}
      {metrics && (
        <Paper elevation={1} sx={{ p: 2, mt: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>
            Quick Actions
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {(user?.role === USER_ROLES.EMPLOYEE || user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.ADMIN) && (
              <Button
                variant="contained"
                color="primary"
                size="small"
                onClick={() => navigate('/expenses/new')}
                aria-label="Create new expense claim"
              >
                New Claim
              </Button>
            )}
            <Button
              variant="outlined"
              color="primary"
              size="small"
              onClick={() => navigate('/expenses')}
              aria-label="View my claims"
            >
              My Claims
            </Button>
            {(user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.ADMIN) && metrics.pendingApprovals > 0 && (
              <Button
                variant="outlined"
                color="warning"
                size="small"
                onClick={() => navigate('/approvals')}
                aria-label="Review pending approvals"
              >
                Review Approvals ({metrics.pendingManagerApproval})
              </Button>
            )}
            {(user?.role === USER_ROLES.FINANCE || user?.role === USER_ROLES.ADMIN) && metrics.financeQueueVolume > 0 && (
              <Button
                variant="outlined"
                color="info"
                size="small"
                onClick={() => navigate('/reports')}
                aria-label="Review finance queue"
              >
                Finance Queue ({metrics.financeQueueVolume})
              </Button>
            )}
          </Box>
        </Paper>
      )}

      {/* Empty State */}
      {!loading && metrics && metrics.totalClaims === 0 && (
        <Paper elevation={1} sx={{ p: 4, mt: 3, textAlign: 'center' }}>
          <ReceiptLongIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
          <Typography variant="h6" color="text.secondary" gutterBottom>
            No expense claims found
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {user?.role === USER_ROLES.EMPLOYEE
              ? 'You haven\'t submitted any expense claims yet. Create your first claim to get started.'
              : 'No expense claims match the current filters. Try adjusting your filters.'}
          </Typography>
          {(user?.role === USER_ROLES.EMPLOYEE || user?.role === USER_ROLES.MANAGER || user?.role === USER_ROLES.ADMIN) && (
            <Button
              variant="contained"
              color="primary"
              onClick={() => navigate('/expenses/new')}
              aria-label="Create first expense claim"
            >
              Create First Claim
            </Button>
          )}
        </Paper>
      )}
    </Box>
  );
};

export default DashboardPage;