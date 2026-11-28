import React, { useState } from 'react';
import { isImageUrl } from '../utils/fileHelpers';
import {
  Link2, Calendar, Upload, Send, CheckCircle2, Clock, XCircle,
  AlertCircle, FileText, Image as ImageIcon, Trash2, ExternalLink
} from 'lucide-react';

function getReferralStatusMeta(status) {
  switch (status) {
    case 'verified':
      return {
        label: 'Verificado',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        icon: CheckCircle2
      };
    case 'uploaded':
      return {
        label: 'Subido',
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        icon: Clock
      };
    case 'rejected':
      return {
        label: 'Rechazado',
        className: 'bg-red-500/15 text-red-300 border-red-500/30',
        icon: XCircle
      };
    default:
      return {
        label: 'Pendiente',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        icon: AlertCircle
      };
  }
}

export default function CreatorReferralsPanel({
  campaign,
  token,
  reports = [],
  onSubmitted,
  onPreviewImage
}) {
  const [referralCode, setReferralCode] = useState('');
  const [referralsCount, setReferralsCount] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  if (!campaign || !campaign.server_allow_referrals) {
    return null;
  }

  const campaignReports = (reports || []).filter(r => String(r.campaign_id) === String(campaign.id));
  const latestStatus = campaignReports.length > 0 ? campaignReports[0].status : 'pending';
  const statusMeta = getReferralStatusMeta(latestStatus);
  const StatusIcon = statusMeta.icon;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!referralCode.trim()) {
      setFeedback({ type: 'error', text: 'Ingresa tu código o enlace de referido.' });
      return;
    }
    if (referralsCount === '' || Number(referralsCount) < 0 || !Number.isInteger(Number(referralsCount))) {
      setFeedback({ type: 'error', text: 'Ingresa una cantidad entera válida de referidos (0 o mayor).' });
      return;
    }
    if (!selectedFile) {
      setFeedback({ type: 'error', text: 'Adjunta una captura de pantalla o archivo de respaldo.' });
      return;
    }

    setSubmitting(true);
    try {
      // 1. Subir archivo o captura de respaldo
      const uploadForm = new FormData();
      uploadForm.append('file', selectedFile);
      const upRes = await fetch('/api/upload/document', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: uploadForm
      });
      const upData = await upRes.json();
      if (!upRes.ok || !upData.url) {
        throw new Error(upData.error || 'No se pudo subir el archivo de respaldo.');
      }

      // 2. Registrar reporte de referidos
      const res = await fetch('/api/referrals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          campaign_id: campaign.id,
          referral_code: referralCode.trim(),
          referrals_count: parseInt(referralsCount, 10),
          evidence_url: upData.url,
          evidence_filename: upData.original_name || selectedFile.name,
          notes: notes.trim() || null
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al guardar el reporte de referidos.');
      }

      setReferralCode('');
      setReferralsCount('');
      setNotes('');
      setSelectedFile(null);
      setFeedback({ type: 'success', text: '¡Reporte de referidos enviado correctamente! Estado: Subido.' });
      if (onSubmitted) onSubmitted();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 sm:p-8 shadow-xl space-y-5">
      {/* Header + Estado del servidor & Estado de entrega */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Estado del servidor: Referidos habilitados
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border inline-flex items-center gap-1 ${statusMeta.className}`}>
              <StatusIcon className="w-3 h-3" />
              <span>Estado de entrega: {statusMeta.label}</span>
            </span>
          </div>
          <h4 className="text-base font-bold text-white font-heading flex items-center gap-2">
            <Link2 className="w-4 h-4 text-amber-400" />
            <span>Gestión y Subida de Referidos — {campaign.name} ({campaign.server_name})</span>
          </h4>
        </div>
      </div>

      {/* Recordatorio claro del día configurado */}
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-3 text-xs text-amber-200">
        <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
        <div>
          <span className="font-bold text-amber-300">Recordatorio: </span>
          <span>
            Recuerda subir el reporte de tus referidos: <strong className="text-white">{campaign.server_referral_upload_day || 'Según programación del servidor'}</strong>.
          </span>
        </div>
      </div>

      {feedback && (
        <div className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Formulario sencillo de referidos */}
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
              Código o enlace de referido *
            </label>
            <input
              type="text"
              required
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              placeholder="EJ: STREAMER2026 o https://..."
              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-emerald-400 outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
              Total de referidos registrados *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              required
              value={referralsCount}
              onChange={(e) => setReferralsCount(e.target.value)}
              placeholder="Ej: 15"
              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono focus:border-emerald-400 outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            <span>Evidencia (Captura de pantalla o archivo de respaldo) *</span>
          </label>
          <input
            type="file"
            accept="image/*,.pdf,.csv,.txt,.xlsx,.xls"
            onChange={(e) => setSelectedFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
            className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-500 file:text-slate-950 hover:file:bg-emerald-400 text-xs cursor-pointer"
          />
          {selectedFile && (
            <div className="mt-2 flex items-center gap-3 p-2.5 bg-slate-950/90 rounded-xl border border-slate-800">
              {selectedFile.type.startsWith('image/') ? (
                <img
                  src={URL.createObjectURL(selectedFile)}
                  alt="Vista previa referido"
                  className="w-14 h-11 object-cover rounded-lg border border-emerald-500/30"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center text-emerald-400">
                  <FileText className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-white truncate">{selectedFile.name}</div>
                <div className="text-[10px] text-slate-500">{(selectedFile.size / 1024).toFixed(1)} KB</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="text-red-400 hover:text-red-300 p-1"
                title="Quitar archivo"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
            Notas o aclaraciones (Opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Corte semanal de registros confirmados en panel del servidor..."
            className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-emerald-400 outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? 'Enviando reporte...' : 'Enviar reporte de referidos'}</span>
        </button>
      </form>

      {/* Historial reciente de esta campaña */}
      {campaignReports.length > 0 && (
        <div className="pt-4 border-t border-slate-800 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Reportes enviados en esta campaña ({campaignReports.length})
          </div>
          <div className="space-y-2">
            {campaignReports.map(rep => {
              const meta = getReferralStatusMeta(rep.status);
              const RepIcon = meta.icon;
              return (
                <div key={rep.id} className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-amber-300">{rep.referral_code}</span>
                      <span className="text-slate-500">•</span>
                      <span className="font-bold text-white">{rep.referrals_count} referidos</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${meta.className}`}>
                        <RepIcon className="w-3 h-3" />
                        <span>{meta.label}</span>
                      </span>
                    </div>
                    {rep.review_notes && (
                      <div className="text-[11px] text-slate-400">Revisión: {rep.review_notes}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span>{new Date(rep.created_at).toLocaleDateString()}</span>
                    {rep.evidence_url && (
                      isImageUrl(rep.evidence_url) && onPreviewImage ? (
                        <button
                          type="button"
                          onClick={() => onPreviewImage(rep.evidence_url)}
                          className="text-emerald-400 hover:underline inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Ver captura</span>
                        </button>
                      ) : (
                        <a
                          href={rep.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:underline inline-flex items-center gap-1 font-semibold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Ver respaldo</span>
                        </a>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
