import { Link as Anchor } from "@mui/material";
import Link from "../src/components/Link";
import type { ReactNode } from "react";
export default function DevLink({to,children}:{to:string;children:ReactNode}) {
  return to==="/katalogus/" ? <Anchor href={to} underline="none">{children}</Anchor>
    : <Link to={to}>{children}</Link>;
}
