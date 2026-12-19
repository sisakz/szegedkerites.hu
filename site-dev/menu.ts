import { menuItems as original } from "../src/navigation/menuItems";
export const menuItems = original.map(item => item.slug === "/#termekeink"
  ? {name:"Termékek",slug:"/katalogus/"} : item);
