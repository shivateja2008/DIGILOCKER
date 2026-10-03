import React, { useState, useEffect } from 'react';
import {
  History,
  Shield,
  Upload,
  Eye,
  Download,
  Share2,
  Trash2,
  CreditCard,
  KeyRound,
  Lock,
  Unlock,
  AlertTriangle,
  Filter
} from 'lucide-react';
import { api } from '../utils/api';
import { formatDate } from '../utils/helpers';

export default function ActivityLogPage() {
  const [logs, setLogs] = useState([]);
  const [filterAction, setFilterAction] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      let endpoint = '/api/log';
      if (filterAction) endpoint += `?action=${filterAction}`;
      const res = await api.get(endpoint);
      setLogs(res.logs || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [filterAction]);

  const getActionIcon = (action) => {
    switch (action) {
      case 'login':
      case 'signup':
        return <Shield className="w-4 h-4 text-brandBlue" />;
      case 'upload':
        return <Upload className="w-4 h-4 text-emerald-400" />;
      case 'view':
        return <Eye className="w-4 h-4 text-blue-400" />;
      case 'download':
        return <Download className="w-4 h-4 text-cyan-400" />;
      case 'vault_unlock':
        return <Unlock className="w-4 h-4 text-emerald-400" />;
      case 'vault_fail':
        return <AlertTriangle className="w-4 h-4 text-rose-500" />;
      case 'vault_lock':
        return <Lock className="w-4 h-4 text-amber-400" />;
      case 'share_create':
      case 'share_view':
        return <Share2 className="w-4 h-4 text-indigo-400" />;
      case 'payment':
        return <CreditCard className="w-4 h-4 text-amber-400" />;
      case 'delete':
      case 'permanent_delete':
      case 'empty_trash':
        return <Trash2 className="w-4 h-4 text-rose-400" />;
      case 'password_change':
        return <KeyRound className="w-4 h-4 text-purple-400" />;
      default:
        return <History className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Security & Activity Audit Log</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Immutable audit record of all locker accesses, downloads, shares, and vault attempts.
          </p>
        </div>

        {/* Action Filter */}
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-xs text-slate-700 dark:text-slate-200 outline-none"
          >
            <option value="">All Activities</option>
            <option value="login">Logins</option>
            <option value="upload">Uploads</option>
            <option value="view">Views</option>
            <option value="download">Downloads</option>
            <option value="vault_unlock">Vault Unlocks</option>
            <option value="vault_fail">Vault Failures</option>
            <option value="share_create">Share Links</option>
            <option value="payment">Payments & Upgrades</option>
            <option value="delete">Deletions</option>
          </select>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="p-12 rounded-3xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-center">
          <History className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-40" />
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
            No activity logs found
          </h3>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder">
          <div className="space-y-3">
            {logs.map((log) => (
              <div
                key={log._id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-lightBorder dark:border-darkBorder flex items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center flex-shrink-0">
                    {getActionIcon(log.action)}
                  </div>
                  <div className="truncate">
                    <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {log.details}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      IP: {log.ip || '127.0.0.1'} • Action: <b className="uppercase">{log.action}</b>
                    </p>
                  </div>
                </div>

                <div className="text-right text-[11px] text-slate-400 font-mono flex-shrink-0">
                  {new Date(log.timestamp).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
