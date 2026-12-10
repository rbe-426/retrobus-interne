import { useEffect } from "react";
import { Container, Link, Text } from "@chakra-ui/react";

export default function RGPD() {
  useEffect(() => {
    window.location.replace("/politique-confidentialite.html");
  }, []);

  return (
    <Container py={12}>
      <Text>
        <Link href="/politique-confidentialite.html">
          Consulter la politique de confidentialité de RétroBus Essonne et URBEX
        </Link>
      </Text>
    </Container>
  );
}
