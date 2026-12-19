import { AppBar, Container, Toolbar, useMediaQuery, useTheme } from "@mui/material";
import Logo from "@/layout/Header/components/Logo";
import HamburgerMenu from "@/layout/Header/components/HamburgerMenu";
import RegularMenu from "@/layout/Header/components/RegularMenu";
import { menuItems } from "./menu";

export default function Header() {
  const compact = useMediaQuery(useTheme().breakpoints.down("lg"));
  const Menu = compact ? HamburgerMenu : RegularMenu;
  return <AppBar position="fixed" sx={{ backgroundColor:"grey.200" }}>
    <Container>
      <Toolbar disableGutters sx={{justifyContent:"space-between"}}>
        <Logo button />
        <Menu menuItems={menuItems} />
      </Toolbar>
    </Container>
  </AppBar>;
}
