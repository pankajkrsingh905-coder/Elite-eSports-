import React, { createContext, useContext, useEffect, useState } from 'react';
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

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    setLoading(true);
    const u1 = subscribeAllUsers((list) => {
      setUsers(list);
      setLoading(false);
    });
    const u2 = subscribeAllAddMoneyRequests(setAddMoneyRequests);
    const u3 = subscribeAllWithdrawRequests(setWithdrawRequests);
    const u4 = subscribeAllTransactions(setTransactions);
    const u5 = subscribeAllReelSubmissions(setReelSubmissions);
    const u6 = subscribeAllProfileChangeRequests(setProfileChangeRequests);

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
