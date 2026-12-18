import { useEffect,useRef,type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../services/client';

export function Heading({title,detail,action}:{title:string;detail?:string;action?:ReactNode}){
  return <header className="admin-heading"><div><h1>{title}</h1>{detail&&<p>{detail}</p>}</div>{action}</header>;
}
export function Notice({error,text,onRetry}:{error?:unknown;text?:string;onRetry?:()=>void}){
  return <div className={'admin-notice '+(error?'error':'')} role={error?'alert':'status'}>{error?(error instanceof Error?error.message:String(error)):(text||'Loading…')}{onRetry&&<button className="a-button" onClick={onRetry}>Retry</button>}</div>;
}
export function Table({headers,rows}:{headers:string[];rows:ReactNode[][]}){
  return rows.length?<div className="a-table-scroll"><table className="a-table"><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>:<Notice text="No records yet."/>;
}
export function Badge({children}:{children:string}){
  return <span className={'a-badge '+children.toLowerCase().replaceAll(' ','-')}>{children}</span>;
}
export type List<T>={items:T[];total:number;page:number;limit:number};
export function useList<T>(path:string,page=1,limit=24){
  return useQuery({queryKey:['admin',path,page,limit],queryFn:()=>api<List<T>>('/admin/'+path+'?page='+page+'&limit='+limit)});
}
export function Paging({page,total,limit,onChange}:{page:number;total:number;limit:number;onChange:(page:number)=>void}){
  return total>limit?<div className="a-paging"><button className="a-button" disabled={page<=1} onClick={()=>onChange(page-1)}>Previous</button><span>Page {page} of {Math.ceil(total/limit)}</span><button className="a-button" disabled={page*limit>=total} onClick={()=>onChange(page+1)}>Next</button></div>:null;
}
export function Modal({title,children,close,className=''}:{title:string;children:ReactNode;close:()=>void;className?:string}){
  const ref=useRef<HTMLDialogElement>(null),callback=useRef(close);
  useEffect(()=>{callback.current=close;},[close]);
  useEffect(()=>{
    const dialog=ref.current;if(!dialog)return;dialog.showModal();
    const cancel=(e:Event)=>{e.preventDefault();callback.current();};dialog.addEventListener('cancel',cancel);
    return ()=>{dialog.removeEventListener('cancel',cancel);dialog.close();};
  },[]);
  return <dialog ref={ref} className={'a-modal '+className} aria-label={title}><header><h2>{title}</h2><button className="a-button" onClick={close}>Close</button></header>{children}</dialog>;
}
export const date=(value:string|Date|undefined)=>value?new Date(value).toLocaleDateString('en-PK',{year:'numeric',month:'short',day:'numeric'}):'—';
