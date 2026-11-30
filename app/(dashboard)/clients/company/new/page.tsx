'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Building2 } from 'lucide-react';
import { useState } from 'react';
import { companyClientService } from '@/lib/services/clientService';
import { showToast } from '@/components/ui/Toast';

export default function NewCompanyClientPage() {
    const router = useRouter();
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (formData: FormData) => {
        setSaving(true);
        try {
            const payload = {
                name: String(formData.get('name') || '').trim(),
                address: String(formData.get('address') || '').trim(),
                phone: String(formData.get('phone') || '').trim(),
                email: String(formData.get('email') || '').trim(),
                npwp: String(formData.get('npwp') || '').trim(),
            };
            const created = await companyClientService.create(payload);
            showToast.success('Klien perusahaan berhasil ditambahkan');
            router.push(`/clients/company/${created.id}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Gagal menyimpan klien';
            showToast.error(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <Link href="/clients/company" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft size={16}/> Kembali ke Daftar</Link>
            <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center"><Building2 size={22}/></div>
                <div><h1 className="text-2xl font-bold text-slate-900">Tambah Klien Perusahaan</h1><p className="text-sm text-slate-500">Lengkapi data perusahaan klien</p></div>
            </div>
            <form action={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <Field label="Nama Perusahaan" name="name" placeholder="PT Contoh" required/>
                    <Field label="Email" name="email" type="email" placeholder="company@example.com"/>
                    <Field label="No. Telepon" name="phone" placeholder="021-xxxx"/>
                    <Field label="NPWP" name="npwp" placeholder="00.000.000.0-000.000"/>
                    <div className="md:col-span-2"><Field label="Alamat" name="address" placeholder="Alamat lengkap"/></div>
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                    <Link href="/clients/company" className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50">Batal</Link>
                    <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Klien'}</button>
                </div>
            </form>
        </div>
    );
}

function Field({label, name, type = 'text', placeholder, required}: {label: string; name: string; type?: string; placeholder?: string; required?: boolean}) {
    return (
        <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-600">{label}</span>
            <input name={name} type={type} placeholder={placeholder} required={required} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400"/>
        </label>
    );
}
