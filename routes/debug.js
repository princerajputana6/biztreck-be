const express = require('express');
const authService = require('../services/authService');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// @route   GET /api/debug/collections
// @desc    List all collections and their document counts
// @access  Public (for debugging)
router.get('/collections', asyncHandler(async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const collections = await mongoose.connection.db.listCollections().toArray();
    
    const collectionInfo = [];
    
    for (const collection of collections) {
      const count = await mongoose.connection.db.collection(collection.name).countDocuments();
      collectionInfo.push({
        name: collection.name,
        count: count
      });
    }
    
    res.json({
      success: true,
      data: {
        collections: collectionInfo,
        totalCollections: collections.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching collections',
      error: error.message
    });
  }
}));

// @route   POST /api/debug/find-user
// @desc    Find user by email for debugging
// @access  Public (for debugging)
router.post('/find-user', asyncHandler(async (req, res) => {
  const { email } = req.body;
  
  if (!email) {
    return res.status(400).json({
      success: false,
      message: 'Email is required'
    });
  }
  
  try {
    const result = await authService.findUserByEmail(email);
    
    if (result) {
      // Remove sensitive data for debugging
      const debugUser = { ...result.user };
      delete debugUser.password;
      delete debugUser.passwordResetToken;
      delete debugUser.passwordResetExpires;
      delete debugUser.refreshTokens;
      
      res.json({
        success: true,
        message: 'User found',
        data: {
          user: debugUser,
          role: result.role,
          collection: result.user._model
        }
      });
    } else {
      res.json({
        success: false,
        message: 'User not found'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error finding user',
      error: error.message
    });
  }
}));

// @route   POST /api/debug/test-auth
// @desc    Test authentication flow
// @access  Public (for debugging)
router.post('/test-auth', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required'
    });
  }
  
  try {
    const authResult = await authService.authenticateUser(email, password);
    
    if (authResult) {
      // Remove sensitive data for debugging
      const debugUser = { ...authResult.user };
      delete debugUser.password;
      delete debugUser.passwordResetToken;
      delete debugUser.passwordResetExpires;
      delete debugUser.refreshTokens;
      
      res.json({
        success: true,
        message: 'Authentication successful',
        data: {
          user: debugUser,
          role: authResult.role,
          collection: authResult.user._model
        }
      });
    } else {
      res.json({
        success: false,
        message: 'Authentication failed'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error during authentication',
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
}));

module.exports = router;
