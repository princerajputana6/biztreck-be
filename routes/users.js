const express = require('express');
const User = require('../models/User');
const { authenticateToken, requireRole, requirePermission } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validateProfileUpdate } = require('../middleware/validation');

const router = express.Router();

// Apply authentication to all user routes
router.use(authenticateToken);

// @route   GET /api/users/profile
// @desc    Get current user profile
// @access  Private
router.get('/profile', (req, res) => {
  res.json({
    success: true,
    data: {
      user: req.user
    }
  });
});

// @route   PUT /api/users/profile
// @desc    Update current user profile
// @access  Private
router.put('/profile', validateProfileUpdate, asyncHandler(async (req, res) => {
  const { profile, email } = req.body;

  const updateFields = {};

  if (profile) {
    if (profile.firstName) updateFields['profile.firstName'] = profile.firstName;
    if (profile.lastName) updateFields['profile.lastName'] = profile.lastName;
    if (profile.phone !== undefined) updateFields['profile.phone'] = profile.phone;
    if (profile.avatar !== undefined) updateFields['profile.avatar'] = profile.avatar;
    if (profile.address) {
      if (profile.address.street !== undefined) updateFields['profile.address.street'] = profile.address.street;
      if (profile.address.city !== undefined) updateFields['profile.address.city'] = profile.address.city;
      if (profile.address.state !== undefined) updateFields['profile.address.state'] = profile.address.state;
      if (profile.address.country !== undefined) updateFields['profile.address.country'] = profile.address.country;
      if (profile.address.zipCode !== undefined) updateFields['profile.address.zipCode'] = profile.address.zipCode;
    }
  }

  if (email && email !== req.user.email) {
    // Check if email is already taken
    const existingUser = await User.findOne({ email, _id: { $ne: req.user._id } });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Email is already in use'
      });
    }
    updateFields.email = email;
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    updateFields,
    { new: true, runValidators: true }
  ).populate('organization', 'name');

  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      user: updatedUser
    }
  });
}));

// @route   GET /api/users
// @desc    Get all users (admin only)
// @access  Private (Admin)
router.get('/', requirePermission('users.read'), asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search,
    role,
    isActive,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const query = {};

  // Search filter
  if (search) {
    query.$or = [
      { 'profile.firstName': { $regex: search, $options: 'i' } },
      { 'profile.lastName': { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  // Role filter
  if (role) {
    query.role = role;
  }

  // Active status filter
  if (isActive !== undefined) {
    query.isActive = isActive === 'true';
  }

  // If user is not super_admin, only show users from same organization
  if (req.user.role !== 'super_admin' && req.user.organization) {
    query.organization = req.user.organization;
  }

  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
    populate: [
      { path: 'organization', select: 'name' },
      { path: 'createdBy', select: 'profile.firstName profile.lastName email' }
    ]
  };

  const users = await User.paginate(query, options);

  res.json({
    success: true,
    data: users
  });
}));

// @route   GET /api/users/:id
// @desc    Get user by ID
// @access  Private (Admin or same user)
router.get('/:id', requirePermission('users.read'), asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .populate('organization', 'name')
    .populate('createdBy', 'profile.firstName profile.lastName email');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Check if user can view this profile
  if (req.user.role !== 'super_admin' && 
      req.user.role !== 'admin' && 
      req.user._id.toString() !== user._id.toString()) {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }

  res.json({
    success: true,
    data: {
      user
    }
  });
}));

// @route   POST /api/users
// @desc    Create new user (admin only)
// @access  Private (Admin)
router.post('/', requirePermission('users.write'), asyncHandler(async (req, res) => {
  const { email, password, profile, role, permissions, organization } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User with this email already exists'
    });
  }

  // Role validation based on current user's role
  if (req.user.role !== 'super_admin') {
    if (role === 'super_admin' || role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions to create admin users'
      });
    }
  }

  // Handle empty organization string
  const organizationId = organization && organization.trim() !== '' ? organization : null;

  const userData = {
    email,
    password,
    firstName: profile?.firstName,
    lastName: profile?.lastName,
    phone: profile?.phone,
    avatar: profile?.avatar,
    role: role || 'client',
    createdBy: req.user._id
  };

  // Set organization - ensure it's always set
  if (organizationId) {
    userData.organization = organizationId;
  } else if (req.user.organization) {
    userData.organization = req.user.organization;
  } else {
    // Fallback to a default organization or create one
    userData.organization = "507f1f77bcf86cd799439011"; // Default organization ID
  }

  // Set permissions if provided
  if (permissions && Array.isArray(permissions)) {
    userData.permissions = permissions;
  }

  // Add role-specific profile data
  if (req.body.developerProfile) {
    userData.developerProfile = req.body.developerProfile;
  }
  if (req.body.managerProfile) {
    userData.managerProfile = req.body.managerProfile;
  }
  if (req.body.clientProfile) {
    userData.clientProfile = req.body.clientProfile;
  }

  const user = new User(userData);
  await user.save();

  await user.populate([
    { path: 'organization', select: 'name' },
    { path: 'createdBy', select: 'profile.firstName profile.lastName email' }
  ]);

  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: {
      user
    }
  });
}));

// @route   PUT /api/users/:id
// @desc    Update user (admin only)
// @access  Private (Admin)
router.put('/:id', requirePermission('users.write'), asyncHandler(async (req, res) => {
  const { profile, role, permissions, isActive, organization } = req.body;

  const user = await User.findById(req.params.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Prevent non-super-admin from modifying super-admin or admin accounts
  if (req.user.role !== 'super_admin') {
    if (user.role === 'super_admin' || user.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions to modify admin accounts'
      });
    }

    if (role === 'super_admin' || role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Insufficient permissions to assign admin roles'
      });
    }
  }

  // Prevent users from deactivating themselves
  if (req.user._id.toString() === user._id.toString() && isActive === false) {
    return res.status(400).json({
      success: false,
      message: 'Cannot deactivate your own account'
    });
  }

  const updateFields = {};

  if (profile) Object.assign(updateFields, { profile: { ...user.profile.toObject(), ...profile } });
  if (role) updateFields.role = role;
  if (permissions) updateFields.permissions = permissions;
  if (isActive !== undefined) updateFields.isActive = isActive;
  
  // Handle empty organization string
  if (organization !== undefined) {
    const organizationId = organization && organization.trim() !== '' ? organization : null;
    updateFields.organization = organizationId;
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.params.id,
    updateFields,
    { new: true, runValidators: true }
  ).populate([
    { path: 'organization', select: 'name' },
    { path: 'createdBy', select: 'profile.firstName profile.lastName email' }
  ]);

  res.json({
    success: true,
    message: 'User updated successfully',
    data: {
      user: updatedUser
    }
  });
}));

// @route   DELETE /api/users/:id
// @desc    Delete user (super admin only)
// @access  Private (Super Admin)
router.delete('/:id', requireRole('super_admin'), asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Prevent users from deleting themselves
  if (req.user._id.toString() === user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'Cannot delete your own account'
    });
  }

  await User.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'User deleted successfully'
  });
}));

// @route   GET /api/users/stats/overview
// @desc    Get user statistics (admin only)
// @access  Private (Admin)
router.get('/stats/overview', requirePermission('analytics.read'), asyncHandler(async (req, res) => {
  const query = {};

  // If user is not super_admin, only show stats from same organization
  if (req.user.role !== 'super_admin' && req.user.organization) {
    query.organization = req.user.organization;
  }

  const totalUsers = await User.countDocuments(query);
  const activeUsers = await User.countDocuments({ ...query, isActive: true });
  const inactiveUsers = await User.countDocuments({ ...query, isActive: false });

  const usersByRole = await User.aggregate([
    { $match: query },
    { $group: { _id: '$role', count: { $sum: 1 } } }
  ]);

  const recentUsers = await User.find(query)
    .sort({ createdAt: -1 })
    .limit(5)
    .select('profile.firstName profile.lastName email role createdAt')
    .populate('organization', 'name');

  res.json({
    success: true,
    data: {
      totalUsers,
      activeUsers,
      inactiveUsers,
      usersByRole,
      recentUsers
    }
  });
}));

module.exports = router;
