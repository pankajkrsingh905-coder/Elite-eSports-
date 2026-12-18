import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import {
  subscribeAllAddMoneyRequests,
  subscribeAllProfileChangeRequests,
  subscribeAllReelSubmissions,
  subscribeAllTransactions,
  subscribeAllUsers,
  subscribeAllWithdrawRequests,
} from '../services/adminService';
import type {
  AddMoneyRequest,
  ProfileChangeRequest,
  ReelSubmission,
  UserProfile,
  WalletTransaction,
  WithdrawRequest,
} from '../types';

interface AdminContextValue {
  users: UserProfile[];
  addMoneyRequests: AddMoneyRequest[];
  withdrawRequests: WithdrawRequest[];
  transactions: WalletTransaction[];
  reelSubmissions: ReelSubmission[];
  profileChangeRequests: ProfileChangeRequest[];
  loading: boolean;
  adminError: string | null;
  clearAdminError: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const { isAdmin, authReady } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [addMoneyRequests, setAddMoneyRequests] = useState<AddMoneyRequest[]>([]);
  const [withdrawRequests, setWithdrawRequests] = useState<WithdrawRequest[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [reelSubmissions, setReelSubmissions] = useState<ReelSubmission[]>([]);
  const [profileChangeRequests, setProfileChangeRequests] = useState<ProfileChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminError, setAdminError] = useState<string | null>(null);

  const clearAdminError = useCallback(() => setAdminError(null), []);

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    setLoading(true);
    setAdminError(null);

    const reportError = (label: string) => (errMsg: string) => {
      setAdminError((prev) => {
        const entry = `${label}: ${errMsg}`;
        if (!prev) return entry;
        if (prev.includes(errMsg)) return prev;
        return `${prev} | ${entry}`;
      });
    };

    const u1 = subscribeAllUsers(
      (list) => {
        setUsers(list);
        setLoading(false);
      },
      (errMsg) => {
        setLoading(false);
        reportError('Users')(errMsg);
      }
    );
    const u2 = subscribeAllAddMoneyRequests(
      setAddMoneyRequests,
      reportError('Add-money requests')
    );
    const u3 = subscribeAllWithdrawRequests(
      setWithdrawRequests,
      reportError('Withdraw requests')
    );
    const u4 = subscribeAllTransactions(setTransactions, reportError('Transactions'));
    const u5 = subscribeAllReelSubmissions(setReelSubmissions, reportError('Reel submissions'));
    const u6 = subscribeAllProfileChangeRequests(
      setProfileChangeRequests,
      reportError('Profile requests')
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [authReady, isAdmin]);

  return (
    <AdminContext.Provider
      value={{
        users,
        addMoneyRequests,
        withdrawRequests,
        transactions,
        reelSubmissions,
        profileChangeRequests,
        loading,
        adminError,
        clearAdminError,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdminData() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdminData must be used inside AdminProvider');
  return ctx;
}
