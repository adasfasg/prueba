import React, { useState, useEffect } from 'react';
import DashboardLayout from '../../components/DashboardLayout';
import GroupedCampaignsView from '../../components/GroupedCampaignsView';
import CreatorReferralsPanel from '../../components/CreatorReferralsPanel';
import GameSelector from '../../components/GameSelector';
import StreamDaysSelector from '../../components/StreamDaysSelector';
import TimeSlotSelector from '../../components/TimeSlotSelector';
import { isImageUrl } from '../../utils/fileHelpers';
import { useAuth } from '../../context/AuthContext';
import { 
  Target, FileCheck, BarChart3, Users, CheckCircle2, Clock, 
  XCircle, Send, ExternalLink, AlertCircle, Save, Sparkles, Image as ImageIcon, Plus, Trash2, DollarSign, Upload, Link2 
} from 'lucide-react';

function parseGamesInput(rawGames) {
  if (!rawGames) return 'Metin2';
  if (Array.isArray(rawGames)) return rawGames.join(', ');
  if (typeof rawGames === 'string') {
    const trimmed = rawGames.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.join(', ');
      } catch (e) {}
    }
    return trimmed;
  }
  return 'Metin2';
}

export default function CreatorDashboard() {
  const { token, user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile'); // Enfocado en Profile
  const [metrics, setMetrics] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [evidences, setEvidences] = useState([]);
  const [campaignPayouts, setCampaignPayouts] = useState([]);
  const [referralReports, setReferralReports] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // New Evidence Form State
  const [newEvidence, setNewEvidence] = useState({
    campaign_id: '',
    type: 'stream',
    platform: 'TikTok',
    content_url: '',
    activity_date: new Date().toISOString().split('T')[0],
    duration_minutes: 120,
    avg_viewers: 0,
    peak_viewers: 0,
    total_views: 0,
    likes_count: 0,
    comments_count: 0,
    shares_count: 0,
    chat_participants: 0,
    creator_notes: ''
  });

  const [evidenceFile, setEvidenceFile] = useState(null);
  const [imageModalUrl, setImageModalUrl] = useState(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Profile Form State Expandido (Diseño 3 Columnas)
  const [editProfile, setEditProfile] = useState({
    alias: '',
    bio: '',
    is_available: true,
    twitch: '',
    youtube: '',
    tiktok: '',
    instagram: '',
    kick: '',
    discord: '',
    banner_url: '',
    avatar_url: '',
    stream_days: 'Lunes, Martes, Miércoles, Jueves, Viernes',
    stream_start_time: '18:00',
    stream_end_time: '23:00',
    games: 'Metin2, League of Legends',
    pricing_estimate: '$150 - $300 USD',
    stream_style: 'Técnico y Dinámico',
    campaign_preferences: 'Aperturas de servidores, Torneos PvP',
    total_followers: '0'
  });
  const [profileSaved, setProfileSaved] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [mRes, cRes, eRes, cpRes, pRes, rRes] = await Promise.all([
        fetch('/api/metrics/dashboard', { headers }),
        fetch('/api/campaigns', { headers }),
        fetch('/api/evidences', { headers }),
        fetch('/api/evidences/campaign-payouts', { headers }),
        fetch('/api/auth/me', { headers }),
        fetch('/api/referrals', { headers })
      ]);

      if (mRes.ok) setMetrics(await mRes.json());
      if (cRes.ok) {
        const camps = await cRes.json();
        setCampaigns(camps);
        if (camps.length > 0 && !newEvidence.campaign_id) {
          setNewEvidence(prev => ({ ...prev, campaign_id: camps[0].id }));
        }
      }
      if (eRes.ok) setEvidences(await eRes.json());
      if (cpRes && cpRes.ok) setCampaignPayouts(await cpRes.json());
      if (rRes && rRes.ok) setReferralReports(await rRes.json());
      if (pRes.ok) {
        const uData = await pRes.json();
        if (uData.user && uData.user.creator_profile) {
          const cp = uData.user.creator_profile;
          setProfile(cp);
          let soc = {};
          try { soc = JSON.parse(cp.social_links || '{}'); } catch(e){}
          setEditProfile({
            alias: cp.alias || '',
            bio: cp.bio || '',
            is_available: Boolean(cp.is_available),
            twitch: soc.twitch || '',
            youtube: soc.youtube || '',
            tiktok: soc.tiktok || '',
            instagram: soc.instagram || '',
            kick: soc.kick || '',
            discord: soc.discord || '',
            banner_url: cp.banner_url || '',
            avatar_url: cp.avatar_url || '',
            stream_days: cp.stream_days || 'Lunes, Martes, Miércoles, Jueves, Viernes',
            stream_start_time: cp.stream_start_time || '18:00',
            stream_end_time: cp.stream_end_time || '23:00',
            games: parseGamesInput(cp.games),
            pricing_estimate: cp.pricing_estimate || '$150 - $300 USD',
            stream_style: cp.stream_style || 'Técnico y Dinámico',
            campaign_preferences: cp.campaign_preferences || 'Aperturas, Torneos PvP',
            total_followers: cp.total_followers ?? '0'
          });
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [token]);

  const selectedSubmitCampaign = campaigns.find(c => String(c.id) === String(newEvidence.campaign_id)) || null;
  const isVideoOrAd = newEvidence.type === 'video' || newEvidence.type === 'post';
  const availablePlatforms = isVideoOrAd
    ? ['TikTok', 'YouTube']
    : ['TikTok', 'Twitch', 'Kick', 'YouTube'];

  const handleEvidenceTypeChange = (nextType) => {
    const nextIsVideoOrAd = nextType === 'video' || nextType === 'post';
    const nextPlatforms = nextIsVideoOrAd ? ['TikTok', 'YouTube'] : ['TikTok', 'Twitch', 'Kick', 'YouTube'];
    setNewEvidence(prev => ({
      ...prev,
      type: nextType,
      platform: nextPlatforms.includes(prev.platform) ? prev.platform : 'TikTok'
    }));
    if (nextIsVideoOrAd) {
      setEvidenceFile(null);
    }
  };

  const handleSubmitEvidence = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append('campaign_id', newEvidence.campaign_id);
      formData.append('type', newEvidence.type);
      formData.append('platform', newEvidence.platform);
      formData.append('content_url', newEvidence.content_url);
      formData.append('activity_date', newEvidence.activity_date);
      formData.append('duration_minutes', isVideoOrAd ? 0 : newEvidence.duration_minutes);
      formData.append('avg_viewers', isVideoOrAd ? 0 : newEvidence.avg_viewers);
      formData.append('peak_viewers', isVideoOrAd ? 0 : newEvidence.peak_viewers);
      formData.append('total_views', isVideoOrAd ? 0 : newEvidence.total_views);
      formData.append('likes_count', isVideoOrAd ? 0 : newEvidence.likes_count);
      formData.append('comments_count', isVideoOrAd ? 0 : newEvidence.comments_count);
      formData.append('shares_count', isVideoOrAd ? 0 : newEvidence.shares_count);
      formData.append('chat_participants', isVideoOrAd ? 0 : newEvidence.chat_participants);
      formData.append('creator_notes', isVideoOrAd ? '' : newEvidence.creator_notes);

      if (!isVideoOrAd && evidenceFile) {
        formData.append('evidence_image', evidenceFile);
      }

      const res = await fetch('/api/evidences', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });

      if (res.ok) {
        setSubmitSuccess(true);
        setNewEvidence(prev => ({
          ...prev,
          content_url: '',
          duration_minutes: 120,
          avg_viewers: 0,
          peak_viewers: 0,
          total_views: 0,
          likes_count: 0,
          comments_count: 0,
          shares_count: 0,
          chat_participants: 0,
          creator_notes: ''
        }));
        setEvidenceFile(null);
        fetchData();
        setTimeout(() => setSubmitSuccess(false), 4000);
      } else {
        const err = await res.json();
        alert(err.error);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !profile) return;
    setAvatarUploading(true);
    setAvatarFeedback(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.url) {
        throw new Error(uploadData.error || 'No se pudo subir la foto de perfil.');
      }

      const saveRes = await fetch(`/api/creators/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ avatar_url: uploadData.url })
      });
      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Error al guardar la foto de perfil.');
      }

      setEditProfile(prev => ({ ...prev, avatar_url: uploadData.url }));
      setProfile(prev => prev ? { ...prev, avatar_url: uploadData.url } : prev);
      setAvatarFeedback({ type: 'success', text: 'Foto de perfil actualizada.' });
      await refreshUser?.();
      setTimeout(() => setAvatarFeedback(null), 3000);
    } catch (err) {
      console.error(err);
      setAvatarFeedback({ type: 'error', text: err.message || 'Error al subir imagen.' });
    } finally {
      setAvatarUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profile) return;
    try {
      const res = await fetch(`/api/creators/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          alias: editProfile.alias,
          bio: editProfile.bio,
          is_available: editProfile.is_available,
          banner_url: editProfile.banner_url,
          avatar_url: editProfile.avatar_url,
          total_followers: editProfile.total_followers,
          stream_days: editProfile.stream_days,
          stream_start_time: editProfile.stream_start_time,
          stream_end_time: editProfile.stream_end_time,
          games: editProfile.games,
          pricing_estimate: editProfile.pricing_estimate,
          stream_style: editProfile.stream_style,
          campaign_preferences: editProfile.campaign_preferences,
          social_links: {
            twitch: editProfile.twitch,
            youtube: editProfile.youtube,
            tiktok: editProfile.tiktok,
            instagram: editProfile.instagram,
            kick: editProfile.kick,
            discord: editProfile.discord
          }
        })
      });
      if (res.ok) {
        setProfileSaved(true);
        await Promise.all([fetchData(), refreshUser?.()]);
        setTimeout(() => setProfileSaved(false), 3000);
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <DashboardLayout activeTab={activeTab} onTabChange={setActiveTab}>
      
      {/* Top Stats Banner */}
      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-400 font-semibold uppercase">Horas Aprobadas</div>
            <div className="text-3xl font-extrabold text-emerald-400 font-heading mt-2">{metrics.summary.total_hours}h</div>
            <div className="text-[11px] text-slate-500 mt-1">{metrics.summary.approved_activities} directos validados</div>
          </div>

          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-400 font-semibold uppercase">En Revisión</div>
            <div className="text-3xl font-extrabold text-amber-400 font-heading mt-2">{metrics.summary.in_review}</div>
            <div className="text-[11px] text-slate-500 mt-1">Esperando aprobación del PM</div>
          </div>

          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-400 font-semibold uppercase">Campañas Asignadas</div>
            <div className="text-3xl font-extrabold text-white font-heading mt-2">{metrics.summary.active_campaigns}</div>
            <div className="text-[11px] text-slate-500 mt-1">Servidores activos</div>
          </div>

          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl">
            <div className="text-xs text-slate-400 font-semibold uppercase">Vistas Acumuladas</div>
            <div className="text-3xl font-extrabold text-orange-400 font-heading mt-2">{metrics.summary.total_views}</div>
            <div className="text-[11px] text-slate-500 mt-1">Impacto total</div>
          </div>
        </div>
      )}

      {/* Tab: Registrar Actividad */}
      {activeTab === 'submit' && (
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center sm:text-left">
            <h3 className="text-lg font-bold text-white font-heading">Registrar Nueva Actividad / Directo</h3>
            <p className="text-xs text-slate-400">Sube tus evidencias y métricas para que el Promoter Manager las audite.</p>
          </div>

          {submitSuccess && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-3 text-emerald-400 text-xs animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>¡Actividad registrada con éxito! Tu PM ha recibido la notificación y revisará la evidencia.</span>
            </div>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
            <form onSubmit={handleSubmitEvidence} className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
                  Campaña y Servidor
                </label>
                <select
                  required
                  value={newEvidence.campaign_id}
                  onChange={e => setNewEvidence({ ...newEvidence, campaign_id: e.target.value })}
                  className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                >
                  <option value="">-- Selecciona Campaña --</option>
                  {campaigns.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.server_name}){c.server_allow_referrals ? ' • Referidos' : ''}</option>
                  ))}
                </select>
                {selectedSubmitCampaign?.server_allow_referrals && (
                  <p className="mt-1.5 text-[11px] text-emerald-400 flex items-center gap-1.5 font-medium">
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Este servidor tiene referidos habilitados ({selectedSubmitCampaign.server_referral_upload_day}). Completa tu reporte en la sección inferior.</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col justify-end">
                  <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
                    Tipo de Contenido
                  </label>
                  <select
                    value={newEvidence.type}
                    onChange={e => handleEvidenceTypeChange(e.target.value)}
                    className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                  >
                    <option value="stream">Transmisión en Vivo (Stream)</option>
                    <option value="video">Video Publicado</option>
                    <option value="post">Publicidad / Publicación</option>
                    <option value="event">Cobertura de Torneo / Evento</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
                    Plataforma
                  </label>
                  <select
                    value={newEvidence.platform}
                    onChange={e => setNewEvidence({ ...newEvidence, platform: e.target.value })}
                    className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                  >
                    {availablePlatforms.map(plat => (
                      <option key={plat} value={plat}>{plat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 flex flex-col justify-end">
                  <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
                    {isVideoOrAd
                      ? `Link de ${newEvidence.type === 'post' ? 'la Publicidad' : 'Video'} (${newEvidence.platform})`
                      : 'Enlace del Directo / VOD (URL pública)'}
                  </label>
                  <input
                    type="url"
                    required
                    value={newEvidence.content_url}
                    onChange={e => setNewEvidence({ ...newEvidence, content_url: e.target.value })}
                    placeholder={
                      isVideoOrAd
                        ? (newEvidence.platform === 'TikTok' ? 'https://www.tiktok.com/@usuario/video/...' : 'https://www.youtube.com/watch?v=...')
                        : (newEvidence.platform === 'TikTok'
                          ? 'https://www.tiktok.com/@usuario/live...'
                          : newEvidence.platform === 'Kick'
                          ? 'https://kick.com/usuario/videos/...'
                          : newEvidence.platform === 'YouTube'
                          ? 'https://www.youtube.com/watch?v=...'
                          : 'https://twitch.tv/videos/...')
                    }
                    className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs font-mono"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
                    {isVideoOrAd ? 'Fecha de Publicación' : 'Fecha'}
                  </label>
                  <input
                    type="date"
                    required
                    value={newEvidence.activity_date}
                    onChange={e => setNewEvidence({ ...newEvidence, activity_date: e.target.value })}
                    className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                  />
                </div>
              </div>

              {!isVideoOrAd && (
                <>
                  <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-xl space-y-4">
                    {newEvidence.platform === 'TikTok' ? (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Duración Stream (min)
                            </label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={newEvidence.duration_minutes}
                              onChange={e => setNewEvidence({ ...newEvidence, duration_minutes: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Total Visualizaciones
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.total_views}
                              onChange={e => setNewEvidence({ ...newEvidence, total_views: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Pico de Espectadores
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.peak_viewers}
                              onChange={e => setNewEvidence({ ...newEvidence, peak_viewers: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Media de Espectadores
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.avg_viewers}
                              onChange={e => setNewEvidence({ ...newEvidence, avg_viewers: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Comentarios
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.comments_count}
                              onChange={e => setNewEvidence({ ...newEvidence, comments_count: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Likes
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.likes_count}
                              onChange={e => setNewEvidence({ ...newEvidence, likes_count: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Compartidos
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.shares_count}
                              onChange={e => setNewEvidence({ ...newEvidence, shares_count: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Duración del Stream (min)
                            </label>
                            <input
                              type="number"
                              min="1"
                              required
                              value={newEvidence.duration_minutes}
                              onChange={e => setNewEvidence({ ...newEvidence, duration_minutes: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Total Visualizaciones
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.total_views}
                              onChange={e => setNewEvidence({ ...newEvidence, total_views: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Max de Espectadores
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.peak_viewers}
                              onChange={e => setNewEvidence({ ...newEvidence, peak_viewers: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Promedio de Espectadores
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.avg_viewers}
                              onChange={e => setNewEvidence({ ...newEvidence, avg_viewers: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 leading-tight">
                              Participantes de Chat
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={newEvidence.chat_participants}
                              onChange={e => setNewEvidence({ ...newEvidence, chat_participants: e.target.value })}
                              className="w-full h-10 px-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <ImageIcon className="w-4 h-4 text-amber-400" />
                        <span>Foto Adjunta / Captura del Directo (Evidencia)</span>
                      </span>
                      {evidenceFile && (
                        <span className="text-[10px] text-emerald-400 font-semibold">Foto seleccionada</span>
                      )}
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={e => setEvidenceFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)}
                      className="w-full p-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-300 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-500 file:text-slate-950 hover:file:bg-amber-400 text-xs cursor-pointer"
                    />
                    {evidenceFile && (
                      <div className="mt-2 flex items-center gap-3 p-2 bg-slate-950/80 rounded-xl border border-slate-800">
                        <img
                          src={URL.createObjectURL(evidenceFile)}
                          alt="Vista previa"
                          className="w-16 h-12 object-cover rounded-lg border border-amber-500/30"
                        />
                        <div className="flex-1 text-xs text-slate-300 truncate">
                          <div className="font-semibold truncate">{evidenceFile.name}</div>
                          <div className="text-[10px] text-slate-500">{(evidenceFile.size / 1024).toFixed(1)} KB</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEvidenceFile(null)}
                          className="text-red-400 hover:text-red-300 p-1 text-xs"
                          title="Quitar foto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-300 font-bold uppercase tracking-wider mb-1.5">
                      Comentarios o Resumen de la Transmisión
                    </label>
                    <textarea
                      rows={3}
                      value={newEvidence.creator_notes}
                      onChange={e => setNewEvidence({ ...newEvidence, creator_notes: e.target.value })}
                      placeholder="Ej. Apertura de servidor, leveo en desierto, participación en guerra de gremios..."
                      className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500 text-xs"
                    />
                  </div>
                </>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Enviar Evidencia para Auditoría</span>
                </button>
              </div>
            </form>
          </div>

          {/* Apartado Condicional: Subida de Referidos (Solo en campañas de servidores habilitados) */}
          {selectedSubmitCampaign?.server_allow_referrals && (
            <CreatorReferralsPanel
              campaign={selectedSubmitCampaign}
              token={token}
              reports={referralReports}
              onSubmitted={fetchData}
              onPreviewImage={setImageModalUrl}
            />
          )}
        </div>
      )}

      {/* Tab: Mis Entregas */}
      {activeTab === 'evidences' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-bold text-white font-heading">Historial de Mis Entregas y Pendientes de Pago</h3>
            <p className="text-xs text-slate-400">
              Tus entregas se revisan individualmente; al terminar los streams de la campaña se genera tu pendiente de pago consolidado.
            </p>
          </div>

          {/* Resumen de Pendientes de Pago por Campaña */}
          {campaignPayouts.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white font-heading flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                  <span>Estado de Pagos por Campaña</span>
                </h4>
                <span className="text-xs font-bold text-emerald-400 font-mono">
                  Total Pendiente Generado: ${campaignPayouts.filter(p => p.ready_for_payout).reduce((s, p) => s + (p.pending_payout_amount || 0), 0).toFixed(2)} USD
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {campaignPayouts.map(cp => (
                  <div
                    key={cp.campaign_id}
                    className={`p-4 rounded-xl border space-y-2 text-xs ${
                      cp.settlement_status === 'pending_payout'
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : cp.settlement_status === 'paid'
                          ? 'bg-purple-500/10 border-purple-500/30'
                          : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">{cp.campaign_name}</div>
                        <div className="text-[11px] text-amber-400">{cp.server_name}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                        cp.settlement_status === 'pending_payout'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : cp.settlement_status === 'paid'
                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                            : cp.settlement_status === 'in_review'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}>
                        {cp.settlement_status === 'pending_payout'
                          ? 'Pendiente de Pago'
                          : cp.settlement_status === 'paid'
                            ? 'Pagado 💰'
                            : cp.settlement_status === 'in_review'
                              ? 'En Revisión'
                              : cp.settlement_status === 'in_progress'
                                ? 'Streams en Curso'
                                : 'Sin Entregas'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                      <div>
                        <span className="text-slate-500 block">Entregas</span>
                        <span className="font-bold text-white font-mono">
                          {cp.valid_delivered_count}{cp.target_evidences > 0 ? `/${cp.target_evidences}` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">En Revisión</span>
                        <span className="font-bold text-amber-300 font-mono">{cp.review_count}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-500 block">
                          {cp.settlement_status === 'paid' ? 'Liquidado' : 'Pendiente'}
                        </span>
                        <span className={`font-extrabold font-mono ${cp.settlement_status === 'paid' ? 'text-purple-300' : cp.ready_for_payout ? 'text-emerald-400' : 'text-slate-400'}`}>
                          ${(cp.settlement_status === 'paid' ? cp.paid_payout_amount : cp.pending_payout_amount || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {cp.settlement_status === 'in_progress' && (
                      <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/70">
                        Tu pendiente de pago se generará al finalizar los streams de esta campaña y revisar las entregas.
                      </div>
                    )}
                    {cp.settlement_status === 'in_review' && (
                      <div className="text-[10px] text-amber-300/90 pt-1 border-t border-slate-800/70">
                        Tienes entregas pendientes de revisión por tu PM antes de generar el pendiente de pago.
                      </div>
                    )}
                    {cp.settlement_status === 'pending_payout' && (
                      <div className="text-[10px] text-emerald-300 pt-1 border-t border-emerald-500/20">
                        ¡Entregas revisadas y streams finalizados! Pago pendiente de liquidación por Administración.
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            {evidences.map(ev => (
              <div key={ev.id} className="p-5 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-amber-400">{ev.campaign_name} ({ev.server_name})</span>
                    <h4 className="text-sm font-semibold text-white mt-0.5">
                      {ev.platform} — {ev.type === 'video' ? 'Video Publicado' : ev.type === 'post' ? 'Publicidad / Publicación' : `${(ev.duration_minutes / 60).toFixed(1)} horas`}
                    </h4>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                    ev.status === 'paid'
                      ? 'bg-purple-500/10 text-purple-300 border border-purple-500/30'
                      : ev.status === 'approved' 
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                      : ev.status === 'rejected'
                      ? 'bg-red-500/10 text-red-400 border border-red-500/20'
                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  }`}>
                    {ev.status === 'paid' ? '💰 Pagada' : ev.status === 'approved' ? 'Aprobada (Revisada)' : ev.status === 'rejected' ? 'Rechazada' : 'En Revisión'}
                  </span>
                </div>

                {/* Liquidación por Administrador si la entrega está pagada */}
                {ev.status === 'paid' && (
                  <div className="p-3 bg-purple-950/40 border border-purple-800/40 rounded-xl text-xs space-y-1.5">
                    <div className="text-[11px] font-bold text-purple-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        Liquidación Procesada por Administrador
                      </span>
                      <span className="text-emerald-400 font-extrabold text-sm font-mono">+${parseFloat(ev.payout_amount || 0).toFixed(2)} USD</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-slate-300 pt-1 border-t border-purple-800/30">
                      <div><span className="text-slate-500">Referencia:</span> <span className="font-mono text-purple-200">{ev.payment_reference || 'N/A'}</span></div>
                      <div><span className="text-slate-500">Fecha de Pago:</span> {ev.paid_at ? new Date(ev.paid_at).toLocaleDateString() : 'Registrado'}</div>
                      <div><span className="text-slate-500">Autorizado:</span> {ev.payer_name || 'Administración'}</div>
                    </div>
                    {ev.payment_notes && (
                      <div className="text-[10px] text-slate-400 italic">Nota: {ev.payment_notes}</div>
                    )}
                  </div>
                )}

                {/* Foto anexa de evidencia si existe */}
                {(() => {
                  let screenshots = [];
                  try {
                    screenshots = Array.isArray(ev.evidence_screenshots)
                      ? ev.evidence_screenshots
                      : JSON.parse(ev.evidence_screenshots || '[]');
                  } catch (e) {
                    if (ev.evidence_screenshots) screenshots = [ev.evidence_screenshots];
                  }
                  if (!screenshots || screenshots.length === 0) return null;
                  return (
                    <div className="pt-2 flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                        <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                        Foto Anexa:
                      </span>
                      <div className="flex gap-2 flex-wrap">
                        {screenshots.map((imgUrl, idx) => (
                          <div
                            key={idx}
                            onClick={() => setImageModalUrl(imgUrl)}
                            className="relative group w-20 h-14 bg-slate-950 rounded-lg overflow-hidden border border-slate-700 hover:border-amber-400 transition-all cursor-pointer"
                          >
                            <img src={imgUrl} alt="Captura de evidencia" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                            <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <span className="text-[9px] font-bold text-white bg-slate-900/90 px-1.5 py-0.5 rounded">Ver</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {ev.type !== 'video' && ev.type !== 'post' && (
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-300 pt-1">
                    <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">Visualizaciones: <strong className="text-emerald-400">{ev.total_views || 0}</strong></span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">{ev.platform === 'TikTok' ? 'Pico' : 'Max'} Viewers: <strong className="text-orange-400">{ev.peak_viewers || 0}</strong></span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">{ev.platform === 'TikTok' ? 'Media' : 'Promedio'}: <strong className="text-white">{ev.avg_viewers || 0}</strong></span>
                    {ev.is_hours_capped && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-400">
                        Horas Pagables: <strong>{ev.payable_hours}h</strong> (tope {ev.max_hours_per_delivery}h/entrega)
                      </span>
                    )}
                    {ev.platform === 'TikTok' ? (
                      <>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">Likes: <strong className="text-pink-400">{ev.likes_count || 0}</strong></span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">Comentarios: <strong className="text-sky-400">{ev.comments_count || 0}</strong></span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">Compartidos: <strong className="text-amber-400">{ev.shares_count || 0}</strong></span>
                      </>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800">Participantes Chat: <strong className="text-sky-400">{ev.chat_participants || 0}</strong></span>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800/60">
                  <span>
                    {ev.type === 'video' || ev.type === 'post'
                      ? `Fecha de Publicación: ${ev.activity_date}`
                      : `Fecha: ${ev.activity_date} | Duración: ${ev.duration_minutes} min`}
                  </span>
                  <a href={ev.content_url} target="_blank" rel="noreferrer" className="text-amber-400 hover:underline flex items-center gap-1 font-mono">
                    <span>{ev.type === 'video' || ev.type === 'post' ? 'Ver Enlace' : 'Ver VOD'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {referralReports.length > 0 && (
            <div className="pt-4 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-white font-heading flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-400" />
                  <span>Historial de Reportes de Referidos ({referralReports.length})</span>
                </h4>
                <p className="text-xs text-slate-400">Seguimiento de códigos y totales reportados en campañas con referidos activos.</p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {referralReports.map(rep => (
                  <div key={rep.id} className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-amber-400">{rep.campaign_name} ({rep.server_name})</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-white">{rep.referral_code}</span>
                        <span className="text-slate-500">•</span>
                        <span className="text-emerald-400 font-bold">{rep.referrals_count} referidos</span>
                      </div>
                      {rep.review_notes && <div className="text-[11px] text-slate-400">Nota revisión: {rep.review_notes}</div>}
                    </div>
                    <div className="flex items-center gap-3">
                      {rep.evidence_url && (
                        isImageUrl(rep.evidence_url) ? (
                          <button
                            type="button"
                            onClick={() => setImageModalUrl(rep.evidence_url)}
                            className="text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>Ver captura</span>
                          </button>
                        ) : (
                          <a href={rep.evidence_url} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline flex items-center gap-1">
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Archivo</span>
                          </a>
                        )
                      )}
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${
                        rep.status === 'verified'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : rep.status === 'rejected'
                            ? 'bg-red-500/15 text-red-300 border-red-500/30'
                            : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                      }`}>
                        {rep.status === 'verified' ? 'Verificado' : rep.status === 'rejected' ? 'Rechazado' : 'Subido'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Mis Campañas */}
      {activeTab === 'campaigns' && (
        <GroupedCampaignsView
          servers={[]}
          campaigns={campaigns}
          userRole="creator"
          readOnly={true}
          canCreate={false}
          canEdit={false}
          canDelete={false}
        />
      )}

      {/* ================= TAB: MI PERFIL (NUEVO DISEÑO DE 3 COLUMNAS COMPLETO) ================= */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white font-heading">Editar Perfil Público</h3>
              <p className="text-xs text-slate-400">Esta información detallada se muestra en el catálogo público de PMForgeX.</p>
            </div>
            {profileSaved && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Perfil actualizado correctamente en la plataforma.</span>
              </div>
            )}
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-6">
            
            {/* GRID PRINCIPAL DE 3 COLUMNAS */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
              
              {/* ================= COLUMNA 1 ================= */}
              <div className="space-y-6">
                
                {/* 1.1 Header & Avatar */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">1. Header & Avatar</h4>
                  <div className="flex items-center gap-3.5 p-3 bg-slate-950/70 border border-slate-800 rounded-xl">
                    {editProfile.avatar_url ? (
                      <img
                        src={editProfile.avatar_url}
                        alt={editProfile.alias || 'Avatar'}
                        className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-500/40 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-slate-900 border-2 border-dashed border-slate-700 flex items-center justify-center text-slate-500 shrink-0">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-200">Foto de Perfil</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${avatarUploading ? 'bg-slate-800 text-slate-400 cursor-wait' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'}`}>
                          <Upload className="w-3.5 h-3.5" />
                          <span>{avatarUploading ? 'Subiendo...' : 'Subir Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={avatarUploading}
                            onChange={handleAvatarUpload}
                            className="hidden"
                          />
                        </label>
                        {editProfile.avatar_url && (
                          <button
                            type="button"
                            onClick={() => setEditProfile(prev => ({ ...prev, avatar_url: '' }))}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-red-400 bg-slate-900 border border-slate-800 transition-colors cursor-pointer"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500">PNG, JPG o WEBP (máx. 10 MB)</p>
                    </div>
                  </div>
                  {avatarFeedback && (
                    <div className={`px-3 py-2 rounded-xl text-[11px] font-medium border ${avatarFeedback.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                      {avatarFeedback.text}
                    </div>
                  )}
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">URL Imagen Avatar</label>
                    <input
                      type="text"
                      placeholder="https://... o /uploads/..."
                      value={editProfile.avatar_url}
                      onChange={e => setEditProfile({ ...editProfile, avatar_url: e.target.value })}
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-semibold mb-1">URL Banner de Cabecera</label>
                    <input
                      type="text"
                      placeholder="https://..."
                      value={editProfile.banner_url}
                      onChange={e => setEditProfile({ ...editProfile, banner_url: e.target.value })}
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* 1.2 Información Básica */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">2. Información Básica</h4>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Alias / Nombre Artístico</label>
                    <input
                      type="text"
                      required
                      value={editProfile.alias}
                      onChange={e => setEditProfile({ ...editProfile, alias: e.target.value })}
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Biografía / Presentación</label>
                    <textarea
                      rows={4}
                      value={editProfile.bio}
                      onChange={e => setEditProfile({ ...editProfile, bio: e.target.value })}
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                  <div className="flex items-center gap-3 p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <input
                      type="checkbox"
                      id="avail"
                      checked={editProfile.is_available}
                      onChange={e => setEditProfile({ ...editProfile, is_available: e.target.checked })}
                      className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500"
                    />
                    <label htmlFor="avail" className="text-xs text-slate-300 font-semibold cursor-pointer">
                      Marcar como disponible para nuevas campañas en el catálogo
                    </label>
                  </div>
                </div>

                {/* 1.3 Horarios de Stream */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">3. Horarios de Stream</h4>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1.5">Días de Stream habituales</label>
                    <StreamDaysSelector
                      value={editProfile.stream_days}
                      onChange={(nextDays) => setEditProfile({ ...editProfile, stream_days: nextDays })}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Hora Inicio</label>
                      <TimeSlotSelector
                        value={editProfile.stream_start_time}
                        onChange={(nextTime) => setEditProfile({ ...editProfile, stream_start_time: nextTime })}
                      />
                    </div>
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Hora Fin</label>
                      <TimeSlotSelector
                        value={editProfile.stream_end_time}
                        onChange={(nextTime) => setEditProfile({ ...editProfile, stream_end_time: nextTime })}
                      />
                    </div>
                  </div>
                </div>

                {/* 1.4 Plataformas y Redes Sociales */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">4. Plataformas y Redes</h4>
                  <div className="space-y-2">
                    <input type="url" placeholder="Twitch URL" value={editProfile.twitch} onChange={e => setEditProfile({ ...editProfile, twitch: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white" />
                    <input type="url" placeholder="YouTube URL" value={editProfile.youtube} onChange={e => setEditProfile({ ...editProfile, youtube: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white" />
                    <input type="url" placeholder="Kick URL" value={editProfile.kick} onChange={e => setEditProfile({ ...editProfile, kick: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white" />
                    <input type="url" placeholder="TikTok URL" value={editProfile.tiktok} onChange={e => setEditProfile({ ...editProfile, tiktok: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white" />
                    <input type="url" placeholder="Instagram URL" value={editProfile.instagram} onChange={e => setEditProfile({ ...editProfile, instagram: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white" />
                    <input type="url" placeholder="Discord Server URL" value={editProfile.discord} onChange={e => setEditProfile({ ...editProfile, discord: e.target.value })} className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white" />
                  </div>
                </div>

              </div>

              {/* ================= COLUMNA 2 ================= */}
              <div className="space-y-6">
                
                {/* 2.1 Juegos y Categorías */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">5. Juegos y Categorías</h4>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1.5">Juegos Principales</label>
                    <GameSelector
                      value={editProfile.games}
                      onChange={(nextGames) => setEditProfile({ ...editProfile, games: nextGames })}
                      multiple={true}
                      returnType="string"
                    />
                  </div>
                </div>

                {/* 2.2 Metadatos de Campaña */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">6. Metadatos de Campaña</h4>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Tarifa / Estimación de Precios</label>
                    <input
                      type="text"
                      value={editProfile.pricing_estimate}
                      onChange={e => setEditProfile({ ...editProfile, pricing_estimate: e.target.value })}
                      placeholder="Ej. $150 - $300 USD por directo"
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Estilo de Transmisión</label>
                    <input
                      type="text"
                      value={editProfile.stream_style}
                      onChange={e => setEditProfile({ ...editProfile, stream_style: e.target.value })}
                      placeholder="Ej. Técnico, Comedia, PvP Competitivo"
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold mb-1">Tipos de Campaña Preferidos</label>
                    <textarea
                      rows={3}
                      value={editProfile.campaign_preferences}
                      onChange={e => setEditProfile({ ...editProfile, campaign_preferences: e.target.value })}
                      placeholder="Ej. Aperturas de servidor, Revisiones de ítems, Torneos"
                      className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Portafolio de Colaboraciones */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">Portafolio de Marcas / Servidores</h4>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 text-slate-400 font-bold text-[10px]">SERVIDORES METIN2</div>
                    <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 text-slate-400 font-bold text-[10px]">TORNEOS PVP</div>
                    <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 text-amber-500 font-bold flex items-center justify-center cursor-pointer hover:bg-slate-900 transition-colors">+ Añadir</div>
                  </div>
                </div>

              </div>

              {/* ================= COLUMNA 3 ================= */}
              <div className="space-y-6">
                
                {/* 3.1 Estadísticas y Audiencia */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">7. Métricas de Audiencia</h4>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 bg-slate-950 rounded-xl border border-amber-500/30 text-center flex flex-col justify-between">
                      <label htmlFor="total-followers-input" className="text-[10px] text-slate-400 block font-semibold">
                        Seguidores
                      </label>
                      <input
                        id="total-followers-input"
                        type="text"
                        placeholder="Ej. 45.2K"
                        value={editProfile.total_followers}
                        onChange={e => setEditProfile({ ...editProfile, total_followers: e.target.value })}
                        className="mt-1.5 w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-lg px-1.5 py-1 text-center text-sm font-extrabold text-amber-400 focus:outline-none"
                      />
                    </div>
                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-center flex flex-col justify-between">
                      <span className="text-[10px] text-slate-500 block font-semibold">Media Viewers</span>
                      <span className="text-sm font-extrabold text-emerald-400 mt-1.5 block">
                        {Number(metrics?.summary?.avg_viewers ?? profile?.avg_viewers ?? 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-center flex flex-col justify-between">
                      <span className="text-[10px] text-slate-500 block font-semibold">Duración Prom.</span>
                      <span className="text-sm font-extrabold text-orange-400 mt-1.5 block">
                        {Number(metrics?.summary?.avg_duration_hours ?? profile?.avg_duration_hours ?? 0).toFixed(1)} hrs
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    Seguidores es editable. Media Viewers y Duración Prom. se calculan automáticamente con tus entregas validadas ({metrics?.summary?.validated_deliveries_count ?? profile?.validated_deliveries_count ?? 0}).
                  </p>
                </div>

                {/* Gráficos de Crecimiento */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800 pb-2">Rendimiento e Impacto</h4>
                  <div className="h-44 bg-slate-950 rounded-xl border border-slate-800 flex flex-col items-center justify-center text-slate-400 text-center p-4 space-y-2">
                    <BarChart3 className="w-8 h-8 text-amber-500/50" />
                    <p className="text-[11px] leading-relaxed">
                      Gráfico de rendimiento sincronizado automáticamente con el historial de directos validados por tu Promoter Manager.
                    </p>
                  </div>
                </div>

              </div>

            </div>

            {/* BOTÓN DE GUARDAR CAMBIOS DE PERFIL */}
            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-4 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-extrabold text-sm uppercase tracking-wider rounded-xl shadow-xl shadow-amber-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-5 h-5" />
                <span>Guardar Cambios de Perfil Completo</span>
              </button>
            </div>

          </form>
        </div>
      )}

      {/* Modal para ampliar la imagen de evidencia */}
      {imageModalUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md" onClick={() => setImageModalUrl(null)}>
          <div className="relative max-w-4xl max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <img src={imageModalUrl} alt="Evidencia Ampliada" className="max-w-full max-h-[85vh] rounded-2xl border border-slate-800 object-contain shadow-2xl" />
            <button 
              onClick={() => setImageModalUrl(null)}
              className="absolute top-3 right-3 px-3 py-1.5 bg-slate-900/80 hover:bg-slate-800 text-white rounded-xl text-xs font-bold border border-slate-700 cursor-pointer"
            >
              Cerrar ✕
            </button>
          </div>
        </div>
      )}

    </DashboardLayout>
  );
}