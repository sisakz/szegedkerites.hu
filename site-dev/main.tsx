import {createRoot} from "react-dom/client";
import {useEffect,useState} from "react";
import {BrowserRouter} from "react-router-dom";
import {CssBaseline,ThemeProvider,Alert,Button} from "@mui/material";
import {theme} from "@/theme/theme";
import Header from "./Header";
import Footer from "@/layout/Footer/Footer";
import Routes from "@/navigation/SzegedkeritesRoutes";
import {SiteContext,type Site} from "./content";
import "@/App.css";
import "@fontsource/poppins/300.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";

export function Website() {
  const [data,setData]=useState<Site>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    let controller:AbortController;
    function refresh(){
      controller?.abort();
      controller=new AbortController();
      const signal=controller.signal;
      fetch("/api/site/current",{credentials:"omit",cache:"no-store",signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])})
      .then(async r=>{
        if(!r.ok) throw Error();
        const site=await r.json();
        if(!Array.isArray(site.blocks)||!Array.isArray(site.references)) throw Error();
        if(active && !signal.aborted){setData(site);setFailed(false);}
      }).catch(()=>{if(active && !signal.aborted)setFailed(true);});
    }
    refresh();
    window.addEventListener("focus",refresh);
    return ()=>{active=false;controller.abort();window.removeEventListener("focus",refresh);};
  },[]);
  if(failed && !data) return <Alert severity="error" action={<Button onClick={()=>location.reload()}>Újra</Button>}>
    A tartalom most nem érhető el.</Alert>;
  if(!data) return <p role="status">Betöltés…</p>;
  return <SiteContext.Provider value={data}>
    <div className="app"><BrowserRouter><Routes/><Header/><Footer/></BrowserRouter></div>
  </SiteContext.Provider>;
}
createRoot(document.getElementById("root")!).render(<ThemeProvider theme={theme}>
  <CssBaseline/><Website/>
</ThemeProvider>);
