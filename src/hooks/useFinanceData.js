/**
 * Logique partagée Finance
 * Centralise tous les hooks et appels API pour les composants Finance
 * AVEC TOUTES LES RÈGLES MÉTIER de l'ancien AdminFinance
 */

import { useState, useEffect, useCallback } from "react";
import { useToast } from "@chakra-ui/react";
import {
  validateTransaction,
  validateDocument,
  validateScheduledOperation,
  validateTransactionAllocations,
  calculateFinancialStats,
  calculateTTC,
  canModifyBalance,
  canApprovePayments
} from "../utils/financeBusinessRules";
import { fetchWithCSRF } from "../lib/csrfClient";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export const useFinanceData = (currentUser = null) => {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  // Récupérer le rôle depuis l'utilisateur courant ou depuis localStorage
  const [userRole, setUserRole] = useState(() => {
    try {
      const user = currentUser || (() => {
        const userStr = localStorage.getItem("user");
        return userStr ? JSON.parse(userStr) : null;
      })();
      
      if (Array.isArray(user?.roles) && user.roles.length > 0) {
        const primaryRole = user.roles[0];
        return typeof primaryRole === "string" ? primaryRole : primaryRole?.name || primaryRole?.role || "MEMBER";
      }
      if (user?.role) {
        return user.role;
      }
    } catch (e) {
      console.warn("Erreur lecture userRole:", e.message);
    }
    return "MEMBER";
  });

  // État transactions
  const [transactions, setTransactions] = useState([]);
  const [newTransaction, setNewTransaction] = useState({
    type: "CREDIT",
    amount: "",
    description: "",
    category: "ADHESION",
    date: new Date().toISOString().split("T")[0]
  });

  // État documents (Devis & Factures)
  const [documents, setDocuments] = useState([]);
  const [editingDocument, setEditingDocument] = useState(null);
  const [docForm, setDocForm] = useState({
    type: "QUOTE",
    number: "",
    title: "",
    description: "",
    date: new Date().toISOString().split("T")[0],
    dueDate: "",
    amountExcludingTax: "",
    taxRate: 20,
    taxAmount: 0,
    amount: "",
    status: "DRAFT",
    eventId: ""
  });

  // État opérations programmées (Échéanciers & Paiements)
  const [scheduledOperations, setScheduledOperations] = useState([]);
  const [scheduledError, setScheduledError] = useState('');
  const [newScheduled, setNewScheduled] = useState({
    type: "SCHEDULED_PAYMENT",
    amount: "",
    description: "",
    frequency: "MONTHLY",
    nextDate: new Date().toISOString().split("T")[0],
    totalAmount: ""
  });

  // État notes de frais
  const [expenseReports, setExpenseReports] = useState([]);
  const [newExpenseReport, setNewExpenseReport] = useState({
    type: "Note de frais avec justificatif",
    description: "",
    amount: "",
    date: new Date().toISOString().split("T")[0]
  });

  // État simulations
  const [simulationData, setSimulationData] = useState({
    scenarios: [],
    activeScenario: null,
    projectionMonths: 12
  });

  // État rapports
  const currentYear = new Date().getFullYear();
  const [reportYear, setReportYear] = useState(currentYear);
  const [reportData, setReportData] = useState(null);

  // État configuration
  const [balance, setBalance] = useState(0);
  const [isBalanceLocked, setIsBalanceLocked] = useState(true);
  const [stats, setStats] = useState({
    totalCredits: 0,
    totalDebits: 0,
    monthlyBalance: 0,
    scheduledMonthlyImpact: 0,
    scheduledCount: 0
  });

  // Charger les données initiales
  const loadFinanceData = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");

      // Charger les transactions
      try {
        const transRes = await fetch(`${API_BASE}/api/finance/transactions?limit=1000`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (transRes.ok) {
          const data = await transRes.json();
          const loadedTransactions = data.transactions || [];
          setTransactions(loadedTransactions);
          // Calculer les stats depuis les transactions
          setStats(calculateFinancialStats(loadedTransactions, []));
        }
      } catch (err) {
        console.warn("⚠️ Erreur chargement transactions:", err.message);
      }

      // Charger les documents (Devis & Factures)
      try {
        const docsRes = await fetch(`${API_BASE}/api/finance/documents`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (docsRes.ok) {
          const data = await docsRes.json();
          // Le backend retourne directement le tableau normalisé
          const rawDocs = Array.isArray(data) ? data : (data.documents || []);
          
          // Les documents viennent déjà normalisés du backend avec le champ 'status'
          setDocuments(rawDocs);
        }
      } catch (err) {
        console.warn("⚠️ Erreur chargement documents:", err.message);
      }

      // Charger les opérations programmées (endpoint: /scheduled-operations)
      try {
        const schedRes = await fetch(`${API_BASE}/api/finance/scheduled-operations`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (schedRes.ok) {
          const data = await schedRes.json();
          setScheduledOperations(data.operations || []);
          setScheduledError('');
        } else throw new Error('Impossible de charger les échéanciers enregistrés.');
      } catch (err) {
        console.warn("⚠️ Erreur chargement opérations programmées:", err.message);
        setScheduledError(err.message);
      }

      // Charger les notes de frais (endpoint: /expense-reports)
      try {
        const expenseRes = await fetch(`${API_BASE}/api/finance/expense-reports`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (expenseRes.ok) {
          const data = await expenseRes.json();
          const reports = data.reports || [];
          console.log(`✅ ${reports.length} notes de frais chargées depuis l'API`);
          reports.forEach((r, i) => {
            console.log(`   ${i + 1}. ID: ${r.id} - ${r.description} - Statut: ${r.status} - userId: ${r.userId} - createdBy: ${r.createdBy}`);
          });
          setExpenseReports(reports);
        } else {
          console.warn(`⚠️ Erreur chargement notes de frais: HTTP ${expenseRes.status}`);
        }
      } catch (err) {
        console.warn("⚠️ Erreur chargement notes de frais:", err.message);
      }

      // Charger le solde
      try {
        const balRes = await fetch(`${API_BASE}/api/finance/balance`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (balRes.ok) {
          const data = await balRes.json();
          setBalance(data.balance || 0);
        }
      } catch (err) {
        console.warn("⚠️ Erreur chargement solde:", err.message);
      }

      // Charger les simulations (endpoint: /simulations)
      try {
        const simRes = await fetch(`${API_BASE}/api/finance/simulations`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (simRes.ok) {
          const data = await simRes.json();
          const scenarios = Array.isArray(data) ? data : (data.scenarios || []);
          setSimulationData({
            scenarios: scenarios,
            activeScenario: null,
            projectionMonths: 12
          });
        }
      } catch (err) {
        console.warn("⚠️ Erreur chargement simulations:", err.message);
      }
    } catch (error) {
      console.error("❌ Erreur chargement données finance:", error);
      toast({
        title: "Erreur",
        description: "Impossible de charger les données financières",
        status: "error",
        duration: 5000
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Créer une transaction
  const addTransaction = useCallback(
    async (transaction, allocations = []) => {
      try {
        // VALIDATION MÉTIER: Vérifier les champs obligatoires
        const validation = validateTransaction(transaction);
        if (!validation.isValid) {
          toast({
            title: "Erreur de validation",
            description: validation.errors.join(", "),
            status: "warning",
            duration: 5000
          });
          return null;
        }

        // VALIDATION MÉTIER: Si allocations, vérifier le total
        if (allocations.length > 0) {
          const allocValidation = validateTransactionAllocations(
            allocations,
            parseFloat(transaction.amount)
          );
          if (!allocValidation.isValid) {
            toast({
              title: "Erreur allocation",
              description: allocValidation.errors.join(", "),
              status: "warning",
              duration: 5000
            });
            return null;
          }
        }

        setLoading(true);

        const res = await fetchWithCSRF(`${API_BASE}/api/finance/transactions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify({
            ...transaction,
            amount: parseFloat(transaction.amount)
          })
        });

        if (!res.ok) throw new Error("Erreur creation transaction");

        const data = await res.json();
        
        // Mettre à jour le solde immédiatement si retourné
        if (data.newBalance !== undefined) {
          setBalance(data.newBalance);
        }
        
        // MÉTIER: Sauvegarder les allocations si présentes
        if (allocations.length > 0) {
          try {
            await fetchWithCSRF(`${API_BASE}/api/finance/transactions/${data.id}/allocations`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${localStorage.getItem("token")}`
              },
              body: JSON.stringify({ allocations })
            });
          } catch (e) {
            console.warn("Erreur sauvegarde allocations:", e);
          }
        }

        setTransactions([...transactions, data]);
        toast({
          title: "Succes",
          description: allocations.length > 0 
            ? `Transaction creee avec ${allocations.length} allocation(s)`
            : "Transaction creee",
          status: "success"
        });
        // Recharger les données pour synchroniser avec le serveur
        await loadFinanceData();
        return data;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [transactions, toast]
  );

  // Supprimer une transaction
  const deleteTransaction = useCallback(
    async (id) => {
      try {
        const res = await fetchWithCSRF(`${API_BASE}/api/finance/transactions/${id}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`
          }
        });

        if (!res.ok) throw new Error("Erreur suppression");

        setTransactions(transactions.filter(t => t.id !== id));
        toast({
          title: "Succès",
          description: "Transaction supprimée",
          status: "success"
        });
        // Recharger les données pour synchroniser avec le serveur
        await loadFinanceData();
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
      }
    },
    [transactions, toast]
  );

  // Créer un document (Devis/Facture)
  const addDocument = useCallback(
    async (document) => {
      try {
        // VALIDATION MÉTIER: Vérifier les champs obligatoires
        const validation = validateDocument(document);
        if (!validation.isValid) {
          toast({
            title: "Erreur de validation",
            description: validation.errors.join(", "),
            status: "warning",
            duration: 5000
          });
          return null;
        }

        // MÉTIER: Calculer TTC si HT fourni
        let finalDoc = { ...document };
        if (document.amountExcludingTax) {
          const { taxAmount, totalAmount } = calculateTTC(
            document.amountExcludingTax,
            document.taxRate
          );
          finalDoc = {
            ...finalDoc,
            taxAmount,
            amount: totalAmount
          };
        }

        setLoading(true);

        // ÉDITION ou CRÉATION ?
        let res;
        const requestBody = finalDoc;
        console.log("🌐 Envoi au backend avec payload:", {
          ...requestBody,
          documentUrl: requestBody.documentUrl ? "✅ PDF base64 (tronqué)" : "❌ Pas de PDF"
        });
        
        if (document.id) {
          // Mode édition: PUT
          res = await fetchWithCSRF(`${API_BASE}/api/finance/documents/${document.id}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("token")}`
            },
            body: JSON.stringify(requestBody)
          });
        } else {
          // Mode création: POST
          res = await fetchWithCSRF(`${API_BASE}/api/finance/documents`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("token")}`
            },
            body: JSON.stringify(requestBody)
          });
        }

        const data = await res.json();
        
        if (!res.ok) {
          // Extraire le message d'erreur détaillé de la réponse
          const errorMessage = data?.details || data?.error || `Erreur ${res.status}`;
          throw new Error(errorMessage);
        }
        
        console.log("📦 addDocument retournant:", data);
        
        toast({
          title: "Succes",
          description: "Document cree",
          status: "success"
        });
        
        // Recharger les données pour synchroniser avec le serveur
        await loadFinanceData();
        
        // Retourner le document avec l'ID pour utilisation immédiate
        return {
          ...data,
          id: data.id || data?.document?.id || data?.data?.id
        };
      } catch (error) {
        console.error("❌ Erreur addDocument:", error.message);
        toast({
          title: "Erreur",
          description: error.message || "Impossible de créer le document",
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Supprimer un document
  const deleteDocument = useCallback(
    async (id) => {
      try {
        const res = await fetchWithCSRF(`${API_BASE}/api/finance/documents/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`
          }
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Erreur suppression");
        }

        setDocuments(prev => prev.filter(d => d.id !== id));
        toast({
          title: "Succès",
          description: "Document supprimé",
          status: "success"
        });
        // Recharger les données pour synchroniser avec le serveur
        await loadFinanceData();
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return false;
      }
    },
    [toast]
  );

  // Archiver / désarchiver un document
  const archiveDocument = useCallback(
    async (id, archived = true) => {
      try {
        const res = await fetchWithCSRF(`${API_BASE}/api/finance/documents/${encodeURIComponent(id)}/archive`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ archived })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.details || err.error || "Erreur archivage");
        }
        const updated = await res.json();
        setDocuments(prev => prev.map(d => (d.id === id ? { ...d, ...updated } : d)));
        toast({ title: archived ? "Document archivé" : "Document restauré", status: "success" });
        return true;
      } catch (error) {
        toast({ title: "Erreur", description: error.message, status: "error" });
        return false;
      }
    },
    [toast]
  );

  // Charger les données au montage
  useEffect(() => {
    loadFinanceData();
  }, []);

  // Mettre à jour le solde (avec permissions)
  const updateBalance = useCallback(
    async (newBalanceValue, reason = "") => {
      // MÉTIER: Vérifier les permissions
      if (!canModifyBalance(userRole)) {
        toast({
          title: "Permission refusee",
          description: "Vous n'avez pas le droit de modifier le solde",
          status: "error"
        });
        return false;
      }

      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/balance`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify({
            balance: parseFloat(newBalanceValue),
            reason: reason || "Modification manuelle"
          })
        });

        if (!res.ok) throw new Error("Erreur mise a jour solde");

        setBalance(parseFloat(newBalanceValue));
        toast({
          title: "Succes",
          description: "Solde mis a jour",
          status: "success"
        });
        // Recharger les données pour synchroniser avec le serveur
        await loadFinanceData();
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return false;
      } finally {
        setLoading(false);
      }
    },
    [userRole, toast]
  );

  // Créer une opération programmée
  const addScheduledOperation = useCallback(
    async (operation) => {
      try {
        setLoading(true);
        
        // Calculer le totalAmount correctement
        const totalAmount = parseFloat(operation.totalAmount) || parseFloat(operation.amount);
        
        const res = await fetch(`${API_BASE}/api/finance/scheduled-operations`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify({
            type: operation.type || "SCHEDULED_PAYMENT",
            amount: parseFloat(operation.amount),
            description: String(operation.description),
            frequency: operation.frequency || "MONTHLY",
            nextDate: operation.nextDate ? new Date(operation.nextDate) : new Date(),
            estimatedEndDate: operation.estimatedEndDate ? new Date(operation.estimatedEndDate) : null,
            totalAmount: totalAmount,
            remainingTotalAmount: totalAmount  // ← IMPORTANT: Initialiser à totalAmount
          })
        });

        if (!res.ok) throw new Error("Erreur création opération programmée");

        const data = await res.json();
        
        // Recharger les opérations programmées depuis l'API
        try {
          const schedRes = await fetch(`${API_BASE}/api/finance/scheduled-operations`, {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          });
          if (schedRes.ok) {
            const schedData = await schedRes.json();
            setScheduledOperations(Array.isArray(schedData) ? schedData : schedData.operations || schedData.scheduledOperations || []);
          }
        } catch (err) {
          console.warn("⚠️ Erreur rechargement opérations programmées:", err.message);
          // Fallback: au moins ajouter l'objet créé localement
          setScheduledOperations(prev => [...prev, data]);
        }
        
        toast({
          title: "Succès",
          description: "Opération programmée créée",
          status: "success"
        });
        return data;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Supprimer une opération programmée
  const deleteScheduledOperation = useCallback(
    async (operationId) => {
      if (!window.confirm("Confirmer la suppression ?")) return false;

      try {
        setLoading(true);
        
        const res = await fetch(
          `${API_BASE}/api/finance/scheduled-operations/${operationId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          }
        );

        if (!res.ok) throw new Error("Erreur suppression");

        // Recharger les opérations programmées depuis l'API
        try {
          const schedRes = await fetch(`${API_BASE}/api/finance/scheduled-operations`, {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          });
          if (schedRes.ok) {
            const schedData = await schedRes.json();
            setScheduledOperations(Array.isArray(schedData) ? schedData : schedData.operations || schedData.scheduledOperations || []);
          }
        } catch (err) {
          console.warn("⚠️ Erreur rechargement opérations programmées:", err.message);
          // Fallback: au moins supprimer localement
          setScheduledOperations(prev => prev.filter(op => op.id !== operationId));
        }
        
        toast({
          title: "Succès",
          description: "Opération programmée supprimée",
          status: "success"
        });
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return false;
      } finally {
        setLoading(false);
      }
    },
    [scheduledOperations, toast]
  );

  // Approuver une opération programmée
  const approveScheduledOperation = useCallback(
    async (operationId) => {
      // MÉTIER: Vérifier les permissions
      if (!canApprovePayments(userRole)) {
        toast({
          title: "Permission refusee",
          description: "Vous n'avez pas le droit d'approuver",
          status: "error"
        });
        return false;
      }

      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE}/api/finance/scheduled-operations/${operationId}/approve`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          }
        );

        if (!res.ok) throw new Error("Erreur approbation");

        setScheduledOperations(
          scheduledOperations.map(op =>
            op.id === operationId ? { ...op, status: "APPROVED" } : op
          )
        );
        toast({
          title: "Succes",
          description: "Operation approuvee",
          status: "success"
        });
        // Recharger les données pour synchroniser avec le serveur
        await loadFinanceData();
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return false;
      } finally {
        setLoading(false);
      }
    },
    [userRole, scheduledOperations, toast, loadFinanceData]
  );

  // Activer ou désactiver une opération programmée
  const toggleScheduledOperation = useCallback(
    async (operationId, isActive) => {
      try {
        setLoading(true);
        
        const res = await fetch(
          `${API_BASE}/api/finance/scheduled-operations/${operationId}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("token")}`
            },
            body: JSON.stringify({ isActive: !isActive })
          }
        );

        if (!res.ok) throw new Error("Erreur mise à jour");

        // Recharger les données depuis l'API
        try {
          const schedRes = await fetch(`${API_BASE}/api/finance/scheduled-operations`, {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          });
          if (schedRes.ok) {
            const schedData = await schedRes.json();
            setScheduledOperations(Array.isArray(schedData) ? schedData : schedData.operations || schedData.scheduledOperations || []);
          }
        } catch (err) {
          console.warn("⚠️ Erreur rechargement opérations programmées:", err.message);
        }
        
        toast({
          title: "Succes",
          description: isActive ? "Opération désactivée" : "Opération activée",
          status: "success"
        });
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return false;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Mettre à jour le statut d'un document
  const updateDocumentStatus = useCallback(
    async (documentId, newStatus) => {
      try {
        const res = await fetchWithCSRF(`${API_BASE}/api/finance/documents/${encodeURIComponent(documentId)}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus })
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || err.details || `Erreur mise à jour statut (${res.status})`);
        }

        const updatedDoc = await res.json();
        
        // 🔄 Message spécial si transaction auto-créée
        let description = "Statut mis à jour";
        if (updatedDoc.transactionCreated) {
          description = `✅ Statut mis à jour + Transaction créée (${updatedDoc.transactionAmount}€)`;
        } else if (updatedDoc.transactionError) {
          description = `⚠️ Statut mis à jour, mais erreur transaction: ${updatedDoc.transactionError}`;
        }
        
        toast({
          title: "Succès",
          description,
          status: updatedDoc.transactionError ? "warning" : "success"
        });
        // Recharger les données pour synchroniser
        await loadFinanceData();
        return updatedDoc;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      }
    },
    [toast]
  );

  // ===== NOTES DE FRAIS =====
  const createExpenseReport = useCallback(
    async (report) => {
      try {
        setLoading(true);
        const hasAttachment = Boolean(report.attachment);
        const headers = {
          Authorization: `Bearer ${localStorage.getItem("token")}`
        };
        let body;

        if (hasAttachment) {
          const formData = new FormData();
          Object.entries(report).forEach(([key, value]) => {
            if (value === undefined || value === null || value === "") return;
            if (key === "attachment") {
              formData.append("file", value);
            } else {
              formData.append(key, value);
            }
          });
          body = formData;
        } else {
          headers["Content-Type"] = "application/json";
          body = JSON.stringify(report);
        }

        const res = await fetch(`${API_BASE}/api/finance/expense-reports`, {
          method: "POST",
          headers,
          body
        });

        if (!res.ok) {
          const errorText = await res.text();
          console.error('❌ Erreur création note:', res.status, errorText);
          const data = res.headers.get('content-type')?.includes('application/json') ? JSON.parse(errorText) : null;
          throw new Error(data?.error || `Erreur création (${res.status})`);
        }

        const data = await res.json();
        const newReport = data.report || data;
        console.log('✅ Note créée côté serveur:', newReport.id, newReport.description);
        
        setExpenseReports([...expenseReports, newReport]);
        toast({
          title: "Succès",
          description: "Note de frais créée",
          status: "success"
        });
        
        // 🔄 Recharger les données pour synchroniser
        console.log('🔄 Rechargement après création dans hook...');
        await loadFinanceData();
        
        return newReport;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [expenseReports, toast, loadFinanceData]
  );

  const updateExpenseReport = useCallback(
    async (id, updates) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/expense-reports/${id}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify(updates)
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Erreur mise à jour");
        const updated = data.report || data;
        setExpenseReports(expenseReports.map(r => r.id === id ? updated : r));
        toast({
          title: "Succès",
          description: "Note de frais mise à jour",
          status: "success"
        });
        
        // 🔄 Recharger les données pour synchroniser TOUS les clients
        await loadFinanceData();
        
        return updated;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [expenseReports, toast, loadFinanceData]
  );

  const deleteExpenseReport = useCallback(
    async (id) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/expense-reports/${id}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`
          }
        });

        if (!res.ok) throw new Error("Erreur suppression");

        setExpenseReports(expenseReports.filter(r => r.id !== id));
        toast({
          title: "Succès",
          description: "Note de frais supprimée",
          status: "success"
        });
        
        // 🔄 Recharger les données pour synchroniser
        await loadFinanceData();
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
      } finally {
        setLoading(false);
      }
    },
    [expenseReports, toast, loadFinanceData]
  );

  // Alias pour updateExpenseReport (change de status)
  const updateExpenseReportStatus = useCallback(
    async (id, status, statusNotes = null) => {
      const updates = { status };
      if (statusNotes) {
        updates.statusNotes = statusNotes;
      }
      return updateExpenseReport(id, updates);
    },
    [updateExpenseReport]
  );

  const uploadExpenseReportTransferProof = useCallback(
    async (id, file) => {
      try {
        setLoading(true);
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetchWithCSRF(`${API_BASE}/api/finance/expense-reports/${id}/transfer-proof`, {
          method: "POST",
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
          body: formData
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Impossible d'enregistrer la preuve de virement");

        const updated = data.report || data;
        setExpenseReports(expenseReports.map((report) => report.id === id ? updated : report));
        await loadFinanceData();
        return updated;
      } catch (error) {
        toast({ title: "Erreur", description: error.message, status: "error" });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [expenseReports, loadFinanceData, toast]
  );

  // ===== SIMULATIONS =====
  const createSimulationScenario = useCallback(
    async (scenario) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/simulations`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify(scenario)
        });

        if (!res.ok) throw new Error("Erreur création simulation");

        const newScenario = await res.json();
        setSimulationData({
          ...simulationData,
          scenarios: [...simulationData.scenarios, newScenario]
        });
        toast({
          title: "Succès",
          description: "Scénario de simulation créé",
          status: "success"
        });
        return newScenario;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [simulationData, toast]
  );

  const runSimulation = useCallback(
    async (scenarioId, options = {}) => {
      try {
        setLoading(true);
        const { startingBalance = 0, projectionMonths = 12 } = options;
        
        const res = await fetch(`${API_BASE}/api/finance/simulations/${scenarioId}/run`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify({
            startingBalance: parseFloat(startingBalance),
            projectionMonths: parseInt(projectionMonths)
          })
        });

        if (!res.ok) throw new Error("Erreur simulation");

        const results = await res.json();
        setSimulationData({
          ...simulationData,
          activeScenario: scenarioId
        });
        return results;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [simulationData, toast]
  );

  const deleteSimulationScenario = useCallback(
    async (scenarioId) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/simulations/${scenarioId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`
          }
        });

        if (!res.ok) throw new Error("Erreur suppression");

        setSimulationData({
          ...simulationData,
          scenarios: simulationData.scenarios.filter(s => s.id !== scenarioId)
        });
        toast({
          title: "Succès",
          description: "Scénario supprimé",
          status: "success"
        });
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
      } finally {
        setLoading(false);
      }
    },
    [simulationData, toast]
  );

  // Charger les détails d'un scénario (avec ses items)
  const loadScenarioDetails = useCallback(
    async (scenarioId) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/simulations/${scenarioId}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`
          }
        });

        if (!res.ok) throw new Error("Impossible de charger les détails du scénario");

        const scenario = await res.json();
        return scenario;
      } catch (error) {
        toast({
          title: "Erreur",
          description: "Impossible de charger les détails du scénario",
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Ajouter une recette à un scénario
  const addIncomeItem = useCallback(
    async (scenarioId, item) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/simulations/${scenarioId}/income`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify(item)
        });

        if (!res.ok) throw new Error("Erreur ajout recette");

        const newItem = await res.json();
        return newItem;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Ajouter une dépense à un scénario
  const addExpenseItem = useCallback(
    async (scenarioId, item) => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/api/finance/simulations/${scenarioId}/expense`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`
          },
          body: JSON.stringify(item)
        });

        if (!res.ok) throw new Error("Erreur ajout dépense");

        const newItem = await res.json();
        return newItem;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Supprimer une recette (par ID de recette)
  const removeIncomeItem = useCallback(
    async (itemId, scenarioId) => {
      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE}/api/finance/simulations/${scenarioId}/income/${itemId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          }
        );

        if (!res.ok) throw new Error("Erreur suppression recette");

        toast({
          title: "Succès",
          description: "Recette supprimée",
          status: "success"
        });
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Supprimer une dépense (par ID de dépense)
  const removeExpenseItem = useCallback(
    async (itemId, scenarioId) => {
      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE}/api/finance/simulations/${scenarioId}/expense/${itemId}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          }
        );

        if (!res.ok) throw new Error("Erreur suppression dépense");

        toast({
          title: "Succès",
          description: "Dépense supprimée",
          status: "success"
        });
        return true;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  // Alias pour deleteSimulationScenario
  const deleteScenario = deleteSimulationScenario;

  // Télécharger le scénario en PDF
  const downloadScenarioPdf = useCallback(
    async (scenarioId, scenarioName) => {
      try {
        toast({
          title: "Info",
          description: "Export PDF en cours de développement",
          status: "info"
        });
        // Future implementation
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
      }
    },
    [toast]
  );

  // ===== RAPPORTS =====
  const loadReports = useCallback(
    async (year) => {
      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE}/api/finance/reports?year=${year}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          }
        );

        if (!res.ok) throw new Error("Erreur chargement rapports");

        const data = await res.json();
        setReportData(data);
        return data;
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
        return null;
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  const exportReportPdf = useCallback(
    async (year) => {
      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE}/api/finance/reports/${year}/export`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`
            }
          }
        );

        if (!res.ok) throw new Error("Erreur export");

        // Créer un blob et télécharger
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `rapport-finance-${year}.pdf`;
        a.click();

        toast({
          title: "Succès",
          description: "Rapport téléchargé",
          status: "success"
        });
      } catch (error) {
        toast({
          title: "Erreur",
          description: error.message,
          status: "error"
        });
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  return {
    loading,
    loadFinanceData,
    // Transactions
    transactions,
    setTransactions,
    newTransaction,
    setNewTransaction,
    addTransaction,
    deleteTransaction,
    // Documents
    documents,
    setDocuments,
    editingDocument,
    setEditingDocument,
    docForm,
    setDocForm,
    addDocument,
    deleteDocument,
    archiveDocument,
    updateDocumentStatus,
    // Opérations programmées
    scheduledOperations,
    scheduledError,
    setScheduledOperations,
    newScheduled,
    setNewScheduled,
    addScheduledOperation,
    deleteScheduledOperation,
    toggleScheduledOperation,
    approveScheduledOperation,
    // Notes de frais
    expenseReports,
    setExpenseReports,
    newExpenseReport,
    setNewExpenseReport,
    createExpenseReport,
    updateExpenseReport,
    updateExpenseReportStatus,
    uploadExpenseReportTransferProof,
    deleteExpenseReport,
    // Simulations
    simulationData,
    setSimulationData,
    createSimulationScenario,
    runSimulation,
    deleteSimulationScenario,
    loadScenarioDetails,
    addIncomeItem,
    addExpenseItem,
    removeIncomeItem,
    removeExpenseItem,
    deleteScenario,
    downloadScenarioPdf,
    // Rapports
    reportYear,
    setReportYear,
    reportData,
    setReportData,
    loadReports,
    exportReportPdf,
    // Configuration
    balance,
    setBalance,
    updateBalance,
    isBalanceLocked,
    setIsBalanceLocked,
    stats,
    setStats,
    // Permissions
    userRole,
    canModifyBalance: canModifyBalance(userRole),
    canApprovePayments: canApprovePayments(userRole)
  };
};
