'use client';

import React, { useState, useEffect, useCallback, useMemo, startTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Project, ProjectCategory } from '@/types/project';
import projectService, { GetProjectsParams } from '@/lib/services/projectService';
import { userService } from '@/lib/services/userService';
import { User } from '@/types/user';
import Select from '@/components/ui/Select';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/shared/ConfirmModal';
import EmptyState from '@/components/shared/EmptyState';
import ErrorState from '@/components/shared/ErrorState';
import { showToast } from '@/components/ui/Toast';
import { formatDateID } from '@/lib/utils';
import { Eye, Pencil, Trash2, Plus, Search, Loader2, ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';

const formatRupiah = (val: number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val || 0);
};

const formatEventDate = (start?: string, end?: string) => {
  if (!start) return '-';
  return formatDateID(start);
};

const getEventDateFull = (start?: string, end?: string) => {
  if (!start) return '-';
  if (!end || start === end) return formatDateID(start);
  return `${formatDateID(start)} s/d ${formatDateID(end)}`;
};

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Category' },
  { value: 'Event', label: 'Event' },
  { value: 'Corporate Video', label: 'Corporate Video' },
  { value: 'Film Production', label: 'Film Production' },
  { value: 'Content Video/Marketing', label: 'Content Video/Marketing' },
  { value: 'Wedding', label: 'Wedding' },
];

const ALL_PM_OPTION = { value: 'ALL', label: 'All Project Manager' };

type ProjectFilters = Omit<GetProjectsParams, 'page' | 'limit'>;

async function fetchAllProjectsForGrouping(params: ProjectFilters) {
  const pageSize = 100;
  const projectManagerFilter =
    params.projectManagerId && params.projectManagerId !== 'ALL' ? params.projectManagerId : undefined;
  const requestParams = { ...params, projectManagerId: 'ALL' };

  const firstPage = await projectService.getProjects({
    ...requestParams,
    page: 1,
    limit: pageSize,
  });

  let list = [...firstPage.data];
  const totalPages = Math.max(1, Math.ceil(firstPage.total / pageSize));

  if (totalPages > 1) {
    const remainingPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, index) =>
        projectService.getProjects({
          ...requestParams,
          page: index + 2,
          limit: pageSize,
        })
      )
    );
    remainingPages.forEach((pageResult) => {
      list.push(...pageResult.data);
    });
  }

  if (projectManagerFilter) {
    list = list.filter(
      (project) =>
        project.projectManagerId === projectManagerFilter ||
        project.projectManagerName?.toLowerCase() === projectManagerFilter.toLowerCase()
    );
  }

  return { data: list, total: list.length };
}

export default function ListProjectPage() {
  const router = useRouter();
  const { role } = useAuth();

  const isFinancialRole = role === 'DIREKTUR' || role === 'FINANCE' || role === 'SALES';

  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);

  // Filters state
  const [search, setSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedPM, setSelectedPM] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [groupByMonth, setGroupByMonth] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(10);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [pmOptions, setPmOptions] = useState<{ value: string; label: string }[]>([
    ALL_PM_OPTION,
  ]);

  useEffect(() => {
    if (!isFinancialRole) return;

    let isMounted = true;

    userService
      .getProjectManagers()
      .then((managers: User[]) => {
        if (!isMounted) return;
        setPmOptions([
          ALL_PM_OPTION,
          ...managers.map((pm) => ({ value: pm.id, label: pm.name })),
        ]);
      })
      .catch(() => {
        // Biarkan hanya opsi "All" jika daftar PM gagal dimuat.
      });

    return () => {
      isMounted = false;
    };
  }, [isFinancialRole]);

  const fetchProjects = useCallback(() => {
    let parsedYear: number | undefined;
    let parsedMonth: number | undefined;
    if (selectedMonth !== 'ALL') {
      const [y, m] = selectedMonth.split('-').map(Number);
      if (y && m) {
        parsedYear = y;
        parsedMonth = m;
      }
    }

    const filters: ProjectFilters = {
      search,
      category: selectedCategory as ProjectCategory | 'ALL',
      projectManagerId: selectedPM,
      year: parsedYear,
      month: parsedMonth,
      dateField: parsedYear ? 'startDate' : undefined,
    };

    const request = groupByMonth
      ? fetchAllProjectsForGrouping(filters)
      : projectService.getProjects({
          ...filters,
          page,
          limit,
        });

    request
      .then((res) => {
        startTransition(() => {
          setProjects(res.data);
          setTotal(res.total);
          setLoadError(false);
          setIsLoading(false);
        });
      })
      .catch(() => {
        startTransition(() => {
          setIsLoading(false);
          setLoadError(true);
        });
        showToast.error('Gagal mengambil daftar proyek.');
      });
  }, [search, selectedCategory, selectedPM, selectedMonth, groupByMonth, page, limit]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const getProjectMonthKey = (proj: Project) => {
    const raw = proj.startDate || proj.projectStarts || proj.createdAt;
    if (!raw) return 'UNKNOWN';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return 'UNKNOWN';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  };

  const formatMonthLabel = (key: string) => {
    if (key === 'UNKNOWN') return 'Tanpa Tanggal';
    const [year, month] = key.split('-').map(Number);
    if (!year || !month) return key;
    return new Date(year, month - 1, 1).toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });
  };

  const monthOptions = useMemo(() => {
    const keySet = new Set<string>(
      projects.map(getProjectMonthKey).filter((k) => k !== 'UNKNOWN')
    );
    const now = new Date();
    for (let offset = -12; offset <= 6; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      keySet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const keys = Array.from(keySet).sort((a, b) => b.localeCompare(a));
    return [
      { value: 'ALL', label: 'All Months' },
      ...keys.map((k) => ({ value: k, label: formatMonthLabel(k) })),
    ];
  }, [projects]);

  const displayedProjects = projects;

  const groupedProjects = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const proj of displayedProjects) {
      const key = getProjectMonthKey(proj);
      const list = map.get(key) || [];
      list.push(proj);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === 'UNKNOWN') return 1;
      if (b === 'UNKNOWN') return -1;
      return b.localeCompare(a);
    });
  }, [displayedProjects]);

  const handleDeleteConfirm = async () => {
    if (!deleteId) return;
    setIsDeleting(true);
    try {
      await projectService.deleteProject(deleteId);
      showToast.success('Proyek berhasil dihapus.');
      setDeleteId(null);
      fetchProjects();
    } catch {
      showToast.error('Gagal menghapus proyek.');
    } finally {
      setIsDeleting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="default">DRAFT</Badge>;
      case 'COMPLETED':
      case 'DONE':
        return <Badge variant="success">DONE</Badge>;
      case 'IN_PROGRESS':
        return <Badge variant="warning">ON PROGRESS</Badge>;
      default:
        return <Badge variant="info">NEW</Badge>;
    }
  };

  const getCategoryBadgeVariant = (cat?: string) => {
    switch (cat) {
      case 'Event':
        return 'primary';
      case 'Corporate Video':
        return 'success';
      case 'Film Production':
        return 'warning';
      case 'Content Video/Marketing':
        return 'accent';
      case 'Wedding':
        return 'danger';
      default:
        return 'default';
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-6">
        <div className="flex flex-row flex-nowrap items-center justify-between gap-3">
          <div className="relative w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by project..."
              className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:border-primary transition-colors"
            />
          </div>

          <div className="flex flex-row flex-nowrap items-center gap-2 w-auto shrink-0 justify-end">
            <div className="w-36 shrink-0">
              <Select
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setPage(1);
                }}
                options={CATEGORY_OPTIONS}
                className="py-2 text-xs bg-white border-slate-200 rounded-xl font-medium"
              />
            </div>

            {isFinancialRole && (
              <div className="w-44 shrink-0">
                <Select
                  value={selectedPM}
                  onChange={(e) => {
                    setSelectedPM(e.target.value);
                    setPage(1);
                  }}
                  options={pmOptions}
                  className="py-2 text-xs bg-white border-slate-200 rounded-xl font-medium"
                />
              </div>
            )}

            <div className="w-40 shrink-0">
              <Select
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setPage(1);
                }}
                options={monthOptions}
                className="py-2 text-xs bg-white border-slate-200 rounded-xl font-medium"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setGroupByMonth((prev) => !prev);
                setPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                groupByMonth
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>Group per Bulan</span>
            </button>

            {isFinancialRole && (
              <Link href="/projects/new" className="shrink-0">
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Plus className="w-4 h-4" />}
                  className="px-3.5"
                >
                  Add Project
                </Button>
              </Link>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-primary mr-2" />
            <span className="text-sm font-medium">Memuat data proyek...</span>
          </div>
        ) : loadError ? (
          <ErrorState
            title="Gagal Memuat Daftar Proyek"
            message="Tidak dapat mengambil daftar proyek dari server backend. Pastikan server backend sedang aktif."
            onRetry={fetchProjects}
            isRetrying={isLoading}
          />
        ) : displayedProjects.length === 0 ? (
          <EmptyState
            title="Tidak Ada Proyek Ditemukan"
            message="Coba ubah kata kunci pencarian atau filter yang digunakan."
          />
        ) : groupByMonth ? (
          <div className="space-y-6">
            {groupedProjects.map(([monthKey, monthProjects]) => (
              <div key={monthKey} className="border border-slate-200/80 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200/80">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-primary" />
                    <h3 className="text-xs sm:text-sm font-bold text-slate-800">
                      {formatMonthLabel(monthKey)}
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
                    {monthProjects.length} Project
                  </span>
                </div>
                <div className="hidden md:block w-full overflow-hidden">
                  <table className="w-full table-fixed text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-semibold text-slate-800 bg-white">
                        <th className="py-3 pl-4 pr-2 text-left w-[26%]">Project Name</th>
                        <th className="py-3 px-2 text-center w-[15%]">Category</th>
                        <th className="py-3 px-2 text-center w-[15%]">Project Manager</th>
                        {isFinancialRole && (
                          <th className="py-3 px-2 text-center w-[15%]">Contract Value</th>
                        )}
                        <th className="py-3 px-2 text-center w-[13%]">Event Date</th>
                        <th className="py-3 px-2 text-center w-[10%]">Status</th>
                        <th className="py-3 pl-2 pr-4 text-center w-[6%] min-w-[75px]">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                      {monthProjects.map((proj) => (
                        <tr key={proj.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 pl-4 pr-2 text-left">
                            <Link
                              href={`/projects/${proj.id}`}
                              className="font-semibold text-slate-800 hover:text-primary transition-colors block truncate"
                              title={proj.name}
                            >
                              {proj.name}
                            </Link>
                          </td>
                          <td className="py-3.5 px-2 text-center">
                            <Badge
                              variant={getCategoryBadgeVariant(proj.category)}
                              size="sm"
                              className="whitespace-nowrap uppercase tracking-wider text-[11px] font-bold"
                            >
                              {proj.category || 'Event'}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-2 text-center font-medium text-slate-600">
                            <span className="block truncate" title={proj.projectManagerName || '-'}>
                              {proj.projectManagerName || '-'}
                            </span>
                          </td>
                          {isFinancialRole && (
                            <td className="py-3.5 px-2 text-center text-slate-800 font-semibold whitespace-nowrap">
                              {formatRupiah(proj.budget || 0)}
                            </td>
                          )}
                          <td
                            className="py-3.5 px-2 text-center text-slate-600 font-medium whitespace-nowrap"
                            title={getEventDateFull(proj.startDate, proj.endDate)}
                          >
                            {formatEventDate(proj.startDate, proj.endDate)}
                          </td>
                          <td className="py-3.5 px-2 text-center">{getStatusBadge(proj.status)}</td>
                          <td className="py-3.5 pl-2 pr-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Link
                                href={`/projects/${proj.id}`}
                                className="p-1 rounded-lg text-blue-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="View Detail"
                              >
                                <Eye className="w-4 h-4" />
                              </Link>
                              {isFinancialRole && proj.status !== 'DONE' && proj.status !== 'COMPLETED' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => router.push(`/projects/${proj.id}/edit`)}
                                    className="p-1 rounded-lg text-amber-500 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                                    title="Edit Project"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteId(proj.id)}
                                    className="p-1 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Delete Project"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="block md:hidden divide-y divide-slate-100 p-3 space-y-3">
                  {monthProjects.map((proj) => (
                    <div key={proj.id} className="p-4 rounded-xl bg-white space-y-3 border border-slate-100 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-semibold text-sm text-slate-900 leading-snug">{proj.name}</span>
                        <div className="shrink-0">{getStatusBadge(proj.status)}</div>
                      </div>
                      <div className="flex flex-col gap-1 text-xs text-slate-500">
                        <div className="flex justify-between items-center py-1">
                          <span>Category:</span>
                          <Badge variant={getCategoryBadgeVariant(proj.category)} size="sm">
                            {proj.category || 'Event'}
                          </Badge>
                        </div>
                        <div>PM: <span className="font-medium text-slate-700">{proj.projectManagerName || '-'}</span></div>
                        <div>Date: <span className="text-slate-700">{formatEventDate(proj.startDate, proj.endDate)}</span></div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-50">
                        {isFinancialRole ? (
                          <span>Value: <strong className="text-slate-800 text-[13px] ml-1">{formatRupiah(proj.budget || 0)}</strong></span>
                        ) : (
                          <span />
                        )}
                        <Link
                          href={`/projects/${proj.id}`}
                          className="p-1.5 rounded-lg text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors"
                          title="View Detail"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* 1. TAMPILAN DESKTOP (TABLE) */}
            <div className="hidden md:block w-full overflow-hidden">
              <table className="w-full table-fixed text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-800 bg-white">
                    <th className="py-3.5 pl-4 pr-2 text-left w-[26%]">Project Name</th>
                    <th className="py-3.5 px-2 text-center w-[15%]">Category</th>
                    <th className="py-3.5 px-2 text-center w-[15%]">Project Manager</th>
                    {isFinancialRole && (
                      <th className="py-3.5 px-2 text-center w-[15%]">Contract Value</th>
                    )}
                    <th className="py-3.5 px-2 text-center w-[13%]">Event Date</th>
                    <th className="py-3.5 px-2 text-center w-[10%]">Status</th>
                    <th className="py-3.5 pl-2 pr-4 text-center w-[6%] min-w-[75px]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                  {displayedProjects.map((proj) => (
                    <tr key={proj.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 pl-4 pr-2 text-left">
                        <Link
                          href={`/projects/${proj.id}`}
                          className="font-semibold text-slate-800 hover:text-primary transition-colors block truncate"
                          title={proj.name}
                        >
                          {proj.name}
                        </Link>
                      </td>
                      <td className="py-3.5 px-2 text-center">
                        <Badge
                          variant={getCategoryBadgeVariant(proj.category)}
                          size="sm"
                          className="whitespace-nowrap uppercase tracking-wider text-[11px] font-bold"
                        >
                          {proj.category || 'Event'}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-2 text-center font-medium text-slate-600">
                        <span className="block truncate" title={proj.projectManagerName || '-'}>
                          {proj.projectManagerName || '-'}
                        </span>
                      </td>
                      {isFinancialRole && (
                        <td className="py-3.5 px-2 text-center text-slate-800 font-semibold whitespace-nowrap">
                          {formatRupiah(proj.budget || 0)}
                        </td>
                      )}
                      <td
                        className="py-3.5 px-2 text-center text-slate-600 font-medium whitespace-nowrap"
                        title={getEventDateFull(proj.startDate, proj.endDate)}
                      >
                        {formatEventDate(proj.startDate, proj.endDate)}
                      </td>
                      <td className="py-3.5 px-2 text-center">{getStatusBadge(proj.status)}</td>
                      <td className="py-3.5 pl-2 pr-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Link
                            href={`/projects/${proj.id}`}
                            className="p-1 rounded-lg text-blue-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="View Detail"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                          {isFinancialRole && proj.status !== 'DONE' && proj.status !== 'COMPLETED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => router.push(`/projects/${proj.id}/edit`)}
                                className="p-1 rounded-lg text-amber-500 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                                title="Edit Project"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteId(proj.id)}
                                className="p-1 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Delete Project"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 2. TAMPILAN MOBILE (CARD VIEW) */}
            <div className="block md:hidden divide-y divide-slate-100 -mx-2 px-2">
              {displayedProjects.map((proj) => (
                <div key={proj.id} className="p-4 rounded-xl bg-white space-y-3 border border-slate-100 my-3 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-sm text-slate-900 leading-snug">{proj.name}</span>
                    <div className="shrink-0">{getStatusBadge(proj.status)}</div>
                  </div>
                  <div className="flex flex-col gap-1 text-xs text-slate-500">
                    <div className="flex justify-between items-center py-1">
                      <span>Category:</span>
                      <Badge variant={getCategoryBadgeVariant(proj.category)} size="sm">
                        {proj.category || 'Event'}
                      </Badge>
                    </div>
                    <div>PM: <span className="font-medium text-slate-700">{proj.projectManagerName || '-'}</span></div>
                    <div>Date: <span className="text-slate-700">{formatEventDate(proj.startDate, proj.endDate)}</span></div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-50">
                    {isFinancialRole ? (
                      <span>Value: <strong className="text-slate-800 text-[13px] ml-1">{formatRupiah(proj.budget || 0)}</strong></span>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/projects/${proj.id}`}
                        className="p-1.5 rounded-lg text-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors"
                        title="View Detail"
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      {isFinancialRole && proj.status !== 'DONE' && proj.status !== 'COMPLETED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => router.push(`/projects/${proj.id}/edit`)}
                            className="p-1.5 rounded-lg text-amber-500 bg-amber-50 hover:bg-amber-100 transition-colors"
                            title="Edit Project"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteId(proj.id)}
                            className="p-1.5 rounded-lg text-rose-500 bg-rose-50 hover:bg-rose-100 transition-colors"
                            title="Delete Project"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
          <div>
            Showing <span className="font-semibold text-slate-700">{projects.length > 0 ? (page - 1) * limit + 1 : 0}</span> to{' '}
            <span className="font-semibold text-slate-700">{Math.min(page * limit, total)}</span> out of{' '}
            <span className="font-semibold text-slate-700">{total}</span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline">Show</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-bold focus:outline-hidden cursor-pointer"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
              <span>data per page</span>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto mt-2 sm:mt-0">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                title="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page * limit >= total}
                onClick={() => setPage((p) => p + 1)}
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                title="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDeleteConfirm}
        isLoading={isDeleting}
      />
    </div>
  );
}