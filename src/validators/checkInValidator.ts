import Joi from 'joi';

/**
 * Check-in validation schema
 */
export const checkInSchema = Joi.object({
  bookingId: Joi.string().optional(),
  method: Joi.string().valid('api', 'nfc', 'qr_code').optional().default('api'),
  nfcTagId: Joi.string().optional(),
  qrCodeId: Joi.string().optional(),
}).custom((value, helpers) => {
  // If method is NFC, nfcTagId is required
  if (value.method === 'nfc' && !value.nfcTagId) {
    return helpers.error('any.custom', { message: 'NFC tag ID is required when using NFC method' });
  }
  // If method is QR_CODE, qrCodeId is required
  if (value.method === 'qr_code' && !value.qrCodeId) {
    return helpers.error('any.custom', { message: 'QR code ID is required when using QR code method' });
  }
  return value;
});

/**
 * Check-out validation schema
 */
export const checkOutSchema = Joi.object({
  method: Joi.string().valid('api', 'nfc', 'qr_code').optional().default('api'),
});

/**
 * NFC verification validation schema
 */
export const nfcVerificationSchema = Joi.object({
  nfcTagId: Joi.string().required(),
});

/**
 * QR code verification validation schema
 */
export const qrVerificationSchema = Joi.object({
  qrCodeId: Joi.string().required(),
});

/**
 * Usage analytics query validation schema
 */
export const usageAnalyticsQuerySchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional().greater(Joi.ref('startDate')),
});
