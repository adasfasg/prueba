import React, { useState, useEffect, useMemo } from 'react';
import {
  Trophy, Server, Users, Link2, Filter, Search, X, CheckCircle2, Clock, Award, RefreshCw, TrendingUp
} from 'lucide-react';

function getRankBadgeStyle(rank) {
  if (rank === 1) return 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm shadow-amber-500/30';
  if (rank === 2) return 'bg-slate-300 text-slate-950 border-slate-200';
  if (rank === 3) return 'bg-orange-700 text-white border-orange-500';
  return 'bg-slate-800 text-slate-300 border-slate-700';
}

export default function ReferralRankingAnalytics({
  token,
  servers = [],
  timeRange = 'all',
  onDataLoaded = null
}) {
  const [serverFilter, setServerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('uploaded_and_verified');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [rankingData, setRankingData] = useState(null);

  const fetchRanking = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        serverId: serverFilter,
        status: statusFilter,
        timeRange
      });
      const res = await fetch(`/api/referrals/ranking?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRankingData(data);
        if (onDataLoaded) onDataLoaded(data);
      }
    } catch (err) {
      console.error('Error fetching referral ranking:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchRanking();
    }
  }, [token, serverFilter, statusFilter, timeRange]);

  const serverOptions = useMemo(() => {
    const list = (servers || []).filter(s => s && !s.deleted_at);
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [servers]);

  const byServer = rankingData?.by_server || [];
  const byStreamer = rankingData?.by_streamer || [];
  const matrixRows = rankingData?.by_server_and_streamer || [];
  const summary = rankingData?.summary || {};

  const maxServerRefs = Math.max(1, ...byServer.map(s => s.total_referrals || 0));
  const maxStreamerRefs = Math.max(1, ...byStreamer.map(s => s.total_referrals || 0));

  const filteredMatrix = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return matrixRows;
    return matrixRows.filter(row =>
      (row.server_name || '').toLowerCase().includes(q) ||
      (row.creator_alias || '').toLowerCase().includes(q) ||
      (row.creator_full_name || '').toLowerCase().includes(q) ||
      (row.referral_codes || []).some(code => code.toLowerCase().includes(q))
    );
  }, [matrixRows, searchTerm]);

  return (
    <div className="space-y-6">
      {/* Barra de Filtros Analíticos */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <Filter className="w-4 h-4 text-emerald-400" />
            <span>Análisis de Referidos:</span>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Servidor</label>
            <select
              value={serverFilter}
              onChange={(e) => setServerFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-emerald-400 outline-none"
            >
              <option value="all">Todos los Servidores ({serverOptions.length})</option>
              {serverOptions.map(srv => (
                <option key={srv.id} value={String(srv.id)}>
                  {srv.name} ({srv.game}){srv.allow_referrals ? ' • Referidos' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Métrica</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-emerald-400 outline-none"
            >
              <option value="uploaded_and_verified">Subidos + Verificados</option>
              <option value="verified_only">Solo Verificados</option>
              <option value="all">Todos (incl. Rechazados)</option>
            </select>
          </div>

          {(serverFilter !== 'all' || statusFilter !== 'uploaded_and_verified' || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setServerFilter('all');
                setStatusFilter('uploaded_and_verified');
                setSearchTerm('');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={fetchRanking}
          className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/40 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
          <span>Actualizar Ranking</span>
        </button>
      </div>

      {/* 4 KPIs Ejecutivos de Referidos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-slate-900 border border-emerald-500/30 rounded-2xl">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Total Referidos Reportados</div>
          <div className="text-2xl font-black text-white font-heading mt-1">
            {(summary.total_referrals || 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
            <span className="text-emerald-400 font-semibold">{summary.verified_referrals || 0} verificados</span>
            <span>•</span>
            <span className="text-sky-400 font-semibold">{summary.pending_referrals || 0} por verificar</span>
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-amber-500/30 rounded-2xl">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">#1 Servidor Líder</div>
          <div className="text-lg font-extrabold text-white font-heading mt-1 truncate">
            {summary.top_server ? summary.top_server.server_name : 'Sin datos'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {summary.top_server
              ? `${summary.top_server.total_referrals} referidos (${summary.top_server.share_percentage}% del total)`
              : 'Aún no hay reportes registrados'}
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-indigo-500/30 rounded-2xl">
          <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">#1 Streamer Top Referidos</div>
          <div className="text-lg font-extrabold text-white font-heading mt-1 truncate">
            {summary.top_streamer ? summary.top_streamer.creator_alias : 'Sin datos'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {summary.top_streamer
              ? `${summary.top_streamer.total_referrals} referidos (${summary.top_streamer.share_percentage}%)`
              : 'Sin streamers con reportes'}
          </div>
        </div>

        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rendimiento Promedio</div>
          <div className="text-2xl font-black text-amber-300 font-heading mt-1">
            {summary.avg_per_report || 0} <span className="text-xs font-normal text-slate-400">/ reporte</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {summary.participating_streamers || 0} streamers • {summary.total_reports || 0} reportes
          </div>
        </div>
      </div>

      {/* Rankings Lado a Lado: Por Servidor & Por Streamer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ranking por Servidor */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white font-heading flex items-center gap-2">
                <Server className="w-4 h-4 text-amber-400" />
                <span>Ranking de Referidos por Servidor</span>
              </h4>
              <p className="text-[11px] text-slate-400">Haz clic en un servidor para filtrar el detalle.</p>
            </div>
            <span className="text-xs font-mono text-slate-400">{byServer.length} servidores</span>
          </div>

          <div className="p-4 space-y-3">
            {byServer.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay referidos registrados para los filtros actuales.
              </div>
            ) : (
              byServer.map(srv => {
                const widthPct = Math.round((srv.total_referrals / maxServerRefs) * 100);
                const isSelected = String(serverFilter) === String(srv.server_id);
                return (
                  <button
                    key={srv.server_id}
                    type="button"
                    onClick={() => setServerFilter(isSelected ? 'all' : String(srv.server_id))}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/10 border-emerald-500/50'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-7 h-7 rounded-lg border text-xs font-black flex items-center justify-center shrink-0 ${getRankBadgeStyle(srv.rank)}`}>
                          #{srv.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {srv.server_name} <span className="text-[10px] text-amber-400">({srv.server_game})</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {srv.streamers_count} streamers • {srv.reports_count} reportes{srv.top_streamer_alias ? ` • Top: ${srv.top_streamer_alias}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-black text-emerald-400 font-mono">{srv.total_referrals.toLocaleString()}</div>
                        <div className="text-[10px] text-slate-400">{srv.share_percentage}% cuota</div>
                      </div>
                    </div>

                    <div className="mt-2.5 w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 rounded-full" style={{ width: `${widthPct}%` }} />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span>Verificados: <strong className="text-emerald-300">{srv.verified_referrals}</strong> | Pendientes: <strong className="text-sky-300">{srv.pending_referrals}</strong></span>
                      <span>Prom: {srv.avg_referrals_per_report}/rep</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Ranking por Streamer */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-white font-heading flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Ranking de Referidos por Streamer</span>
              </h4>
              <p className="text-[11px] text-slate-400">Top creadores ordenados por volumen de referidos.</p>
            </div>
            <span className="text-xs font-mono text-slate-400">{byStreamer.length} streamers</span>
          </div>

          <div className="p-4 space-y-3">
            {byStreamer.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay streamers con referidos registrados para los filtros actuales.
              </div>
            ) : (
              byStreamer.map(st => {
                const widthPct = Math.round((st.total_referrals / maxStreamerRefs) * 100);
                return (
                  <div key={st.creator_id} className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-7 h-7 rounded-lg border text-xs font-black flex items-center justify-center shrink-0 ${getRankBadgeStyle(st.rank)}`}>
                          #{st.rank}
                        </span>
                        <img
                          src={st.creator_avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=80'}
                          alt={st.creator_alias}
                          className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{st.creator_alias}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {st.servers_count} srv • Top: {st.top_server_name || 'N/A'}
                            {st.codes_used && st.codes_used.length > 0 ? ` • Código: ${st.codes_used.slice(0, 2).join(', ')}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-base font-black text-amber-400 font-mono">{st.total_referrals.toLocaleString()}</div>
                        <div className="text-[10px] text-slate-400">{st.share_percentage}% cuota</div>
                      </div>
                    </div>

                    <div className="mt-2.5 w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full" style={{ width: `${widthPct}%` }} />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span>Verificados: <strong className="text-emerald-300">{st.verified_referrals}</strong> | Pendientes: <strong className="text-sky-300">{st.pending_referrals}</strong></span>
                      <span>Prom: {st.avg_referrals_per_report}/rep</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Matriz Analítica Cruzada: Servidor × Streamer */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-white font-heading flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span>Desglose Comparativo: Servidor × Streamer</span>
            </h4>
            <p className="text-xs text-slate-400">Detalle por creador en cada servidor con códigos utilizados y estado de verificación.</p>
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar servidor, streamer o código..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:border-emerald-400 outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950/80 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="p-4">Rank</th>
                <th className="p-4">Servidor</th>
                <th className="p-4">Streamer</th>
                <th className="p-4">Códigos Reportados</th>
                <th className="p-4 text-right">Total Referidos</th>
                <th className="p-4 text-right">Verificados</th>
                <th className="p-4 text-right">Por Verificar</th>
                <th className="p-4 text-center">Reportes</th>
                <th className="p-4 text-center">Cuota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredMatrix.length === 0 ? (
                <tr>
                  <td colSpan="9" className="p-8 text-center text-slate-500">
                    No hay registros que coincidan con la búsqueda o filtro actual.
                  </td>
                </tr>
              ) : (
                filteredMatrix.map((row) => (
                  <tr key={`${row.server_id}-${row.creator_id}`} className="hover:bg-slate-800/40 transition-colors">
                    <td className="p-4">
                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-md border text-[11px] font-black ${getRankBadgeStyle(row.rank)}`}>
                        #{row.rank}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-white">{row.server_name}</div>
                      <div className="text-[10px] text-amber-400">{row.server_game}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-white">{row.creator_alias}</div>
                      {row.creator_username && <div className="text-[10px] text-slate-500">@{row.creator_username}</div>}
                    </td>
                    <td className="p-4 font-mono text-amber-300">
                      {(row.referral_codes || []).join(', ') || '-'}
                    </td>
                    <td className="p-4 text-right font-mono font-black text-white">
                      {row.total_referrals.toLocaleString()}
                    </td>
                    <td className="p-4 text-right font-mono font-bold text-emerald-400">
                      {row.verified_referrals.toLocaleString()}
                    </td>
                    <td className="p-4 text-right font-mono font-bold text-sky-400">
                      {row.pending_referrals.toLocaleString()}
                    </td>
                    <td className="p-4 text-center font-mono">{row.reports_count}</td>
                    <td className="p-4 text-center font-mono text-slate-300">{row.share_percentage}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
