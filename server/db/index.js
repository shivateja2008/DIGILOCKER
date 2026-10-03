const { getCollection } = require('./jsonStore');

const Users = getCollection('users');
const Categories = getCollection('categories');
const Documents = getCollection('documents');
const Shares = getCollection('shares');
const PersonalInfo = getCollection('personal_info');
const Payments = getCollection('payments');
const ActivityLogs = getCollection('activity_logs');
const OtpStore = getCollection('otp_store');
const UploadChunks = getCollection('upload_chunks');

const DEFAULT_CATEGORIES = [
  { name: 'Identity', icon: 'IdCard', isProtected: false, isDefault: true, color: 'blue' },
  { name: 'Academic', icon: 'GraduationCap', isProtected: false, isDefault: true, color: 'emerald' },
  { name: 'Certificates', icon: 'Award', isProtected: false, isDefault: true, color: 'amber' },
  { name: 'Projects', icon: 'FolderGit2', isProtected: false, isDefault: true, color: 'purple' },
  { name: 'Internship', icon: 'Briefcase', isProtected: false, isDefault: true, color: 'cyan' },
  { name: 'Other', icon: 'Folder', isProtected: false, isDefault: true, color: 'slate' },
  { name: 'Protected Certificates', icon: 'ShieldCheck', isProtected: true, isDefault: true, color: 'rose' }
];

async function seedDefaultCategoriesForUser(userId) {
  const existing = await Categories.find({ userId });
  if (existing.length === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await Categories.create({
        userId,
        name: cat.name,
        icon: cat.icon,
        isProtected: cat.isProtected,
        isDefault: cat.isDefault,
        color: cat.color
      });
    }
  }
}

module.exports = {
  Users,
  Categories,
  Documents,
  Shares,
  PersonalInfo,
  Payments,
  ActivityLogs,
  OtpStore,
  UploadChunks,
  DEFAULT_CATEGORIES,
  seedDefaultCategoriesForUser
};
