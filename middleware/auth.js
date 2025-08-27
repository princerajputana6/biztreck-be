const jwt = require('jsonwebtoken');
const authService = require('../services/authService');

// Generate JWT tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '15m' }
  );

  const refreshToken = jwt.sign(
    { userId, type: 'refresh' },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d' }
  );

  return { accessToken, refreshToken };
};

// Verify JWT token middleware
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access token required'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Find user across all collections
    const result = await authService.findUserById(decoded.userId);

    if (!result) {
      return res.status(401).json({
        success: false,
        message: 'User not found'
      });
    }

    const { user } = result;

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated'
      });
    }

    // Remove sensitive data
    delete user.password;
    delete user.passwordResetToken;
    delete user.passwordResetExpires;
    delete user.refreshTokens;

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Access token expired',
        code: 'TOKEN_EXPIRED'
      });
    }

    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid access token'
      });
    }

    console.error('Auth middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Verify refresh token
const verifyRefreshToken = async (refreshToken) => {
  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    if (decoded.type !== 'refresh') {
      throw new Error('Invalid token type');
    }

    const result = await authService.findUserById(decoded.userId);
    
    if (!result || !result.user.isActive) {
      throw new Error('User not found or inactive');
    }

    // Check if refresh token exists in user's refresh tokens
    const tokenExists = await authService.verifyRefreshToken(decoded.userId, refreshToken);

    if (!tokenExists) {
      throw new Error('Refresh token not found or expired');
    }

    return result.user;
  } catch (error) {
    throw new Error('Invalid refresh token');
  }
};

// Role-based access control middleware
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions'
      });
    }

    next();
  };
};

// Permission-based access control middleware
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    // Check permission using auth service
    const rolePermissions = authService.getRolePermissions(req.user.role);
    const hasPermission = rolePermissions.includes(permission) || 
                         (req.user.permissions && req.user.permissions.includes(permission));
    
    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: `Permission '${permission}' required`
      });
    }

    next();
  };
};

// Optional authentication middleware (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const result = await authService.findUserById(decoded.userId);

      if (result && result.user.isActive) {
        // Remove sensitive data
        delete result.user.password;
        delete result.user.passwordResetToken;
        delete result.user.passwordResetExpires;
        delete result.user.refreshTokens;
        
        req.user = result.user;
      }
    }

    next();
  } catch (error) {
    // Ignore token errors in optional auth
    next();
  }
};

module.exports = {
  generateTokens,
  authenticateToken,
  verifyRefreshToken,
  requireRole,
  requirePermission,
  optionalAuth
};
