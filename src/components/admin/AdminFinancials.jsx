import { toast, confirmDialog } from '@/lib/dialogs';
import React, { useState } from 'react';
import { planSelectOptions } from '@/lib/planOptions';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DollarSign, TrendingUp, TrendingDown, Plus, Trash2, Edit2,
  Receipt, CreditCard, Calendar, FileText, Download, Loader2,
  ArrowUpCircle, ArrowDownCircle, PieChart, BarChart3, Building2, ArrowLeftRight
} from 'lucide-react';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart as RePieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';

export default function AdminFinancials() {
  const [showExpenseDialog, setShowExpenseDialog] = useState(false);
  const [showRevenueDialog, setShowRevenueDialog] = useState(false);
  const [showAccountDialog, setShowAccountDialog] = useState(false);
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [editingRevenue, setEditingRevenue] = useState(null);
  const [editingAccount, setEditingAccount] = useState(null);
  const [dateFilter, setDateFilter] = useState('this_month');
  const [expenseForm, setExpenseForm] = useState({
    expense_category: 'operations',
    description: '',
    amount: 0,
    currency: 'CAD',
    payment_method: 'bank_transfer',
    reference_number: '',
    vendor_name: '',
    expense_date: new Date().toISOString().split('T')[0],
    notes: '',
    paid_from_account_id: '',
    paid_from_account_name: ''
  });
  const [revenueForm, setRevenueForm] = useState({
    vendor_id: '',
    vendor_name: '',
    revenue_type: 'subscription',
    package: 'all_in_one',
    amount: 0,
    currency: 'CAD',
    payment_method: 'bank_transfer',
    payment_reference: '',
    payment_date: new Date().toISOString().split('T')[0],
    notes: ''
  });
  const [accountForm, setAccountForm] = useState({
    account_name: '',
    account_type: 'bank',
    bank_name: '',
    account_number: '',
    iban: '',
    currency: 'CAD',
    initial_balance: 0,
    current_balance: 0,
    is_active: true,
    notes: ''
  });
  const [transferForm, setTransferForm] = useState({
    from_account_id: '',
    to_account_id: '',
    amount: 0,
    currency: 'CAD',
    transfer_date: new Date().toISOString().split('T')[0],
    reference_number: '',
    description: '',
    notes: ''
  });

  const queryClient = useQueryClient();

  const { data: expenses = [], isLoading: loadingExpenses } = useQuery({
    queryKey: ['admin-expenses'],
    queryFn: () => base44.entities.AdminExpense.list('-expense_date', 500),
  });

  const { data: revenues = [], isLoading: loadingRevenues } = useQuery({
    queryKey: ['admin-revenues'],
    queryFn: () => base44.entities.AdminRevenue.list('-payment_date', 500),
  });

  const { data: vendors = [] } = useQuery({
    queryKey: ['admin-vendors-for-revenue'],
    queryFn: async () => {
      const users = await base44.entities.User.filter({ role: 'user' }, '-created_date');
      return users;
    },
  });

  const { data: bankAccounts = [], isLoading: loadingAccounts } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: () => base44.entities.BankAccount.list('-created_date', 500),
  });

  const { data: transfers = [] } = useQuery({
    queryKey: ['account-transfers'],
    queryFn: () => base44.entities.AccountTransfer.list('-transfer_date', 500),
  });

  const createExpenseMutation = useMutation({
    mutationFn: async (data) => {
      // Create expense
      await base44.entities.AdminExpense.create(data);
      
      // Update account balance if account was selected
      if (data.paid_from_account_id) {
        const account = bankAccounts.find(a => a.id === data.paid_from_account_id);
        if (account) {
          await base44.entities.BankAccount.update(account.id, {
            current_balance: account.current_balance - data.amount
          });
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-expenses'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setShowExpenseDialog(false);
      resetExpenseForm();
      toast.success('Expense added and account updated');
    }
  });

  const updateExpenseMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.AdminExpense.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-expenses'] });
      setShowExpenseDialog(false);
      setEditingExpense(null);
      resetExpenseForm();
      toast.success('Expense updated successfully');
    }
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (id) => base44.entities.AdminExpense.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-expenses'] });
      toast.success('Expense deleted');
    }
  });

  const createRevenueMutation = useMutation({
    mutationFn: (data) => base44.entities.AdminRevenue.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-revenues'] });
      setShowRevenueDialog(false);
      resetRevenueForm();
      toast.success('Revenue recorded successfully');
    }
  });

  const createAccountMutation = useMutation({
    mutationFn: (data) => base44.entities.BankAccount.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setShowAccountDialog(false);
      resetAccountForm();
      toast.success('Account added successfully');
    }
  });

  const updateAccountMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.BankAccount.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setShowAccountDialog(false);
      setEditingAccount(null);
      resetAccountForm();
      toast.success('Account updated successfully');
    }
  });

  const deleteAccountMutation = useMutation({
    mutationFn: (id) => base44.entities.BankAccount.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      toast.success('Account deleted');
    }
  });

  const createTransferMutation = useMutation({
    mutationFn: async (data) => {
      // Create transfer record
      await base44.entities.AccountTransfer.create(data);
      
      // Update account balances
      const fromAccount = bankAccounts.find(a => a.id === data.from_account_id);
      const toAccount = bankAccounts.find(a => a.id === data.to_account_id);
      
      if (fromAccount && toAccount) {
        await base44.entities.BankAccount.update(fromAccount.id, {
          current_balance: fromAccount.current_balance - data.amount
        });
        await base44.entities.BankAccount.update(toAccount.id, {
          current_balance: toAccount.current_balance + data.amount
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account-transfers'] });
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setShowTransferDialog(false);
      resetTransferForm();
      toast.success('Transfer completed successfully');
    }
  });

  const resetExpenseForm = () => {
    setExpenseForm({
      expense_category: 'operations',
      description: '',
      amount: 0,
      currency: 'CAD',
      payment_method: 'bank_transfer',
      reference_number: '',
      vendor_name: '',
      expense_date: new Date().toISOString().split('T')[0],
      notes: '',
      paid_from_account_id: '',
      paid_from_account_name: ''
    });
  };

  const resetRevenueForm = () => {
    setRevenueForm({
      vendor_id: '',
      vendor_name: '',
      revenue_type: 'subscription',
      package: 'all_in_one',
      amount: 0,
      currency: 'CAD',
      payment_method: 'bank_transfer',
      payment_reference: '',
      payment_date: new Date().toISOString().split('T')[0],
      notes: ''
    });
  };

  const resetAccountForm = () => {
    setAccountForm({
      account_name: '',
      account_type: 'bank',
      bank_name: '',
      account_number: '',
      iban: '',
      currency: 'CAD',
      initial_balance: 0,
      current_balance: 0,
      is_active: true,
      notes: ''
    });
  };

  const resetTransferForm = () => {
    setTransferForm({
      from_account_id: '',
      to_account_id: '',
      amount: 0,
      currency: 'CAD',
      transfer_date: new Date().toISOString().split('T')[0],
      reference_number: '',
      description: '',
      notes: ''
    });
  };

  const handleEditExpense = (expense) => {
    setEditingExpense(expense);
    setExpenseForm(expense);
    setShowExpenseDialog(true);
  };

  const handleSaveExpense = () => {
    if (editingExpense) {
      updateExpenseMutation.mutate({ id: editingExpense.id, data: expenseForm });
    } else {
      createExpenseMutation.mutate(expenseForm);
    }
  };

  const handleEditAccount = (account) => {
    setEditingAccount(account);
    setAccountForm(account);
    setShowAccountDialog(true);
  };

  const handleSaveAccount = () => {
    if (editingAccount) {
      updateAccountMutation.mutate({ id: editingAccount.id, data: accountForm });
    } else {
      createAccountMutation.mutate(accountForm);
    }
  };

  // Filter data by date
  const getFilteredData = (data, dateField) => {
    const now = new Date();
    return data.filter(item => {
      const itemDate = new Date(item[dateField]);
      if (dateFilter === 'this_month') {
        return itemDate.getMonth() === now.getMonth() && itemDate.getFullYear() === now.getFullYear();
      } else if (dateFilter === 'this_year') {
        return itemDate.getFullYear() === now.getFullYear();
      } else if (dateFilter === 'last_30_days') {
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        return itemDate >= thirtyDaysAgo;
      }
      return true;
    });
  };

  const filteredExpenses = getFilteredData(expenses, 'expense_date');
  const filteredRevenues = getFilteredData(revenues, 'payment_date');

  // Calculate totals
  const totalRevenue = filteredRevenues.reduce((sum, r) => sum + (r.amount || 0), 0);
  const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const netProfit = totalRevenue - totalExpenses;

  // Category breakdown for expenses
  const expensesByCategory = filteredExpenses.reduce((acc, exp) => {
    const cat = exp.expense_category || 'other';
    acc[cat] = (acc[cat] || 0) + exp.amount;
    return acc;
  }, {});

  const expenseChartData = Object.entries(expensesByCategory).map(([name, value]) => ({
    name: name.replace('_', ' ').toUpperCase(),
    value
  }));

  // Revenue by type
  const revenuesByType = filteredRevenues.reduce((acc, rev) => {
    const type = rev.revenue_type || 'other';
    acc[type] = (acc[type] || 0) + rev.amount;
    return acc;
  }, {});

  const revenueChartData = Object.entries(revenuesByType).map(([name, value]) => ({
    name: name.replace('_', ' ').toUpperCase(),
    value
  }));

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

  const activeAccounts = bankAccounts.filter(a => a.is_active);
  const totalCash = activeAccounts.reduce((sum, a) => sum + (a.current_balance || 0), 0);

  if (loadingExpenses || loadingRevenues || loadingAccounts) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-green-900 flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4" />
              Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-green-700">CAD {totalRevenue.toLocaleString()}</p>
            <p className="text-xs text-green-600 mt-1">{filteredRevenues.length} transactions</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-red-900 flex items-center gap-2">
              <ArrowDownCircle className="w-4 h-4" />
              Total Expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-red-700">CAD {totalExpenses.toLocaleString()}</p>
            <p className="text-xs text-red-600 mt-1">{filteredExpenses.length} expenses</p>
          </CardContent>
        </Card>

        <Card className={`bg-gradient-to-br ${netProfit >= 0 ? 'from-blue-50 to-blue-100 border-blue-200' : 'from-orange-50 to-orange-100 border-orange-200'}`}>
          <CardHeader className="pb-3">
            <CardTitle className={`text-sm font-medium ${netProfit >= 0 ? 'text-blue-900' : 'text-orange-900'} flex items-center gap-2`}>
              <TrendingUp className="w-4 h-4" />
              Net Profit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className={`text-3xl font-bold ${netProfit >= 0 ? 'text-blue-700' : 'text-orange-700'}`}>
              CAD {netProfit.toLocaleString()}
            </p>
            <p className={`text-xs mt-1 ${netProfit >= 0 ? 'text-blue-600' : 'text-orange-600'}`}>
              {netProfit >= 0 ? 'Profit' : 'Loss'} • {((netProfit / (totalRevenue || 1)) * 100).toFixed(1)}% margin
            </p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-purple-900 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Period
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="h-12 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="this_month">This Month</SelectItem>
                <SelectItem value="last_30_days">Last 30 Days</SelectItem>
                <SelectItem value="this_year">This Year</SelectItem>
                <SelectItem value="all_time">All Time</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </div>

      {/* Payment Account Breakdown */}
      <Card className="bg-gradient-to-br from-blue-50 to-purple-50 border-blue-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            Payment Account Balances
          </CardTitle>
          <CardDescription>Expected balance in each payment account</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-4 gap-4">
            {/* Keenu Account */}
            <div className="bg-white rounded-lg p-4 border-2 border-purple-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center">
                  <DollarSign className="w-4 h-4 text-purple-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-600">Keenu</p>
                  <p className="text-sm font-semibold text-purple-900">PK46KENU...</p>
                </div>
              </div>
              <p className="text-2xl font-bold text-purple-700">
                CAD {filteredRevenues
                  .filter(r => r.payment_method === 'keenu' || r.payment_method === 'other')
                  .reduce((sum, r) => sum + (r.amount || 0), 0)
                  .toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {filteredRevenues.filter(r => r.payment_method === 'keenu' || r.payment_method === 'other').length} transactions
              </p>
            </div>

            {/* SadaPay Account */}
            <div className="bg-white rounded-lg p-4 border-2 border-green-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                  <DollarSign className="w-4 h-4 text-green-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-600">SadaPay</p>
                  <p className="text-sm font-semibold text-green-900">PK50SADA...</p>
                </div>
              </div>
              <p className="text-2xl font-bold text-green-700">
                CAD {filteredRevenues
                  .filter(r => r.payment_method === 'sadapay')
                  .reduce((sum, r) => sum + (r.amount || 0), 0)
                  .toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {filteredRevenues.filter(r => r.payment_method === 'sadapay').length} transactions
              </p>
            </div>

            {/* Nayapay Account */}
            <div className="bg-white rounded-lg p-4 border-2 border-blue-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <DollarSign className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-600">Nayapay</p>
                  <p className="text-sm font-semibold text-blue-900">PK86NAYA...</p>
                </div>
              </div>
              <p className="text-2xl font-bold text-blue-700">
                CAD {filteredRevenues
                  .filter(r => r.payment_method === 'nayapay')
                  .reduce((sum, r) => sum + (r.amount || 0), 0)
                  .toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {filteredRevenues.filter(r => r.payment_method === 'nayapay').length} transactions
              </p>
            </div>

            {/* Stripe Account */}
            <div className="bg-white rounded-lg p-4 border-2 border-indigo-200">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-indigo-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-600">Stripe</p>
                  <p className="text-sm font-semibold text-indigo-900">Card Payments</p>
                </div>
              </div>
              <p className="text-2xl font-bold text-indigo-700">
                CAD {filteredRevenues
                  .filter(r => r.payment_method === 'stripe' || r.payment_method === 'card')
                  .reduce((sum, r) => sum + (r.amount || 0), 0)
                  .toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {filteredRevenues.filter(r => r.payment_method === 'stripe' || r.payment_method === 'card').length} transactions
              </p>
            </div>
          </div>

          <div className="mt-4 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <p className="text-sm text-yellow-900">
              <strong>💡 Reconciliation Tips:</strong>
            </p>
            <ul className="text-xs text-yellow-800 mt-2 space-y-1 list-disc list-inside">
              <li>Check each payment account matches the amounts shown above</li>
              <li>Keenu/Other includes manual transfers and Keenu transactions</li>
              <li>Stripe amount should match your Stripe dashboard balance (minus fees)</li>
              <li>Verify transaction counts match your payment gateway records</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart className="w-5 h-5 text-red-600" />
              Expenses by Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            {expenseChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <RePieChart>
                  <Pie
                    data={expenseChartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {expenseChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `CAD ${value.toLocaleString()}`} />
                </RePieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-gray-500 py-12">No expense data</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-green-600" />
              Revenue by Type
            </CardTitle>
          </CardHeader>
          <CardContent>
            {revenueChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <RePieChart>
                  <Pie
                    data={revenueChartData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {revenueChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `CAD ${value.toLocaleString()}`} />
                </RePieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-gray-500 py-12">No revenue data</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bank Accounts Section */}
      <Card className="bg-gradient-to-br from-indigo-50 to-purple-50 border-indigo-200">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-indigo-600" />
                Bank Accounts
              </CardTitle>
              <CardDescription>Manage your business bank accounts and balances</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => {
                setEditingAccount(null);
                resetAccountForm();
                setShowAccountDialog(true);
              }} className="bg-indigo-600 hover:bg-indigo-700">
                <Plus className="w-4 h-4 mr-2" />
                Add Account
              </Button>
              <Button onClick={() => {
                resetTransferForm();
                setShowTransferDialog(true);
              }} variant="outline" className="border-indigo-300">
                <ArrowLeftRight className="w-4 h-4 mr-2" />
                Transfer Money
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 bg-white rounded-lg p-4 border-2 border-indigo-200">
            <p className="text-sm text-gray-600 mb-1">Total Cash in Accounts</p>
            <p className="text-3xl font-bold text-indigo-700">CAD {totalCash.toLocaleString()}</p>
          </div>
          
          <div className="grid md:grid-cols-2 gap-4">
            {activeAccounts.map(account => (
              <Card key={account.id} className="border-l-4 border-l-indigo-500">
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h4 className="font-semibold text-lg">{account.account_name}</h4>
                      <Badge className="mt-1">{account.account_type}</Badge>
                    </div>
                    <p className="text-2xl font-bold text-indigo-700">
                      CAD {(account.current_balance || 0).toLocaleString()}
                    </p>
                  </div>
                  
                  <div className="text-sm text-gray-600 space-y-1">
                    {account.bank_name && <p>🏦 {account.bank_name}</p>}
                    {account.account_number && <p>📋 {account.account_number}</p>}
                    {account.iban && <p>🔖 {account.iban}</p>}
                  </div>
                  
                  <div className="flex gap-2 mt-3 pt-3 border-t">
                    <Button size="sm" variant="ghost" onClick={() => handleEditAccount(account)}>
                      <Edit2 className="w-3 h-3 mr-1" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={async () => {
                      if (await confirmDialog({ title: 'Delete?', body: 'Delete this account?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteAccountMutation.mutate(account.id);
                    }} className="text-red-600">
                      <Trash2 className="w-3 h-3 mr-1" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {activeAccounts.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <Building2 className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>No bank accounts added yet</p>
            </div>
          )}

          {/* Recent Transfers */}
          {transfers.length > 0 && (
            <div className="mt-6">
              <h4 className="font-semibold mb-3">Recent Transfers</h4>
              <div className="space-y-2">
                {transfers.slice(0, 5).map(transfer => (
                  <div key={transfer.id} className="bg-white rounded-lg p-3 border flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
                      <div>
                        <p className="text-sm font-medium">{transfer.from_account_name} → {transfer.to_account_name}</p>
                        <p className="text-xs text-gray-500">{new Date(transfer.transfer_date).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <p className="font-bold text-indigo-600">CAD {transfer.amount.toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs for Expenses and Revenues */}
      <Tabs defaultValue="expenses">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="expenses" className="flex items-center gap-2">
            <ArrowDownCircle className="w-4 h-4" />
            Expenses ({filteredExpenses.length})
          </TabsTrigger>
          <TabsTrigger value="revenues" className="flex items-center gap-2">
            <ArrowUpCircle className="w-4 h-4" />
            Revenues ({filteredRevenues.length})
          </TabsTrigger>
        </TabsList>

        {/* Expenses Tab */}
        <TabsContent value="expenses" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Expense Records</h3>
            <Button onClick={() => {
              setEditingExpense(null);
              resetExpenseForm();
              setShowExpenseDialog(true);
            }}>
              <Plus className="w-4 h-4 mr-2" />
              Add Expense
            </Button>
          </div>

          <div className="space-y-3">
            {filteredExpenses.map(expense => (
              <Card key={expense.id} className="border-l-4 border-l-red-500">
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h4 className="font-semibold">{expense.description}</h4>
                        <Badge variant="outline">{expense.expense_category}</Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
                       <p>📅 {new Date(expense.expense_date).toLocaleDateString()}</p>
                       <p>💳 {expense.payment_method}</p>
                       {expense.paid_from_account_name && <p>🏦 Paid from: {expense.paid_from_account_name}</p>}
                       {expense.vendor_name && <p>🏪 {expense.vendor_name}</p>}
                       {expense.reference_number && <p>🔖 {expense.reference_number}</p>}
                      </div>
                      {expense.notes && (
                        <p className="text-xs text-gray-500 mt-2 bg-gray-50 p-2 rounded">{expense.notes}</p>
                      )}
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-2xl font-bold text-red-600">CAD {expense.amount.toLocaleString()}</p>
                      <div className="flex gap-1 mt-2">
                        <Button size="sm" variant="ghost" onClick={() => handleEditExpense(expense)}>
                          <Edit2 className="w-3 h-3" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={async () => {
                          if (await confirmDialog({ title: 'Delete?', body: 'Delete this expense?', tone: 'danger', confirmLabel: 'Delete', cancelLabel: 'Cancel' })) deleteExpenseMutation.mutate(expense.id);
                        }}>
                          <Trash2 className="w-3 h-3 text-red-600" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
            {filteredExpenses.length === 0 && (
              <Card>
                <CardContent className="py-12 text-center text-gray-500">
                  <Receipt className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>No expenses recorded</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* Revenues Tab */}
        <TabsContent value="revenues" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Revenue Records</h3>
            <Button onClick={() => {
              setEditingRevenue(null);
              resetRevenueForm();
              setShowRevenueDialog(true);
            }}>
              <Plus className="w-4 h-4 mr-2" />
              Add Revenue
            </Button>
          </div>

          <div className="space-y-3">
            {filteredRevenues.map(revenue => (
              <Card key={revenue.id} className="border-l-4 border-l-green-500">
                <CardContent className="pt-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <h4 className="font-semibold">{revenue.vendor_name}</h4>
                        <Badge className="bg-blue-500">{revenue.revenue_type}</Badge>
                        {revenue.package && <Badge className="bg-purple-500">{revenue.package.toUpperCase()}</Badge>}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
                        <p>📅 {new Date(revenue.payment_date).toLocaleDateString()}</p>
                        <p>💳 {revenue.payment_method}</p>
                        {revenue.payment_reference && <p>🔖 {revenue.payment_reference}</p>}
                        {revenue.subscription_period_end && (
                          <p>⏰ Valid until: {new Date(revenue.subscription_period_end).toLocaleDateString()}</p>
                        )}
                      </div>
                      {revenue.notes && (
                        <p className="text-xs text-gray-500 mt-2 bg-gray-50 p-2 rounded">{revenue.notes}</p>
                      )}
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-2xl font-bold text-green-600">CAD {revenue.amount.toLocaleString()}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
            {filteredRevenues.length === 0 && (
              <Card>
                <CardContent className="py-12 text-center text-gray-500">
                  <DollarSign className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>No revenue recorded</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add/Edit Expense Dialog */}
      <Dialog open={showExpenseDialog} onOpenChange={setShowExpenseDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingExpense ? 'Edit' : 'Add'} Expense</DialogTitle>
            <DialogDescription>Record a new business expense</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={expenseForm.expense_category} onValueChange={(v) => setExpenseForm({...expenseForm, expense_category: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="marketing">📢 Marketing</SelectItem>
                    <SelectItem value="operations">⚙️ Operations</SelectItem>
                    <SelectItem value="salaries">👥 Salaries</SelectItem>
                    <SelectItem value="software">💻 Software</SelectItem>
                    <SelectItem value="infrastructure">🖥️ Infrastructure</SelectItem>
                    <SelectItem value="support">🛟 Support</SelectItem>
                    <SelectItem value="other">📝 Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Date</Label>
                <Input type="date" value={expenseForm.expense_date} onChange={(e) => setExpenseForm({...expenseForm, expense_date: e.target.value})} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Input placeholder="e.g., Facebook Ads Campaign" value={expenseForm.description} onChange={(e) => setExpenseForm({...expenseForm, description: e.target.value})} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Amount (CAD)</Label>
                <Input type="number" placeholder="0" value={expenseForm.amount} onChange={(e) => setExpenseForm({...expenseForm, amount: parseFloat(e.target.value) || 0})} />
              </div>

              <div className="space-y-2">
                <Label>Paid From Account</Label>
                <Select value={expenseForm.paid_from_account_id} onValueChange={(v) => {
                  const account = bankAccounts.find(a => a.id === v);
                  setExpenseForm({...expenseForm, paid_from_account_id: v, paid_from_account_name: account?.account_name || ''});
                }}>
                  <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={null}>None (Manual)</SelectItem>
                    {activeAccounts.map(acc => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.account_name} (CAD {acc.current_balance.toLocaleString()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Payment Method</Label>
              <Select value={expenseForm.payment_method} onValueChange={(v) => setExpenseForm({...expenseForm, payment_method: v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">🏦 Interac e-Transfer</SelectItem>
                  <SelectItem value="sadapay">💳 SadaPay</SelectItem>
                  <SelectItem value="nayapay">💳 NayaPay</SelectItem>
                  <SelectItem value="cash">💵 Cash</SelectItem>
                  <SelectItem value="card">💳 Card</SelectItem>
                  <SelectItem value="other">📝 Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Vendor/Supplier (Optional)</Label>
                <Input placeholder="e.g., Meta Ads" value={expenseForm.vendor_name} onChange={(e) => setExpenseForm({...expenseForm, vendor_name: e.target.value})} />
              </div>

              <div className="space-y-2">
                <Label>Reference Number (Optional)</Label>
                <Input placeholder="Receipt/TXN No." value={expenseForm.reference_number} onChange={(e) => setExpenseForm({...expenseForm, reference_number: e.target.value})} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes (Optional)</Label>
              <Textarea placeholder="Additional details..." value={expenseForm.notes} onChange={(e) => setExpenseForm({...expenseForm, notes: e.target.value})} rows={3} />
            </div>

            <div className="flex gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => {
                setShowExpenseDialog(false);
                setEditingExpense(null);
                resetExpenseForm();
              }} className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleSaveExpense} className="flex-1 bg-red-600 hover:bg-red-700" disabled={!expenseForm.description || expenseForm.amount <= 0}>
                <Receipt className="w-4 h-4 mr-2" />
                {editingExpense ? 'Update' : 'Add'} Expense
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Revenue Dialog */}
      <Dialog open={showRevenueDialog} onOpenChange={setShowRevenueDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Record Revenue</DialogTitle>
            <DialogDescription>Add a payment received from vendor</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Vendor</Label>
              <Select value={revenueForm.vendor_id} onValueChange={(v) => {
                const vendor = vendors.find(vd => vd.id === v);
                setRevenueForm({
                  ...revenueForm,
                  vendor_id: v,
                  vendor_name: vendor?.vendor_store_name || vendor?.full_name || ''
                });
              }}>
                <SelectTrigger><SelectValue placeholder="Select vendor" /></SelectTrigger>
                <SelectContent>
                  {vendors.map(v => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.vendor_store_name || v.full_name} - {v.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Revenue Type</Label>
                <Select value={revenueForm.revenue_type} onValueChange={(v) => setRevenueForm({...revenueForm, revenue_type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="subscription">📦 Subscription</SelectItem>
                    <SelectItem value="commission">💰 Commission</SelectItem>
                    <SelectItem value="setup_fee">🛠️ Setup Fee</SelectItem>
                    <SelectItem value="addon">➕ Add-on</SelectItem>
                    <SelectItem value="other">📝 Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Package (if subscription)</Label>
                <Select value={revenueForm.package} onValueChange={(v) => setRevenueForm({...revenueForm, package: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {planSelectOptions().filter(o => o.value !== 'starter').map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Amount (CAD)</Label>
                <Input type="number" placeholder="0" value={revenueForm.amount} onChange={(e) => setRevenueForm({...revenueForm, amount: parseFloat(e.target.value) || 0})} />
              </div>

              <div className="space-y-2">
                <Label>Payment Date</Label>
                <Input type="date" value={revenueForm.payment_date} onChange={(e) => setRevenueForm({...revenueForm, payment_date: e.target.value})} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Payment Method</Label>
                <Select value={revenueForm.payment_method} onValueChange={(v) => setRevenueForm({...revenueForm, payment_method: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank_transfer">🏦 Interac e-Transfer</SelectItem>
                    <SelectItem value="sadapay">💳 SadaPay</SelectItem>
                    <SelectItem value="nayapay">💳 NayaPay</SelectItem>
                    <SelectItem value="cash">💵 Cash</SelectItem>
                    <SelectItem value="other">📝 Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Reference Number</Label>
                <Input placeholder="TXN123456" value={revenueForm.payment_reference} onChange={(e) => setRevenueForm({...revenueForm, payment_reference: e.target.value})} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes (Optional)</Label>
              <Textarea placeholder="Additional details..." value={revenueForm.notes} onChange={(e) => setRevenueForm({...revenueForm, notes: e.target.value})} rows={3} />
            </div>

            <div className="flex gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => {
                setShowRevenueDialog(false);
                resetRevenueForm();
              }} className="flex-1">
                Cancel
              </Button>
              <Button onClick={() => createRevenueMutation.mutate(revenueForm)} className="flex-1 bg-green-600 hover:bg-green-700" disabled={!revenueForm.vendor_id || revenueForm.amount <= 0}>
                <DollarSign className="w-4 h-4 mr-2" />
                Record Revenue
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Account Dialog */}
      <Dialog open={showAccountDialog} onOpenChange={setShowAccountDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingAccount ? 'Edit' : 'Add'} Bank Account</DialogTitle>
            <DialogDescription>Manage your business bank accounts</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Account Name</Label>
                <Input placeholder="e.g., Business Current Account" value={accountForm.account_name} onChange={(e) => setAccountForm({...accountForm, account_name: e.target.value})} />
              </div>

              <div className="space-y-2">
                <Label>Account Type</Label>
                <Select value={accountForm.account_type} onValueChange={(v) => setAccountForm({...accountForm, account_type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank">🏦 Bank</SelectItem>
                    <SelectItem value="keenu">💳 Keenu</SelectItem>
                    <SelectItem value="sadapay">💳 SadaPay</SelectItem>
                    <SelectItem value="nayapay">💳 Nayapay</SelectItem>
                    <SelectItem value="stripe">💳 Stripe</SelectItem>
                    <SelectItem value="paypal">💳 PayPal</SelectItem>
                    <SelectItem value="cash">💵 Cash</SelectItem>
                    <SelectItem value="other">📝 Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Bank/Service Name</Label>
              <Input placeholder="e.g., HBL, Meezan Bank" value={accountForm.bank_name} onChange={(e) => setAccountForm({...accountForm, bank_name: e.target.value})} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Account Number</Label>
                <Input placeholder="Account number" value={accountForm.account_number} onChange={(e) => setAccountForm({...accountForm, account_number: e.target.value})} />
              </div>

              <div className="space-y-2">
                <Label>IBAN (Optional)</Label>
                <Input placeholder="PK..." value={accountForm.iban} onChange={(e) => setAccountForm({...accountForm, iban: e.target.value})} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Initial Balance (CAD)</Label>
                <Input type="number" placeholder="0" value={accountForm.initial_balance} onChange={(e) => setAccountForm({...accountForm, initial_balance: parseFloat(e.target.value) || 0, current_balance: editingAccount ? accountForm.current_balance : parseFloat(e.target.value) || 0})} />
              </div>

              <div className="space-y-2">
                <Label>Current Balance (CAD)</Label>
                <Input type="number" placeholder="0" value={accountForm.current_balance} onChange={(e) => setAccountForm({...accountForm, current_balance: parseFloat(e.target.value) || 0})} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Notes (Optional)</Label>
              <Textarea placeholder="Additional details..." value={accountForm.notes} onChange={(e) => setAccountForm({...accountForm, notes: e.target.value})} rows={2} />
            </div>

            <div className="flex gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => {
                setShowAccountDialog(false);
                setEditingAccount(null);
                resetAccountForm();
              }} className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleSaveAccount} className="flex-1 bg-indigo-600 hover:bg-indigo-700" disabled={!accountForm.account_name}>
                <Building2 className="w-4 h-4 mr-2" />
                {editingAccount ? 'Update' : 'Add'} Account
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Transfer Money Dialog */}
      <Dialog open={showTransferDialog} onOpenChange={setShowTransferDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Transfer Money Between Accounts</DialogTitle>
            <DialogDescription>Move funds from one account to another</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>From Account</Label>
                <Select value={transferForm.from_account_id} onValueChange={(v) => {
                  const account = bankAccounts.find(a => a.id === v);
                  setTransferForm({...transferForm, from_account_id: v, from_account_name: account?.account_name || ''});
                }}>
                  <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map(acc => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.account_name} (CAD {acc.current_balance.toLocaleString()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>To Account</Label>
                <Select value={transferForm.to_account_id} onValueChange={(v) => {
                  const account = bankAccounts.find(a => a.id === v);
                  setTransferForm({...transferForm, to_account_id: v, to_account_name: account?.account_name || ''});
                }}>
                  <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                  <SelectContent>
                    {activeAccounts.filter(a => a.id !== transferForm.from_account_id).map(acc => (
                      <SelectItem key={acc.id} value={acc.id}>
                        {acc.account_name} (CAD {acc.current_balance.toLocaleString()})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Amount (CAD)</Label>
                <Input type="number" placeholder="0" value={transferForm.amount} onChange={(e) => setTransferForm({...transferForm, amount: parseFloat(e.target.value) || 0})} />
              </div>

              <div className="space-y-2">
                <Label>Transfer Date</Label>
                <Input type="date" value={transferForm.transfer_date} onChange={(e) => setTransferForm({...transferForm, transfer_date: e.target.value})} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Input placeholder="e.g., Monthly business expense transfer" value={transferForm.description} onChange={(e) => setTransferForm({...transferForm, description: e.target.value})} />
            </div>

            <div className="space-y-2">
              <Label>Reference Number (Optional)</Label>
              <Input placeholder="Transaction reference" value={transferForm.reference_number} onChange={(e) => setTransferForm({...transferForm, reference_number: e.target.value})} />
            </div>

            <div className="space-y-2">
              <Label>Notes (Optional)</Label>
              <Textarea placeholder="Additional details..." value={transferForm.notes} onChange={(e) => setTransferForm({...transferForm, notes: e.target.value})} rows={2} />
            </div>

            {transferForm.from_account_id && transferForm.to_account_id && transferForm.amount > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-900 font-semibold mb-2">Transfer Summary:</p>
                <div className="text-xs text-blue-800 space-y-1">
                  <p>• {bankAccounts.find(a => a.id === transferForm.from_account_id)?.account_name}: CAD {(bankAccounts.find(a => a.id === transferForm.from_account_id)?.current_balance - transferForm.amount).toLocaleString()}</p>
                  <p>• {bankAccounts.find(a => a.id === transferForm.to_account_id)?.account_name}: CAD {(bankAccounts.find(a => a.id === transferForm.to_account_id)?.current_balance + transferForm.amount).toLocaleString()}</p>
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => {
                setShowTransferDialog(false);
                resetTransferForm();
              }} className="flex-1">
                Cancel
              </Button>
              <Button 
                onClick={() => createTransferMutation.mutate(transferForm)} 
                className="flex-1 bg-indigo-600 hover:bg-indigo-700" 
                disabled={!transferForm.from_account_id || !transferForm.to_account_id || transferForm.amount <= 0 || transferForm.from_account_id === transferForm.to_account_id}
              >
                <ArrowLeftRight className="w-4 h-4 mr-2" />
                Transfer CAD {transferForm.amount.toLocaleString()}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}