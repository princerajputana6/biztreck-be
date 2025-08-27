const SuperAdmin = require('../models/SuperAdmin');
const Admin = require('../models/Admin');
const Manager = require('../models/Manager');
const Developer = require('../models/Developer');
const Client = require('../models/Client');

/**
 * Service to handle authentication across multiple user collections
 */
class AuthService {
  constructor() {
    // Define the models and their corresponding roles
    this.userModels = [
      { model: SuperAdmin, role: 'super_admin' },
      { model: Admin, role: 'admin' },
      { model: Manager, role: 'manager' },
      { model: Developer, role: 'developer' },
      { model: Client, role: 'client' }
    ];
  }

  /**
   * Find user by email across all collections
   * @param {string} email 
   * @returns {Object|null} User object with role or null if not found
   */
  async findUserByEmail(email) {
    for (const { model, role } of this.userModels) {
      try {
        const user = await model.findOne({ email }).select('+password');
        if (user) {
          // Add role to user object
          const userObj = user.toObject();
          userObj.role = role;
          userObj._model = model.modelName;
          return { user: userObj, model, role };
        }
      } catch (error) {
        console.error(`Error searching in ${model.modelName}:`, error);
      }
    }
    return null;
  }

  /**
   * Find user by ID across all collections
   * @param {string} userId 
   * @returns {Object|null} User object with role or null if not found
   */
  async findUserById(userId) {
    for (const { model, role } of this.userModels) {
      try {
        const user = await model.findById(userId);
        if (user) {
          const userObj = user.toObject();
          userObj.role = role;
          userObj._model = model.modelName;
          return { user: userObj, model, role };
        }
      } catch (error) {
        // Continue searching in other collections
        continue;
      }
    }
    return null;
  }

  /**
   * Authenticate user credentials
   * @param {string} email 
   * @param {string} password 
   * @returns {Object|null} Authenticated user or null
   */
  async authenticateUser(email, password) {
    const result = await this.findUserByEmail(email);
    
    if (!result) {
      return null;
    }

    const { user, model, role } = result;
    
    // Get the actual user document for password comparison
    const userDoc = await model.findOne({ email }).select('+password');
    
    if (!userDoc) {
      return null;
    }

    // Check password
    const isPasswordValid = await userDoc.comparePassword(password);
    
    if (!isPasswordValid) {
      return null;
    }

    // Check if user is active
    if (!userDoc.isActive) {
      return null;
    }

    // Return user with role
    const authenticatedUser = userDoc.toObject();
    authenticatedUser.role = role;
    authenticatedUser._model = model.modelName;
    
    return {
      user: authenticatedUser,
      userDoc, // Return the document for further operations
      model,
      role
    };
  }

  /**
   * Update user's last login
   * @param {string} userId 
   * @returns {boolean} Success status
   */
  async updateLastLogin(userId) {
    const result = await this.findUserById(userId);
    
    if (!result) {
      return false;
    }

    const { model } = result;
    
    try {
      await model.findByIdAndUpdate(userId, {
        lastLogin: new Date()
      });
      return true;
    } catch (error) {
      console.error('Error updating last login:', error);
      return false;
    }
  }

  /**
   * Add refresh token to user
   * @param {string} userId 
   * @param {string} refreshToken 
   * @param {Date} expiresAt 
   * @returns {boolean} Success status
   */
  async addRefreshToken(userId, refreshToken, expiresAt) {
    const result = await this.findUserById(userId);
    
    if (!result) {
      return false;
    }

    const { model } = result;
    
    try {
      await model.findByIdAndUpdate(userId, {
        $push: {
          refreshTokens: {
            token: refreshToken,
            createdAt: new Date(),
            expiresAt: expiresAt
          }
        }
      });
      return true;
    } catch (error) {
      console.error('Error adding refresh token:', error);
      return false;
    }
  }

  /**
   * Remove refresh token from user
   * @param {string} userId 
   * @param {string} refreshToken 
   * @returns {boolean} Success status
   */
  async removeRefreshToken(userId, refreshToken) {
    const result = await this.findUserById(userId);
    
    if (!result) {
      return false;
    }

    const { model } = result;
    
    try {
      await model.findByIdAndUpdate(userId, {
        $pull: {
          refreshTokens: { token: refreshToken }
        }
      });
      return true;
    } catch (error) {
      console.error('Error removing refresh token:', error);
      return false;
    }
  }

  /**
   * Clear all refresh tokens for user
   * @param {string} userId 
   * @returns {boolean} Success status
   */
  async clearAllRefreshTokens(userId) {
    const result = await this.findUserById(userId);
    
    if (!result) {
      return false;
    }

    const { model } = result;
    
    try {
      await model.findByIdAndUpdate(userId, {
        $set: { refreshTokens: [] }
      });
      return true;
    } catch (error) {
      console.error('Error clearing refresh tokens:', error);
      return false;
    }
  }

  /**
   * Verify refresh token
   * @param {string} userId 
   * @param {string} refreshToken 
   * @returns {boolean} Token validity
   */
  async verifyRefreshToken(userId, refreshToken) {
    const result = await this.findUserById(userId);
    
    if (!result) {
      return false;
    }

    const { model } = result;
    
    try {
      const user = await model.findById(userId);
      if (!user) return false;

      const tokenExists = user.refreshTokens.some(
        token => token.token === refreshToken && token.expiresAt > new Date()
      );

      return tokenExists;
    } catch (error) {
      console.error('Error verifying refresh token:', error);
      return false;
    }
  }

  /**
   * Set password reset token
   * @param {string} email 
   * @param {string} resetToken 
   * @param {Date} expiresAt 
   * @returns {boolean} Success status
   */
  async setPasswordResetToken(email, resetToken, expiresAt) {
    const result = await this.findUserByEmail(email);
    
    if (!result) {
      return false;
    }

    const { model } = result;
    
    try {
      await model.findOneAndUpdate(
        { email },
        {
          passwordResetToken: resetToken,
          passwordResetExpires: expiresAt
        }
      );
      return true;
    } catch (error) {
      console.error('Error setting password reset token:', error);
      return false;
    }
  }

  /**
   * Find user by password reset token
   * @param {string} resetToken 
   * @returns {Object|null} User or null
   */
  async findUserByResetToken(resetToken) {
    for (const { model, role } of this.userModels) {
      try {
        const user = await model.findOne({
          passwordResetToken: resetToken,
          passwordResetExpires: { $gt: Date.now() }
        });
        
        if (user) {
          const userObj = user.toObject();
          userObj.role = role;
          userObj._model = model.modelName;
          return { user: userObj, userDoc: user, model, role };
        }
      } catch (error) {
        continue;
      }
    }
    return null;
  }

  /**
   * Reset user password
   * @param {string} resetToken 
   * @param {string} newPassword 
   * @returns {boolean} Success status
   */
  async resetPassword(resetToken, newPassword) {
    const result = await this.findUserByResetToken(resetToken);
    
    if (!result) {
      return false;
    }

    const { userDoc } = result;
    
    try {
      userDoc.password = newPassword;
      userDoc.passwordResetToken = undefined;
      userDoc.passwordResetExpires = undefined;
      userDoc.refreshTokens = []; // Clear all refresh tokens
      
      await userDoc.save();
      return true;
    } catch (error) {
      console.error('Error resetting password:', error);
      return false;
    }
  }

  /**
   * Get user role permissions
   * @param {string} role 
   * @returns {Array} Permissions array
   */
  getRolePermissions(role) {
    const rolePermissions = {
      super_admin: [
        'users.read', 'users.write', 'users.delete',
        'projects.read', 'projects.write', 'projects.delete',
        'analytics.read', 'settings.read', 'settings.write',
        'billing.read', 'billing.write'
      ],
      admin: [
        'users.read', 'users.write',
        'projects.read', 'projects.write', 'projects.delete',
        'analytics.read', 'settings.read'
      ],
      manager: [
        'users.read',
        'projects.read', 'projects.write',
        'analytics.read'
      ],
      developer: [
        'projects.read', 'projects.write'
      ],
      client: [
        'projects.read'
      ]
    };
    
    return rolePermissions[role] || [];
  }
}

module.exports = new AuthService();
