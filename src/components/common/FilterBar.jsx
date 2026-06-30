import React, { useState, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import FilterListIcon from '@mui/icons-material/FilterList';
import ClearIcon from '@mui/icons-material/Clear';
import SearchIcon from '@mui/icons-material/Search';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { EXPENSE_STATUS_LIST, CATEGORY_NAMES, DATE_FORMATS } from '../../constants.js';

/**
 * Default empty filter state.
 * @type {Object}
 */
const DEFAULT_FILTERS = {
  search: '',
  status: '',
  category: '',
  department: '',
  costCentre: '',
  startDate: '',
  endDate: '',
  minAmount: '',
  maxAmount: '',
};

/**
 * FilterBar component that renders a reusable set of Material UI form controls
 * for filtering data by search text, date range, department, cost centre,
 * category, status, and amount range.
 *
 * Emits filter change events to the parent component via the onFilterChange callback.
 * Used on dashboard, claims list, finance queue, and audit log views.
 *
 * @param {Object} props
 * @param {Object} [props.filters] - Current filter values (controlled mode).
 * @param {function} props.onFilterChange - Callback invoked when any filter value changes. Receives the full filters object.
 * @param {boolean} [props.showSearch=true] - Whether to show the search text field.
 * @param {boolean} [props.showStatus=true] - Whether to show the status filter.
 * @param {boolean} [props.showCategory=true] - Whether to show the category filter.
 * @param {boolean} [props.showDepartment=true] - Whether to show the department filter.
 * @param {boolean} [props.showCostCentre=false] - Whether to show the cost centre filter.
 * @param {boolean} [props.showDateRange=true] - Whether to show the date range filters.
 * @param {boolean} [props.showAmountRange=false] - Whether to show the amount range filters.
 * @param {string[]} [props.statusOptions] - Custom status options. Defaults to EXPENSE_STATUS_LIST.
 * @param {string[]} [props.categoryOptions] - Custom category options. Defaults to CATEGORY_NAMES.
 * @param {string[]} [props.departmentOptions] - Custom department options.
 * @param {string[]} [props.costCentreOptions] - Custom cost centre options.
 * @param {boolean} [props.collapsible=false] - Whether the filter bar can be collapsed.
 * @param {boolean} [props.defaultExpanded=true] - Whether the filter bar is expanded by default (when collapsible).
 * @param {string} [props.searchPlaceholder='Search...'] - Placeholder text for the search field.
 * @param {Object} [props.sx] - Optional additional MUI sx styles for the outer container.
 * @returns {React.ReactElement}
 */
const FilterBar = ({
  filters: controlledFilters,
  onFilterChange,
  showSearch,
  showStatus,
  showCategory,
  showDepartment,
  showCostCentre,
  showDateRange,
  showAmountRange,
  statusOptions,
  categoryOptions,
  departmentOptions,
  costCentreOptions,
  collapsible,
  defaultExpanded,
  searchPlaceholder,
  sx,
}) => {
  const [internalFilters, setInternalFilters] = useState({ ...DEFAULT_FILTERS });
  const [expanded, setExpanded] = useState(defaultExpanded);

  const filters = controlledFilters || internalFilters;

  /**
   * Handles a change to a single filter field.
   *
   * @param {string} field - The filter field name.
   * @param {string|number} value - The new value.
   */
  const handleFilterChange = useCallback(
    (field, value) => {
      const updatedFilters = {
        ...filters,
        [field]: value,
      };

      if (!controlledFilters) {
        setInternalFilters(updatedFilters);
      }

      if (onFilterChange) {
        onFilterChange(updatedFilters);
      }
    },
    [filters, controlledFilters, onFilterChange],
  );

  /**
   * Handles text input change events.
   *
   * @param {string} field - The filter field name.
   * @returns {function} Event handler function.
   */
  const handleInputChange = useCallback(
    (field) => (event) => {
      handleFilterChange(field, event.target.value);
    },
    [handleFilterChange],
  );

  /**
   * Clears all filters to their default values.
   */
  const handleClearAll = useCallback(() => {
    const clearedFilters = { ...DEFAULT_FILTERS };

    if (!controlledFilters) {
      setInternalFilters(clearedFilters);
    }

    if (onFilterChange) {
      onFilterChange(clearedFilters);
    }
  }, [controlledFilters, onFilterChange]);

  /**
   * Clears a single filter field.
   *
   * @param {string} field - The filter field name to clear.
   */
  const handleClearField = useCallback(
    (field) => {
      handleFilterChange(field, DEFAULT_FILTERS[field]);
    },
    [handleFilterChange],
  );

  /**
   * Toggles the expanded/collapsed state.
   */
  const handleToggleExpanded = useCallback(() => {
    setExpanded((prev) => !prev);
  }, []);

  /**
   * Counts the number of active (non-empty) filters.
   *
   * @returns {number} The count of active filters.
   */
  const activeFilterCount = useMemo(() => {
    let count = 0;
    Object.keys(filters).forEach((key) => {
      if (filters[key] !== '' && filters[key] !== undefined && filters[key] !== null) {
        count += 1;
      }
    });
    return count;
  }, [filters]);

  /**
   * Returns an array of active filter labels for display as chips.
   *
   * @returns {Array<{field: string, label: string, value: string}>}
   */
  const activeFilterChips = useMemo(() => {
    const chips = [];

    if (filters.search) {
      chips.push({ field: 'search', label: 'Search', value: filters.search });
    }
    if (filters.status) {
      chips.push({ field: 'status', label: 'Status', value: filters.status });
    }
    if (filters.category) {
      chips.push({ field: 'category', label: 'Category', value: filters.category });
    }
    if (filters.department) {
      chips.push({ field: 'department', label: 'Department', value: filters.department });
    }
    if (filters.costCentre) {
      chips.push({ field: 'costCentre', label: 'Cost Centre', value: filters.costCentre });
    }
    if (filters.startDate) {
      chips.push({ field: 'startDate', label: 'From', value: filters.startDate });
    }
    if (filters.endDate) {
      chips.push({ field: 'endDate', label: 'To', value: filters.endDate });
    }
    if (filters.minAmount) {
      chips.push({ field: 'minAmount', label: 'Min Amount', value: `$${filters.minAmount}` });
    }
    if (filters.maxAmount) {
      chips.push({ field: 'maxAmount', label: 'Max Amount', value: `$${filters.maxAmount}` });
    }

    return chips;
  }, [filters]);

  const statuses = statusOptions || EXPENSE_STATUS_LIST;
  const categories = categoryOptions || CATEGORY_NAMES;
  const departments = departmentOptions || [];
  const costCentres = costCentreOptions || [];

  const filterContent = (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 2,
        alignItems: 'flex-start',
      }}
    >
      {/* Search field */}
      {showSearch && (
        <TextField
          label="Search"
          placeholder={searchPlaceholder}
          value={filters.search || ''}
          onChange={handleInputChange('search')}
          size="small"
          sx={{ minWidth: 200, flex: '1 1 200px', maxWidth: 320 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
            endAdornment: filters.search ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  onClick={() => handleClearField('search')}
                  aria-label="clear search"
                >
                  <ClearIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          }}
          aria-label="Search filter"
        />
      )}

      {/* Status filter */}
      {showStatus && (
        <TextField
          select
          label="Status"
          value={filters.status || ''}
          onChange={handleInputChange('status')}
          size="small"
          sx={{ minWidth: 180, flex: '0 1 200px' }}
          aria-label="Status filter"
        >
          <MenuItem value="">
            <em>All Statuses</em>
          </MenuItem>
          {statuses.map((status) => (
            <MenuItem key={status} value={status}>
              {status}
            </MenuItem>
          ))}
        </TextField>
      )}

      {/* Category filter */}
      {showCategory && (
        <TextField
          select
          label="Category"
          value={filters.category || ''}
          onChange={handleInputChange('category')}
          size="small"
          sx={{ minWidth: 180, flex: '0 1 200px' }}
          aria-label="Category filter"
        >
          <MenuItem value="">
            <em>All Categories</em>
          </MenuItem>
          {categories.map((category) => (
            <MenuItem key={category} value={category}>
              {category}
            </MenuItem>
          ))}
        </TextField>
      )}

      {/* Department filter */}
      {showDepartment && departments.length > 0 && (
        <TextField
          select
          label="Department"
          value={filters.department || ''}
          onChange={handleInputChange('department')}
          size="small"
          sx={{ minWidth: 160, flex: '0 1 180px' }}
          aria-label="Department filter"
        >
          <MenuItem value="">
            <em>All Departments</em>
          </MenuItem>
          {departments.map((dept) => (
            <MenuItem key={dept} value={dept}>
              {dept}
            </MenuItem>
          ))}
        </TextField>
      )}

      {/* Cost Centre filter */}
      {showCostCentre && costCentres.length > 0 && (
        <TextField
          select
          label="Cost Centre"
          value={filters.costCentre || ''}
          onChange={handleInputChange('costCentre')}
          size="small"
          sx={{ minWidth: 160, flex: '0 1 180px' }}
          aria-label="Cost centre filter"
        >
          <MenuItem value="">
            <em>All Cost Centres</em>
          </MenuItem>
          {costCentres.map((cc) => (
            <MenuItem key={cc} value={cc}>
              {cc}
            </MenuItem>
          ))}
        </TextField>
      )}

      {/* Date range filters */}
      {showDateRange && (
        <>
          <TextField
            label="From Date"
            type="date"
            value={filters.startDate || ''}
            onChange={handleInputChange('startDate')}
            size="small"
            sx={{ minWidth: 150, flex: '0 1 160px' }}
            InputLabelProps={{ shrink: true }}
            aria-label="Start date filter"
          />
          <TextField
            label="To Date"
            type="date"
            value={filters.endDate || ''}
            onChange={handleInputChange('endDate')}
            size="small"
            sx={{ minWidth: 150, flex: '0 1 160px' }}
            InputLabelProps={{ shrink: true }}
            aria-label="End date filter"
          />
        </>
      )}

      {/* Amount range filters */}
      {showAmountRange && (
        <>
          <TextField
            label="Min Amount"
            type="number"
            value={filters.minAmount || ''}
            onChange={handleInputChange('minAmount')}
            size="small"
            sx={{ minWidth: 120, flex: '0 1 140px' }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">$</InputAdornment>
              ),
              inputProps: { min: 0, step: 0.01 },
            }}
            aria-label="Minimum amount filter"
          />
          <TextField
            label="Max Amount"
            type="number"
            value={filters.maxAmount || ''}
            onChange={handleInputChange('maxAmount')}
            size="small"
            sx={{ minWidth: 120, flex: '0 1 140px' }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">$</InputAdornment>
              ),
              inputProps: { min: 0, step: 0.01 },
            }}
            aria-label="Maximum amount filter"
          />
        </>
      )}

      {/* Clear all button */}
      {activeFilterCount > 0 && (
        <Tooltip title="Clear all filters">
          <Button
            variant="outlined"
            size="small"
            startIcon={<ClearIcon />}
            onClick={handleClearAll}
            color="inherit"
            aria-label="Clear all filters"
            sx={{
              color: 'text.secondary',
              borderColor: 'divider',
              alignSelf: 'center',
              whiteSpace: 'nowrap',
              '&:hover': {
                borderColor: 'text.secondary',
                backgroundColor: 'action.hover',
              },
            }}
          >
            Clear
          </Button>
        </Tooltip>
      )}
    </Box>
  );

  return (
    <Paper
      elevation={0}
      sx={{
        p: 2,
        mb: 2,
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        ...sx,
      }}
    >
      {/* Header with toggle and active filter count */}
      {collapsible && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            mb: expanded ? 2 : 0,
            cursor: 'pointer',
          }}
          onClick={handleToggleExpanded}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              handleToggleExpanded();
            }
          }}
          aria-expanded={expanded}
          aria-label="Toggle filters"
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FilterListIcon fontSize="small" color="action" />
            <Typography variant="subtitle2" color="text.secondary">
              Filters
            </Typography>
            {activeFilterCount > 0 && (
              <Chip
                label={activeFilterCount}
                size="small"
                color="primary"
                sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600 }}
              />
            )}
          </Box>
          <IconButton size="small" aria-label={expanded ? 'Collapse filters' : 'Expand filters'}>
            {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </IconButton>
        </Box>
      )}

      {/* Filter controls */}
      {collapsible ? (
        <Collapse in={expanded}>
          {filterContent}
        </Collapse>
      ) : (
        filterContent
      )}

      {/* Active filter chips */}
      {activeFilterChips.length > 0 && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 0.75,
            mt: 1.5,
          }}
        >
          {activeFilterChips.map((chip) => (
            <Chip
              key={chip.field}
              label={`${chip.label}: ${chip.value}`}
              size="small"
              variant="outlined"
              onDelete={() => handleClearField(chip.field)}
              sx={{
                fontSize: '0.75rem',
                height: 24,
                '& .MuiChip-deleteIcon': {
                  fontSize: '0.875rem',
                },
              }}
              aria-label={`Remove ${chip.label} filter: ${chip.value}`}
            />
          ))}
        </Box>
      )}
    </Paper>
  );
};

FilterBar.propTypes = {
  /** Current filter values (controlled mode). */
  filters: PropTypes.shape({
    search: PropTypes.string,
    status: PropTypes.string,
    category: PropTypes.string,
    department: PropTypes.string,
    costCentre: PropTypes.string,
    startDate: PropTypes.string,
    endDate: PropTypes.string,
    minAmount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    maxAmount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
  /** Callback invoked when any filter value changes. Receives the full filters object. */
  onFilterChange: PropTypes.func.isRequired,
  /** Whether to show the search text field. */
  showSearch: PropTypes.bool,
  /** Whether to show the status filter. */
  showStatus: PropTypes.bool,
  /** Whether to show the category filter. */
  showCategory: PropTypes.bool,
  /** Whether to show the department filter. */
  showDepartment: PropTypes.bool,
  /** Whether to show the cost centre filter. */
  showCostCentre: PropTypes.bool,
  /** Whether to show the date range filters. */
  showDateRange: PropTypes.bool,
  /** Whether to show the amount range filters. */
  showAmountRange: PropTypes.bool,
  /** Custom status options. Defaults to EXPENSE_STATUS_LIST. */
  statusOptions: PropTypes.arrayOf(PropTypes.string),
  /** Custom category options. Defaults to CATEGORY_NAMES. */
  categoryOptions: PropTypes.arrayOf(PropTypes.string),
  /** Custom department options. */
  departmentOptions: PropTypes.arrayOf(PropTypes.string),
  /** Custom cost centre options. */
  costCentreOptions: PropTypes.arrayOf(PropTypes.string),
  /** Whether the filter bar can be collapsed. */
  collapsible: PropTypes.bool,
  /** Whether the filter bar is expanded by default (when collapsible). */
  defaultExpanded: PropTypes.bool,
  /** Placeholder text for the search field. */
  searchPlaceholder: PropTypes.string,
  /** Optional additional MUI sx styles for the outer container. */
  sx: PropTypes.object,
};

FilterBar.defaultProps = {
  filters: undefined,
  showSearch: true,
  showStatus: true,
  showCategory: true,
  showDepartment: true,
  showCostCentre: false,
  showDateRange: true,
  showAmountRange: false,
  statusOptions: undefined,
  categoryOptions: undefined,
  departmentOptions: undefined,
  costCentreOptions: undefined,
  collapsible: false,
  defaultExpanded: true,
  searchPlaceholder: 'Search...',
  sx: undefined,
};

export default FilterBar;