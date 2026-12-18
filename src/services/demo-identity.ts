import { z } from 'zod';
import { addressInput,email,loginInput,password,registrationInput } from '../shared/contracts';
import { DEMO_ADMIN,DEMO_CUSTOMER,DEMO_PASSWORD,id,identity,publicUser,requireUser,save,setIdentity,state,timestamp,type LocalUser,type State } from '../mock/store';
import { problem } from './transport';

async function digest(emailAddress:string,phrase:string) {
  const bytes=new TextEncoder().encode(emailAddress+'\u0000'+phrase);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest), byte=>byte.toString(16).padStart(2,'0')).join('');
}

function signIn(data:State,user:LocalUser){
  if(user.role==='customer'&&!identity(data)){
    const items=[...(data.carts[user._id]||[])];
    for(const guest of data.carts.guest||[]){
      const match=items.find(line=>line.variantId===guest.variantId);
      if(match)match.quantity=Math.min(10,match.quantity+guest.quantity);
      else if(items.length<40)items.push(guest);
    }
    data.carts[user._id]=items;
    data.wishlists[user._id]=[...new Set([...(data.wishlists[user._id]||[]),...(data.wishlists.guest||[])])];
    delete data.carts.guest;delete data.wishlists.guest;
    save(data);
  }
  setIdentity(user);
  return publicUser(user);
}

export async function authRoute(path:string,method:string,body:unknown){
  if(path==='/auth/me'&&method==='GET')return publicUser(requireUser(state()));
  if(method!=='POST')problem(405,'This action is unavailable.');
  if(path==='/auth/logout'){setIdentity();return {signedOut:true};}
  if(path==='/auth/demo-login'){
    const {role}=z.object({role:z.enum(['customer','admin'])}).parse(body);
    const data=state(), sample=role==='admin'?DEMO_ADMIN:DEMO_CUSTOMER;
    return signIn(data,sample);
  }
  if(path==='/auth/register'){
    const input=registrationInput.parse(body);
    const passwordDigest=await digest(input.email,input.password);
    const data=state();
    if(data.users.some(user=>user.email===input.email))problem(409,'An account with that email already exists in this demo.');
    const record: LocalUser={_id:id(),name:input.name,email:input.email,passwordDigest,role:'customer',verified:false,createdAt:timestamp()};
    data.users.push(record);save(data);
    return signIn(data,record);
  }
  if(path==='/auth/login'){
    const input=loginInput.parse(body);
    const data=state();
    const user=data.users.find(user=>user.email===input.email);
    if(!user) return problem(401,'Email or password is incorrect.');
    const valid = user.passwordDigest?user.passwordDigest===await digest(user.email,input.password):input.password===DEMO_PASSWORD;
    if(!valid)problem(401,'Email or password is incorrect.');
    return signIn(state(),user);
  }
  if(path==='/auth/forgot-password'){
    z.object({email}).parse(body);
    return {accepted:true,preview:true};
  }
  if(path==='/auth/reset-password'||path==='/auth/verify-email')problem(400,'Email links require a connected account service.');
  return problem(404,'This account action is unavailable.');
}

export async function accountRoute(path:string,method:string,body:unknown){
  const data=state(),current=requireUser(data);
  if(path==='/account'&&method==='GET')return publicUser(current);
  if(path==='/account'&&method==='PATCH'){
    const {name}=z.object({name:z.string().trim().min(2).max(100)}).parse(body);
    current.name=name;save(data);
    return publicUser(current);
  }
  if(path==='/account/password'&&method==='POST'){
    const input=z.object({current:loginInput.shape.password,password}).parse(body);
    if(!current.passwordDigest)problem(400,'Create a local customer account to preview password changes.');
    if(current.passwordDigest!==await digest(current.email,input.current))problem(400,'Current password is incorrect.');
    const value=await digest(current.email,input.password);
    const latest=state(),user=requireUser(latest);
    if(user._id!==current._id||user.passwordDigest!==current.passwordDigest)problem(409,'Your account changed. Please sign in and try again.');
    user.passwordDigest=value;save(latest);setIdentity();
    return {changed:true};
  }
  const addresses=data.addresses[current._id]??(data.addresses[current._id]=[]);
  if(path==='/account/addresses'&&method==='GET')return addresses;
  if(path==='/account/addresses'&&method==='POST'){
    if(addresses.length>=40)problem(409,'Address limit reached.');
    const value={_id:id(),createdAt:timestamp(),details:addressInput.parse(body)};
    addresses.unshift(value);save(data);return value;
  }
  const match=path.match(/^\/account\/addresses\/([a-f0-9]{24})$/);
  const address=match&&addresses.find(address=>address._id===match[1]);
  if(!address)return problem(404,'This saved address was not found.');
  if(method==='PATCH'){
    address.details=addressInput.parse(body);save(data);return address;
  }
  if(method==='DELETE'){
    data.addresses[current._id]=addresses.filter(item=>item._id!==address._id);save(data);return {removed:true};
  }
  return problem(405,'This address action is unavailable.');
}
