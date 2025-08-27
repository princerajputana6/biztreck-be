const mongoose = require('mongoose');
const authService = require('../services/authService');
require('dotenv').config();

async function testLogin() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb+srv://biztreck:biztreck@biztreck.xvbxe4g.mongodb.net/', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('✅ Connected to MongoDB');

    // Test finding all collections
    console.log('\n🔍 Testing user lookup across collections...');
    
    // Get collection names
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('Available collections:', collections.map(c => c.name));

    // Test finding a user by email (replace with your actual email)
    const testEmail = 'admin@example.com'; // Replace with an email from your superadmins collection
    
    console.log(`\n🔍 Looking for user with email: ${testEmail}`);
    
    const userResult = await authService.findUserByEmail(testEmail);
    
    if (userResult) {
      console.log('✅ User found!');
      console.log('User details:', {
        id: userResult.user._id,
        email: userResult.user.email,
        role: userResult.role,
        firstName: userResult.user.profile?.firstName,
        lastName: userResult.user.profile?.lastName,
        isActive: userResult.user.isActive,
        collection: userResult.user._model
      });
    } else {
      console.log('❌ User not found');
      
      // Let's check what's in the superadmins collection
      console.log('\n🔍 Checking superadmins collection directly...');
      const SuperAdmin = require('../models/SuperAdmin');
      const superAdmins = await SuperAdmin.find({}).limit(5);
      console.log('SuperAdmins found:', superAdmins.length);
      
      if (superAdmins.length > 0) {
        console.log('Sample superadmin:', {
          email: superAdmins[0].email,
          firstName: superAdmins[0].profile?.firstName,
          lastName: superAdmins[0].profile?.lastName,
          isActive: superAdmins[0].isActive
        });
        
        console.log('\n💡 Try testing with email:', superAdmins[0].email);
      }
    }

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n👋 Database connection closed');
  }
}

// Run the test
testLogin();
