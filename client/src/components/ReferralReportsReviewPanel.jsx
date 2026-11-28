import React, { useState, useMemo } from 'react';
import { isImageUrl } from '../utils/fileHelpers';
import {
  Link2, CheckCircle2, XCircle, Clock, Search, Image as ImageIcon, ExternalLink
} from 'lucide-react';

const STATUS_BADGES = {
  uploaded: { label: 'Subido', className: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  verified: { label: 'Verificado', className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  rejected: { label: 'Rechazado', className: 'bg-red-500/15 text-red-300 border-red-500/30' },
  pending: { label: 'Pendiente', className: 'bg-amber-500/15 text-amber-300 border-amber-500/30' }
};

export default function ReferralReportsReviewPanel({
  reports = [],
  token,
  onRefresh,
  onPreviewImage
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [processingId, setProcessingId] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (reports || []).filter(r => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const matchesCreator = (r.creator_alias || '').toLowerCase().includes(q) || (r.creator_full_name || '').toLowerCase().includes(q);
        const matchesCode = (r.referral_code || '').toLowerCase().includes(q);
        const matchesCamp = (r.campaign_name || '').toLowerCase().includes(q) || (r.server_name || '').toLowerCase().includes(q);
        if (!matchesCreator && !matchesCode && !matchesCamp) return false;
      }
      return true;
    });
  }, [reports, statusFilter, search]);

  const handleReview = async (reportId, action) => {
    let reviewNotes = null;
    if (action === 'reject') {
      const reason = window.prompt('Motivo del rechazo (requerido):');
      if (!reason || !reason.trim()) return;
      reviewNotes = reason.trim();
    }
    setProcessingId(reportId);
    try {
      const res = await fetch(`/api/referrals/${reportId}/verify`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ action, review_notes: reviewNotes })
      });
      if (res.ok) {
        if (onRefresh) onRefresh();
      } else {
        const err = await res.json();
        alert(err.error || 'No se pudo actualizar el estado del reporte.');
      }
    } catch (err) {
      console.error(err);
      alert('Error de conexión.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-white font-heading flex items-center gap-2">
            <Link2 className="w-4 h-4 text-emerald-400" />
            <span>Auditoría de Referidos de Streamers</span>
          </h4>
          <p className="text-xs text-slate-400">Verifica códigos, cantidades reportadas y capturas de respaldo enviadas por los streamers.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar streamer, código o servidor..."
              className="pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:border-emerald-400 outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:border-emerald-400 outline-none"
          >
            <option value="all">Todos ({reports.length})</option>
            <option value="uploaded">Subidos (Por verificar)</option>
            <option value="verified">Verificados</option>
            <option value="rejected">Rechazados</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center bg-slate-950/60 border border-slate-800/80 rounded-xl text-xs text-slate-400">
          No hay reportes de referidos registrados con los filtros actuales.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="p-3">Streamer</th>
                <th className="p-3">Campaña / Servidor</th>
                <th className="p-3">Código / Link</th>
                <th className="p-3 text-right">Referidos</th>
                <th className="p-3">Respaldo</th>
                <th className="p-3 text-center">Estado</th>
                <th className="p-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map(r => {
                const badge = STATUS_BADGES[r.status] || STATUS_BADGES.pending;
                return (
                  <tr key={r.id} className="hover:bg-slate-800/30">
                    <td className="p-3 font-bold text-white">{r.creator_alias || r.creator_full_name}</td>
                    <td className="p-3">
                      <div className="text-slate-200 font-medium">{r.campaign_name}</div>
                      <div className="text-[10px] text-amber-400">{r.server_name} · {r.server_referral_upload_day || 'Habilitado'}</div>
                    </td>
                    <td className="p-3 font-mono text-amber-300">{r.referral_code}</td>
                    <td className="p-3 text-right font-mono font-extrabold text-white">{r.referrals_count}</td>
                    <td className="p-3">
                      {r.evidence_url ? (
                        isImageUrl(r.evidence_url) && onPreviewImage ? (
                          <button
                            type="button"
                            onClick={() => onPreviewImage(r.evidence_url)}
                            className="text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Ver captura</span>
                          </button>
                        ) : (
                          <a href={r.evidence_url} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline inline-flex items-center gap-1">
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{r.evidence_filename || 'Archivo'}</span>
                          </a>
                        )
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badge.className}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {r.status !== 'verified' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={processingId === r.id}
                            onClick={() => handleReview(r.id, 'verify')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verificar</span>
                          </button>
                          {r.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={processingId === r.id}
                              onClick={() => handleReview(r.id, 'reject')}
                              className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/30 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rechazar</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{r.verified_by_name || 'Auditado'}</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
