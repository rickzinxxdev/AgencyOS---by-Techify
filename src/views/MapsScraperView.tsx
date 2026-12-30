import React, { useState } from 'react';
import {
  MapPin,
  Search,
  Plus,
  Download,
  ExternalLink,
  Instagram,
  Phone,
  Mail,
  Star,
  Trash2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Globe,
  Compass,
  Building2,
  Radio,
  Award,
  Zap,
  Layers,
  Navigation,
} from 'lucide-react';
import { CRMLead, LeadStatus } from '../types';

interface MapsScraperViewProps {
  leads?: CRMLead[];
  onAddLead?: (lead: Omit<CRMLead, 'id'>) => void;
  onUpdateLeadStatus?: (id: string, status: LeadStatus) => void;
  onDeleteLead?: (id: string) => void;
}

export const MapsScraperView: React.FC<MapsScraperViewProps> = ({
  leads = [],
  onAddLead,
  onUpdateLeadStatus,
  onDeleteLead,
}) => {
  const [segment, setSegment] = useState('Manicure');
  const [city, setCity] = useState('Recife');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [tab, setTab] = useState<'Todos' | 'Qualificados' | 'Com Instagram' | 'Com site' | 'Sem site'>('Todos');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [liveLinks, setLiveLinks] = useState<{ gmaps: string; instagram: string; google: string } | null>(null);
  const [geocodingData, setGeocodingData] = useState<{
    resolvedName: string;
    state: string;
    ddd: string;
    lat: number;
    lon: number;
    status: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Dedup de leads: buscar 2x não pode duplicar os mesmos leads.
  // Chave = nome normalizado + telefone (só dígitos) ou, sem telefone, nome + cidade.
  const leadKey = (name: string, phone?: string, cityName?: string) => {
    const normName = (name || '').trim().toLowerCase();
    const digits = (phone || '').replace(/\D/g, '');
    if (digits) return `${normName}|${digits}`;
    return `${normName}|${(cityName || '').trim().toLowerCase()}`;
  };

  // Quick segment suggestions
  const quickSegments = [
    { label: '💅 Manicure & Nails', query: 'Manicure' },
    { label: '🥗 Nutricionista', query: 'Nutricionista' },
    { label: '🧠 Psicólogo', query: 'Psicólogo' },
    { label: '🍽️ Restaurantes & Gastronomia', query: 'Restaurantes' },
    { label: '🦷 Dentistas & Clínicas', query: 'Dentista' },
    { label: '✂️ Barbearia', query: 'Barbearia' },
    { label: '✨ Estética Avançada', query: 'Estética' },
    { label: '🐾 Pet Shop & Veterinária', query: 'Pet Shop' },
    { label: '🏢 Imobiliárias & Corretores', query: 'Imobiliária' },
  ];

  // Manual lead state
  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualWebsite, setManualWebsite] = useState('');
  const [manualInstagram, setManualInstagram] = useState('');
  const [manualRating, setManualRating] = useState('');
  const [manualReviews, setManualReviews] = useState('');

  const currentGmapsSearchUrl = `https://www.google.com/maps/search/${encodeURIComponent(`${segment} ${city}`)}`;
  const currentInstaSearchUrl = `https://www.instagram.com/explore/tags/${encodeURIComponent(
    segment.toLowerCase().replace(/[^a-z0-9]/g, '') + city.toLowerCase().replace(/[^a-z0-9]/g, '')
  )}/`;
  const currentGoogleSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${segment} em ${city} instagram telefone whatsapp`)}`;

  const getInstagramUrl = (handleOrUrl?: string) => {
    if (!handleOrUrl || handleOrUrl.trim() === '' || handleOrUrl === '-' || handleOrUrl === '—') return null;
    const clean = handleOrUrl.trim();
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      return clean;
    }
    const cleanHandle = clean
      .replace(/^@+/, '')
      .replace(/^instagram\.com\//, '')
      .replace(/^www\.instagram\.com\//, '')
      .replace(/\/$/, '');
    if (!cleanHandle) return null;
    return `https://www.instagram.com/${cleanHandle}/`;
  };

  const getInstagramDisplay = (handleOrUrl?: string) => {
    if (!handleOrUrl || handleOrUrl.trim() === '' || handleOrUrl === '-' || handleOrUrl === '—') return '—';
    const clean = handleOrUrl.trim();
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      try {
        const url = new URL(clean);
        const pathname = url.pathname.replace(/^\/+|\/+$/g, '');
        return pathname ? `@${pathname}` : clean;
      } catch {
        return clean;
      }
    }
    return clean.startsWith('@') ? clean : `@${clean}`;
  };

  const getWebsiteUrl = (url?: string | null) => {
    if (!url || url.trim() === '' || url === '-' || url === '—') return null;
    const clean = url.trim();
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      return clean;
    }
    return `https://${clean}`;
  };

  const getGoogleMapsSearchUrl = (name: string, locationCity: string) => {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${locationCity}`)}`;
  };

  const handleCopyPhone = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleScrapeWithAI = async () => {
    if (!segment.trim() || !city.trim() || loading) return;
    setLoading(true);
    setNotification(null);
    setLoadingStep('Buscando estabelecimentos...');

    const stepTimer1 = setTimeout(() => {
      setLoadingStep(`Buscando "${segment}" em "${city}"...`);
    }, 700);

    const stepTimer2 = setTimeout(() => {
      setLoadingStep('Organizando os resultados encontrados...');
    }, 1400);

    try {
      const res = await fetch('/api/ai/lead-scraper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ segment: segment.trim(), city: city.trim() }),
      });
      const data = await res.json();

      if (data.geocoding) {
        setGeocodingData(data.geocoding);
      }

      if (data.realSearchLinks) {
        setLiveLinks(data.realSearchLinks);
      }

      if (data.leads && Array.isArray(data.leads) && data.leads.length > 0) {
        let addedCount = 0;
        let skippedCount = 0;
        const seenKeys = new Set(leads.map((l) => leadKey(l.name, l.phone, l.city)));
        data.leads.forEach((l: any) => {
          const key = leadKey(l.name || '', l.phone || '', l.city || city);
          if (seenKeys.has(key)) {
            skippedCount++;
            return;
          }
          seenKeys.add(key);
          if (onAddLead) {
            onAddLead({
              name: l.name,
              city: l.city || city,
              category: l.category || segment,
              phone: l.phone || '',
              email: l.email || '',
              website: l.website || null,
              hasWebsite: typeof l.hasWebsite === 'boolean' ? l.hasWebsite : !!l.website,
              instagram: l.instagram || '',
              instagramExists: !!(l.instagram || '').trim(),
              rating: typeof l.rating === 'number' ? l.rating : 0,
              reviewsCount: typeof l.reviewsCount === 'number' ? l.reviewsCount : 0,
              verified: false,
              qualification: l.qualification || 'A avaliar',
              qualificationScore: typeof l.qualificationScore === 'number' ? l.qualificationScore : 0,
              status: 'novo',
              source: l.source || 'Busca de leads',
              address: l.address || city,
            });
            addedCount++;
          }
        });
        setNotification({
          type: 'success',
          message:
            `${addedCount} ${addedCount === 1 ? 'lead encontrado' : 'leads encontrados'} e adicionado(s) ao CRM.` +
            (skippedCount > 0 ? ` ${skippedCount} já ${skippedCount === 1 ? 'estava' : 'estavam'} no CRM e não ${skippedCount === 1 ? 'foi duplicado' : 'foram duplicados'}.` : '') +
            ' Confira os dados de cada lead antes de abordar.',
        });
      } else {
        setNotification({
          type: 'error',
          message:
            data.error ||
            `Não foram encontrados registros para "${segment}" em "${city}". Acesse os links de busca direta abaixo.`,
        });
      }
    } catch (e: any) {
      console.error('Scrape error:', e);
      setNotification({
        type: 'error',
        message: 'Erro na conexão com os servidores. Tente novamente ou use a exploração direta.',
      });
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setLoading(false);
      setLoadingStep('');
    }
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    if (leads.some((l) => leadKey(l.name, l.phone, l.city) === leadKey(manualName.trim(), manualPhone, manualCity || city))) {
      setNotification({
        type: 'error',
        message: 'Esse lead já está no CRM.',
      });
      return;
    }
    if (onAddLead) {
      onAddLead({
        name: manualName.trim(),
        city: manualCity || city || 'Local',
        category: manualCategory || segment || 'Geral',
        phone: manualPhone || '',
        email: manualEmail || '',
        website: manualWebsite || null,
        hasWebsite: !!manualWebsite,
        instagram: manualInstagram || '',
        instagramExists: !!manualInstagram.trim(),
        rating: parseFloat(manualRating) || 0,
        reviewsCount: parseInt(manualReviews) || 0,
        verified: false,
        qualification: 'A avaliar',
        qualificationScore: 0,
        status: 'novo',
        source: 'Cadastro Manual',
        address: manualCity || city,
      });
    }
    setShowManualModal(false);
    setManualName('');
    setManualCategory('');
    setManualCity('');
    setManualPhone('');
    setManualEmail('');
    setManualWebsite('');
    setManualInstagram('');
    setManualRating('');
    setManualReviews('');
    setNotification({
      type: 'success',
      message: 'Lead adicionado ao CRM.',
    });
  };

  const exportCSV = () => {
    const headers = ['Nome', 'Categoria', 'Cidade', 'Endereço', 'Telefone', 'Email', 'Possui Website', 'Website', 'Instagram', 'Canal Origem', 'Rating', 'Avaliacoes', 'Status'];
    const rows = leads.map((l) => [
      `"${l.name}"`,
      `"${l.category}"`,
      `"${l.city}"`,
      `"${l.address || l.city}"`,
      `"${l.phone}"`,
      `"${l.email}"`,
      l.hasWebsite ? 'Sim' : 'Não',
      `"${l.website || ''}"`,
      `"${l.instagram}"`,
      `"${l.source || 'Busca de leads'}"`,
      l.rating,
      l.reviewsCount || 0,
      l.status,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `leads_${segment.toLowerCase()}_${city.toLowerCase()}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Pipeline counters
  const counts = {
    novo: leads.filter((l) => l.status === 'novo').length,
    contatado: leads.filter((l) => l.status === 'contatado').length,
    qualificado: leads.filter((l) => l.status === 'qualificado').length,
    proposta: leads.filter((l) => l.status === 'proposta').length,
    fechado: leads.filter((l) => l.status === 'fechado').length,
    perdido: leads.filter((l) => l.status === 'perdido').length,
  };

  const filteredLeads = leads.filter((l) => {
    if (tab === 'Qualificados' && (Number(l.rating) < 4.8 || !l.instagram)) return false;
    if (tab === 'Com Instagram' && (!l.instagram || l.instagram === '-' || l.instagram === '—')) return false;
    if (tab === 'Com site' && !l.website && !l.hasWebsite) return false;
    if (tab === 'Sem site' && (!!l.website || l.hasWebsite)) return false;
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      const matchName = l.name.toLowerCase().includes(q);
      const matchCat = l.category.toLowerCase().includes(q);
      const matchCity = l.city.toLowerCase().includes(q);
      const matchInsta = (l.instagram || '').toLowerCase().includes(q);
      const matchPhone = (l.phone || '').toLowerCase().includes(q);
      return matchName || matchCat || matchCity || matchInsta || matchPhone;
    }
    return true;
  });

  return (
    <div className="space-y-4 sm:space-y-6 text-neutral-200 font-sans max-w-7xl mx-auto">
      {/* Search Header */}
      <div className="p-4 rounded-2xl bg-[#0e0e0e] border border-neutral-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-900 border border-neutral-700 flex items-center justify-center text-white shrink-0">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-black text-white">Busca de Leads por Segmento e Cidade</h2>
              {geocodingData && (
                <span className="px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-700 text-[10px] font-bold text-neutral-300 flex items-center gap-1">
                  <Navigation className="w-2.5 h-2.5 text-white" /> {geocodingData.state} (DDD {geocodingData.ddd})
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Busque empresas por segmento e cidade e importe os resultados para o CRM. Os dados vêm do OpenStreetMap — telefone, Instagram e endereço só aparecem quando o lugar informou no mapa; o resto fica "—". Confira cada lead antes de abordar.
            </p>
          </div>
        </div>
      </div>

      {/* Geocoding Telemetry Card (when available) */}
      {geocodingData && (
        <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-neutral-300">
            <MapPin className="w-4 h-4 text-white shrink-0" />
            <span>
              <strong>Localização Geocodificada:</strong> {geocodingData.resolvedName} | Coordenadas: [{geocodingData.lat.toFixed(4)}, {geocodingData.lon.toFixed(4)}]
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-200 text-[10px] font-bold">
            DDD {geocodingData.ddd}
          </span>
        </div>
      )}

      {/* Main Search Engine Card */}
      <div className="p-6 rounded-2xl bg-[#0e0e0e] border border-neutral-800 space-y-4">
        {/* Quick Segment Tags */}
        <div>
          <div className="text-[11px] font-bold text-neutral-400 mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-white" /> Nichos e Profissionais em Destaque:
            </span>
            <span className="text-neutral-500 text-[10px]">Clique para selecionar instantaneamente</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickSegments.map((item) => (
              <button
                key={item.query}
                type="button"
                onClick={() => setSegment(item.query)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  segment.toLowerCase() === item.query.toLowerCase()
                    ? 'bg-white text-black font-bold'
                    : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Input fields */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-neutral-300 mb-1">
              Segmento / Nicho <span className="text-white">*</span>
            </label>
            <input
              type="text"
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              placeholder="Ex: Manicure, Nutricionista, Restaurantes, Psicólogo, Clínicas..."
              className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none transition-colors font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-300 mb-1">
              Cidade / Região <span className="text-white">*</span>
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex: Recife, Boa Viagem, São Paulo, Curitiba, Belo Horizonte..."
              className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none transition-colors font-medium"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              onClick={handleScrapeWithAI}
              disabled={loading}
              className="flex-1 py-2 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-50 text-black font-black text-xs transition-all flex items-center justify-center gap-2 h-[42px] cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                  <span>Buscando...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 text-black" />
                  <span>Rastrear {segment || 'Nicho'} na Região</span>
                </>
              )}
            </button>
            <button
              onClick={() => {
                setManualCategory(segment);
                setManualCity(city);
                setShowManualModal(true);
              }}
              className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-neutral-200 h-[42px] flex items-center gap-1 cursor-pointer"
              title="Adicionar Manualmente"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Manual</span>
            </button>
          </div>
        </div>

        {/* Live Loading Telemetry Bar */}
        {loading && loadingStep && (
          <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-700 flex items-center gap-2.5 text-xs text-white font-semibold animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-white" />
            <span>{loadingStep}</span>
          </div>
        )}

        {/* Live Search Deep Links for Immediate Verification */}
        <div className="pt-2 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-neutral-400">
            <Compass className="w-3.5 h-3.5 text-neutral-200" />
            <span>Busca direta no navegador:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={liveLinks?.gmaps || currentGmapsSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-neutral-200 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-neutral-400" /> Abrir no Google Maps ({segment} em {city})
              <ExternalLink className="w-3 h-3 text-neutral-400" />
            </a>
            <a
              href={liveLinks?.instagram || currentInstaSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-neutral-200 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <Instagram className="w-3.5 h-3.5 text-neutral-400" /> Explorar no Instagram
              <ExternalLink className="w-3 h-3 text-neutral-400" />
            </a>
            <a
              href={liveLinks?.google || currentGoogleSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-neutral-200 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-neutral-400" /> Busca Google
              <ExternalLink className="w-3 h-3 text-neutral-400" />
            </a>
          </div>
        </div>

        {notification && (
          <div
            className={`p-3.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold ${
              notification.type === 'success'
                ? 'bg-neutral-900 border border-neutral-700 text-neutral-200'
                : 'bg-neutral-900 border border-neutral-700 text-neutral-300'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-neutral-400" />
            )}
            <span>{notification.message}</span>
          </div>
        )}
      </div>

      {/* Pipeline Status Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-bold">
        <div className="p-3.5 rounded-xl bg-[#0e0e0e] border border-neutral-800 text-center">
          <div className="text-neutral-400">Novos Leads</div>
          <div className="text-xl text-white font-black mt-1">{counts.novo}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0e0e0e] border border-neutral-800 text-center">
          <div className="text-neutral-400">Contatados</div>
          <div className="text-xl text-white font-black mt-1">{counts.contatado}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0e0e0e] border border-neutral-800 text-center">
          <div className="text-neutral-400">Qualificados</div>
          <div className="text-xl text-white font-black mt-1">{counts.qualificado}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0e0e0e] border border-neutral-800 text-center">
          <div className="text-neutral-400">Em Proposta</div>
          <div className="text-xl text-white font-black mt-1">{counts.proposta}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0e0e0e] border border-neutral-800 text-center">
          <div className="text-neutral-400">Contratos Fechados</div>
          <div className="text-xl text-white font-black mt-1">{counts.fechado}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#0e0e0e] border border-neutral-800 text-center">
          <div className="text-neutral-400">Perdidos</div>
          <div className="text-xl text-neutral-400 font-black mt-1">{counts.perdido}</div>
        </div>
      </div>

      {/* Leads Table Card */}
      <div className="p-5 rounded-2xl bg-[#0e0e0e] border border-neutral-800 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          {/* Tabs & Search */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 text-xs font-bold text-neutral-400 flex-wrap">
              <button
                onClick={() => setTab('Todos')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  tab === 'Todos' ? 'bg-white text-black font-bold' : 'hover:text-white'
                }`}
              >
                Todos ({leads.length})
              </button>
              <button
                onClick={() => setTab('Qualificados')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                  tab === 'Qualificados' ? 'bg-white text-black font-bold' : 'hover:text-white'
                }`}
              >
                <Award className="w-3 h-3" /> 4.8+★ Qualificados
              </button>
              <button
                onClick={() => setTab('Com Instagram')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                  tab === 'Com Instagram' ? 'bg-white text-black font-bold' : 'hover:text-white'
                }`}
              >
                <Instagram className="w-3 h-3" /> Instagram Ativo
              </button>
              <button
                onClick={() => setTab('Com site')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                  tab === 'Com site' ? 'bg-white text-black font-bold' : 'hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3" /> Com Site ({leads.filter((l) => l.website || l.hasWebsite).length})
              </button>
              <button
                onClick={() => setTab('Sem site')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                  tab === 'Sem site' ? 'bg-white text-black font-bold' : 'text-neutral-300 hover:bg-neutral-800'
                }`}
                title="Empresas sem website próprio: oportunidade perfeita para sua agência oferecer criação de landing page ou site!"
              >
                <Zap className="w-3 h-3" /> Sem Site / Venda Fácil ({leads.filter((l) => !l.website && !l.hasWebsite).length})
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrar por nome, nicho, bairro, @, fone..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 outline-none transition-colors w-52 sm:w-64 font-medium"
              />
            </div>
          </div>

          <button
            onClick={exportCSV}
            className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-neutral-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-white" /> Exportar CSV
          </button>
        </div>

        {filteredLeads.length === 0 ? (
          <div className="p-12 text-center text-xs text-neutral-500 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 mx-auto flex items-center justify-center text-neutral-400">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <p className="font-bold text-neutral-300 text-sm">Pronto para buscar empresas e profissionais</p>
            <p className="text-[12px] text-neutral-500 max-w-md mx-auto">
              Selecione o nicho (ex: <strong>Manicure</strong>, <strong>Nutricionista</strong>, <strong>Restaurantes</strong>) e a cidade e clique em &ldquo;Rastrear Nicho na Região&rdquo; para buscar empresas e abrir os links de busca direta no Google Maps e no Instagram.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-900 text-neutral-400 uppercase font-bold text-[10px]">
                <tr>
                  <th className="p-3 rounded-l-lg">Empresa & Localização</th>
                  <th className="p-3">Nicho</th>
                  <th className="p-3">Contato</th>
                  <th className="p-3">Instagram</th>
                  <th className="p-3">Website / Presença Web</th>
                  <th className="p-3">Avaliação</th>
                  <th className="p-3">Qualificação</th>
                  <th className="p-3">Status CRM</th>
                  <th className="p-3 text-right rounded-r-lg">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {filteredLeads.map((l) => {
                  const instaUrl = getInstagramUrl(l.instagram);
                  const webUrl = getWebsiteUrl(l.website);
                  const gmapsUrl = getGoogleMapsSearchUrl(l.name, l.city);
                  const hasSite = !!l.website || !!l.hasWebsite;

                  return (
                    <tr key={l.id} className="hover:bg-neutral-900/50 transition-colors">
                      <td className="p-3 font-bold text-white">
                        <div className="flex items-center gap-1.5">
                          <span className="text-white font-bold">{l.name}</span>
                          <a
                            href={gmapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-neutral-500 hover:text-white transition-colors"
                            title="Ver ficha no Google Maps"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="text-[10px] text-neutral-400 font-normal flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-white shrink-0" />
                          <span>{l.address || l.city}</span>
                        </div>
                      </td>

                      <td className="p-3 text-neutral-300">
                        <span className="px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-800 text-[11px] font-semibold text-neutral-200">
                          {l.category}
                        </span>
                      </td>

                      <td className="p-3 text-neutral-300 font-mono">
                        <div className="space-y-1">
                          {l.phone ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <a
                                href={`tel:${l.phone}`}
                                className="hover:text-white flex items-center gap-1 text-[11px] font-medium"
                                title="Ligar para o estabelecimento"
                              >
                                <Phone className="w-3 h-3 text-neutral-500 shrink-0" />
                                <span>{l.phone}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyPhone(l.id, l.phone)}
                                className="text-[10px] text-neutral-400 hover:text-white px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 cursor-pointer"
                                title="Copiar Telefone"
                              >
                                {copiedId === l.id ? '✓ Copiado' : 'Copiar'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-neutral-600 text-[11px]">—</span>
                          )}

                          {l.email && (
                            <div>
                              <a
                                href={`mailto:${l.email}`}
                                className="hover:text-white flex items-center gap-1 text-[10px] text-neutral-400 hover:text-white"
                                title="Enviar email"
                              >
                                <Mail className="w-3 h-3 text-neutral-600 shrink-0" />
                                <span className="truncate max-w-[140px]">{l.email}</span>
                              </a>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="p-3 text-neutral-300 font-mono">
                        {instaUrl ? (
                          <div className="space-y-1">
                            <a
                              href={instaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-neutral-200 hover:text-white hover:underline transition-colors group cursor-pointer font-semibold text-xs"
                              title={`Abrir perfil do Instagram: ${getInstagramDisplay(l.instagram)}`}
                            >
                              <Instagram className="w-3.5 h-3.5 group-hover:scale-110 transition-transform shrink-0 text-white" />
                              <span>{getInstagramDisplay(l.instagram)}</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100 shrink-0" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-neutral-600">—</span>
                        )}
                      </td>

                      {/* Website / Presença Web */}
                      <td className="p-3 text-neutral-300">
                        {webUrl ? (
                          <div className="space-y-1">
                            <a
                              href={webUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-neutral-200 hover:text-white hover:underline transition-colors font-medium text-xs"
                              title={`Acessar website: ${webUrl}`}
                            >
                              <Globe className="w-3.5 h-3.5 shrink-0 text-white" />
                              <span className="truncate max-w-[130px]">{l.website}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                            </a>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[10px] font-bold text-neutral-300 flex items-center gap-1 w-max">
                              <Zap className="w-3 h-3 text-white" /> Sem Site Oficial
                            </span>
                            <div className="text-[9px] text-neutral-500">
                              Oportunidade p/ Venda de Site
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="p-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1 text-white font-bold">
                            <Star className="w-3.5 h-3.5 fill-white text-white" />
                            <span className="text-xs">{l.rating > 0 ? Number(l.rating).toFixed(1) : '—'}</span>
                            <span className="text-neutral-500 font-normal text-[10px]">
                              {l.reviewsCount ? `(${l.reviewsCount} avaliações)` : '(sem avaliações informadas)'}
                            </span>
                          </div>
                          <a
                            href={gmapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] text-neutral-400 hover:text-white hover:underline flex items-center gap-0.5"
                          >
                            <span>Ver no Google Maps</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </div>
                      </td>

                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-700 text-neutral-200 text-[10px] font-bold flex items-center gap-1 w-max">
                          {l.qualificationScore ? `${l.qualificationScore}% Score` : '—'}
                        </span>
                      </td>

                      <td className="p-3">
                        <select
                          value={l.status}
                          onChange={(e) =>
                            onUpdateLeadStatus && onUpdateLeadStatus(l.id, e.target.value as LeadStatus)
                          }
                          className="bg-neutral-900 border border-neutral-700 focus:border-neutral-500 rounded-lg px-2 py-1 text-xs text-white font-bold outline-none cursor-pointer"
                        >
                          <option value="novo">Novo</option>
                          <option value="contatado">Contatado</option>
                          <option value="qualificado">Qualificado</option>
                          <option value="proposta">Proposta</option>
                          <option value="fechado">Fechado</option>
                          <option value="perdido">Perdido</option>
                        </select>
                      </td>

                      <td className="p-3 text-right">
                        <button
                          onClick={() => onDeleteLead && onDeleteLead(l.id)}
                          className="p-1.5 text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                          title="Remover Lead"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Add Lead Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0e0e0e] border border-neutral-700 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-white" />
                <h3 className="font-bold text-white text-base">Adicionar Lead</h3>
              </div>
              <button
                onClick={() => setShowManualModal(false)}
                className="text-neutral-400 hover:text-white text-xs cursor-pointer font-bold"
              >
                ✕ Fechar
              </button>
            </div>

            <form onSubmit={handleManualAdd} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-400 font-bold mb-1">Nome Comercial do Estabelecimento *</label>
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Ex: Studio Bella Unha Concept"
                  className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Categoria / Nicho</label>
                  <input
                    type="text"
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    placeholder="Ex: Manicure, Dentista..."
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Cidade & Bairro</label>
                  <input
                    type="text"
                    value={manualCity}
                    onChange={(e) => setManualCity(e.target.value)}
                    placeholder="Ex: Boa Viagem, Recife - PE"
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Telefone</label>
                  <input
                    type="text"
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    placeholder="Ex: (81) 90000-0000"
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Instagram (@)</label>
                  <input
                    type="text"
                    value={manualInstagram}
                    onChange={(e) => setManualInstagram(e.target.value)}
                    placeholder="Ex: @studiobellaunhas"
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-400 font-bold mb-1">Website Oficial / Linktree (Opcional)</label>
                <input
                  type="text"
                  value={manualWebsite}
                  onChange={(e) => setManualWebsite(e.target.value)}
                  placeholder="Ex: https://studiobella.com.br"
                  className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Nota Google (Estrelas)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1.0"
                    max="5.0"
                    value={manualRating}
                    onChange={(e) => setManualRating(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 font-bold mb-1">Nº de Avaliações</label>
                  <input
                    type="number"
                    value={manualReviews}
                    onChange={(e) => setManualReviews(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs cursor-pointer"
                >
                  Adicionar ao CRM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
