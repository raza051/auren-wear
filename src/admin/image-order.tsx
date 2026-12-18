import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';

function ImageRow({ id, src, index, length, move }: { id:string;src:string;index:number;length:number;move:(from:number,to:number)=>void }) {
  const {attributes,listeners,setNodeRef,transform,transition}=useSortable({id});
  return <li ref={setNodeRef} style={{transform:transform?'translate3d('+transform.x+'px,'+transform.y+'px,0)':undefined,transition}}>
    <button type="button" className="a-icon" aria-label={'Drag image '+(index+1)} {...attributes} {...listeners}><GripVertical size={16}/></button>
    <img src={src} alt="" width="52" height="52"/>
    <span>{index===0?'Cover image':'Image '+(index+1)}</span>
    <button type="button" className="a-icon" aria-label={'Move image '+(index+1)+' up'} disabled={index===0} onClick={()=>move(index,index-1)}><ChevronUp size={16}/></button>
    <button type="button" className="a-icon" aria-label={'Move image '+(index+1)+' down'} disabled={index===length-1} onClick={()=>move(index,index+1)}><ChevronDown size={16}/></button>
  </li>;
}
export function ImageOrder({ images, onChange }: { images:string[];onChange:(images:string[])=>void }) {
  const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
  const ids=images.map((_,i)=>'media-'+i);
  const move=(from:number,to:number)=>onChange(arrayMove(images,from,to));
  return <DndContext sensors={sensors} onDragEnd={({active,over})=>{
    if(over&&active.id!==over.id)move(ids.indexOf(String(active.id)),ids.indexOf(String(over.id)));
  }}><SortableContext items={ids}><ul className="sortable-media">{images.map((src,i)=><ImageRow key={ids[i]} id={ids[i]} src={src} index={i} length={images.length} move={move}/>)}</ul></SortableContext></DndContext>;
}
