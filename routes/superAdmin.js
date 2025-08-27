const express = require('express');
const crypto = require('crypto');
const SuperAdmin = require('../models/SuperAdmin');
const Admin = require('../models/Admin');
const Manager = require('../models/Manager');
const Developer = require('../models/Developer');
const Client = require('../models/Client');
const User = require('../models/User');
const Organization = require('../models/Organization');
const authService = require('../services/authService');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendWelcomeEmail } = require('../utils/email');

const router = express.Router();

// Apply authentication and super admin role requirement to all routes
router.use(authenticateToken);
router.use(requireRole('super_admin'));

// ==================== COMPREHENSIVE USER MANAGEMENT ====================

// @route   POST /api/super-admin/users
// @desc    Create comprehensive user with role-specific fields
// @access  Super Admin
router.post('/users', asyncHandler(async (req, res) => {
  const userData = req.body;

  // Check if user already exists
  const existingUser = await authService.findUserByEmail(userData.email);
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User with this email already exists'
    });
  }

  // Generate temporary password if not provided
  if (!userData.password) {
    userData.password = crypto.randomBytes(8).toString('hex');
  }

  // Add createdBy field
  userData.createdBy = req.user._id;

  // Create new user with comprehensive data
  const user = new User(userData);
  await user.save();

  // Send welcome email if requested
  if (userData.sendWelcome !== false) {
    try {
      await sendWelcomeEmail(
        userData.email, 
        userData.firstName || userData.profile?.firstName, 
        userData.password
      );
    } catch (emailError) {
      console.error('Failed to send welcome email:', emailError);
    }
  }

  // Populate organization data if present
  if (user.organization) {
    await user.populate('organization', 'name contactInfo.email');
  }

  // Remove sensitive data
  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshTokens;
  delete userObj.passwordResetToken;
  delete userObj.passwordResetExpires;

  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: {
      user: userObj
    }
  });
}));

// @route   GET /api/super-admin/users
// @desc    Get all users with pagination and filtering
// @access  Super Admin
router.get('/users', asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search,
    role,
    organization,
    isActive,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const query = {};

  // Search filter
  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  // Role filter
  if (role && role !== 'all') {
    query.role = role;
  }

  // Organization filter
  if (organization) {
    query.organization = organization;
  }

  // Active status filter
  if (isActive !== undefined) {
    query.isActive = isActive === 'true';
  }

  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
    populate: [
      { path: 'organization', select: 'name contactInfo.email' },
      { path: 'createdBy', select: 'firstName lastName email' }
    ]
  };

  const users = await User.paginate(query, options);

  // Remove sensitive data from all users
  users.docs = users.docs.map(user => {
    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.refreshTokens;
    delete userObj.passwordResetToken;
    delete userObj.passwordResetExpires;
    return userObj;
  });

  res.json({
    success: true,
    data: users
  });
}));

// @route   GET /api/super-admin/users/:id
// @desc    Get user by ID
// @access  Super Admin
router.get('/users/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .populate('organization', 'name contactInfo.email')
    .populate('createdBy', 'firstName lastName email');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshTokens;
  delete userObj.passwordResetToken;
  delete userObj.passwordResetExpires;

  res.json({
    success: true,
    data: { user: userObj }
  });
}));

// @route   PUT /api/super-admin/users/:id
// @desc    Update user
// @access  Super Admin
router.put('/users/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Update user fields
  Object.keys(req.body).forEach(key => {
    if (key !== 'password' && key !== '_id') {
      user[key] = req.body[key];
    }
  });

  await user.save();

  // Populate related data
  await user.populate('organization', 'name contactInfo.email');

  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshTokens;
  delete userObj.passwordResetToken;
  delete userObj.passwordResetExpires;

  res.json({
    success: true,
    message: 'User updated successfully',
    data: { user: userObj }
  });
}));

// @route   DELETE /api/super-admin/users/:id
// @desc    Delete user
// @access  Super Admin
router.delete('/users/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  await User.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'User deleted successfully'
  });
}));

// ==================== ADMIN MANAGEMENT ====================

// @route   GET /api/super-admin/admins
// @desc    Get all admins with pagination and filtering
// @access  Super Admin
router.get('/admins', asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search,
    organization,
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

  // Organization filter
  if (organization) {
    query.organization = organization;
  }

  // Active status filter
  if (isActive !== undefined) {
    query.isActive = isActive === 'true';
  }

  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
    populate: [
      { path: 'organization', select: 'name contactInfo.email subscription.plan' }
    ]
  };

  const admins = await Admin.paginate(query, options);

  res.json({
    success: true,
    data: admins
  });
}));

// @route   POST /api/super-admin/admins
// @desc    Create new admin
// @access  Super Admin
router.post('/admins', asyncHandler(async (req, res) => {
  const { email, profile, organization, permissions, sendWelcome = true } = req.body;

  // Check if user already exists across all collections
  const existingUser = await authService.findUserByEmail(email);
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User with this email already exists'
    });
  }

  // Handle empty organization string
  const organizationId = organization && organization.trim() !== '' ? organization : null;

  // Generate temporary password
  const tempPassword = crypto.randomBytes(8).toString('hex');

  // Create new admin
  const admin = new Admin({
    email,
    password: tempPassword,
    profile,
    organization: organizationId,
    permissions: permissions || [],
    createdBy: req.user._id
  });

  await admin.save();

  // Send welcome email with temporary password
  if (sendWelcome) {
    try {
      await sendWelcomeEmail(email, profile.firstName, tempPassword);
    } catch (emailError) {
      console.error('Failed to send welcome email:', emailError);
      // Don't fail the admin creation if email fails
    }
  }

  // Populate organization data
  await admin.populate('organization', 'name contactInfo.email');

  // Remove sensitive data
  const adminObj = admin.toObject();
  delete adminObj.password;
  delete adminObj.refreshTokens;
  adminObj.role = 'admin';

  res.status(201).json({
    success: true,
    message: 'Admin created successfully',
    data: {
      admin: adminObj,
      tempPassword: sendWelcome ? null : tempPassword // Only return password if not emailed
    }
  });
}));

// @route   GET /api/super-admin/admins/:id
// @desc    Get admin by ID
// @access  Super Admin
router.get('/admins/:id', asyncHandler(async (req, res) => {
  const admin = await Admin.findById(req.params.id)
    .populate('organization', 'name contactInfo.email subscription')
    .populate('createdBy', 'profile.firstName profile.lastName email');

  if (!admin) {
    return res.status(404).json({
      success: false,
      message: 'Admin not found'
    });
  }

  const adminObj = admin.toObject();
  adminObj.role = 'admin';

  res.json({
    success: true,
    data: { admin: adminObj }
  });
}));

// @route   PUT /api/super-admin/admins/:id
// @desc    Update admin
// @access  Super Admin
router.put('/admins/:id', asyncHandler(async (req, res) => {
  const { profile, organization, permissions, isActive } = req.body;

  const admin = await Admin.findById(req.params.id);
  if (!admin) {
    return res.status(404).json({
      success: false,
      message: 'Admin not found'
    });
  }

  // Handle empty organization string
  const organizationId = organization && organization.trim() !== '' ? organization : null;

  // Update fields
  if (profile) {
    admin.profile = { ...admin.profile.toObject(), ...profile };
  }
  if (organization !== undefined) admin.organization = organizationId;
  if (permissions) admin.permissions = permissions;
  if (isActive !== undefined) admin.isActive = isActive;

  await admin.save();
  await admin.populate('organization', 'name contactInfo.email');

  const adminObj = admin.toObject();
  delete adminObj.password;
  delete adminObj.refreshTokens;
  adminObj.role = 'admin';

  res.json({
    success: true,
    message: 'Admin updated successfully',
    data: { admin: adminObj }
  });
}));

// @route   DELETE /api/super-admin/admins/:id
// @desc    Delete admin
// @access  Super Admin
router.delete('/admins/:id', asyncHandler(async (req, res) => {
  const admin = await Admin.findById(req.params.id);
  if (!admin) {
    return res.status(404).json({
      success: false,
      message: 'Admin not found'
    });
  }

  await Admin.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'Admin deleted successfully'
  });
}));

// @route   POST /api/super-admin/admins/:id/reset-password
// @desc    Reset admin password
// @access  Super Admin
router.post('/admins/:id/reset-password', asyncHandler(async (req, res) => {
  const admin = await Admin.findById(req.params.id);
  if (!admin) {
    return res.status(404).json({
      success: false,
      message: 'Admin not found'
    });
  }

  // Generate new temporary password
  const tempPassword = crypto.randomBytes(8).toString('hex');
  admin.password = tempPassword;
  admin.refreshTokens = []; // Clear all refresh tokens

  await admin.save();

  // Send password reset email
  try {
    await sendWelcomeEmail(admin.email, admin.profile.firstName, tempPassword);
    res.json({
      success: true,
      message: 'Password reset email sent successfully'
    });
  } catch (emailError) {
    console.error('Failed to send password reset email:', emailError);
    res.json({
      success: true,
      message: 'Password reset successfully',
      data: { tempPassword } // Return password if email fails
    });
  }
}));

// ==================== ANALYTICS & REPORTING ====================

// @route   GET /api/super-admin/analytics/dashboard
// @desc    Get dashboard statistics
// @access  Super Admin
router.get('/analytics/dashboard', asyncHandler(async (req, res) => {
  // Get counts from all user collections
  const [
    superAdminCount,
    adminCount,
    managerCount,
    developerCount,
    clientCount,
    organizationStats
  ] = await Promise.all([
    SuperAdmin.countDocuments({ isActive: true }),
    Admin.countDocuments({ isActive: true }),
    Manager.countDocuments({ isActive: true }),
    Developer.countDocuments({ isActive: true }),
    Client.countDocuments({ isActive: true }),
    Organization.getOrganizationStats()
  ]);

  const totalUsers = superAdminCount + adminCount + managerCount + developerCount + clientCount;

  // Get recent activity (last 7 days)
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const recentUsers = await Promise.all([
    Admin.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    Manager.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    Developer.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
    Client.countDocuments({ createdAt: { $gte: sevenDaysAgo } })
  ]).then(counts => counts.reduce((sum, count) => sum + count, 0));

  const recentOrganizations = await Organization.countDocuments({ 
    createdAt: { $gte: sevenDaysAgo } 
  });

  const dashboardStats = {
    users: {
      total: totalUsers,
      superAdmins: superAdminCount,
      admins: adminCount,
      managers: managerCount,
      developers: developerCount,
      clients: clientCount,
      recentlyAdded: recentUsers
    },
    organizations: {
      total: organizationStats.totalOrganizations,
      active: organizationStats.activeOrganizations,
      recentlyAdded: recentOrganizations
    },
    projects: {
      total: organizationStats.totalProjects,
      // Additional project stats would come from a Projects model when implemented
    },
    system: {
      uptime: process.uptime(),
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || 'development'
    }
  };

  res.json({
    success: true,
    data: dashboardStats
  });
}));

// @route   GET /api/super-admin/analytics/users
// @desc    Get user analytics
// @access  Super Admin
router.get('/analytics/users', asyncHandler(async (req, res) => {
  const { period = '30d' } = req.query;
  
  // Calculate date range
  const endDate = new Date();
  const startDate = new Date();
  
  switch (period) {
    case '7d':
      startDate.setDate(endDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(endDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(endDate.getDate() - 90);
      break;
    case '1y':
      startDate.setFullYear(endDate.getFullYear() - 1);
      break;
    default:
      startDate.setDate(endDate.getDate() - 30);
  }

  // Get user registration trends
  const userTrends = await Promise.all([
    Admin.aggregate([
      { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
      { $group: { 
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 }
      }},
      { $sort: { _id: 1 } }
    ]),
    Manager.aggregate([
      { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
      { $group: { 
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 }
      }},
      { $sort: { _id: 1 } }
    ]),
    Developer.aggregate([
      { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
      { $group: { 
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 }
      }},
      { $sort: { _id: 1 } }
    ]),
    Client.aggregate([
      { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
      { $group: { 
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 }
      }},
      { $sort: { _id: 1 } }
    ])
  ]);

  // Get user distribution by role
  const roleDistribution = {
    admins: await Admin.countDocuments({ isActive: true }),
    managers: await Manager.countDocuments({ isActive: true }),
    developers: await Developer.countDocuments({ isActive: true }),
    clients: await Client.countDocuments({ isActive: true })
  };

  res.json({
    success: true,
    data: {
      period,
      startDate,
      endDate,
      trends: {
        admins: userTrends[0],
        managers: userTrends[1],
        developers: userTrends[2],
        clients: userTrends[3]
      },
      roleDistribution
    }
  });
}));

// ==================== ORGANIZATION MANAGEMENT ====================

// @route   GET /api/super-admin/organizations
// @desc    Get all organizations
// @access  Super Admin
router.get('/organizations', asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search,
    status,
    plan,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;

  const query = {};

  // Search filter
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { 'contactInfo.email': { $regex: search, $options: 'i' } }
    ];
  }

  // Status filter
  if (status) {
    query['subscription.status'] = status;
  }

  // Plan filter
  if (plan) {
    query['subscription.plan'] = plan;
  }

  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { [sortBy]: sortOrder === 'desc' ? -1 : 1 },
    populate: [
      { path: 'createdBy', select: 'profile.firstName profile.lastName email' }
    ]
  };

  const organizations = await Organization.paginate(query, options);

  res.json({
    success: true,
    data: organizations
  });
}));

// @route   POST /api/super-admin/organizations
// @desc    Create new organization
// @access  Super Admin
router.post('/organizations', asyncHandler(async (req, res) => {
  const organizationData = {
    ...req.body,
    createdBy: req.user._id,
    createdByModel: 'SuperAdmin'
  };

  const organization = new Organization(organizationData);
  await organization.save();

  await organization.populate('createdBy', 'profile.firstName profile.lastName email');

  res.status(201).json({
    success: true,
    message: 'Organization created successfully',
    data: { organization }
  });
}));

// @route   GET /api/super-admin/organizations/:id
// @desc    Get organization by ID
// @access  Super Admin
router.get('/organizations/:id', asyncHandler(async (req, res) => {
  const organization = await Organization.findById(req.params.id)
    .populate('createdBy', 'profile.firstName profile.lastName email');

  if (!organization) {
    return res.status(404).json({
      success: false,
      message: 'Organization not found'
    });
  }

  // Get organization users count
  const userCounts = await Promise.all([
    Admin.countDocuments({ organization: req.params.id, isActive: true }),
    Manager.countDocuments({ organization: req.params.id, isActive: true }),
    Developer.countDocuments({ organization: req.params.id, isActive: true }),
    Client.countDocuments({ organization: req.params.id, isActive: true })
  ]);

  const organizationWithStats = {
    ...organization.toObject(),
    userStats: {
      admins: userCounts[0],
      managers: userCounts[1],
      developers: userCounts[2],
      clients: userCounts[3],
      total: userCounts.reduce((sum, count) => sum + count, 0)
    }
  };

  res.json({
    success: true,
    data: { organization: organizationWithStats }
  });
}));

// @route   PUT /api/super-admin/organizations/:id
// @desc    Update organization
// @access  Super Admin
router.put('/organizations/:id', asyncHandler(async (req, res) => {
  const organization = await Organization.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  ).populate('createdBy', 'profile.firstName profile.lastName email');

  if (!organization) {
    return res.status(404).json({
      success: false,
      message: 'Organization not found'
    });
  }

  res.json({
    success: true,
    message: 'Organization updated successfully',
    data: { organization }
  });
}));

// @route   DELETE /api/super-admin/organizations/:id
// @desc    Delete organization
// @access  Super Admin
router.delete('/organizations/:id', asyncHandler(async (req, res) => {
  const organization = await Organization.findById(req.params.id);
  if (!organization) {
    return res.status(404).json({
      success: false,
      message: 'Organization not found'
    });
  }

  // Check if organization has users
  const userCounts = await Promise.all([
    Admin.countDocuments({ organization: req.params.id }),
    Manager.countDocuments({ organization: req.params.id }),
    Developer.countDocuments({ organization: req.params.id }),
    Client.countDocuments({ organization: req.params.id })
  ]);

  const totalUsers = userCounts.reduce((sum, count) => sum + count, 0);

  if (totalUsers > 0) {
    return res.status(400).json({
      success: false,
      message: `Cannot delete organization with ${totalUsers} users. Please reassign or remove users first.`
    });
  }

  await Organization.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'Organization deleted successfully'
  });
}));

// @route   GET /api/super-admin/organizations/:id/users
// @desc    Get organization users
// @access  Super Admin
router.get('/organizations/:id/users', asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  
  // Get users from all collections for this organization
  const [admins, managers, developers, clients] = await Promise.all([
    Admin.find({ organization: req.params.id })
      .select('email profile isActive lastLogin createdAt')
      .limit(parseInt(limit)),
    Manager.find({ organization: req.params.id })
      .select('email profile isActive lastLogin createdAt')
      .limit(parseInt(limit)),
    Developer.find({ organization: req.params.id })
      .select('email profile isActive lastLogin createdAt')
      .limit(parseInt(limit)),
    Client.find({ organization: req.params.id })
      .select('email profile isActive lastLogin createdAt')
      .limit(parseInt(limit))
  ]);

  // Combine and add role information
  const allUsers = [
    ...admins.map(user => ({ ...user.toObject(), role: 'admin' })),
    ...managers.map(user => ({ ...user.toObject(), role: 'manager' })),
    ...developers.map(user => ({ ...user.toObject(), role: 'developer' })),
    ...clients.map(user => ({ ...user.toObject(), role: 'client' }))
  ];

  // Sort by creation date
  allUsers.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({
    success: true,
    data: {
      users: allUsers,
      totalUsers: allUsers.length,
      summary: {
        admins: admins.length,
        managers: managers.length,
        developers: developers.length,
        clients: clients.length
      }
    }
  });
}));

module.exports = router;
