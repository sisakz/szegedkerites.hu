import { createContext, useContext } from "react";
import type { DocumentData } from "./RichText";
import type { ReferenceCardType } from "../src/pages/Home/sections/References/ReferenceCard";

type Block = { name:string; title:string; subtitle:string; content:DocumentData; image:string };
export type Site = { blocks:Block[]; references:ReferenceCardType[] };
export const SiteContext=createContext<Site>({blocks:[],references:[]});
const empty={name:"",title:"",subtitle:"",content:null,image:""};
export function useStaticContents(name:string) {
  const {blocks}=useContext(SiteContext);
  return {content:blocks.find(b=>b.name===name) ?? empty};
}
export function useReferenceCards() {
  return {referenceCards:useContext(SiteContext).references};
}
export function useBenefitCards() {
  return {benefitCards:[
    useStaticContents("benefit-card-experience").content,
    useStaticContents("benefit-card-garantiee").content,
    useStaticContents("benefit-card-service").content,
  ]};
}
