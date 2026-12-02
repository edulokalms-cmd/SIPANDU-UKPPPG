import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Globe, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../components/EmptyState';
import { useAppData } from '../contexts/AppDataContext';
import {
  calculateParticipationRate,
  CANDIDATE_TYPE_LABELS,
  computeCandidateRankings,
  formatCandidateFullName,
} from '../utils/formatters';

export const ResultsAndRankingsPage: React.FC<{
  mode?: 'results' | 'rankings' | 'analysis';
}> = ({ mode = 'results' }) => {
  const {
    currentUser,
    events,
    candidates,
    eventCandidates,
    eventVoters,
    ballots,
    tallies,
    publishTallies,
  } = useAppData();

  const [selectedEventId, setSelectedEventId] = useState(
    events.find((e) => e.status === 'sedang_berlangsung')?.event_id || events[0]?.event_id || ''
  );
  const [typeFilter, setTypeFilter] = useState<'all' | 'dosen' | 'guru_pamong'>('all');
  const [publishing, setPublishing] = useState(false);

  const selectedEvent = events.find((e) => e.event_id === selectedEventId);
  const canSeeRawBallots =
    currentUser?.role === 'super_admin' || currentUser?.role === 'pimpinan';

  const eventBallots = useMemo(
    () => ballots.filter((b) => b.event_id === selectedEventId),
    [ballots, selectedEventId]
  );

  const publishedTally = tallies.find((t) => t.event_id === selectedEventId);

  const linkedCandIds = useMemo(
    () =>
      eventCandidates
        .filter((ec) => ec.event_id === selectedEventId)
        .map((ec) => ec.candidate_id),
    [eventCandidates, selectedEventId]
  );

  const computed = useMemo(() => {
    if (canSeeRawBallots && eventBallots.length > 0) {
      return computeCandidateRankings(candidates, eventBallots, linkedCandIds);
    }
    const counts = publishedTally?.candidate_counts || {};
    const totalSel = publishedTally?.total_selections || 0;
    const pool = candidates.filter((c) =>
      linkedCandIds.length > 0
        ? linkedCandIds.includes(c.candidate_id)
        : c.eligibility_status === 'memenuhi_syarat'
    );
    const sorted = [...pool].sort(
      (a, b) => (counts[b.candidate_id] || 0) - (counts[a.candidate_id] || 0)
    );
    const rows = sorted.map((candidate, idx) => {
      const votes = counts[candidate.candidate_id] || 0;
      return {
        candidate,
        votes,
        percentage: totalSel > 0 ? Number(((votes / totalSel) * 100).toFixed(1)) : 0,
        rank: idx + 1,
      };
    });
    return {
      rows,
      totalSelections: totalSel,
      totalBallots: publishedTally?.total_ballots || 0,
    };
  }, [canSeeRawBallots, eventBallots, candidates, linkedCandIds, publishedTally]);

  const filteredRows = useMemo(() => {
    if (typeFilter === 'all') return computed.rows;
    return computed.rows.filter((r) => r.candidate.candidate_type === typeFilter);
  }, [computed.rows, typeFilter]);

  const evVoters = eventVoters.filter((v) => v.event_id === selectedEventId);
  const participated = evVoters.filter((v) => v.participation_status === 'sudah').length;
  const participationRate = calculateParticipationRate(participated, evVoters.length);

  const dosenSelections = computed.rows
    .filter((r) => r.candidate.candidate_type === 'dosen')
    .reduce((acc, r) => acc + r.votes, 0);
  const pamongSelections = computed.rows
    .filter((r) => r.candidate.candidate_type === 'guru_pamong')
    .reduce((acc, r) => acc + r.votes, 0);

  const handlePublish = async () => {
    if (!selectedEventId) return;
    setPublishing(true);
    try {
      await publishTallies(selectedEventId);
    } finally {
      setPublishing(false);
    }
  };

  const titleMap = {
    results: 'Rekapitulasi Seleksi & Hasil Calon Penguji',
    rankings: 'Peringkat Kualifikasi & Rekomendasi Calon',
    analysis: 'Analisis Mendalam Pendaftar & Seleksi',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#243331]">{titleMap[mode]}</h2>
          <p className="text-xs text-[#71817E]">
            Penghitungan rekapitulasi seleksi calon penguji pada gelombang terpilih.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#E3ECE9] bg-white px-3 py-2 text-xs font-semibold text-[#243331]"
          >
            {events.map((ev) => (
              <option key={ev.event_id} value={ev.event_id}>
                {ev.event_name}
              </option>
            ))}
          </select>

          {canSeeRawBallots && (
            <button
              type="button"
              disabled={publishing}
              onClick={handlePublish}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] whitespace-nowrap shrink-0"
            >
              <Globe className="w-4 h-4 text-[#F4E7B5]" />
              {publishing ? 'Memublikasikan...' : 'Publikasikan Rekapitulasi'}
            </button>
          )}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="rounded-xl bg-[#F4E7B5]/55 border border-[#D6A928]/50 p-3.5 flex items-start gap-2.5 text-xs text-[#064A45]">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#075B55]" />
        <span>
          <strong>Ketentuan Akademik:</strong> Rekapitulasi ini merupakan bahan pertimbangan seleksi calon penguji UKIN-UKPPPG LPTK Universitas Hamzanwadi; penetapan akhir tetap menjadi kewenangan pimpinan berwenang.
        </span>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Total Pemilih Terdaftar</p>
          <p className="text-2xl font-bold text-[#243331] tabular-nums mt-1">{evVoters.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Partisipasi Pemilih</p>
          <p className="text-2xl font-bold text-[#087F75] tabular-nums mt-1">
            {participated} ({participationRate}%)
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Total Surat Suara Anonim</p>
          <p className="text-2xl font-bold text-[#243331] tabular-nums mt-1">
            {computed.totalBallots}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E3ECE9] p-4 shadow-sm">
          <p className="text-xs text-[#71817E]">Total Pilihan Rekomendasi</p>
          <p className="text-2xl font-bold text-[#D6A928] tabular-nums mt-1">
            {computed.totalSelections}
          </p>
        </div>
      </div>

      {!canSeeRawBallots && !publishedTally?.is_published && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
          Rekapitulasi resmi untuk kegiatan <strong>{selectedEvent?.event_name}</strong> belum dipublikasikan oleh Pimpinan atau Super Admin.
        </div>
      )}

      {computed.rows.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Belum ada data perolehan rekomendasi"
          description="Data perolehan akan otomatis tampil setelah pemilih mengirimkan rekomendasi."
        />
      ) : (
        <>
          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#243331] mb-4">
                Grafik Perolehan Rekomendasi per Calon
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={filteredRows.map((r) => ({
                      name: r.candidate.name.split(',')[0].slice(0, 18),
                      rekomendasi: r.votes,
                    }))}
                    margin={{ top: 8, right: 16, left: 0, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3ECE9" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71817E' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#71817E' }} />
                    <Tooltip />
                    <Bar dataKey="rekomendasi" fill="#087F75" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E3ECE9] p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#243331] mb-4">
                Proporsi Unsur Dosen vs Guru Pamong
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Dosen', value: dosenSelections },
                        { name: 'Guru Pamong', value: pamongSelections },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={78}
                      label
                    >
                      <Cell fill="#087F75" />
                      <Cell fill="#D6A928" />
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {publishedTally?.is_published && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Rekapitulasi telah dipublikasikan
                </p>
              )}
            </div>
          </div>

          {/* Ranking Table */}
          <div className="rounded-2xl bg-white border border-[#E3ECE9] overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-[#E3ECE9] flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#243331]">
                Tabel Peringkat Rekomendasi Calon Penguji
              </h3>
              <div className="flex items-center gap-1 p-1 bg-[#F4F8F7] rounded-xl border border-[#E3ECE9]">
                {(
                  [
                    { id: 'all', label: 'Semua Unsur' },
                    { id: 'dosen', label: 'Dosen' },
                    { id: 'guru_pamong', label: 'Guru Pamong' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTypeFilter(t.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      typeFilter === t.id ? 'bg-[#087F75] text-white' : 'text-[#71817E]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4F8F7] text-xs font-semibold text-[#71817E] border-b border-[#E3ECE9]">
                  <tr>
                    <th className="px-4 py-3">No</th>
                    <th className="px-4 py-3">Nama Calon</th>
                    <th className="px-4 py-3">Unsur</th>
                    <th className="px-4 py-3">Instansi</th>
                    <th className="px-4 py-3 text-right">Jumlah Rekomendasi</th>
                    <th className="px-4 py-3 text-right">Persentase</th>
                    <th className="px-4 py-3 text-center">Peringkat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3ECE9]">
                  {filteredRows.map((r, idx) => (
                    <tr key={r.candidate.candidate_id} className="hover:bg-[#F4F8F7]/60">
                      <td className="px-4 py-3 text-xs tabular-nums text-[#71817E]">{idx + 1}</td>
                      <td className="px-4 py-3 font-semibold text-[#243331]">
                        {formatCandidateFullName(r.candidate)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#71817E]">
                        {CANDIDATE_TYPE_LABELS[r.candidate.candidate_type]}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#71817E]">{r.candidate.institution}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-[#075B55]">
                        {r.votes}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums">{r.percentage}%</td>
                      <td className="px-4 py-3 text-center font-bold tabular-nums text-[#D6A928]">
                        #{r.rank}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
