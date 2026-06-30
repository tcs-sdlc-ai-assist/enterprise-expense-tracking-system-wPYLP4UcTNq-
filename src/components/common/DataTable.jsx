import React, { useState, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TablePagination from '@mui/material/TablePagination';
import TableSortLabel from '@mui/material/TableSortLabel';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import { visuallyHidden } from '@mui/utils';
import { PAGINATION } from '../../constants.js';

/**
 * Comparator for descending sort order.
 *
 * @param {*} a - First value.
 * @param {*} b - Second value.
 * @param {string} orderBy - The field to compare.
 * @returns {number} Comparison result.
 */
const descendingComparator = (a, b, orderBy) => {
  const valA = a[orderBy];
  const valB = b[orderBy];

  if (valA === null || valA === undefined) return 1;
  if (valB === null || valB === undefined) return -1;

  if (typeof valA === 'number' && typeof valB === 'number') {
    return valB - valA;
  }

  if (typeof valA === 'string' && typeof valB === 'string') {
    return valB.localeCompare(valA);
  }

  if (valB < valA) return -1;
  if (valB > valA) return 1;
  return 0;
};

/**
 * Returns a comparator function based on sort order and field.
 *
 * @param {string} order - 'asc' or 'desc'.
 * @param {string} orderBy - The field to sort by.
 * @returns {function} Comparator function.
 */
const getComparator = (order, orderBy) => {
  return order === 'desc'
    ? (a, b) => descendingComparator(a, b, orderBy)
    : (a, b) => -descendingComparator(a, b, orderBy);
};

/**
 * Stable sort implementation that preserves original order for equal elements.
 *
 * @param {Array} array - The array to sort.
 * @param {function} comparator - The comparator function.
 * @returns {Array} Sorted array.
 */
const stableSort = (array, comparator) => {
  const stabilized = array.map((el, index) => [el, index]);
  stabilized.sort((a, b) => {
    const order = comparator(a[0], b[0]);
    if (order !== 0) return order;
    return a[1] - b[1];
  });
  return stabilized.map((el) => el[0]);
};

/**
 * DataTable component that renders a reusable Material UI Table with
 * sorting, pagination, and optional row click handler.
 *
 * Accepts a columns configuration array and rows data array. Used across
 * claims list, finance queue, and audit log views.
 *
 * @param {Object} props
 * @param {Array<Object>} props.columns - Column configuration array.
 * @param {string} props.columns[].id - Unique column identifier / field key.
 * @param {string} props.columns[].label - Column header display label.
 * @param {boolean} [props.columns[].sortable=true] - Whether the column is sortable.
 * @param {string} [props.columns[].align='left'] - Cell alignment: 'left', 'center', 'right'.
 * @param {number|string} [props.columns[].minWidth] - Minimum column width.
 * @param {number|string} [props.columns[].width] - Fixed column width.
 * @param {function} [props.columns[].render] - Custom render function (row, rowIndex) => ReactNode.
 * @param {function} [props.columns[].format] - Value formatter function (value, row) => string.
 * @param {Array<Object>} props.rows - Array of row data objects.
 * @param {function} [props.onRowClick] - Callback invoked when a row is clicked. Receives (row, rowIndex).
 * @param {string} [props.defaultSortField=''] - Default field to sort by.
 * @param {string} [props.defaultSortOrder='asc'] - Default sort order: 'asc' or 'desc'.
 * @param {boolean} [props.sortable=true] - Whether sorting is enabled globally.
 * @param {boolean} [props.pagination=true] - Whether pagination is enabled.
 * @param {number} [props.defaultRowsPerPage=10] - Default rows per page.
 * @param {number[]} [props.rowsPerPageOptions] - Options for rows per page selector.
 * @param {boolean} [props.loading=false] - Whether data is loading.
 * @param {string} [props.emptyMessage='No data available.'] - Message shown when rows is empty.
 * @param {boolean} [props.stickyHeader=false] - Whether the table header is sticky.
 * @param {string} [props.size='medium'] - Table size: 'small' or 'medium'.
 * @param {number|string} [props.maxHeight] - Maximum height for the table container (enables scroll).
 * @param {string} [props.rowKeyField='id'] - Field to use as the unique key for each row.
 * @param {boolean} [props.hover=true] - Whether rows highlight on hover.
 * @param {boolean} [props.dense=false] - Whether to use dense padding.
 * @param {Object} [props.sx] - Optional additional MUI sx styles for the outer container.
 * @param {string} [props.ariaLabel='data table'] - Accessible label for the table.
 * @returns {React.ReactElement}
 */
const DataTable = ({
  columns,
  rows,
  onRowClick,
  defaultSortField,
  defaultSortOrder,
  sortable,
  pagination,
  defaultRowsPerPage,
  rowsPerPageOptions,
  loading,
  emptyMessage,
  stickyHeader,
  size,
  maxHeight,
  rowKeyField,
  hover,
  dense,
  sx,
  ariaLabel,
}) => {
  const [order, setOrder] = useState(defaultSortOrder);
  const [orderBy, setOrderBy] = useState(defaultSortField);
  const [page, setPage] = useState(PAGINATION.DEFAULT_PAGE - 1);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  /**
   * Handles sort request when a column header is clicked.
   *
   * @param {string} property - The column field to sort by.
   */
  const handleRequestSort = useCallback(
    (property) => {
      const isAsc = orderBy === property && order === 'asc';
      setOrder(isAsc ? 'desc' : 'asc');
      setOrderBy(property);
      setPage(0);
    },
    [order, orderBy],
  );

  /**
   * Handles page change in pagination.
   *
   * @param {Object} _event - The event object.
   * @param {number} newPage - The new page number.
   */
  const handleChangePage = useCallback((_event, newPage) => {
    setPage(newPage);
  }, []);

  /**
   * Handles rows per page change in pagination.
   *
   * @param {Object} event - The change event.
   */
  const handleChangeRowsPerPage = useCallback((event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  }, []);

  /**
   * Handles row click event.
   *
   * @param {Object} row - The row data object.
   * @param {number} rowIndex - The row index.
   */
  const handleRowClick = useCallback(
    (row, rowIndex) => {
      if (onRowClick) {
        onRowClick(row, rowIndex);
      }
    },
    [onRowClick],
  );

  /**
   * Sorted and paginated rows.
   */
  const processedRows = useMemo(() => {
    if (!rows || rows.length === 0) {
      return [];
    }

    let sorted = rows;
    if (sortable && orderBy) {
      sorted = stableSort(rows, getComparator(order, orderBy));
    }

    if (pagination) {
      const start = page * rowsPerPage;
      return sorted.slice(start, start + rowsPerPage);
    }

    return sorted;
  }, [rows, sortable, orderBy, order, pagination, page, rowsPerPage]);

  /**
   * Renders a cell value using column configuration.
   *
   * @param {Object} column - The column configuration.
   * @param {Object} row - The row data object.
   * @param {number} rowIndex - The row index.
   * @returns {React.ReactNode} The rendered cell content.
   */
  const renderCellValue = (column, row, rowIndex) => {
    if (column.render) {
      return column.render(row, rowIndex);
    }

    const value = row[column.id];

    if (column.format) {
      return column.format(value, row);
    }

    if (value === null || value === undefined) {
      return '—';
    }

    return value;
  };

  const totalRows = rows ? rows.length : 0;
  const isClickable = typeof onRowClick === 'function';
  const tableSize = dense ? 'small' : size;

  return (
    <Paper
      elevation={1}
      sx={{
        width: '100%',
        overflow: 'hidden',
        ...sx,
      }}
    >
      <TableContainer
        sx={{
          maxHeight: maxHeight || undefined,
        }}
      >
        <Table
          stickyHeader={stickyHeader}
          size={tableSize}
          aria-label={ariaLabel}
        >
          <TableHead>
            <TableRow>
              {columns.map((column) => {
                const isSortable = sortable && column.sortable !== false;
                const isActive = orderBy === column.id;

                return (
                  <TableCell
                    key={column.id}
                    align={column.align || 'left'}
                    sortDirection={isActive ? order : false}
                    sx={{
                      minWidth: column.minWidth || undefined,
                      width: column.width || undefined,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {isSortable ? (
                      <TableSortLabel
                        active={isActive}
                        direction={isActive ? order : 'asc'}
                        onClick={() => handleRequestSort(column.id)}
                      >
                        {column.label}
                        {isActive ? (
                          <Box component="span" sx={visuallyHidden}>
                            {order === 'desc' ? 'sorted descending' : 'sorted ascending'}
                          </Box>
                        ) : null}
                      </TableSortLabel>
                    ) : (
                      column.label
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          </TableHead>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  align="center"
                  sx={{ py: 6 }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 1.5,
                    }}
                  >
                    <CircularProgress size={32} />
                    <Typography variant="body2" color="text.secondary">
                      Loading...
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            ) : processedRows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  align="center"
                  sx={{ py: 6 }}
                >
                  <Typography variant="body2" color="text.secondary">
                    {emptyMessage}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              processedRows.map((row, rowIndex) => {
                const rowKey = row[rowKeyField] || rowIndex;

                return (
                  <TableRow
                    key={rowKey}
                    hover={hover}
                    onClick={isClickable ? () => handleRowClick(row, rowIndex) : undefined}
                    role={isClickable ? 'button' : undefined}
                    tabIndex={isClickable ? 0 : undefined}
                    onKeyDown={
                      isClickable
                        ? (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleRowClick(row, rowIndex);
                            }
                          }
                        : undefined
                    }
                    sx={{
                      cursor: isClickable ? 'pointer' : 'default',
                      '&:last-child td, &:last-child th': {
                        borderBottom: 0,
                      },
                    }}
                  >
                    {columns.map((column) => (
                      <TableCell
                        key={column.id}
                        align={column.align || 'left'}
                        sx={{
                          minWidth: column.minWidth || undefined,
                          width: column.width || undefined,
                        }}
                      >
                        {renderCellValue(column, row, rowIndex)}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {pagination && !loading && totalRows > 0 && (
        <TablePagination
          rowsPerPageOptions={rowsPerPageOptions}
          component="div"
          count={totalRows}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          aria-label="table pagination"
        />
      )}
    </Paper>
  );
};

DataTable.propTypes = {
  /** Column configuration array. */
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      /** Unique column identifier / field key. */
      id: PropTypes.string.isRequired,
      /** Column header display label. */
      label: PropTypes.string.isRequired,
      /** Whether the column is sortable. Defaults to true. */
      sortable: PropTypes.bool,
      /** Cell alignment: 'left', 'center', 'right'. */
      align: PropTypes.oneOf(['left', 'center', 'right']),
      /** Minimum column width. */
      minWidth: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      /** Fixed column width. */
      width: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      /** Custom render function (row, rowIndex) => ReactNode. */
      render: PropTypes.func,
      /** Value formatter function (value, row) => string. */
      format: PropTypes.func,
    }),
  ).isRequired,
  /** Array of row data objects. */
  rows: PropTypes.arrayOf(PropTypes.object).isRequired,
  /** Callback invoked when a row is clicked. Receives (row, rowIndex). */
  onRowClick: PropTypes.func,
  /** Default field to sort by. */
  defaultSortField: PropTypes.string,
  /** Default sort order: 'asc' or 'desc'. */
  defaultSortOrder: PropTypes.oneOf(['asc', 'desc']),
  /** Whether sorting is enabled globally. */
  sortable: PropTypes.bool,
  /** Whether pagination is enabled. */
  pagination: PropTypes.bool,
  /** Default rows per page. */
  defaultRowsPerPage: PropTypes.number,
  /** Options for rows per page selector. */
  rowsPerPageOptions: PropTypes.arrayOf(PropTypes.number),
  /** Whether data is loading. */
  loading: PropTypes.bool,
  /** Message shown when rows is empty. */
  emptyMessage: PropTypes.string,
  /** Whether the table header is sticky. */
  stickyHeader: PropTypes.bool,
  /** Table size: 'small' or 'medium'. */
  size: PropTypes.oneOf(['small', 'medium']),
  /** Maximum height for the table container (enables scroll). */
  maxHeight: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  /** Field to use as the unique key for each row. */
  rowKeyField: PropTypes.string,
  /** Whether rows highlight on hover. */
  hover: PropTypes.bool,
  /** Whether to use dense padding. */
  dense: PropTypes.bool,
  /** Optional additional MUI sx styles for the outer container. */
  sx: PropTypes.object,
  /** Accessible label for the table. */
  ariaLabel: PropTypes.string,
};

DataTable.defaultProps = {
  onRowClick: undefined,
  defaultSortField: '',
  defaultSortOrder: 'asc',
  sortable: true,
  pagination: true,
  defaultRowsPerPage: PAGINATION.DEFAULT_ROWS_PER_PAGE,
  rowsPerPageOptions: PAGINATION.ROWS_PER_PAGE_OPTIONS,
  loading: false,
  emptyMessage: 'No data available.',
  stickyHeader: false,
  size: 'medium',
  maxHeight: undefined,
  rowKeyField: 'id',
  hover: true,
  dense: false,
  sx: undefined,
  ariaLabel: 'data table',
};

export default DataTable;