import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { api } from '../services/client';
import { Status } from './ui';

type ReviewSummary={average:number;total:number;rows:{_id:string;name:string;rating:number;title:string;body:string}[]};

export function useReviews(product?:string){
  return useQuery({queryKey:['reviews',product],queryFn:()=>api<ReviewSummary>('/reviews?limit=6'+(product?'&product='+product:''))});
}

export function ReviewEntries({data}:{data:ReviewSummary}){
  return <div><p>{data.average.toFixed(1)} / 5 · {data.total} verified purchases</p>
    <div className="reviews">{data.rows.map(review=><article key={review._id}>
      <div className="rating" aria-label={review.rating+' out of 5 stars'}>{Array.from({length:review.rating},(_,i)=><Star key={i} size={14} fill="currentColor"/>)}</div>
      <h3>{review.title}</h3><p>{review.body}</p><small>{review.name} · Verified purchase</small>
    </article>)}</div>
  </div>;
}

export function ReviewList({product}:{product?:string}){
  const query=useReviews(product);
  if(query.isError)return <Status error={query.error} retry={()=>query.refetch()}/>;
  if(query.isPending)return <p>Loading reviews…</p>;
  return query.data.total?<ReviewEntries data={query.data}/>:<p className="muted">No verified purchase reviews yet.</p>;
}
