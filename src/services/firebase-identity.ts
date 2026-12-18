import {
  applyActionCode,confirmPasswordReset,createUserWithEmailAndPassword,EmailAuthProvider,reauthenticateWithCredential,reload,sendEmailVerification,
  sendPasswordResetEmail,signInWithEmailAndPassword,signOut,updatePassword,updateProfile,type User as AuthUser,
} from 'firebase/auth';
import { addDoc,collection,deleteDoc,doc,getDoc,getDocs,limit,orderBy,query,serverTimestamp,setDoc,updateDoc } from 'firebase/firestore';
import { z } from 'zod';
import { addressInput,email,id,loginInput,password,registrationInput,type User } from '../shared/contracts';
import { auth,call,db,session } from './firebase-platform';
import { problem } from './transport';

const profileName = z.object({ name:z.string().trim().min(2).max(100) });
export async function accountUser() {
  const user = await session();
  if (!user || user.isAnonymous || !user.email) return problem(401,'Sign in to continue.');
  return user;
}
export const customerView = (user:AuthUser):User => ({ _id:user.uid,name:user.displayName ?? user.email?.split('@')[0] ?? 'Customer',
  email:user.email ?? '',role:'customer',verified:user.emailVerified });
async function syncProfile(user: AuthUser) {
  const ref = doc(db,'users',user.uid);
  const existing = await getDoc(ref);
  const view=customerView(user);
  const data = { name:view.name.slice(0,100),email:view.email,verified:view.verified,role:'customer' };
  if (existing.exists()) {
    const before = existing.data();
    if (before.name !== data.name || before.verified !== data.verified || before.email !== data.email) await updateDoc(ref,{ ...data,updatedAt:serverTimestamp() });
  } else await setDoc(ref,{ ...data,createdAt:serverTimestamp(),updatedAt:serverTimestamp() });
  return view;
}
const link = (path:string) => new URL(path,location.origin).href;
async function identityView(user:AuthUser) {
  if (user.emailVerified && typeof (await user.getIdTokenResult()).claims.aurenRole === 'string') {
    try { return await call<User>('adminSession'); } catch { /* A revoked administrator remains a customer. */ }
  }
  return customerView(user);
}
export async function authOperation(path:string,method:string,body:unknown,afterSignIn:()=>Promise<void>) {
  if (path === '/auth/me' && method === 'GET') return identityView(await accountUser());
  if (method !== 'POST') return problem(404,'Account action unavailable.');
  if (path === '/auth/logout') { await signOut(auth);return { signedOut:true }; }
  if (path === '/auth/register') {
    const values = registrationInput.parse(body);
    const result = await createUserWithEmailAndPassword(auth,values.email,values.password);
    await updateProfile(result.user,{ displayName:values.name });
    const user = await syncProfile(result.user);
    const verificationQueued = await sendEmailVerification(result.user,{ url:link('/login') }).then(()=>true,()=>false);
    await afterSignIn();
    return { ...user,verificationQueued };
  }
  if (path === '/auth/login') {
    const values = loginInput.parse(body);
    const result = await signInWithEmailAndPassword(auth,values.email,values.password);
    await syncProfile(result.user);
    await afterSignIn();
    return identityView(result.user);
  }
  if (path === '/auth/forgot-password') {
    const { email:address } = z.object({ email }).parse(body);
    const admin = (body as {admin?:boolean}).admin === true;
    try { await sendPasswordResetEmail(auth,address,{ url:link(admin ? '/admin/login' : '/login') }); }
    catch(error) { if ((error as {code?:string}).code !== 'auth/user-not-found') throw error; }
    return { requested:true };
  }
  if (path === '/auth/reset-password') {
    const input = z.object({ password,token:z.string().min(8).max(1024) }).parse(body);
    await confirmPasswordReset(auth,input.token,input.password);
    return { changed:true };
  }
  if (path === '/auth/verify-email') {
    const { token } = z.object({ token:z.string().min(8).max(1024) }).parse(body);
    await applyActionCode(auth,token);
    const user = await session();
    if (user && !user.isAnonymous) { await reload(user);await user.getIdToken(true);await syncProfile(user); }
    return { verified:true };
  }
  if (path === '/auth/resend-verification') {
    const user = await accountUser();
    await reload(user);
    if (!user.emailVerified) await sendEmailVerification(user,{ url:link('/login') });
    return { requested:!user.emailVerified };
  }
  if (path === '/auth/refresh-verification') {
    const user = await accountUser();
    await reload(user);await user.getIdToken(true);await syncProfile(user);
    return identityView(user);
  }
  if (path === '/auth/activate-admin') {
    const user = await accountUser();
    await reload(user);await user.getIdToken(true);
    await call('acceptStaffInvitation',body);
    await user.getIdToken(true);
    return call<User>('adminSession');
  }
  return problem(404,'Account action unavailable.');
}
export async function accountOperation(path:string,method:string,body:unknown) {
  const user = await accountUser();
  if (path === '/account' && method === 'GET') return identityView(user);
  if (path === '/account' && method === 'PATCH') {
    const { name } = profileName.parse(body);
    await updateProfile(user,{ displayName:name });
    return syncProfile(user);
  }
  if (path === '/account/password' && method === 'POST') {
    const input = z.object({ current:z.string().min(1).max(72),password }).parse(body);
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email!,input.current));
    await updatePassword(user,input.password);
    await signOut(auth);
    return { changed:true };
  }
  if (path === '/account' && method === 'DELETE') {
    const current = z.object({ current:z.string().min(1).max(72) }).parse(body);
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email!,current.current));
    await call('deleteCustomerAccount');
    await signOut(auth);
    return { deleted:true };
  }
  if (path === '/account/addresses' || path.startsWith('/account/addresses/')) {
    const entries = collection(db,'addresses',user.uid,'entries');
    if (method === 'GET') return (await getDocs(query(entries,orderBy('createdAt','desc'),limit(50)))).docs.map(row=>({ ...row.data(),_id:row.id }));
    if (method === 'POST') {
      const ref = await addDoc(entries,{ details:addressInput.parse(body),createdAt:serverTimestamp(),updatedAt:serverTimestamp() });
      return { _id:ref.id };
    }
    const entry = z.string().regex(/^[a-zA-Z0-9]{20}$/).or(id).parse(path.split('/').at(-1));
    if (method === 'PATCH') await updateDoc(doc(entries,entry),{ details:addressInput.parse(body),updatedAt:serverTimestamp() });
    else if (method === 'DELETE') await deleteDoc(doc(entries,entry));
    else return problem(404,'Address action unavailable.');
    return { saved:true };
  }
  return problem(404,'Account action unavailable.');
}
