import Section from "@/components/Section";
import SectionTitle from "@/components/SectionTitle";
import { Button, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";

export default function Offer() {
  const [checked, setChecked] = useState(false);
  return <Section background="primary" id="ajanlat">
    <SectionTitle>Lépjen velünk kapcsolatba!</SectionTitle>
    <Stack component="form" spacing={2} sx={{width:"100%",maxWidth:400,color:"white"}}
      onChange={()=>setChecked(false)}
      onSubmit={e=>{e.preventDefault();setChecked(true);}}>
      <Typography>Tesztoldal · Az űrlap nem küld üzenetet. Csak mintaadatokat adj meg.</Typography>
      {["Név","E-mail-cím","Telefonszám","Üzenet"].map((label,i)=>
        <TextField key={label} label={label} variant="filled" sx={{backgroundColor:"white"}}
          type={i===1?"email":i===2?"tel":"text"} required={i!==2} multiline={i===3} rows={i===3?4:undefined}/>)}
      <Button color="inherit" variant="outlined" type="submit">Űrlap ellenőrzése</Button>
      {checked && <p role="status">A kitöltés megfelelő. Az adatokat nem küldtük el.</p>}
    </Stack>
  </Section>;
}
