export {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
export { auth, authPersistenceReady, googleProvider } from '../firebase';
export {
  bootstrapOrSyncUserAccount,
  subscribePlanConfigs,
  subscribeUserAccount,
  subscribeUserUsageEvents,
  updateOwnUserProfile,
} from './firestoreService';
export { setGeminiAuthTokenProvider } from './geminiService';
