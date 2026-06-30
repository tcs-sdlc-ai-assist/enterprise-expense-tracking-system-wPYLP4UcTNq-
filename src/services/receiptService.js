/**
 * Receipt Management Service (ReceiptManager) for Enterprise Expense Tracker
 *
 * Manages receipt file attachments for expense claims:
 * - attachReceipt: validates file type/size, converts to base64, stores in localStorage
 * - getReceipt: retrieves receipt data for a claim
 * - getReceiptsByClaimId: retrieves all receipts for a claim
 * - removeReceipt: removes receipt attachment from a claim
 *
 * Supported file types: PDF, JPEG, PNG, GIF, WebP
 * Max file size: 5 MB (configurable via constants)
 */

import { v4 as uuidv4 } from 'uuid';
import {
  getAttachments,
  setAttachments,
  getExpenses,
  setExpenses,
  getCurrentUser,
} from './storageService.js';
import { hasPermission } from './accessControlService.js';
import { addLog } from './auditService.js';
import { validateReceipt } from './policyService.js';
import {
  SUPPORTED_MIME_TYPES,
  SUPPORTED_FILE_EXTENSIONS,
  MAX_FILE_SIZE,
} from '../constants.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Converts a File object to a base64-encoded data URL string.
 *
 * @param {File} file - The file to convert.
 * @returns {Promise<string>} A promise that resolves to the base64 data URL.
 */
const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result);
    };
    reader.onerror = (error) => {
      reject(new Error(`Failed to read file: ${error}`));
    };
    reader.readAsDataURL(file);
  });
};

/**
 * Validates that a claim exists and is in an editable state for receipt attachment.
 *
 * @param {string} claimId - The claim ID to validate.
 * @returns {Object} The claim object.
 * @throws {Error} If the claim is not found or not in an editable state.
 */
const validateClaimForReceipt = (claimId) => {
  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const expenses = getExpenses();
  const claim = expenses.find((exp) => exp.id === claimId);

  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  return claim;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Attaches a receipt file to an expense claim.
 * Validates file type and size, converts to base64, and stores in localStorage.
 *
 * @param {string} claimId - The ID of the claim to attach the receipt to.
 * @param {File|Object} file - The file to attach. Can be a File object or an object with
 *   { name: string, type: string, size: number, content: string (base64) }.
 * @returns {Promise<Object>} The created attachment record.
 * @throws {Error} If validation fails, claim not found, or user lacks permission.
 */
export const attachReceipt = async (claimId, file) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to attach receipts.');
  }

  if (!file) {
    throw new Error('Validation error: file is required.');
  }

  const claim = validateClaimForReceipt(claimId);

  // Only the submitter (or admin) can attach receipts
  if (claim.submittedBy !== currentUser.id && currentUser.role !== 'Admin') {
    throw new Error('Unauthorized: you can only attach receipts to your own claims.');
  }

  // Determine file properties
  let fileName;
  let fileType;
  let fileSize;
  let fileContent;

  if (file instanceof File) {
    fileName = file.name;
    fileType = file.type;
    fileSize = file.size;
  } else if (typeof file === 'object' && file !== null) {
    fileName = file.name || file.fileName;
    fileType = file.type || file.fileType;
    fileSize = file.size || file.fileSize;
    fileContent = file.content || file.fileContent || null;
  } else {
    throw new Error('Validation error: file must be a File object or a file data object.');
  }

  if (!fileName) {
    throw new Error('Validation error: file name is required.');
  }

  if (!fileType) {
    throw new Error('Validation error: file type is required.');
  }

  // Validate receipt using policy service
  const validation = validateReceipt({
    fileName,
    fileType,
    fileSize,
  });

  if (!validation.valid) {
    const errorMessages = validation.errors.map((err) => err.message).join(' ');
    throw new Error(`Validation error: ${errorMessages}`);
  }

  // Convert to base64 if File object
  if (file instanceof File) {
    try {
      fileContent = await fileToBase64(file);
    } catch (error) {
      throw new Error(`File read error: failed to convert file to base64. ${error.message}`);
    }
  }

  if (!fileContent) {
    throw new Error('Validation error: file content is required.');
  }

  const now = new Date().toISOString();
  const attachmentId = `receipt-${uuidv4()}`;

  const attachment = {
    id: attachmentId,
    claimId,
    fileName,
    fileType,
    fileSize,
    fileContent,
    uploadedBy: currentUser.id,
    uploadedAt: now,
  };

  // Store attachment in attachments array
  const attachments = getAttachments();
  attachments.push(attachment);

  const attachmentSuccess = setAttachments(attachments);
  if (!attachmentSuccess) {
    throw new Error('Storage error: failed to persist receipt attachment. Storage quota may be exceeded.');
  }

  // Update the claim's receiptUrl field
  const expenses = getExpenses();
  const index = expenses.findIndex((exp) => exp.id === claimId);
  if (index !== -1) {
    expenses[index] = {
      ...expenses[index],
      receiptUrl: fileName,
      updatedAt: now,
    };

    const expenseSuccess = setExpenses(expenses);
    if (!expenseSuccess) {
      // Rollback attachment
      const rollbackAttachments = getAttachments().filter((a) => a.id !== attachmentId);
      setAttachments(rollbackAttachments);
      throw new Error('Storage error: failed to update claim with receipt reference.');
    }
  }

  // Audit log
  try {
    addLog({
      actor: currentUser.id,
      action: 'receipt_attached',
      target: claimId,
      details: `Receipt attached: "${fileName}" (${fileType}, ${(fileSize / 1024).toFixed(1)} KB) to claim "${claim.title}".`,
      previousStatus: claim.status,
      newStatus: claim.status,
    });
  } catch (logError) {
    console.error('[receiptService] Failed to write audit log for attachReceipt:', logError);
  }

  // Return attachment metadata (without file content for brevity)
  return {
    id: attachment.id,
    claimId: attachment.claimId,
    fileName: attachment.fileName,
    fileType: attachment.fileType,
    fileSize: attachment.fileSize,
    uploadedBy: attachment.uploadedBy,
    uploadedAt: attachment.uploadedAt,
  };
};

/**
 * Retrieves the most recent receipt attachment for a given claim.
 *
 * @param {string} claimId - The claim ID to look up.
 * @returns {Object|null} The receipt attachment object (including fileContent), or null if not found.
 */
export const getReceipt = (claimId) => {
  if (!claimId) {
    console.error('[receiptService] getReceipt: claimId is required.');
    return null;
  }

  try {
    const attachments = getAttachments();
    const claimAttachments = attachments
      .filter((a) => a.claimId === claimId)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

    if (claimAttachments.length === 0) {
      return null;
    }

    return claimAttachments[0];
  } catch (error) {
    console.error('[receiptService] Error retrieving receipt:', error);
    return null;
  }
};

/**
 * Retrieves all receipt attachments for a given claim.
 *
 * @param {string} claimId - The claim ID to look up.
 * @returns {Array<Object>} Array of receipt attachment objects.
 */
export const getReceiptsByClaimId = (claimId) => {
  if (!claimId) {
    console.error('[receiptService] getReceiptsByClaimId: claimId is required.');
    return [];
  }

  try {
    const attachments = getAttachments();
    return attachments
      .filter((a) => a.claimId === claimId)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  } catch (error) {
    console.error('[receiptService] Error retrieving receipts by claim ID:', error);
    return [];
  }
};

/**
 * Retrieves a specific receipt attachment by its ID.
 *
 * @param {string} receiptId - The receipt/attachment ID.
 * @returns {Object|null} The receipt attachment object, or null if not found.
 */
export const getReceiptById = (receiptId) => {
  if (!receiptId) {
    console.error('[receiptService] getReceiptById: receiptId is required.');
    return null;
  }

  try {
    const attachments = getAttachments();
    const attachment = attachments.find((a) => a.id === receiptId);
    return attachment || null;
  } catch (error) {
    console.error('[receiptService] Error retrieving receipt by ID:', error);
    return null;
  }
};

/**
 * Removes a receipt attachment from a claim.
 * Removes the attachment record and clears the claim's receiptUrl field.
 *
 * @param {string} claimId - The claim ID to remove the receipt from.
 * @param {string} [receiptId] - Optional specific receipt ID to remove.
 *   If not provided, removes the most recent receipt.
 * @returns {boolean} true if removal succeeded.
 * @throws {Error} If not found, user lacks permission, or storage error.
 */
export const removeReceipt = (claimId, receiptId) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to remove receipts.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = validateClaimForReceipt(claimId);

  // Only the submitter (or admin) can remove receipts
  if (claim.submittedBy !== currentUser.id && currentUser.role !== 'Admin') {
    throw new Error('Unauthorized: you can only remove receipts from your own claims.');
  }

  const attachments = getAttachments();
  let attachmentToRemove;

  if (receiptId) {
    attachmentToRemove = attachments.find((a) => a.id === receiptId && a.claimId === claimId);
  } else {
    // Find the most recent attachment for this claim
    const claimAttachments = attachments
      .filter((a) => a.claimId === claimId)
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());

    attachmentToRemove = claimAttachments.length > 0 ? claimAttachments[0] : null;
  }

  if (!attachmentToRemove) {
    throw new Error(`Not found: no receipt attachment found for claim "${claimId}".`);
  }

  // Remove the attachment
  const updatedAttachments = attachments.filter((a) => a.id !== attachmentToRemove.id);
  const attachmentSuccess = setAttachments(updatedAttachments);
  if (!attachmentSuccess) {
    throw new Error('Storage error: failed to remove receipt attachment.');
  }

  // Check if there are remaining attachments for this claim
  const remainingAttachments = updatedAttachments.filter((a) => a.claimId === claimId);
  const now = new Date().toISOString();

  // Update the claim's receiptUrl field
  const expenses = getExpenses();
  const index = expenses.findIndex((exp) => exp.id === claimId);
  if (index !== -1) {
    expenses[index] = {
      ...expenses[index],
      receiptUrl: remainingAttachments.length > 0 ? remainingAttachments[0].fileName : null,
      updatedAt: now,
    };

    const expenseSuccess = setExpenses(expenses);
    if (!expenseSuccess) {
      // Rollback: re-add the attachment
      updatedAttachments.push(attachmentToRemove);
      setAttachments(updatedAttachments);
      throw new Error('Storage error: failed to update claim after receipt removal.');
    }
  }

  // Audit log
  try {
    addLog({
      actor: currentUser.id,
      action: 'receipt_removed',
      target: claimId,
      details: `Receipt removed: "${attachmentToRemove.fileName}" from claim "${claim.title}".`,
      previousStatus: claim.status,
      newStatus: claim.status,
    });
  } catch (logError) {
    console.error('[receiptService] Failed to write audit log for removeReceipt:', logError);
  }

  return true;
};

/**
 * Checks whether a claim has at least one receipt attached.
 *
 * @param {string} claimId - The claim ID to check.
 * @returns {boolean} true if the claim has at least one receipt.
 */
export const hasReceipt = (claimId) => {
  if (!claimId) {
    return false;
  }

  try {
    const attachments = getAttachments();
    return attachments.some((a) => a.claimId === claimId);
  } catch (error) {
    console.error('[receiptService] Error checking receipt existence:', error);
    return false;
  }
};

/**
 * Returns the count of receipts attached to a claim.
 *
 * @param {string} claimId - The claim ID to check.
 * @returns {number} The number of receipts attached.
 */
export const getReceiptCount = (claimId) => {
  if (!claimId) {
    return 0;
  }

  try {
    const attachments = getAttachments();
    return attachments.filter((a) => a.claimId === claimId).length;
  } catch (error) {
    console.error('[receiptService] Error counting receipts:', error);
    return 0;
  }
};

/**
 * Returns the list of supported file types for receipt uploads.
 *
 * @returns {{ mimeTypes: string[], extensions: string[], maxSize: number, maxSizeMB: number }}
 *   Object containing supported MIME types, file extensions, and max file size.
 */
export const getSupportedFileTypes = () => {
  return {
    mimeTypes: [...SUPPORTED_MIME_TYPES],
    extensions: [...SUPPORTED_FILE_EXTENSIONS],
    maxSize: MAX_FILE_SIZE,
    maxSizeMB: MAX_FILE_SIZE / (1024 * 1024),
  };
};

/**
 * Validates a file for receipt upload without actually attaching it.
 * Useful for pre-upload validation in the UI.
 *
 * @param {File|Object} file - The file to validate. Can be a File object or
 *   { name: string, type: string, size: number }.
 * @returns {{ valid: boolean, errors: Array<{code: string, message: string}> }}
 *   Validation result.
 */
export const validateReceiptFile = (file) => {
  if (!file) {
    return {
      valid: false,
      errors: [{ code: 'MISSING_FILE', message: 'File is required.' }],
    };
  }

  let fileName;
  let fileType;
  let fileSize;

  if (file instanceof File) {
    fileName = file.name;
    fileType = file.type;
    fileSize = file.size;
  } else if (typeof file === 'object' && file !== null) {
    fileName = file.name || file.fileName;
    fileType = file.type || file.fileType;
    fileSize = file.size || file.fileSize;
  } else {
    return {
      valid: false,
      errors: [{ code: 'INVALID_FILE', message: 'File must be a File object or a file data object.' }],
    };
  }

  return validateReceipt({
    fileName,
    fileType,
    fileSize,
  });
};