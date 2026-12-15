import MyRBELayout from '../components/Layout/MyRBELayout';
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FiDollarSign, FiTrendingUp, FiBarChart, FiCalendar, FiCreditCard, FiSettings, FiFileText, FiActivity, FiShoppingCart, FiAlertCircle, FiRefreshCw } from "react-icons/fi";
import { Button, Flex } from "@chakra-ui/react";



import FinanceDashboard from "../components/Finance/Dashboard";
import FinanceTransactions from "../components/Finance/TransactionsImproved";
import FinanceScheduledOps from "../components/Finance/ScheduledOperations";
import FinanceInvoicing from "../components/Finance/Invoicing";
import FinanceReports from "../components/Finance/Reports";
import FinanceSettings from "../components/Finance/Settings";
import ExpenseReportsManagement from "../components/Finance/ExpenseReportsManagement";
import Simulations from "../components/Finance/Simulations";
import FinanceDebts from "../components/Finance/Debts";
import { useFinanceData } from "../hooks/useFinanceData";
import { useUser } from "../context/UserContext";

/**
 * FinanceNew - Nouvelle page Finance avec sidebar navigation
 * Architecture modulaire pour meilleure organisation
 * Inclut: gestion, suivi financier, validations NDF, simulations et échéanciers
 */
const FinanceNew = () => {
  // États de navigation
  const [activeMainSection, setActiveMainSection] = useState("dashboard");
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Récupérer le contexte sidebar pour fermer automatiquement sur mobile après clic
  

  // Charger les données Finance une fois au mount
  const { loadFinanceData, loading } = useFinanceData();
  const { user, roles } = useUser(); // Récupérer l'utilisateur et ses rôles

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  // ⏱️ Auto-refresh every 30 seconds to keep data fresh (replace manual reloads on section change)
  useEffect(() => {
    const interval = setInterval(() => {
      loadFinanceData();
    }, 30000); // 30 secondes

    return () => clearInterval(interval);
  }, [loadFinanceData]);

  // Sections principales
  const sections = [
    { id: "dashboard", label: "Tableau de bord", icon: FiBarChart, description: "Situation financière et indicateurs clés", group: "Suivre" },
    { id: "transactions", label: "Transactions", icon: FiCreditCard, description: "Recettes, dépenses et rapprochement", group: "Suivre" },
    { id: "scheduled", label: "Échéanciers", icon: FiCalendar, description: "Paiements récurrents et échéanciers", group: "Suivre" },
    { id: "invoicing", label: "Devis & Factures", icon: FiFileText, description: "Documents commerciaux et encaissements", group: "Traiter" },
    { id: "debts", label: "Dettes & créances", icon: FiAlertCircle, description: "Créances, dettes et échéances", group: "Traiter" },
    { id: "ndf", label: "Notes de frais", icon: FiShoppingCart, description: "Validation et remboursement", group: "Traiter" },
    { id: "simulations", label: "Simulations", icon: FiActivity, description: "Prévisions de trésorerie", group: "Analyser" },
    { id: "reports", label: "Rapports & KPI", icon: FiTrendingUp, description: "Analyse des opérations enregistrées", group: "Analyser" },
    { id: "settings", label: "Paramètres", icon: FiSettings, description: "Solde de référence et audit", group: "Analyser" }
  ];

  useEffect(() => {
    const requestedSection = searchParams.get("section");
    if (sections.some((section) => section.id === requestedSection)) {
      setActiveMainSection(requestedSection);
    }
  }, [searchParams]);

  const selectSection = (sectionId) => {
    setActiveMainSection(sectionId);
    setSearchParams(sectionId === "dashboard" ? {} : { section: sectionId });
    
  };

  

  // Rendu du contenu selon la section active
  const renderMainContent = () => {
    switch (activeMainSection) {
      case "dashboard":
        return <FinanceDashboard />;
      case "transactions":
        return <FinanceTransactions />;
      case "scheduled":
        return <FinanceScheduledOps />;
      case "invoicing":
        return <FinanceInvoicing />;
      case "debts":
        return <FinanceDebts />;
      case "ndf":
        return <ExpenseReportsManagement currentUser={user} userRoles={roles} />;
      case "simulations":
        return <Simulations />;
      case "reports":
        return <FinanceReports />;
      case "settings":
        return <FinanceSettings />;
      default:
        return <FinanceDashboard />;
    }
  };

  // Sidebar content
  

  return (
    <MyRBELayout
      title="Finances" subtitle="Pilotage budgétaire" icon={FiDollarSign}
      groups={["Suivre", "Traiter", "Analyser"].map(label => ({ label, items: sections.filter(section => section.group === label) }))}
      active={activeMainSection} onSelect={selectSection}
      headerActions={<Button leftIcon={<FiRefreshCw />} variant="outline" size="sm" onClick={loadFinanceData} isLoading={loading}>Actualiser</Button>}
    >
      {renderMainContent()}
    </MyRBELayout>
  );
};

export default FinanceNew;
