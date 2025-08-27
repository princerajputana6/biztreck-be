const mongoose = require('mongoose');
const mongoosePaginate = require('mongoose-paginate-v2');

const organizationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Organization name is required'],
    trim: true,
    maxlength: [100, 'Organization name cannot exceed 100 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  logo: {
    type: String,
    default: null
  },
  website: {
    type: String,
    trim: true,
    match: [/^https?:\/\/.+\..+/, 'Please enter a valid website URL']
  },
  contactInfo: {
    email: {
      type: String,
      required: [true, 'Contact email is required'],
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please enter a valid email'
      ]
    },
    phone: {
      type: String,
      trim: true,
      match: [/^\+?[\d\s\-\(\)]+$/, 'Please enter a valid phone number']
    },
    address: {
      street: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      country: { type: String, trim: true },
      zipCode: { type: String, trim: true }
    }
  },
  subscription: {
    plan: {
      type: String,
      enum: ['basic', 'premium', 'enterprise'],
      default: 'basic'
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended', 'trial'],
      default: 'trial'
    },
    startDate: {
      type: Date,
      default: Date.now
    },
    endDate: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days trial
    },
    features: [{
      type: String,
      enum: [
        'user_management',
        'project_management',
        'analytics',
        'custom_branding',
        'api_access',
        'priority_support',
        'advanced_reporting',
        'sso_integration'
      ]
    }]
  },
  settings: {
    allowSelfRegistration: {
      type: Boolean,
      default: false
    },
    maxUsers: {
      type: Number,
      default: 10
    },
    maxProjects: {
      type: Number,
      default: 5
    },
    customDomain: {
      type: String,
      trim: true
    },
    branding: {
      primaryColor: {
        type: String,
        default: '#3b82f6'
      },
      logoUrl: {
        type: String
      }
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'createdByModel',
    required: true
  },
  createdByModel: {
    type: String,
    required: true,
    enum: ['SuperAdmin', 'Admin']
  },
  // Statistics (updated periodically)
  stats: {
    totalUsers: {
      type: Number,
      default: 0
    },
    activeUsers: {
      type: Number,
      default: 0
    },
    totalProjects: {
      type: Number,
      default: 0
    },
    activeProjects: {
      type: Number,
      default: 0
    },
    lastActivityAt: {
      type: Date,
      default: Date.now
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for subscription days remaining
organizationSchema.virtual('subscription.daysRemaining').get(function() {
  if (!this.subscription.endDate) return null;
  const now = new Date();
  const endDate = new Date(this.subscription.endDate);
  const diffTime = endDate - now;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
});

// Virtual for organization health score
organizationSchema.virtual('healthScore').get(function() {
  let score = 100;
  
  // Deduct points for inactive subscription
  if (this.subscription.status !== 'active') score -= 30;
  
  // Deduct points for low activity
  const daysSinceActivity = Math.floor((Date.now() - this.stats.lastActivityAt) / (1000 * 60 * 60 * 24));
  if (daysSinceActivity > 30) score -= 20;
  if (daysSinceActivity > 7) score -= 10;
  
  // Deduct points for no users
  if (this.stats.totalUsers === 0) score -= 25;
  
  // Deduct points for no projects
  if (this.stats.totalProjects === 0) score -= 15;
  
  return Math.max(0, score);
});

// Index for better performance
organizationSchema.index({ name: 1 });
organizationSchema.index({ 'subscription.status': 1 });
organizationSchema.index({ isActive: 1 });
organizationSchema.index({ createdBy: 1 });
organizationSchema.index({ 'contactInfo.email': 1 });

// Methods
organizationSchema.methods.updateStats = async function(stats) {
  this.stats = { ...this.stats, ...stats };
  this.stats.lastActivityAt = new Date();
  return this.save({ validateBeforeSave: false });
};

organizationSchema.methods.isSubscriptionValid = function() {
  return this.subscription.status === 'active' && 
         (!this.subscription.endDate || this.subscription.endDate > new Date());
};

organizationSchema.methods.canCreateUser = function() {
  return this.stats.totalUsers < this.settings.maxUsers;
};

organizationSchema.methods.canCreateProject = function() {
  return this.stats.totalProjects < this.settings.maxProjects;
};

organizationSchema.methods.hasFeature = function(feature) {
  return this.subscription.features.includes(feature);
};

// Static methods
organizationSchema.statics.getActiveOrganizations = function() {
  return this.find({ 
    isActive: true, 
    'subscription.status': { $in: ['active', 'trial'] } 
  });
};

organizationSchema.statics.getOrganizationStats = async function() {
  const stats = await this.aggregate([
    {
      $group: {
        _id: null,
        totalOrganizations: { $sum: 1 },
        activeOrganizations: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$isActive', true] }, { $in: ['$subscription.status', ['active', 'trial']] }] },
              1,
              0
            ]
          }
        },
        totalUsers: { $sum: '$stats.totalUsers' },
        totalProjects: { $sum: '$stats.totalProjects' }
      }
    }
  ]);
  
  return stats[0] || {
    totalOrganizations: 0,
    activeOrganizations: 0,
    totalUsers: 0,
    totalProjects: 0
  };
};

// Add pagination plugin
organizationSchema.plugin(mongoosePaginate);

module.exports = mongoose.model('Organization', organizationSchema);
