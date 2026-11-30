'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Users } from 'lucide-react';
import { companyClientService } from '@/lib/services/clientService';
import { ClientCompany } from '@/types/client';
import { showToast } from '@/components/ui/Toast';

export default function DetailCompanyClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const [data, setData] = useState<ClientCompany | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        setLoading(true);
        const res = await companyClientService.getById(resolvedParams.id);
        if (isMounted) setData(res);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Gagal memuat klien';
        showToast.error(message);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, [resolvedParams.id]);

  if (loading) return <div className="p-8 text-center text-slate-500">Memuat detail klien...</div>;

  const client: ClientCompany | null = data;

  if (!client) return <div className="p-8 text-center text-rose-500">Data klien tidak ditemukan.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{client.name}</h1>
          <p className="text-sm text-slate-500 mt-1">Detail klien perusahaan</p>
        </div>
        <button onClick={() => router.push(`/clients/company/${client.id}/edit`)} className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 inline-flex items-center gap-2">
          <Pencil size={16}/> Edit Klien
        </button>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="text-sm font-bold text-slate-900 mb-4">Informasi Perusahaan</h2>
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
          <Info label="Nama Perusahaan" value={client.name}/>
          <Info label="Email" value={client.email || '-'}/>
          <Info label="No. Telepon" value={client.phone || '-'}/>
          <Info label="NPWP" value={client.npwp || '-'}/>
          <Info label="Contact Person" value={client.pics?.[0]?.name || '-'}/>
          <div className="md:col-span-2"><Info label="Alamat" value={client.address || '-'}/></div>
        </dl>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4"><Users size={18} className="text-slate-500"/><h2 className="text-sm font-bold text-slate-900">PIC Terdaftar</h2></div>
        {client.pics && client.pics.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {client.pics.map((pic) => (
              <div key={pic.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50">
                <div className="text-sm font-semibold text-slate-800">{pic.name}</div>
                <div className="text-xs text-slate-500">{pic.position || '-'} · {pic.email || '-'}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">Belum ada PIC terdaftar.</p>
        )}
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{label}</dt>
      <dd className="mt-1 text-sm text-slate-800">{value}</dd>
    </div>
  );
}
