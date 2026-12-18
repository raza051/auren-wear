import { useQuery,useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api,post,remove,api as request } from '../services/client';
import { campaign,defaults,type Content,type Settings,type Currency,type Product,type Collection,type User,type CartItem } from '../shared/contracts';

type UI={drawer:null|'bag'|'search'|'menu';open:(drawer:UI['drawer'])=>void;toast:string;notify:(toast:string)=>void};
let timeout:ReturnType<typeof setTimeout>;
export const useUI=create<UI>((set)=>({drawer:null,open:drawer=>set({drawer}),toast:'',notify:toast=>{clearTimeout(timeout);set({toast});timeout=setTimeout(()=>set({toast:''}),4200);}}));
type Preferences={currency:Currency|null;setCurrency:(currency:Currency)=>void;recent:string[];view:(slug:string)=>void};
export const usePreferences=create<Preferences>()(persist((set)=>({currency:null,setCurrency:currency=>set({currency}),recent:[],view:slug=>set(s=>({recent:[slug,...s.recent.filter(v=>v!==slug)].slice(0,4)}))}),{name:'auren-wear-preferences'}));
export function useSettings(){return useQuery({queryKey:['settings'],queryFn:()=>api<Settings>('/settings'),placeholderData:defaults});}
export function useContent(){return useQuery({queryKey:['content'],queryFn:()=>api<Content>('/content'),placeholderData:campaign});}
export function useCurrency(){
  const stored=usePreferences(s=>s.currency),settings=useSettings().data||defaults;
  return stored&&settings.enabledCurrencies.includes(stored)?stored:settings.defaultCurrency;
}
export const useCollections=()=>useQuery({queryKey:['collections'],queryFn:()=>api<Collection[]>('/collections')});
export type Products={items:Product[];total:number;page:number;limit:number};
export function useProducts(query='',enabled=true){
  const currency=useCurrency();
  const params=new URLSearchParams(query);params.set('currency',currency);
  return useQuery({queryKey:['products',params.toString()],queryFn:({signal})=>api<Products>('/products?'+params,{signal}),enabled});
}
export function useProduct(slug:string){
  const currency=useCurrency();
  return useQuery({queryKey:['product',slug,currency],queryFn:()=>api<Product>('/products/'+encodeURIComponent(slug)+'?currency='+currency),enabled:Boolean(slug)});
}
export const useUser=()=>useQuery({queryKey:['user'],queryFn:()=>api<User>('/auth/me'),retry:false});
export type BagItem=CartItem&{name:string;slug?:string;media?:string;stock:number;price?:number;currency?:Currency;color?:string;size?:string;sku?:string};

export const useBag=()=>useQuery({queryKey:['bag'],queryFn:()=>api<BagItem[]>('/cart'),refetchOnMount:true});
export const useWishlist=()=>useQuery({queryKey:['wishlist'],queryFn:()=>api<string[]>('/wishlist')});
export function useCommerce(){
  const client=useQueryClient();
  const notify=useUI(s=>s.notify),open=useUI(s=>s.open);
  const display=(error:unknown)=>notify(error instanceof Error?error.message:'Try again.');
  return {
    async add(variantId:string,quantity=1,next:'bag'|'checkout'='bag'){
      try{
        client.setQueryData(['bag'],await post<BagItem[]>('/cart/items',{variantId,quantity}));
        notify('Added to your bag.');
        if(next==='bag') open('bag');
        return true;
      }catch(error){display(error);return false;}
    },
    async setBag(items:CartItem[]){
      try{client.setQueryData(['bag'],await request<BagItem[]>('/cart',{method:'PUT',body:items.map(({variantId,quantity})=>({variantId,quantity}))}));return true;}
      catch(error){display(error);return false;}
    },
    async wish(id:string,existing:boolean){
      try{
        client.setQueryData(['wishlist'],existing?await remove<string[]>('/wishlist/'+id):await post<string[]>('/wishlist/'+id));
        void client.invalidateQueries({queryKey:['wishlist-products']});
        notify(existing?'Removed from your wishlist.':'Saved to your wishlist.');
      }catch(error){display(error);}
    },
    async refreshIdentity(user?: User){
      for(const key of ['addresses','orders','order','order-confirmation']) client.removeQueries({queryKey:[key]});
      if(user) client.setQueryData(['user'],user);
      await Promise.all((user?['bag','wishlist','wishlist-products']:['user','bag','wishlist','wishlist-products']).map(key=>client.invalidateQueries({queryKey:[key]})));
    }
  };
}
