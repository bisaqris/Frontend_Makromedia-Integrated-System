'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Plus,
  Eye,
  Edit,
  Trash2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Download,
  Upload,
  Filter,
} from 'lucide-react';
import { manpowerService } from '@/lib/services/manpowerService';
import { positionService } from '@/lib/services/positionService';
import { skillService } from '@/lib/services/skillService';
import {
  EmploymentStatus,
  Gender,
  ManpowerRecord,
  ManpowerType,
} from '@/types/manpower';
import { Role } from '@/types/user';
import ErrorState from '@/components/shared/ErrorState';
import ConfirmModal from '@/components/shared/ConfirmModal';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import {
  downloadManpowerImportTemplate,
  exportRowsToExcel,
  parseExcelRows,
} from '@/lib/excel';
import { getApiErrorMessage } from '@/lib/utils';

const readCell = (row: Record<string, unknown>, aliases: string[]): string => {
  const entries = Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value] as const);
  for (const alias of aliases) {
    const match = entries.find(([key]) => key === alias.trim().toLowerCase());
    if (match) return String(match[1] ?? '').trim();
  }
  return '';
};

const normalizeEmploymentStatus = (value: string): EmploymentStatus => {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes('part')) return 'Parttime';
  if (normalized.includes('intern') || normalized.includes('kontrak')) return 'Internship';
  if (normalized.includes('free') || normalized.includes('freelance')) return 'Freelance';
  return 'Fulltime';
};

const normalizeManpowerType = (value: string): ManpowerType => {
  const normalized = value.trim().toUpperCase();
  return normalized === 'VENDOR' || normalized.includes('VENDOR') || normalized.includes('PIHAK KETIGA')
    ? 'VENDOR'
    : 'INDIVIDUAL';
};

const normalizeRole = (value: string): Role => {
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!normalized) return 'PRODUKSI';
  if (['SALES', 'FINANCE', 'PROJECT_MANAGER', 'PRODUKSI'].includes(normalized)) {
    return normalized as Role;
  }
  throw new Error(`Role "${value}" tidak valid. Gunakan SALES, FINANCE, PROJECT_MANAGER, atau PRODUKSI.`);
};

const normalizeGender = (value: string): Gender | undefined => {
  const normalized = value.trim().toUpperCase();
  if (!normalized) return undefined;
  if (normalized === 'FEMALE' || normalized === 'PEREMPUAN' || normalized === 'F' || normalized === 'P') return 'Female';
  if (normalized === 'MALE' || normalized === 'LAKI-LAKI' || normalized === 'M' || normalized === 'L') return 'Male';
  return undefined;
};

const splitSkills = (value: string): string[] =>
  value
    .split(/[,;]/)
    .map((skill) => skill.trim())
    .filter(Boolean);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ManpowerPage() {
    const [search, setSearch] = useState('');
    const [positionFilter, setPositionFilter] = useState('');
    const [skillFilter, setSkillFilter] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [employees, setEmployees] = useState<ManpowerRecord[]>([]);
    const [activePositions, setActivePositions] = useState<string[]>([]);
    const [activeSkills, setActiveSkills] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [parsedRows, setParsedRows] = useState<Record<string, unknown>[]>([]);
    const [importFileName, setImportFileName] = useState('');
    const importFileRef = useRef<HTMLInputElement>(null);
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const filterDropdownRef = useRef<HTMLDivElement>(null);

    // State Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [entriesPerPage, setEntriesPerPage] = useState(10);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target as Node)) {
                setIsFilterOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const loadData = useCallback(() => {
        manpowerService.getAll()
            .then((res) => {
                setEmployees(res);
                setLoadError(false);
            })
            .catch(() => {
                setLoadError(true);
            })
            .finally(() => {
                setIsLoading(false);
            });
    }, []);

    useEffect(() => {
        loadData();
        Promise.all([
            positionService.getActiveNames(),
            skillService.getActiveNames(),
        ]).then(([posNames, sklNames]) => {
            setActivePositions(posNames);
            setActiveSkills(sklNames);
        }).catch(() => {});
    }, [loadData]);

    // Modal state for delete confirmation
    const [employeeToDelete, setEmployeeToDelete] = useState<{ id: string; name: string } | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const handleConfirmDelete = async () => {
        if (!employeeToDelete) return;
        setIsDeleting(true);
        try {
            await manpowerService.delete(employeeToDelete.id);
            showToast.success(`Karyawan "${employeeToDelete.name}" berhasil dihapus.`);
            setEmployeeToDelete(null);
            await loadData();
        } catch {
            showToast.error(`Gagal menghapus karyawan "${employeeToDelete.name}".`);
        } finally {
            setIsDeleting(false);
        }
    };

    const getStatusBadgeStyle = (status: string) => {
        switch (status?.toUpperCase()) {
            case 'FULLTIME':
                return 'bg-blue-50 text-blue-600 border-blue-100';
            case 'PARTTIME':
                return 'bg-emerald-50 text-emerald-700 border-emerald-100';
            case 'INTERNSHIP':
                return 'bg-amber-50 text-amber-600 border-amber-100';
            case 'FREELANCE':
                return 'bg-rose-50 text-rose-600 border-rose-100';
            default:
                return 'bg-gray-50 text-gray-600 border-gray-100';
        }
    };

    // Extract options
    const positionOptions = (activePositions.length > 0
        ? activePositions
        : Array.from(new Set(employees.map((e) => e.position).filter(Boolean)))
    ).sort();
    const skillOptions = (activeSkills.length > 0
        ? activeSkills
        : Array.from(new Set(employees.flatMap((e) => e.skills || []).filter(Boolean)))
    ).sort();

    // Filter Data
    const filteredEmployees = employees.filter((emp) => {
        const matchesSearch =
            emp.fullName.toLowerCase().includes(search.toLowerCase()) ||
            (emp.email || '').toLowerCase().includes(search.toLowerCase()) ||
            emp.position.toLowerCase().includes(search.toLowerCase());

        const matchesPosition = positionFilter ? emp.position === positionFilter : true;
        const matchesSkill = skillFilter ? (emp.skills || []).includes(skillFilter) : true;
        const matchesType = typeFilter ? (emp.type || 'INDIVIDUAL') === typeFilter : true;

        return matchesSearch && matchesPosition && matchesSkill && matchesType;
    });

    const handleExportExcel = () => {
        if (filteredEmployees.length === 0) {
            showToast.error('Tidak ada data untuk diexport.');
            return;
        }

        const rows = filteredEmployees.map((emp, index) => ({
            No: index + 1,
            Name: emp.fullName,
            Type: emp.type === 'VENDOR' ? 'Vendor' : 'Perorangan',
            'Employment Status': emp.employmentStatus,
            Position: emp.position || '',
            Skills: (emp.skills || []).join(', '),
            Email: emp.email || '',
            Phone: emp.phoneNumber || '',
            Province: emp.province || '',
            City: emp.city || '',
            Subdistrict: emp.subdistrict || '',
            Village: emp.village || '',
            'Detail Address': emp.detailAddress || '',
            Bank: emp.bankName || '',
            'Account Number': emp.accountNumber || '',
            'Account Holder': emp.accountHolder || '',
            'Join Date': emp.joinDate || '',
            Role: emp.role || '',
        }));

        exportRowsToExcel(
            rows,
            'Manpower',
            `manpower-vendor-${new Date().toISOString().slice(0, 10)}.xlsx`
        );
        showToast.success('Data Manpower / Vendor berhasil diexport ke Excel.');
    };

    // Logika Pagination
    const totalEntries = filteredEmployees.length;
    const totalPages = Math.ceil(totalEntries / entriesPerPage) || 1;
    const startIndex = (currentPage - 1) * entriesPerPage;
    const endIndex = Math.min(startIndex + entriesPerPage, totalEntries);
    const currentData = filteredEmployees.slice(startIndex, endIndex);

    const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
            const rows = await parseExcelRows(file);
            setParsedRows(rows);
            setImportFileName(file.name);
            if (rows.length === 0) {
                showToast.error('File Excel kosong atau format tidak terbaca.');
            }
        } catch {
            showToast.error('Gagal membaca file Excel.');
        } finally {
            event.target.value = '';
        }
    };

    const handleExecuteImport = async () => {
        if (parsedRows.length === 0) return;
        setIsImporting(true);
        let createdCount = 0;
        let skippedCount = 0;
        let failedCount = 0;
        let firstError = '';

        try {
            for (let index = 0; index < parsedRows.length; index += 1) {
                const row = parsedRows[index];
                const fullName = readCell(row, ['name', 'nama', 'full name', 'fullname', 'nama karyawan']);
                if (!fullName) {
                    skippedCount += 1;
                    continue;
                }

                try {
                    const email = readCell(row, ['email', 'e-mail']);
                    if (email && !EMAIL_RE.test(email)) {
                        throw new Error(`Email "${email}" tidak valid.`);
                    }

                    const payload = {
                        fullName,
                        email: email || undefined,
                        phoneNumber: readCell(row, ['phone number', 'phone', 'telepon', 'no telepon', 'nomor telepon']),
                        position: readCell(row, ['position', 'jabatan', 'posisi']),
                        role: normalizeRole(readCell(row, ['role', 'peran'])),
                        type: normalizeManpowerType(readCell(row, ['type', 'tipe', 'manpower type'])),
                        employmentStatus: normalizeEmploymentStatus(
                            readCell(row, ['employment status', 'status kerja', 'status karyawan', 'status'])
                        ),
                        gender: normalizeGender(readCell(row, ['gender', 'jenis kelamin', 'kelamin'])),
                        dateOfBirth: readCell(row, ['date of birth', 'tanggal lahir', 'birth date']),
                        joinDate: readCell(row, ['join date', 'tanggal join', 'tanggal bergabung']),
                        province: readCell(row, ['province', 'provinsi']),
                        city: readCell(row, ['city', 'kota']),
                        subdistrict: readCell(row, ['subdistrict', 'kecamatan']),
                        village: readCell(row, ['village', 'kelurahan', 'desa']),
                        detailAddress: readCell(row, ['detail address', 'address', 'alamat']),
                        bankName: readCell(row, ['bank', 'bank name', 'nama bank']),
                        accountNumber: readCell(row, ['account number', 'nomor rekening', 'no rekening', 'norek']),
                        accountHolder: readCell(row, ['account holder', 'nama pemilik rekening', 'atas nama']),
                        skills: splitSkills(readCell(row, ['skills', 'skill', 'kompetensi', 'keahlian'])),
                    };

                    await manpowerService.createManpowerOnly(payload);
                    createdCount += 1;
                } catch (err: unknown) {
                    failedCount += 1;
                    const rowNumber = index + 2;
                    firstError ||= `Baris ${rowNumber}: ${getApiErrorMessage(
                        err,
                        err instanceof Error ? err.message : 'Data tidak valid.'
                    )}`;
                }
            }

            if (createdCount > 0) {
                showToast.success(
                    `${createdCount} Manpower / Vendor berhasil diimport${skippedCount > 0 ? ` (${skippedCount} baris dilewati)` : ''}.`
                );
                await loadData();
            }

            if (createdCount === 0 && failedCount === 0) {
                showToast.error('Tidak ada baris valid. Kolom Name wajib diisi.');
            }

            if (failedCount > 0) {
                showToast.error(`${failedCount} baris gagal diimport. ${firstError}`);
            }

            setIsImportModalOpen(false);
            setParsedRows([]);
            setImportFileName('');
        } finally {
            setIsImporting(false);
        }
    };

    return (
        <div className="p-6 space-y-6">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)]">
                {/* Search Bar */}
                <div className="relative w-full min-w-0 sm:max-w-sm lg:max-w-md">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Search by all..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 bg-white"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                {/* Filter Dropdown */}
                <div className="relative" ref={filterDropdownRef}>
                    <button
                        type="button"
                        onClick={() => setIsFilterOpen((prev) => !prev)}
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs"
                        aria-haspopup="true"
                        aria-expanded={isFilterOpen}
                    >
                        <Filter className="w-4 h-4" />
                        <span>Filter</span>
                        {(positionFilter ? 1 : 0) + (skillFilter ? 1 : 0) + (typeFilter ? 1 : 0) > 0 && (
                            <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">
                                {(positionFilter ? 1 : 0) + (skillFilter ? 1 : 0) + (typeFilter ? 1 : 0)}
                            </span>
                        )}
                    </button>

                    {isFilterOpen && (
                        <div className="absolute left-0 top-full mt-2 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 shadow-lg space-y-4 lg:left-auto lg:right-0">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-800">Filter Data</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPositionFilter('');
                                        setSkillFilter('');
                                        setTypeFilter('');
                                        setCurrentPage(1);
                                    }}
                                    className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                                >
                                    Reset
                                </button>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                                    Position
                                </label>
                                <select
                                    value={positionFilter}
                                    onChange={(e) => {
                                        setPositionFilter(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    className="w-full py-2 px-3 text-xs sm:text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 bg-white text-gray-700 cursor-pointer"
                                >
                                    <option value="">All Position</option>
                                    {positionOptions.map((pos) => (
                                        <option key={pos} value={pos}>{pos}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                                    Skill
                                </label>
                                <select
                                    value={skillFilter}
                                    onChange={(e) => {
                                        setSkillFilter(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    className="w-full py-2 px-3 text-xs sm:text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 bg-white text-gray-700 cursor-pointer"
                                >
                                    <option value="">All Skill</option>
                                    {skillOptions.map((sk) => (
                                        <option key={sk} value={sk}>{sk}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                                    Tipe
                                </label>
                                <select
                                    value={typeFilter}
                                    onChange={(e) => {
                                        setTypeFilter(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    className="w-full py-2 px-3 text-xs sm:text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 bg-white text-gray-700 cursor-pointer"
                                >
                                    <option value="">All Tipe</option>
                                    <option value="INDIVIDUAL">Perorangan</option>
                                    <option value="VENDOR">Vendor</option>
                                </select>
                            </div>
                        </div>
                    )}
                </div>

                {/* Button Tambah Manpower */}
                <Button
                    type="button"
                    variant="outline"
                    size="md"
                    leftIcon={<FileSpreadsheet className="w-4 h-4" />}
                    className="px-5 shadow-2xs"
                    onClick={() => setIsImportModalOpen(true)}
                    isLoading={isImporting}
                >
                    Import Excel
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    size="md"
                    leftIcon={<Download className="w-4 h-4" />}
                    className="px-5 shadow-2xs"
                    onClick={handleExportExcel}
                    disabled={filteredEmployees.length === 0}
                >
                    Export Excel
                </Button>
                <Link
                    href="/manpower/new"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0066ff] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold px-5 py-2 rounded-xl transition-colors whitespace-nowrap shadow-2xs"
                >
                    <Plus className="w-4 h-4" />
                    Add Manpower / Vendor
                </Link>
                </div>
            </div>

            {/* Table Section */}
            {loadError ? (
                <ErrorState
                    title="Gagal Memuat Data Karyawan"
                    message="Tidak dapat mengambil daftar karyawan dari server backend. Pastikan server backend sedang aktif."
                    onRetry={loadData}
                    isRetrying={isLoading}
                />
            ) : (
                <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-gray-50/50 border-b border-gray-100 text-xs font-semibold text-gray-500 tracking-wider">
                                    <th className="py-3.5 px-6">Name</th>
                                    <th className="py-3.5 px-6">Status</th>
                                    <th className="py-3.5 px-6">Skill / Kompetensi</th>
                                    <th className="py-3.5 px-6">Position (Internal)</th>
                                    <th className="py-3.5 px-6">Phone Number</th>
                                    <th className="py-3.5 px-6">Email</th>
                                    <th className="py-3.5 px-6 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-sm">
                                {currentData.length > 0 ? (
                                    currentData.map((emp) => (
                                        <tr key={emp.id} className="hover:bg-gray-50/50 transition-colors">
                                            <td className="py-4 px-6 font-medium text-gray-900">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span>{emp.fullName || '-'}</span>
                                                    {emp.type === 'VENDOR' && (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 uppercase">
                                                            Vendor
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-4 px-6">
                                                <span
                                                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${getStatusBadgeStyle(
                                                        emp.employmentStatus
                                                    )}`}
                                                >
                                                    {emp.employmentStatus}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-gray-600">
                                                {emp.skills.length > 0 ? (
                                                    <div className="flex flex-wrap gap-1 max-w-[220px]">
                                                        {emp.skills.map((sk) => (
                                                            <span
                                                                key={sk}
                                                                className="inline-block bg-blue-50 text-blue-600 px-2 py-0.5 rounded text-xs font-medium"
                                                            >
                                                                {sk}
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    '-'
                                                )}
                                            </td>
                                            <td className="py-4 px-6 text-gray-600">{emp.position || '-'}</td>
                                            <td className="py-4 px-6 text-gray-600 whitespace-nowrap">
                                                {emp.phoneNumber || '-'}
                                            </td>
                                            <td className="py-4 px-6 text-gray-600">{emp.email || '-'}</td>
                                            <td className="py-4 px-6">
                                                <div className="flex items-center justify-center gap-3">
                                                    <Link href={`/manpower/${emp.id}`} className="text-blue-500 hover:text-blue-700">
                                                        <Eye className="w-4 h-4" />
                                                    </Link>
                                                    <Link href={`/manpower/${emp.id}/edit`} className="text-amber-500 hover:text-amber-700">
                                                        <Edit className="w-4 h-4" />
                                                    </Link>
                                                    <button
                                                        onClick={() => setEmployeeToDelete({ id: emp.id, name: emp.fullName })}
                                                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                                        title="Hapus Karyawan"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={7} className="text-center py-6 text-gray-400">
                                            {isLoading ? 'Memuat data...' : 'Tidak ada data karyawan ditemukan.'}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-4 border-t border-gray-100 gap-4 text-sm text-gray-500">
                        <div className="flex items-center gap-3">
                            <span>Showing</span>
                            <select
                                value={entriesPerPage}
                                onChange={(e) => {
                                    setEntriesPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="py-1 px-2.5 border border-gray-200 rounded-md bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                            >
                                <option value={5}>5</option>
                                <option value={10}>10</option>
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                            </select>
                            <span>
                                entries ({totalEntries > 0 ? startIndex + 1 : 0} to {endIndex} of {totalEntries})
                            </span>
                        </div>

                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                                disabled={currentPage === 1}
                                className="p-1.5 border border-gray-200 rounded-md hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="px-3 text-xs font-semibold text-gray-700">
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                                disabled={currentPage === totalPages}
                                className="p-1.5 border border-gray-200 rounded-md hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* IMPORT EXCEL MODAL */}
            <Modal
                isOpen={isImportModalOpen}
                onClose={() => {
                    if (isImporting) return;
                    setIsImportModalOpen(false);
                    setParsedRows([]);
                    setImportFileName('');
                }}
                title="Import Data Manpower / Vendor (Excel)"
                maxWidth="md"
            >
                <div className="space-y-4">
                    <p className="text-xs text-slate-600 leading-relaxed">
                        Unggah file Excel (
                        <code className="px-1 py-0.5 bg-slate-100 rounded">.xlsx</code> /{' '}
                        <code className="px-1 py-0.5 bg-slate-100 rounded">.xls</code> /{' '}
                        <code className="px-1 py-0.5 bg-slate-100 rounded">.csv</code>
                        ) dengan kolom <strong>Name</strong>, <strong>Position</strong>,{' '}
                        <strong>Employment Status</strong>, <strong>Type</strong>,{' '}
                        <strong>Skills</strong>, <strong>Email</strong>, <strong>Phone</strong>, dan data lainnya.
                        Kolom <strong>Name</strong> wajib diisi. <strong>Type</strong> bisa Perorangan atau Vendor.
                    </p>

                    <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-xs font-medium text-slate-700">Belum punya format Excel?</span>
                        <button
                            type="button"
                            onClick={downloadManpowerImportTemplate}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Template</span>
                        </button>
                    </div>

                    <input
                        ref={importFileRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={handleImportFileChange}
                        className="hidden"
                    />

                    <button
                        type="button"
                        onClick={() => importFileRef.current?.click()}
                        className="w-full flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 hover:border-primary rounded-xl bg-white hover:bg-slate-50/50 transition-colors cursor-pointer"
                    >
                        <Upload className="w-7 h-7 text-primary mb-2" />
                        <span className="text-xs sm:text-sm font-semibold text-slate-700">
                            {importFileName || 'Pilih File Excel dari Komputer'}
                        </span>
                        <span className="text-[11px] text-slate-400 mt-1">
                            {parsedRows.length > 0
                                ? `${parsedRows.length} baris siap diimport`
                                : 'Mendukung format .xlsx, .xls, .csv'}
                        </span>
                    </button>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isImporting}
                            onClick={() => {
                                setIsImportModalOpen(false);
                                setParsedRows([]);
                                setImportFileName('');
                            }}
                        >
                            Batal
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            isLoading={isImporting}
                            disabled={parsedRows.length === 0 || isImporting}
                            onClick={handleExecuteImport}
                        >
                            {isImporting
                                ? 'Mengimport...'
                                : `Import ${parsedRows.length > 0 ? `(${parsedRows.length})` : ''}`}
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* CONFIRM DELETE MODAL */}
            <ConfirmModal
                isOpen={!!employeeToDelete}
                onClose={() => setEmployeeToDelete(null)}
                onConfirm={handleConfirmDelete}
                title="Hapus Karyawan"
                message={`Apakah Anda yakin ingin menghapus data karyawan "${employeeToDelete?.name}"? Tindakan ini tidak dapat dibatalkan.`}
                confirmText="Hapus"
                cancelText="Batal"
                isLoading={isDeleting}
            />
        </div>
    );
}
