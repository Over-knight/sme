import * as dotenv from 'dotenv';
dotenv.config();

// Prefer Resend for verification emails if RESEND_API_KEY is provided.
// Fallback: console.log in development; nodemailer in production if SMTP is configured.
import nodemailer from 'nodemailer';
import { Resend } from 'resend';

const RESEND_API_KEY = process.env.RESEND_API_KEY;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendResetEmail = async (to: string, resetUrl: string): Promise<EmailResult> => {
  const subject = 'Password Reset Request';
  const html = `
    <h2>Password Reset Request</h2>
    <p>You requested a password reset. Click the link below to reset your password:</p>
    <a href="${resetUrl}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a>
    <p>This link will expire in 1 hour.</p>
    <p>If you didn't request this, please ignore this email.</p>
  `;

  // If Resend configured, use it (preferred)
  if (RESEND_API_KEY) {
    try {
      const resend = new Resend(RESEND_API_KEY);
      const mailData = {
        from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
        to: [to], // Resend expects an array
        subject,
        html,
      };
      
      const { data, error } = await resend.emails.send(mailData);
      
      if (error) {
        console.error('Resend API error:', error);
        return { success: false, error };
      }
      
      console.log(`📧 Sent "${subject}" to ${to} (via Resend)`);
      return { success: true, data };
    } catch (err) {
      console.error('Resend API failed to send reset email:', err);
      return { success: false, error: err };
    }
  }

  // Non-production: log to console (preview mode)
  if (process.env.NODE_ENV !== 'production') {
    console.log(`📧 Sent "${subject}" to ${to} (dev preview)`);
    console.log(`📧 Email to: ${to}\nReset Link: ${resetUrl}`);
    return { success: false }; // Preview only, not actually sent
  }

  // Production fallback: nodemailer if SMTP configured
  if (process.env.SMTP_USER) {
    try {
      await transporter.sendMail({
        from: `"NitHub Space" <${process.env.EMAIL_FROM}>`,
        to,
        subject,
        html,
      });
      console.log(`📧 Sent "${subject}" to ${to} (via SMTP)`);
      return { success: true };
    } catch (error) {
      console.error('Failed to send reset email via SMTP:', error);
      return { success: false, error };
    }
  }

  // If all else fails, log preview
  console.warn('No email provider configured. Reset email was logged to console.');
  console.log(`📧 Sent "${subject}" to ${to} (no provider configured)`);
  console.log(`📧 Email to: ${to}\nReset Link: ${resetUrl}`);
  return { success: false };
};

export const sendBookingConfirmationEmail = async (
  to: string,
  bookingDetails: {
    bookingType: string;
    bookingDate: string;
    bookingId: string;
    userName: string;
  }
): Promise<void> => {
  console.log(`📧 Booking confirmation email to: ${to}\nBooking ID: ${bookingDetails.bookingId}`);
  if (process.env.NODE_ENV === 'production' && process.env.SMTP_USER) {
    try {
      const subject = `Coworking Space Booking Confirmation - ${bookingDetails.bookingType === 'day_pass' ? 'Day Pass' : 'Monthly Subscription'}`;
      await transporter.sendMail({
        from: `"NitHub Space" <${process.env.EMAIL_FROM}>`,
        to,
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Booking Confirmation</h2>
            <p>Dear ${bookingDetails.userName},</p>
            <p>Your coworking space booking has been confirmed!</p>
            <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #495057;">Booking Details</h3>
              <p><strong>Booking Type:</strong> ${bookingDetails.bookingType === 'day_pass' ? 'Day Pass' : 'Monthly Subscription'}</p>
              <p><strong>Date:</strong> ${new Date(bookingDetails.bookingDate).toLocaleDateString()}</p>
              <p><strong>Booking ID:</strong> ${bookingDetails.bookingId}</p>
            </div>
            <p>Please arrive at the coworking space on your booked date. If you need to cancel, please do so at least 24 hours in advance.</p>
            <p>Thank you for choosing our coworking space!</p>
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #dee2e6;">
            <p style="color: #6c757d; font-size: 12px;">This is an automated message. Please do not reply to this email.</p>
          </div>
        `,
      });
    } catch (error) {
      console.error('Failed to send booking confirmation email:', error);
    }
  }
};

export const sendBookingCancellationEmail = async (
  to: string,
  bookingDetails: {
    bookingType: string;
    bookingDate: string;
    bookingId: string;
    userName: string;
    cancellationReason?: string;
  }
): Promise<void> => {
  console.log(`📧 Booking cancellation email to: ${to}\nBooking ID: ${bookingDetails.bookingId}`);
  if (process.env.NODE_ENV === 'production' && process.env.SMTP_USER) {
    try {
      await transporter.sendMail({
        from: `"NitHub Space" <${process.env.EMAIL_FROM}>`,
        to,
        subject: 'Coworking Space Booking Cancelled',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #dc3545;">Booking Cancelled</h2>
            <p>Dear ${bookingDetails.userName},</p>
            <p>Your coworking space booking has been successfully cancelled.</p>
            <div style="background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #495057;">Cancelled Booking Details</h3>
              <p><strong>Booking Type:</strong> ${bookingDetails.bookingType === 'day_pass' ? 'Day Pass' : 'Monthly Subscription'}</p>
              <p><strong>Date:</strong> ${new Date(bookingDetails.bookingDate).toLocaleDateString()}</p>
              <p><strong>Booking ID:</strong> ${bookingDetails.bookingId}</p>
              ${bookingDetails.cancellationReason ? `<p><strong>Reason:</strong> ${bookingDetails.cancellationReason}</p>` : ''}
            </div>
            <p>If you have any questions or need to make a new booking, please contact our support team.</p>
            <p>Thank you for your understanding!</p>
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #dee2e6;">
            <p style="color: #6c757d; font-size: 12px;">This is an automated message. Please do not reply to this email.</p>
          </div>
        `,
      });
    } catch (error) {
      console.error('Failed to send booking cancellation email:', error);
    }
  }
};

type EmailResult = { success: boolean; error?: any; data?: any; preview?: string };

export const sendVerificationCodeEmail = async (to: string, code: string): Promise<EmailResult> => {
  const subject = 'Verify Your Email';
  const html = `
    <h2>Email Verification</h2>
    <p>Your verification code is:</p>
    <div style="font-size: 2em; font-weight: bold; letter-spacing: 0.2em;">${code}</div>
    <p>This code will expire in 10 minutes.</p>
    <p>If you did not request this, please ignore this email.</p>
  `;

  // Helper: preview log (subject + recipient + html) so developers can see the exact message
  const preview = () => {
    console.log(`\n📧 EMAIL PREVIEW\nSubject: ${subject}\nTo: ${to}\nHTML:\n${html}\n`);
  };

  // If Resend configured, use it (preferred)
  if (RESEND_API_KEY) {
    try {
      const resend = new Resend(RESEND_API_KEY);
      const mailData = {
        from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
        to: [to], // Resend expects an array
        subject,
        html,
      };
      
      console.log(`🔍 Attempting to send email via Resend:`, { 
        from: mailData.from, 
        to: mailData.to, 
        subject: mailData.subject 
      });
      
      const { data, error } = await resend.emails.send(mailData);
      
      if (error) {
        console.error('❌ Resend API error:', error);
        // If it's a domain verification error, fall back to console logging in development
        if (process.env.NODE_ENV !== 'production' && (
          error.message?.includes('verify a domain') || 
          error.message?.includes('testing emails') ||
          (error as any).statusCode === 403
        )) {
          console.log(`📧 Resend blocked (domain not verified), falling back to SMTP...`);
          // Try SMTP fallback instead of just showing preview
          if (process.env.SMTP_USER) {
            try {
              await transporter.sendMail({
                from: `"NitHub Space" <${process.env.SMTP_USER}>`,
                to,
                subject,
                html,
              });
              console.log(`📧 Sent "${subject}" to ${to} (via SMTP fallback)`);
              preview();
              return { success: true };
            } catch (smtpError) {
              console.error('SMTP fallback also failed:', smtpError);
              preview();
              return { success: false, error, preview: `Email would be sent to ${to} with code: ${code}` };
            }
          } else {
            preview();
            return { success: false, error, preview: `Email would be sent to ${to} with code: ${code}` };
          }
        }
        return { success: false, error };
      }
      
      console.log(`✅ Resend API Response:`, JSON.stringify(data, null, 2));
      console.log(`📧 Sent "${subject}" to ${to} (via Resend)`);
      preview();
      return { success: true, data };
    } catch (err) {
      console.error('❌ Resend API failed to send verification email:', err);
      // Log more details about the error
      if (err instanceof Error) {
        console.error('Error message:', err.message);
        console.error('Error stack:', err.stack);
      }
      return { success: false, error: err };
    }
  }

  // Non-production: log to console (preview mode)
  if (process.env.NODE_ENV !== 'production') {
    console.log(`📧 Sent "${subject}" to ${to} (dev preview)`);
    preview();
    return { success: false }; // Preview only, not actually sent
  }

  // Production fallback: nodemailer if SMTP configured
  if (process.env.SMTP_USER) {
    try {
      await transporter.sendMail({
        from: `"NitHub Space" <${process.env.EMAIL_FROM}>`,
        to,
        subject,
        html,
      });
      console.log(`📧 Sent "${subject}" to ${to} (via SMTP)`);
      preview();
      return { success: true };
    } catch (error) {
      console.error('Failed to send verification code email via SMTP:', error);
      return { success: false, error };
    }
  }

  // If all else fails, log preview
  console.warn('No email provider configured (RESEND_API_KEY or SMTP_USER). Verification email was logged to console.');
  console.log(`📧 Sent "${subject}" to ${to} (no provider configured)`);
  console.log(`📧 Verification code: ${code}`);
  return { success: false };
};