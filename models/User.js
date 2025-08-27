const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const mongoosePaginate = require('mongoose-paginate-v2');

// Validation helper functions
function arrayMinLength(arr) {
  return arr && arr.length > 0;
}

const userSchema = new mongoose.Schema({
  // Common Fields for All User Types
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
      'Please enter a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters long'],
    select: false // Don't include password in queries by default
  },
  role: {
    type: String,
    enum: ['super_admin', 'admin', 'client', 'developer', 'manager'],
    default: 'client',
    required: true
  },
  
  // Personal Information
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  phone: {
    type: String,
    required: [true, 'Phone is required'],
    trim: true,
    match: [/^\+?[\d\s\-\(\)]+$/, 'Please enter a valid phone number']
  },
  avatar: {
    type: String,
    default: null
  },
  
  // System Fields
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: false
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: null
  },

  // DEVELOPER Role Fields
  developerProfile: {
    employeeId: {
      type: String,
      unique: true,
      sparse: true
    },
    department: {
      type: String,
      enum: ['Frontend', 'Backend', 'Full Stack', 'Mobile', 'DevOps', 'QA', 'UI/UX']
    },
    designation: String,
    experienceLevel: {
      type: String,
      enum: ['Junior', 'Mid-Level', 'Senior', 'Lead', 'Principal']
    },
    totalExperience: {
      type: Number,
      min: 0,
      max: 50
    },
    hourlyRate: {
      type: Number,
      min: 0
    },
    currency: {
      type: String,
      default: "USD",
      enum: ['USD', 'EUR', 'INR', 'GBP']
    },
    salaryType: {
      type: String,
      enum: ['Hourly', 'Fixed', 'Contract']
    },
    primarySkills: {
      type: [String],
      validate: {
        validator: function(arr) {
          // Only validate if this is a developer role
          if (this.role === 'developer') {
            return arrayMinLength(arr);
          }
          return true;
        },
        message: 'At least one primary skill required'
      }
    },
    secondarySkills: {
      type: [String],
      default: []
    },
    certifications: [{
      name: String,
      issuedBy: String,
      issuedDate: Date,
      expiryDate: Date,
      certificateUrl: String
    }],
    workingHours: {
      type: String,
      enum: ['Full-time', 'Part-time', 'Contract', 'Freelance']
    },
    timeZone: String,
    availability: {
      hoursPerWeek: {
        type: Number,
        min: 1,
        max: 168
      },
      workingDays: {
        type: [String],
        enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
      },
      preferredWorkingHours: {
        start: String,
        end: String
      }
    },
    currentProjects: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project'
    }],
    completedProjects: {
      type: Number,
      default: 0
    },
    performanceRating: {
      type: Number,
      min: 1,
      max: 5,
      default: null
    },
    portfolioUrl: String,
    githubProfile: String,
    linkedinProfile: String,
    resumeUrl: String,
    bio: {
      type: String,
      maxLength: 500
    },
    languages: [{
      language: String,
      proficiency: {
        type: String,
        enum: ['Basic', 'Intermediate', 'Advanced', 'Native']
      }
    }],
    emergencyContact: {
      name: String,
      relationship: String,
      phone: String,
      email: String
    }
  },

  // MANAGER Role Fields
  managerProfile: {
    employeeId: {
      type: String,
      unique: true,
      sparse: true
    },
    department: {
      type: String,
      enum: ['Engineering', 'Product', 'Operations', 'Sales', 'Marketing', 'HR', 'Finance']
    },
    designation: String,
    managementLevel: {
      type: String,
      enum: ['Team Lead', 'Project Manager', 'Senior Manager', 'Director', 'VP']
    },
    totalExperience: {
      type: Number,
      min: 0,
      max: 50
    },
    managementExperience: {
      type: Number,
      min: 0,
      max: 50
    },
    teamSize: {
      type: Number,
      min: 0
    },
    directReports: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }],
    reportsTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    managementAreas: {
      type: [String],
      enum: ['Project Management', 'Team Management', 'Client Management', 'Resource Planning', 'Budget Management']
    },
    currentProjects: [{
      project: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project'
      },
      role: {
        type: String,
        enum: ['Project Manager', 'Technical Lead', 'Stakeholder']
      }
    }],
    maxConcurrentProjects: {
      type: Number,
      default: 5
    },
    technicalSkills: [String],
    managementSkills: [String],
    certifications: [{
      name: String,
      issuedBy: String,
      issuedDate: Date,
      expiryDate: Date,
      certificateUrl: String
    }],
    budgetAuthority: {
      type: Number,
      min: 0
    },
    costCenter: String,
    performanceMetrics: {
      projectSuccessRate: {
        type: Number,
        min: 0,
        max: 100
      },
      teamSatisfactionScore: {
        type: Number,
        min: 1,
        max: 5
      },
      clientSatisfactionScore: {
        type: Number,
        min: 1,
        max: 5
      }
    },
    workingHours: {
      type: String,
      enum: ['Full-time', 'Part-time', 'Contract']
    },
    timeZone: String,
    bio: {
      type: String,
      maxLength: 500
    },
    linkedinProfile: String,
    emergencyContact: {
      name: String,
      relationship: String,
      phone: String,
      email: String
    }
  },

  // CLIENT Role Fields
  clientProfile: {
    companyName: String,
    industry: {
      type: String,
      enum: ['Technology', 'Healthcare', 'Finance', 'Education', 'Retail', 'Manufacturing', 'Other']
    },
    companySize: {
      type: String,
      enum: ['Startup (1-10)', 'Small (11-50)', 'Medium (51-200)', 'Large (201-1000)', 'Enterprise (1000+)']
    },
    website: String,
    designation: String,
    workPhone: String,
    alternatePhone: String,
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String
    },
    clientType: {
      type: String,
      enum: ['Direct Client', 'Agency', 'Referral', 'Partner']
    },
    clientSource: {
      type: String,
      enum: ['Website', 'Referral', 'Social Media', 'Advertisement', 'Cold Outreach', 'Event', 'Other']
    },
    clientPriority: {
      type: String,
      enum: ['High', 'Medium', 'Low'],
      default: 'Medium'
    },
    billingAddress: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String,
      sameAsCompanyAddress: {
        type: Boolean,
        default: true
      }
    },
    paymentTerms: {
      type: String,
      enum: ['Net 15', 'Net 30', 'Net 45', 'Net 60', 'Immediate', 'Custom']
    },
    preferredCurrency: {
      type: String,
      default: "USD",
      enum: ['USD', 'EUR', 'INR', 'GBP']
    },
    budgetRange: {
      min: Number,
      max: Number,
      currency: String
    },
    projectTypes: {
      type: [String],
      enum: ['Web Development', 'Mobile App', 'Software Development', 'Consulting', 'Design', 'Other']
    },
    communicationPreferences: {
      preferredMethods: {
        type: [String],
        enum: ['Email', 'Phone', 'Video Call', 'Chat', 'In-Person']
      },
      preferredTimes: {
        type: [String],
        enum: ['Morning', 'Afternoon', 'Evening', 'Flexible']
      },
      frequency: {
        type: String,
        enum: ['Daily', 'Weekly', 'Bi-weekly', 'Monthly', 'As Needed'],
        default: 'Weekly'
      }
    },
    accountManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    relationshipStatus: {
      type: String,
      enum: ['Prospect', 'Active', 'On Hold', 'Completed', 'Inactive'],
      default: 'Prospect'
    },
    clientSince: Date,
    lastContactDate: Date,
    currentProjects: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project'
    }],
    completedProjects: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project'
    }],
    totalProjectValue: {
      type: Number,
      default: 0
    },
    additionalContacts: [{
      name: String,
      designation: String,
      email: String,
      phone: String,
      isPrimary: Boolean,
      role: {
        type: String,
        enum: ['Technical', 'Business', 'Finance', 'Legal']
      }
    }],
    notes: {
      type: String,
      maxLength: 1000
    },
    tags: [String],
    satisfactionRating: {
      type: Number,
      min: 1,
      max: 5
    },
    feedbackHistory: [{
      date: Date,
      rating: Number,
      comments: String,
      project: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project'
      }
    }]
  },

  // Legacy profile field for backward compatibility
  profile: {
    firstName: String,
    lastName: String,
    avatar: String,
    phone: String,
    address: {
      street: String,
      city: String,
      state: String,
      country: String,
      zipCode: String
    }
  },

  permissions: [{
    type: String,
    enum: [
      'users.read',
      'users.write',
      'users.delete',
      'projects.read',
      'projects.write',
      'projects.delete',
      'analytics.read',
      'settings.read',
      'settings.write',
      'billing.read',
      'billing.write'
    ]
  }],
  passwordResetToken: {
    type: String,
    select: false
  },
  passwordResetExpires: {
    type: Date,
    select: false
  },
  refreshTokens: [{
    token: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true }
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for full name
userSchema.virtual('profile.fullName').get(function() {
  return `${this.firstName || this.profile?.firstName || ''} ${this.lastName || this.profile?.lastName || ''}`.trim();
});

// Sync profile fields with top-level fields for backward compatibility
userSchema.pre('save', function(next) {
  // Sync top-level fields to profile
  if (!this.profile) this.profile = {};
  this.profile.firstName = this.firstName;
  this.profile.lastName = this.lastName;
  this.profile.phone = this.phone;
  this.profile.avatar = this.avatar;
  next();
});

// Essential indexes for user queries
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, organization: 1 });
userSchema.index({ organization: 1, isActive: 1 });
userSchema.index({ createdBy: 1 });

// Role-specific indexes
userSchema.index({ role: 1, 'developerProfile.primarySkills': 1 }); // For developers
userSchema.index({ role: 1, 'managerProfile.department': 1 }); // For managers
userSchema.index({ role: 1, 'clientProfile.companyName': 1 }); // For clients
userSchema.index({ 'developerProfile.employeeId': 1 }, { sparse: true });
userSchema.index({ 'managerProfile.employeeId': 1 }, { sparse: true });

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only hash password if it's modified or new
  if (!this.isModified('password')) return next();
  
  try {
    // Hash password with cost of 12
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method to get role permissions
userSchema.methods.getRolePermissions = function() {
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
  
  return rolePermissions[this.role] || [];
};

// Method to check if user has permission
userSchema.methods.hasPermission = function(permission) {
  const rolePermissions = this.getRolePermissions();
  return rolePermissions.includes(permission) || this.permissions.includes(permission);
};

// Method to update last login
userSchema.methods.updateLastLogin = function() {
  this.lastLogin = new Date();
  return this.save({ validateBeforeSave: false });
};

// Method to clean expired refresh tokens
userSchema.methods.cleanExpiredRefreshTokens = function() {
  this.refreshTokens = this.refreshTokens.filter(
    token => token.expiresAt > new Date()
  );
  return this.save({ validateBeforeSave: false });
};

// Add pagination plugin
userSchema.plugin(mongoosePaginate);

module.exports = mongoose.model('User', userSchema);
