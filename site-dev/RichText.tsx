import {createElement, type ReactNode} from "react";
type Part={type:string;value?:string;marks?:string[];children?:Part[]};
export type DocumentData={document:Part};
const tags:Record<string,string>={root:"div",paragraph:"p",list:"ul",listItem:"li"};
function render(n:Part,key:number):ReactNode{
  if(n.type==="span"){
    let text:ReactNode=n.value;
    for(const mark of n.marks??[]) text=mark==="strong"?<strong>{text}</strong>:<mark>{text}</mark>;
    return <span key={key}>{text}</span>;
  }
  if(!Object.prototype.hasOwnProperty.call(tags,n.type))return null;
  return createElement(tags[n.type],{key},n.children?.map(render));
}
export function StructuredText({data}:{data?:DocumentData|null}){
  return <>{data?.document.children?.map(render)}</>;
}
