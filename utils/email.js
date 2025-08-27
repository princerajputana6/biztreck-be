const nodemailer = require('nodemailer');

// Create transporter
const createTransporter = () => {
  // Check if email credentials are configured
  if (!process.env.EMAIL_USER || process.env.EMAIL_USER === 'your-email@gmail.com') {
    console.warn('⚠️  Email credentials not configured. Using Ethereal test account.');
    // For development - use Ethereal fake SMTP
    return nodemailer.createTransporter({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: 'princerajputana5@gmail.com',
        pass: 'Rajputana@123'
      }
    });
  }

  return nodemailer.createTransporter({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: process.env.EMAIL_PORT || 587,
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

// Send password reset email
const sendPasswordResetEmail = async (email, resetToken, firstName) => {
  const transporter = createTransporter();

  const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

  const htmlTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Password Reset - BizTreck</title>
        <style>
            body {
                font-family: Arial, sans-serif;
                line-height: 1.6;
                color: #333;
                max-width: 600px;
                margin: 0 auto;
                padding: 20px;
            }
            .header {
                background-color: #4f46e5;
                color: white;
                padding: 20px;
                text-align: center;
                border-radius: 8px 8px 0 0;
            }
            .content {
                background-color: #f9fafb;
                padding: 30px;
                border-radius: 0 0 8px 8px;
            }
            .button {
                display: inline-block;
                background-color: #4f46e5;
                color: white;
                padding: 12px 24px;
                text-decoration: none;
                border-radius: 6px;
                margin: 20px 0;
                font-weight: bold;
            }
            .warning {
                background-color: #fef3cd;
                border: 1px solid #fecaca;
                color: #92400e;
                padding: 15px;
                border-radius: 6px;
                margin: 20px 0;
            }
            .footer {
                text-align: center;
                font-size: 12px;
                color: #6b7280;
                margin-top: 30px;
                padding-top: 20px;
                border-top: 1px solid #e5e7eb;
            }
        </style>
    </head>
    <body>
        <div class="header">
            <h1>🔐 Password Reset Request</h1>
        </div>
        
        <div class="content">
            <h2>Hello ${firstName}!</h2>
            
            <p>We received a request to reset your password for your BizTreck account.</p>
            
            <p>Click the button below to reset your password:</p>
            
            <a href="${resetUrl}" class="button">Reset Password</a>
            
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; background-color: #e5e7eb; padding: 10px; border-radius: 4px;">
                ${resetUrl}
            </p>
            
            <div class="warning">
                <strong>⚠️ Important:</strong> This link will expire in 10 minutes for security reasons.
            </div>
            
            <p>If you didn't request a password reset, please ignore this email. Your password will remain unchanged.</p>
            
            <p>For security reasons, please don't share this email with anyone.</p>
            
            <p>Best regards,<br>The BizTreck Team</p>
        </div>
        
        <div class="footer">
            <p>This is an automated email. Please do not reply to this message.</p>
            <p>© 2024 BizTreck. All rights reserved.</p>
        </div>
    </body>
    </html>
  `;

  const textTemplate = `
    Password Reset Request - BizTreck

    Hello ${firstName}!

    We received a request to reset your password for your BizTreck account.

    To reset your password, please visit the following link:
    ${resetUrl}

    This link will expire in 10 minutes for security reasons.

    If you didn't request a password reset, please ignore this email. Your password will remain unchanged.

    For security reasons, please don't share this email with anyone.

    Best regards,
    The BizTreck Team

    ---
    This is an automated email. Please do not reply to this message.
    © 2024 BizTreck. All rights reserved.
  `;

  const mailOptions = {
    from: `"BizTreck" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: '🔐 Reset Your BizTreck Password',
    text: textTemplate,
    html: htmlTemplate,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Password reset email sent:', info.messageId);
    
    // If using Ethereal, log the preview URL
    if (process.env.EMAIL_USER === 'your-email@gmail.com' || !process.env.EMAIL_USER) {
      console.log('📧 Preview email at:', nodemailer.getTestMessageUrl(info));
    }
    
    return info;
  } catch (error) {
    console.error('Error sending password reset email:', error);
    throw error;
  }
};

// Send welcome email
const sendWelcomeEmail = async (email, firstName, tempPassword = null) => {
  const transporter = createTransporter();

  const loginUrl = `${process.env.FRONTEND_URL}/login`;

  const htmlTemplate = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Welcome to BizTreck</title>
        <style>
            body {
                font-family: Arial, sans-serif;
                line-height: 1.6;
                color: #333;
                max-width: 600px;
                margin: 0 auto;
                padding: 20px;
            }
            .header {
                background-color: #10b981;
                color: white;
                padding: 20px;
                text-align: center;
                border-radius: 8px 8px 0 0;
            }
            .content {
                background-color: #f9fafb;
                padding: 30px;
                border-radius: 0 0 8px 8px;
            }
            .button {
                display: inline-block;
                background-color: #10b981;
                color: white;
                padding: 12px 24px;
                text-decoration: none;
                border-radius: 6px;
                margin: 20px 0;
                font-weight: bold;
            }
            .credentials {
                background-color: #fef3cd;
                border: 1px solid #fbbf24;
                color: #92400e;
                padding: 15px;
                border-radius: 6px;
                margin: 20px 0;
            }
            .footer {
                text-align: center;
                font-size: 12px;
                color: #6b7280;
                margin-top: 30px;
                padding-top: 20px;
                border-top: 1px solid #e5e7eb;
            }
        </style>
    </head>
    <body>
        <div class="header">
            <h1>🎉 Welcome to BizTreck!</h1>
        </div>
        
        <div class="content">
            <h2>Hello ${firstName}!</h2>
            
            <p>Welcome to BizTreck! Your account has been successfully created.</p>
            
            ${tempPassword ? `
            <div class="credentials">
                <strong>🔑 Your login credentials:</strong><br>
                Email: ${email}<br>
                Temporary Password: ${tempPassword}<br><br>
                <strong>Please change your password after your first login for security.</strong>
            </div>
            ` : ''}
            
            <p>You can now access your account and start managing your business operations.</p>
            
            <a href="${loginUrl}" class="button">Login to BizTreck</a>
            
            <p>If you have any questions or need assistance, please don't hesitate to contact our support team.</p>
            
            <p>Best regards,<br>The BizTreck Team</p>
        </div>
        
        <div class="footer">
            <p>This is an automated email. Please do not reply to this message.</p>
            <p>© 2024 BizTreck. All rights reserved.</p>
        </div>
    </body>
    </html>
  `;

  const mailOptions = {
    from: `"BizTreck" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: '🎉 Welcome to BizTreck!',
    html: htmlTemplate,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Welcome email sent:', info.messageId);
    return info;
  } catch (error) {
    console.error('Error sending welcome email:', error);
    throw new Error('Failed to send welcome email');
  }
};

module.exports = {
  sendPasswordResetEmail,
  sendWelcomeEmail
};
