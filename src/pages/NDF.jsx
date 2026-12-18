import React from "react";
import { Box, Text } from "@chakra-ui/react";
import { FiFileText } from "react-icons/fi";
import MyRBELayout from "../components/Layout/MyRBELayout";
import ExpenseReports from "../components/Finance/ExpenseReports";

const NDF = () => {
  return (
    <MyRBELayout
      title="Notes de frais"
      subtitle="Votre espace de remboursement"
      icon={FiFileText}
      active="notes"
      groups={[{
        label: "Mon espace",
        items: [{
          id: "notes", label: "Mes notes de frais", icon: FiFileText,
          description: "Dépôt, suivi et corrections", to: "/dashboard/ndf"
        }]
      }]}
      headerTitle="Dépôt et suivi"
      headerSubtitle="Déclarez vos dépenses ou vos kilomètres et suivez leur remboursement."
      sidebarFooter={
        <Text fontSize="xs" color="whiteAlpha.700" mb={3}>
          Préparez votre justificatif avant le dépôt. Une note retournée peut être corrigée puis renvoyée.
        </Text>
      }
    >
      <Box maxW="1200px" mx="auto" minW={0}>
        <ExpenseReports />
      </Box>
    </MyRBELayout>
  );
};

export default NDF;