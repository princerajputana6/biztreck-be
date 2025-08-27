const express = require('express');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const authService = require('../services/authService');
const { generateTokens, authenticateToken, verifyRefreshToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const {
  validateLogin,
  validateRegistration,
  validatePasswordResetRequest,
  validatePasswordReset,
  validateChangePassword,
  validateRefreshToken
} = require('../middleware/validation');
const { sendPasswordResetEmail } = require('../utils/email');

const router = express.Router();

// Rate limiting for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS) || 5,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiting to sensitive auth routes
router.use('/login', authLimiter);
router.use('/register', authLimiter);
router.use('/forgot-password', authLimiter);
router.use('/reset-password', authLimiter);

// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public (but can be restricted based on business logic)
router.post('/register', validateRegistration, asyncHandler(async (req, res) => {
  const { email, password, profile, role } = req.body;

  // Check if user already exists
  const existingUser = await authService.findUserByEmail(email);
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User with this email already exists'
    });
  }

  // For now, new registrations will go to the clients collection by default
  const Client = require('../models/Client');
  
  // Create new user in clients collection
  const user = new Client({
    email,
    password,
    profile
  });

  await user.save();

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user._id);

  // Store refresh token
  const refreshTokenExpiry = new Date();
  refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + 7); // 7 days

  await authService.addRefreshToken(user._id, refreshToken, refreshTokenExpiry);

  // Remove sensitive data and add role
  const userObj = user.toObject();
  userObj.role = 'client';
  delete userObj.password;
  delete userObj.passwordResetToken;
  delete userObj.passwordResetExpires;
  delete userObj.refreshTokens;

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      user: userObj,
      accessToken,
      refreshToken
    }
  });
}));

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', validateLogin, asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Authenticate user across all collections
  const authResult = await authService.authenticateUser(email, password);

  if (!authResult) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password'
    });
  }

  const { user, userDoc } = authResult;

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user._id);

  // Store refresh token
  const refreshTokenExpiry = new Date();
  refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + 7); // 7 days

  await authService.addRefreshToken(user._id, refreshToken, refreshTokenExpiry);

  // Update last login
  await authService.updateLastLogin(user._id);

  // Remove sensitive data
  delete user.password;
  delete user.passwordResetToken;
  delete user.passwordResetExpires;
  delete user.refreshTokens;

  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user,
      accessToken,
      refreshToken
    }
  });
}));

// @route   POST /api/auth/refresh
// @desc    Refresh access token
// @access  Public
router.post('/refresh', validateRefreshToken, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  // Verify refresh token
  const user = await verifyRefreshToken(refreshToken);

  // Generate new access token
  const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id);

  // Remove old refresh token and add new one
  await authService.removeRefreshToken(user._id, refreshToken);
  
  const refreshTokenExpiry = new Date();
  refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + 7); // 7 days

  await authService.addRefreshToken(user._id, newRefreshToken, refreshTokenExpiry);

  res.json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      accessToken,
      refreshToken: newRefreshToken
    }
  });
}));

// @route   POST /api/auth/logout
// @desc    Logout user (invalidate refresh token)
// @access  Private
router.post('/logout', authenticateToken, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (refreshToken) {
    // Remove specific refresh token
    await authService.removeRefreshToken(req.user._id, refreshToken);
  } else {
    // Remove all refresh tokens (logout from all devices)
    await authService.clearAllRefreshTokens(req.user._id);
  }

  res.json({
    success: true,
    message: 'Logout successful'
  });
}));

// @route   POST /api/auth/logout-all
// @desc    Logout from all devices
// @access  Private
router.post('/logout-all', authenticateToken, asyncHandler(async (req, res) => {
  await authService.clearAllRefreshTokens(req.user._id);

  res.json({
    success: true,
    message: 'Logged out from all devices'
  });
}));

// @route   POST /api/auth/forgot-password
// @desc    Send password reset email
// @access  Public
router.post('/forgot-password', validatePasswordResetRequest, asyncHandler(async (req, res) => {
  const { email } = req.body;

  const result = await authService.findUserByEmail(email);

  if (!result) {
    // Don't reveal if user exists or not
    return res.json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.'
    });
  }

  const { user } = result;

  // Generate reset token
  const resetToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

  // Set reset token and expiry (10 minutes)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
  const tokenSet = await authService.setPasswordResetToken(email, hashedToken, expiresAt);

  if (!tokenSet) {
    return res.status(500).json({
      success: false,
      message: 'Failed to generate password reset token. Please try again.'
    });
  }

  try {
    // Send reset email
    await sendPasswordResetEmail(user.email, resetToken, user.profile.firstName);

    res.json({
      success: true,
      message: 'Password reset email sent successfully'
    });
  } catch (error) {
    // Reset the fields if email fails
    await authService.setPasswordResetToken(email, undefined, undefined);

    console.error('Password reset email error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send password reset email. Please try again.'
    });
  }
}));

// @route   POST /api/auth/reset-password
// @desc    Reset password using token
// @access  Public
router.post('/reset-password', validatePasswordReset, asyncHandler(async (req, res) => {
  const { token, password } = req.body;

  // Hash the provided token
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  // Reset password using auth service
  const resetSuccess = await authService.resetPassword(hashedToken, password);

  if (!resetSuccess) {
    return res.status(400).json({
      success: false,
      message: 'Invalid or expired reset token'
    });
  }

  res.json({
    success: true,
    message: 'Password reset successful'
  });
}));

// @route   POST /api/auth/change-password
// @desc    Change password (when logged in)
// @access  Private
router.post('/change-password', authenticateToken, validateChangePassword, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  // Get user with password from appropriate collection
  const result = await authService.findUserById(req.user._id);
  
  if (!result) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  const { model } = result;
  const user = await model.findById(req.user._id).select('+password');

  // Verify current password
  const isCurrentPasswordValid = await user.comparePassword(currentPassword);

  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      success: false,
      message: 'Current password is incorrect'
    });
  }

  // Set new password
  user.password = newPassword;

  // Clear all refresh tokens except current session (optional)
  // user.refreshTokens = [];

  await user.save();

  res.json({
    success: true,
    message: 'Password changed successfully'
  });
}));

// @route   GET /api/auth/verify-token
// @desc    Verify if token is valid
// @access  Private
router.get('/verify-token', authenticateToken, (req, res) => {
  res.json({
    success: true,
    message: 'Token is valid',
    data: {
      user: req.user
    }
  });
});

// @route   GET /api/auth/me
// @desc    Get current user profile
// @access  Private
router.get('/me', authenticateToken, (req, res) => {
  res.json({
    success: true,
    data: {
      user: req.user
    }
  });
});

module.exports = router;
