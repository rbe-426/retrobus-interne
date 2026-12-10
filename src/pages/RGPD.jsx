import { Box, Text, useColorModeValue } from "@chakra-ui/react";
import PageLayout from "../components/Layout/PageLayout";
import PrivacyPolicyContent from "../components/PrivacyPolicyContent";

export default function RGPD() {
  const cardBg = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const mutedColor = useColorModeValue("gray.600", "gray.400");

  return (
    <PageLayout
      title="Politique de Confidentialité & RGPD"
      subtitle="Protection de vos données sur le site RétroBus Essonne et dans URBEX."
      headerVariant="card"
      bgGradient="linear(to-r, rbe.500, rbe.600)"
      maxW="4xl"
      breadcrumbs={[
        { label: "Accueil", href: "/" },
        { label: "Confidentialité", href: "/rgpd" },
      ]}
    >
      <Box bg={cardBg} borderWidth="1px" borderColor={borderColor} borderRadius="lg" p={{ base: 5, md: 8 }} shadow="sm">
        <Text fontSize="sm" color={mutedColor} mb={6}>
          Dernière mise à jour : <time dateTime="2026-12-10">10 décembre 2026</time>
        </Text>
        <PrivacyPolicyContent />
      </Box>
    </PageLayout>
  );
}
