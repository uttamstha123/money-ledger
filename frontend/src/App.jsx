import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { SettingsProvider, useAppSettings } from './context/SettingsContext';
import { ToastProvider, useToast } from './components/Toast';
import Layout from './components/Layout';
import TransactionFormModal from './components/TransactionFormModal';
import RepayModal from './components/RepayModal';

import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import TransactionsPage from './pages/TransactionsPage';
import PeoplePage from './pages/PeoplePage';
import PersonDetailPage from './pages/PersonDetailPage';
import AnalyticsPage from './pages/AnalyticsPage';

function AppRoutes() {
  const { user, loading } = useAuth();
  const { triggerHaptic } = useAppSettings();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const [refreshKey, setRefreshKey] = useState(0);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [defaultPerson, setDefaultPerson] = useState(null);
  const [repayTx, setRepayTx] = useState(null);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  if (loading) {
    return (
      <div className="app-viewport">
        <div className="app-frame" style={{ padding: 16 }}>
          <div className="skeleton" style={{ height: 120, borderRadius: 20, marginBottom: 12 }} />
          <div className="summary-grid-2">
            <div className="skeleton" style={{ height: 108, borderRadius: 16 }} />
            <div className="skeleton" style={{ height: 108, borderRadius: 16 }} />
          </div>
          <div className="skeleton" style={{ height: 76, borderRadius: 16, marginBottom: 8 }} />
          <div className="skeleton" style={{ height: 76, borderRadius: 16 }} />
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const openNewTx = (person = null) => {
    setEditingTx(null);
    setDefaultPerson(person);
    setTxModalOpen(true);
  };

  const openEditTx = (tx) => {
    setDefaultPerson(null);
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  return (
    <>
      <Routes>
        <Route element={<Layout onNewTransaction={() => openNewTx(null)} isAddOpen={txModalOpen && !editingTx} />}>
          <Route
            path="/"
            element={
              <DashboardPage
                refreshKey={refreshKey}
                onRepay={(tx) => setRepayTx(tx)}
                onEdit={openEditTx}
                onChanged={triggerRefresh}
              />
            }
          />
          <Route
            path="/transactions"
            element={
              <TransactionsPage
                refreshKey={refreshKey}
                onEdit={openEditTx}
                onRepay={(tx) => setRepayTx(tx)}
                onChanged={triggerRefresh}
              />
            }
          />
          <Route
            path="/people"
            element={<PeoplePage refreshKey={refreshKey} onChanged={triggerRefresh} />}
          />
          <Route
            path="/people/:id"
            element={
              <PersonDetailPage
                refreshKey={refreshKey}
                onNewForPerson={(person) => openNewTx(person)}
                onEditTx={openEditTx}
                onRepayTx={(tx) => setRepayTx(tx)}
                onChanged={triggerRefresh}
              />
            }
          />
          <Route path="/analytics" element={<AnalyticsPage refreshKey={refreshKey} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>

      <TransactionFormModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        initialTransaction={editingTx}
        defaultPerson={defaultPerson}
        onSaved={(res) => {
          triggerHaptic(12);
          showToast(
            editingTx
              ? t('form.updatedToast')
              : res.personCreated
              ? t('form.savedNewPersonToast', { name: res.person?.name })
              : t('form.savedToast')
          );
          triggerRefresh();
        }}
      />

      <RepayModal
        open={Boolean(repayTx)}
        onClose={() => setRepayTx(null)}
        transaction={repayTx}
        onRepaid={() => {
          triggerHaptic(12);
          showToast(t('settle.recordedToast'));
          triggerRefresh();
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <SettingsProvider>
            <ToastProvider>
              <AppRoutes />
            </ToastProvider>
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
