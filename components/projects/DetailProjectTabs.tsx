'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { Project, ProjectCostItem, ProjectLink, ProjectTask, PaymentHistoryItem } from '@/types/project';
import { Role } from '@/types/user';
import Tabs from '@/components/ui/Tabs';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Badge from '@/components/ui/Badge';
import LineItemTable from '@/components/shared/LineItemTable';
import EmptyState from '@/components/shared/EmptyState';
import RichTextEditor from '@/components/shared/RichTextEditor';
import AddCostItemModal from '@/components/projects/AddCostItemModal';
import AddQuotationItemModal from '@/components/projects/AddQuotationItemModal';
import AddInvoiceItemModal from '@/components/projects/AddInvoiceItemModal';
import AddTaskModal from '@/components/projects/AddTaskModal';
import AddPaymentModal from '@/components/projects/AddPaymentModal';
import ConfirmModal from '@/components/shared/ConfirmModal';
import { showToast } from '@/components/ui/Toast';
import projectService from '@/lib/services/projectService';
import { userService } from '@/lib/services/userService';
import { projectWorkflowService, ProjectAttachmentItem } from '@/lib/services/projectWorkflowService';
import { invoiceSettingService } from '@/lib/services/invoiceSettingService';
import DatePickerInput from '@/components/ui/DatePickerInput';
import { isValidUrl, normalizeUrl, formatNominal, parseNominal } from '@/lib/utils';
import {
  ExternalLink,
  Plus,
  Trash2,
  Pencil,
  CheckCircle2,
  Calendar as CalendarIcon,
  Download,
  Upload,
  Clock,
  AlertTriangle,
  Lock,
  Loader2,
  FileText,
} from 'lucide-react';

const formatRupiah = (val: number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val || 0);
};

const formatRupiahNoSpace = (val: number) => {
  return `Rp${(val || 0).toLocaleString('id-ID')}`;
};

type InvoiceDpWorkflow = 'SINGLE' | 'FIRST_DP' | 'SECOND_REMAINING';

const formatRupiahWithSpace = (val: number) => {
  return `Rp ${(val || 0).toLocaleString('id-ID')}`;
};

const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDateID = (dateStr?: string) => {
  if (!dateStr) return '-';
  const cleanStr = String(dateStr).trim();
  const dateOnly = cleanStr.includes('T') ? cleanStr.split('T')[0] : cleanStr;
  const parts = dateOnly.split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
      const date = new Date(year, month, day);
      return date.toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
    }
  }
  const parsed = new Date(cleanStr);
  if (!isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }
  return cleanStr;
};

const isTaskOverdue = (dateStr?: string) => {
  if (!dateStr) return false;
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const today = new Date().toISOString().split('T')[0];
  return clean < today;
};

const formatEventDate = (start?: string, end?: string) => {
  if (!start) return '-';
  if (!end || start === end) return formatDateID(start);
  return `${formatDateID(start)} s/d ${formatDateID(end)}`;
};

const paymentSubTabOptions = [
  { id: 'cost', label: 'Production Cost' },
  { id: 'quotation', label: 'Quotation' },
  { id: 'invoice', label: 'Invoice' },
];

interface DetailProjectTabsProps {
  project: Project;
  role: Role | null;
  onTabChange?: (tab: string) => void;
}

export const DetailProjectTabs: React.FC<DetailProjectTabsProps> = ({ project, role, onTabChange }) => {
  const isProduksi = role === 'PRODUKSI';
  const isPM = role === 'PROJECT_MANAGER';
  const isSales = role === 'SALES';
  const isFinancialRole = role === 'DIREKTUR' || role === 'FINANCE' || role === 'SALES';

  const isProjectDone = project.status === 'DONE' || project.status === 'COMPLETED';

  const canManageTasks =
    !isProjectDone && (role === 'PROJECT_MANAGER' || role === 'FINANCE' || role === 'DIREKTUR' || role === 'SALES');
  const canUpdateTaskProgress =
    !isProjectDone && (role === 'PROJECT_MANAGER' || role === 'PRODUKSI' || role === 'DIREKTUR');
  const canRecordPayment = !isProjectDone && (role === 'FINANCE' || role === 'DIREKTUR' || role === 'SALES');
  const canManageProductionCost =
    !isProjectDone && (role === 'PROJECT_MANAGER' || role === 'FINANCE' || role === 'DIREKTUR' || role === 'SALES');
  const canCreateInvoice = !isProjectDone && (role === 'FINANCE' || role === 'DIREKTUR' || role === 'SALES');
  const canManageLinks =
    !isProjectDone && (role === 'PROJECT_MANAGER' || role === 'FINANCE' || role === 'DIREKTUR' || role === 'SALES' || role === 'PRODUKSI');

  // Determine Tab List per Role
  const mainTabOptions = React.useMemo(() => {
    if (isFinancialRole) {
      return [
        { id: 'info', label: 'Project Information' },
        { id: 'payment', label: 'Payment Status' },
        { id: 'task', label: 'Production Task' },
      ];
    }
    if (isPM) {
      return [
        { id: 'info', label: 'Project Information' },
        { id: 'production_cost', label: 'Production Cost' },
        { id: 'task', label: 'Production Task' },
      ];
    }
    // PRODUKSI (Production Team) -> ONLY 2 TABS
    return [
      { id: 'info', label: 'Project Information' },
      { id: 'task', label: 'Production Task' },
    ];
  }, [isFinancialRole, isPM]);

  const searchParams = useSearchParams();
  const paramTab = searchParams.get('tab');
  const paramSubtab = searchParams.get('subtab');

  const [activeMainTab, setActiveMainTab] = useState<string>(() => {
    if (paramTab && ['info', 'payment', 'production_cost', 'task'].includes(paramTab)) {
      return paramTab;
    }
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem(`makromedia_project_${project.id}_tab`);
        if (stored && ['info', 'payment', 'production_cost', 'task'].includes(stored)) {
          return stored;
        }
      } catch {
        // ignore
      }
    }
    return mainTabOptions[0].id;
  });

  // SubTab state inside Payment Status (for DIREKTUR, SALES, FINANCE)
  const [activePaymentSubTab, setActivePaymentSubTab] = useState<'cost' | 'quotation' | 'invoice'>(() => {
    if (paramSubtab && ['cost', 'quotation', 'invoice'].includes(paramSubtab)) {
      return paramSubtab as 'cost' | 'quotation' | 'invoice';
    }
    return 'cost';
  });

  const updateUrlTab = (tab: string, subtab?: string) => {
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(`makromedia_project_${project.id}_tab`, tab);
      } catch {
        // ignore
      }
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      if (subtab) {
        url.searchParams.set('subtab', subtab);
      } else if (tab !== 'payment') {
        url.searchParams.delete('subtab');
      }
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  };

  const handleSelectMainTab = (tabId: string) => {
    setActiveMainTab(tabId);
    onTabChange?.(tabId);
    updateUrlTab(tabId, tabId === 'payment' ? activePaymentSubTab : undefined);
  };

  const handleSelectPaymentSubTab = (subtab: 'cost' | 'quotation' | 'invoice') => {
    setActivePaymentSubTab(subtab);
    updateUrlTab('payment', subtab);
  };

  const [assigneeOptions, setAssigneeOptions] = useState<Array<{ id: string; name: string; role?: string }>>([]);
  const [isLoadingAssignees, setIsLoadingAssignees] = useState(!isProduksi);
  const [isLoadingLinks, setIsLoadingLinks] = useState(true);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [isLoadingCosts, setIsLoadingCosts] = useState(!isProduksi);
  const [isLoadingPayments, setIsLoadingPayments] = useState(isFinancialRole);
  const [isLoadingInvoiceSetting, setIsLoadingInvoiceSetting] = useState(isFinancialRole);
  const [isDeletingLinkId, setIsDeletingLinkId] = useState<string | null>(null);
  const [isTogglingTaskId, setIsTogglingTaskId] = useState<string | null>(null);
  const [isDeletingTask, setIsDeletingTask] = useState(false);
  const [isDeletingCostItem, setIsDeletingCostItem] = useState(false);

  useEffect(() => {
    if (isProduksi) return;
    let isMounted = true;
    userService.getProductionTeam().then((users) => {
      if (isMounted && Array.isArray(users)) {
        const produksiOnly = users.filter((u) => !u.role || u.role === 'PRODUKSI');
        setAssigneeOptions(
          produksiOnly.map((u) => ({
            id: u.id,
            name: u.name,
            role: u.role,
          }))
        );
      }
    }).catch((error) => {
      showToast.error(error instanceof Error ? error.message : 'Gagal memuat daftar PIC task.');
    }).finally(() => {
      if (isMounted) setIsLoadingAssignees(false);
    });
    return () => { isMounted = false; };
  }, [isProduksi]);

  const [isAddCostModalOpen, setIsAddCostModalOpen] = useState<boolean>(false);
  const [editingCostItem, setEditingCostItem] = useState<ProjectCostItem | null>(null);
  const [deleteCostItemId, setDeleteCostItemId] = useState<string | null>(null);

  const [isAddQuotationModalOpen, setIsAddQuotationModalOpen] = useState<boolean>(false);
  const [editingQuotationItem, setEditingQuotationItem] = useState<ProjectCostItem | null>(null);
  const [deleteQuotationItemId, setDeleteQuotationItemId] = useState<string | null>(null);

  const [isAddInvoiceModalOpen, setIsAddInvoiceModalOpen] = useState<boolean>(false);
  const [editingInvoiceItem, setEditingInvoiceItem] = useState<ProjectCostItem | null>(null);
  const [deleteInvoiceItemId, setDeleteInvoiceItemId] = useState<string | null>(null);
  const [isConfirmImportOpen, setIsConfirmImportOpen] = useState<boolean>(false);

  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null);
  const [deleteTaskId, setDeleteTaskId] = useState<string | null>(null);

  const [isAddPaymentModalOpen, setIsAddPaymentModalOpen] = useState<boolean>(false);
  const [editingPayment, setEditingPayment] = useState<PaymentHistoryItem | null>(null);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);

  const [quotationPersisted, setQuotationPersisted] = useState(
    Boolean(project.quotationItems?.length)
  );
  const [invoicePersisted, setInvoicePersisted] = useState(
    Boolean(project.invoiceItems?.length)
  );
  const [quotationDiscount, setQuotationDiscount] = useState<number>(0);
  const [quotationDiscountType, setQuotationDiscountType] = useState<'PERCENT' | 'NOMINAL'>('NOMINAL');
  const [quotationPph, setQuotationPph] = useState<number>(() =>
    invoiceSettingService.getSetting().pphPercent
  );
  const [isUpdatingQuotation, setIsUpdatingQuotation] = useState<boolean>(false);

  const [invoiceDiscount, setInvoiceDiscount] = useState<number>(0);
  const [invoiceDiscountType, setInvoiceDiscountType] = useState<'PERCENT' | 'NOMINAL'>('NOMINAL');

  const [invoiceSetting, setInvoiceSetting] = useState(() => invoiceSettingService.getSetting());
  const [invoicePph, setInvoicePph] = useState<number>(() => invoiceSettingService.getSetting().pphPercent);
  const [invoicePphCustomized, setInvoicePphCustomized] = useState<boolean>(false);
  const [invoiceTerms, setInvoiceTerms] = useState<string[]>(() => invoiceSettingService.getSetting().termsOfCondition || []);
  const [invoiceTermsCustomized, setInvoiceTermsCustomized] = useState<boolean>(false);

  useEffect(() => {
    if (!isFinancialRole) return;
    let isMounted = true;
    invoiceSettingService
      .fetchFromBackend()
      .then((fresh) => {
        if (isMounted && fresh) {
          setInvoiceSetting(fresh);
          if (!invoicePphCustomized) {
            setInvoicePph(fresh.pphPercent);
          }
          if (!invoiceTermsCustomized) {
            setInvoiceTerms(fresh.termsOfCondition || []);
          }
        }
      })
      .catch((error) => {
        showToast.error(error instanceof Error ? error.message : 'Gagal memuat pengaturan invoice.');
      })
      .finally(() => {
        if (isMounted) setIsLoadingInvoiceSetting(false);
      });

    const handleSettingUpdate = () => {
      if (isMounted) setInvoiceSetting(invoiceSettingService.getSetting());
    };
    window.addEventListener('makromedia:invoice-setting-updated', handleSettingUpdate);
    window.addEventListener('storage', handleSettingUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('makromedia:invoice-setting-updated', handleSettingUpdate);
      window.removeEventListener('storage', handleSettingUpdate);
    };
  }, [isFinancialRole]);

  const [invoiceDueDate, setInvoiceDueDate] = useState<string>('');
  const [invoiceDownPayment, setInvoiceDownPayment] = useState<number>(() =>
    (project.paymentHistory || []).reduce((acc, p) => acc + (p.amount || 0), 0)
  );
  const [invoicePaymentTermLabel, setInvoicePaymentTermLabel] = useState<string>('');
  const [invoiceDpWorkflow, setInvoiceDpWorkflow] = useState<InvoiceDpWorkflow>('SINGLE');

  const [isUpdatingInvoice, setIsUpdatingInvoice] = useState<boolean>(false);

  // Tax values live in React state and are sent to the backend with the document.
  const saveTaxState = (
    _qDisc?: number,
    _qPph?: number,
    _invDisc?: number,
    _invPph?: number,
    _invDueDate?: string
  ) => {};

  const [generalBrief, setGeneralBrief] = useState<string>(project.generalBrief || '');

  // Tasks (sumber: data project; kosong jika project belum punya task)
  const [tasks, setTasks] = useState<ProjectTask[]>(() => project.tasks || []);

  const [costItems, setCostItems] = useState<ProjectCostItem[]>(project.costItems || []);
  const [quotationItems, setQuotationItems] = useState<ProjectCostItem[]>(
    project.quotationItems ?? []
  );
  const [invoiceItems, setInvoiceItems] = useState<ProjectCostItem[]>(
    project.invoiceItems ?? []
  );

  const [deliverablesLinkState, setDeliverablesLinkState] = useState<string>(
    project.deliverablesLink || ''
  );
  const [isEditingDeliverables, setIsEditingDeliverables] = useState(false);
  const [deliverablesInput, setDeliverablesInput] = useState('');
  const [isSavingDeliverables, setIsSavingDeliverables] = useState(false);

  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>(project.paymentHistory || []);
  const [projectLinks, setProjectLinks] = useState<ProjectLink[]>(() => project.additionalLinks || []);

  // Document Attachments (PDF / Excel / Word / CSV / TXT)
  const canManageAttachments =
    !isProjectDone && (role === 'SALES' || role === 'FINANCE' || role === 'DIREKTUR' || role === 'PROJECT_MANAGER');
  const [attachments, setAttachments] = useState<ProjectAttachmentItem[]>([]);
  const [isLoadingAttachments, setIsLoadingAttachments] = useState<boolean>(false);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState<boolean>(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<string | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isMounted = true;
    projectWorkflowService
      .getAttachments(project.id)
      .then((list) => {
        if (isMounted) setAttachments(list);
      })
      .catch(() => {
        // Silent fallback if backend hasn't synced attachments yet
      })
      .finally(() => {
        if (isMounted) setIsLoadingAttachments(false);
      });
    return () => {
      isMounted = false;
    };
  }, [project.id]);

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 10 * 1024 * 1024) {
      showToast.error('Ukuran file maksimal 10 MB.');
      return;
    }
    setIsUploadingAttachment(true);
    try {
      const uploaded = await projectWorkflowService.uploadAttachment(project.id, file);
      setAttachments((prev) => [uploaded, ...prev]);
      showToast.success(`File "${file.name}" berhasil diunggah.`);
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { message?: string | string[] } } })?.response;
      if (resp?.status === 404) {
        showToast.error('Fitur upload lampiran belum tersedia di server backend (404).');
      } else {
        const apiMsg = resp?.data?.message;
        const msg = Array.isArray(apiMsg) ? apiMsg.join(', ') : apiMsg;
        showToast.error(msg || 'Gagal mengunggah lampiran dokumen.');
      }
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const handleDownloadAttachment = async (att: ProjectAttachmentItem) => {
    try {
      await projectWorkflowService.downloadAttachment(project.id, att.id, att.fileName);
    } catch {
      showToast.error(`Gagal mengunduh "${att.fileName}".`);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    setDeletingAttachmentId(attachmentId);
    try {
      await projectWorkflowService.deleteAttachment(project.id, attachmentId);
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      showToast.success('Lampiran berhasil dihapus.');
    } catch {
      showToast.error('Gagal menghapus lampiran.');
    } finally {
      setDeletingAttachmentId(null);
    }
  };
  const [isAddLinkOpen, setIsAddLinkOpen] = useState(false);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [isSubmittingLink, setIsSubmittingLink] = useState(false);

  useEffect(() => {
    let isMounted = true;
    projectWorkflowService
      .getLinks(project.id)
      .then((links) => {
        if (!isMounted || !Array.isArray(links)) return;
        const deliverable = links.find(
          (l) => (l as { type?: string }).type === 'DELIVERABLE' || l.label === 'Deliverables Link'
        );
        if (deliverable?.url) {
          setDeliverablesLinkState(deliverable.url);
        }
        setProjectLinks(
          links.filter(
            (l) => (l as { type?: string }).type !== 'DELIVERABLE' && l.label !== 'Deliverables Link'
          )
        );
      })
      .catch((error) => {
        showToast.error(error instanceof Error ? error.message : 'Gagal memuat link proyek.');
      })
      .finally(() => {
        if (isMounted) setIsLoadingLinks(false);
      });
    return () => {
      isMounted = false;
    };
  }, [project.id]);

  useEffect(() => {
    let isMounted = true;
    projectWorkflowService
      .getTasks(project.id)
      .then((items) => {
        if (isMounted) setTasks(items);
      })
      .catch((error) => {
        showToast.error(error instanceof Error ? error.message : 'Gagal memuat task proyek.');
      })
      .finally(() => {
        if (isMounted) setIsLoadingTasks(false);
      });
    return () => {
      isMounted = false;
    };
  }, [project.id]);

  useEffect(() => {
    let isMounted = true;
    if (!isProduksi) {
      projectWorkflowService
        .getProductionCosts(project.id)
        .then((items) => {
          if (isMounted) setCostItems(items);
        })
        .catch((error) => {
          showToast.error(error instanceof Error ? error.message : 'Gagal memuat production cost.');
        })
        .finally(() => {
          if (isMounted) setIsLoadingCosts(false);
        });
    }

    if (isFinancialRole) {
      projectWorkflowService
        .getPayments(project.id)
        .then((items) => {
          if (isMounted) setPaymentHistory(items);
        })
        .catch((error) => {
          showToast.error(error instanceof Error ? error.message : 'Gagal memuat riwayat pembayaran.');
        })
        .finally(() => {
          if (isMounted) setIsLoadingPayments(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [project.id, isProduksi, isFinancialRole]);

  const handleAddLink = async () => {
    const trimmed = newLinkUrl.trim();
    if (!trimmed) {
      showToast.error('URL link wajib diisi.');
      return;
    }
    const cleanUrl = normalizeUrl(trimmed);
    if (!isValidUrl(cleanUrl)) {
      showToast.error('Format URL tidak valid. Contoh: drive.google.com/...');
      return;
    }
    try {
      setIsSubmittingLink(true);
      const created = await projectWorkflowService.createLink(project.id, {
        label: newLinkLabel.trim() || 'Link',
        url: cleanUrl,
        type: 'ADDITIONAL',
      });
      setProjectLinks((prev) => [...prev, created]);
      setNewLinkLabel('');
      setNewLinkUrl('');
      setIsAddLinkOpen(false);
      showToast.success('Link berhasil ditambahkan.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal menambahkan link.');
    } finally {
      setIsSubmittingLink(false);
    }
  };

  const handleSaveDeliverables = async () => {
    const trimmed = deliverablesInput.trim();
    const cleanUrl = trimmed ? normalizeUrl(trimmed) : '';
    if (cleanUrl && !isValidUrl(cleanUrl)) {
      showToast.error('Format URL tidak valid. Contoh: drive.google.com/...');
      return;
    }
    setIsSavingDeliverables(true);
    try {
      const allLinks = await projectWorkflowService.getLinks(project.id);
      const existingDeliverable = allLinks.find(
        (l) => (l as { type?: string }).type === 'DELIVERABLE' || l.label === 'Deliverables Link'
      );

      if (cleanUrl) {
        if (existingDeliverable) {
          await projectWorkflowService.updateLink(project.id, existingDeliverable.id, {
            url: cleanUrl,
            label: 'Deliverables Link',
            type: 'DELIVERABLE',
          });
        } else {
          await projectWorkflowService.createLink(project.id, {
            label: 'Deliverables Link',
            url: cleanUrl,
            type: 'DELIVERABLE',
          });
        }
      } else if (existingDeliverable) {
        await projectWorkflowService.deleteLink(project.id, existingDeliverable.id);
      }

      setDeliverablesLinkState(cleanUrl);
      setIsEditingDeliverables(false);
      showToast.success('Deliverables link berhasil disimpan!');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal menyimpan deliverables link.');
    } finally {
      setIsSavingDeliverables(false);
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    setIsDeletingLinkId(linkId);
    try {
      await projectWorkflowService.deleteLink(project.id, linkId);
      setProjectLinks((prev) => prev.filter((l) => l.id !== linkId));
      showToast.success('Link berhasil dihapus.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal menghapus link.');
    } finally {
      setIsDeletingLinkId(null);
    }
  };

  const handleSaveBrief = async (newBrief: string) => {
    if (isProjectDone || isProduksi || isSales) {
      if (isProjectDone) {
        showToast.error('Proyek telah selesai. Seluruh data terkunci (read-only).');
      }
      return;
    }
    try {
      await projectService.updateProject(project.id, { generalBrief: newBrief });
      setGeneralBrief(newBrief);
      updateUrlTab('task');
      showToast.success('General Brief berhasil disimpan.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal menyimpan General Brief.');
    }
  };

  const handleToggleTaskStatus = async (taskId: string) => {
    if (!canUpdateTaskProgress) return;
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    const status: ProjectTask['status'] = task.status === 'DONE' ? 'TODO' : 'DONE';
    setIsTogglingTaskId(taskId);
    try {
      const savedTask = await projectWorkflowService.updateTaskProgress(
        taskId,
        status === 'DONE' ? 100 : 0
      );
      setTasks((prev) => prev.map((item) => (item.id === taskId ? savedTask : item)));
      showToast.info('Status task diperbarui.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal memperbarui status task.');
    } finally {
      setIsTogglingTaskId(null);
    }
  };

  const handleSaveTask = async (taskData: Omit<ProjectTask, 'id'>) => {
    if (!canManageTasks) return;
    try {
      const savedTask = editingTask
        ? await projectWorkflowService.updateTask(editingTask.id, taskData)
        : await projectWorkflowService.createTask(project.id, taskData);
      setTasks((prev) =>
        editingTask
          ? prev.map((task) => (task.id === editingTask.id ? savedTask : task))
          : [...prev, savedTask]
      );
      setEditingTask(null);
      showToast.success(editingTask ? 'Task berhasil diperbarui.' : 'Task baru berhasil ditambahkan.');
    } catch (error) {
      showToast.error('Gagal menyimpan task.');
      throw error;
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTaskId || !canManageTasks) return;
    setIsDeletingTask(true);
    try {
      await projectWorkflowService.deleteTask(deleteTaskId);
      setTasks((prev) => prev.filter((task) => task.id !== deleteTaskId));
      setDeleteTaskId(null);
      showToast.success('Task berhasil dihapus.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal menghapus task.');
    } finally {
      setIsDeletingTask(false);
    }
  };

  const handleAddCostItem = async (newItem: Omit<ProjectCostItem, 'id' | 'projectId'>) => {
    if (!canManageProductionCost) return;
    try {
      const item = await projectWorkflowService.createProductionCost(project.id, newItem);
      setCostItems((prev) => [...prev, item]);
      showToast.success('Item berhasil ditambahkan.');
      showToast.info('Production cost langsung dikirim ke backend dengan status PENDING.');
    } catch (error) {
      showToast.error('Gagal menyimpan production cost.');
      throw error;
    }
  };

  const handleUpdateCostItem = async (updated: Omit<ProjectCostItem, 'id' | 'projectId'>) => {
    if (!editingCostItem || !canManageProductionCost) return;
    try {
      const saved = await projectWorkflowService.updateProductionCost(editingCostItem.id, updated);
      setCostItems((prev) =>
        prev.map((item) => (item.id === editingCostItem.id ? saved : item))
      );
      setEditingCostItem(null);
      showToast.success('Item berhasil diperbarui.');
    } catch (error) {
      showToast.error('Gagal memperbarui production cost.');
      throw error;
    }
  };

  const handleDeleteCostItem = async () => {
    if (!deleteCostItemId || !canManageProductionCost) return;
    setIsDeletingCostItem(true);
    try {
      await projectWorkflowService.deleteProductionCost(deleteCostItemId);
      setCostItems((prev) => prev.filter((item) => item.id !== deleteCostItemId));
      setDeleteCostItemId(null);
      showToast.success('Item berhasil dihapus.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal menghapus production cost.');
    } finally {
      setIsDeletingCostItem(false);
    }
  };

  // Quotation Handlers (Independent logic & data from Production Cost)
  const handleAddQuotationItem = (newItem: Omit<ProjectCostItem, 'id' | 'projectId'>) => {
    const item: ProjectCostItem = {
      ...newItem,
      id: `quot-${Date.now()}`,
      projectId: project.id,
    };
    setQuotationItems((prev) => [...prev, item]);
    showToast.success('Item quotation berhasil ditambahkan.');
  };

  const handleCreateQuotation = async () => {
    if (quotationItems.length === 0) return;
    try {
      setIsUpdatingQuotation(true);
      const savedItems = await projectWorkflowService.createQuotation(project.id, quotationItems, {
        discountPercent: quotationDiscountType === 'PERCENT' ? quotationDiscount : 0,
        discountAmount: quotationDiscountType === 'NOMINAL' ? quotationDiscount : 0,
        taxAmount: quotationPphAmount,
      });
      setQuotationItems(savedItems);
      setQuotationPersisted(true);
      saveTaxState(quotationDiscount, quotationPph, invoiceDiscount, invoicePph);
      showToast.success(quotationPersisted ? 'Quotation berhasil diperbarui.' : 'Quotation berhasil dibuat.');
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
      const msg = Array.isArray(apiMsg) ? apiMsg.join(', ') : apiMsg;
      showToast.error(msg || 'Gagal menyimpan quotation.');
    } finally {
      setIsUpdatingQuotation(false);
    }
  };

  const handleUpdateQuotationItem = (updated: Omit<ProjectCostItem, 'id' | 'projectId'>) => {
    if (!editingQuotationItem) return;
    setQuotationItems((prev) =>
      prev.map((item) => (item.id === editingQuotationItem.id ? { ...item, ...updated } : item))
    );
    setEditingQuotationItem(null);
    showToast.success('Item quotation berhasil diperbarui.');
  };

  const handleDeleteQuotationItem = () => {
    if (!deleteQuotationItemId) return;
    setQuotationItems((prev) => prev.filter((item) => item.id !== deleteQuotationItemId));
    setDeleteQuotationItemId(null);
    showToast.success('Item quotation berhasil dihapus.');
  };

  // Invoice Handlers (Independent logic & data)
  const handlePrepareFirstDpInvoice = () => {
    setInvoiceDpWorkflow('FIRST_DP');
    setInvoicePaymentTermLabel('Invoice pertama / DP');
    setInvoiceDownPayment(0);
  };

  const handlePrepareSecondRemainingInvoice = () => {
    setInvoiceDpWorkflow('SECOND_REMAINING');
    setInvoicePaymentTermLabel('Invoice kedua / sisa pembayaran');
    if (!invoiceDownPayment && totalPaid > 0) {
      setInvoiceDownPayment(totalPaid);
    }
  };

  const handleResetInvoiceDpWorkflow = () => {
    setInvoiceDpWorkflow('SINGLE');
    setInvoicePaymentTermLabel('');
    setInvoiceDownPayment(0);
  };

  const handleAddInvoiceItem = (newItem: Omit<ProjectCostItem, 'id' | 'projectId'>) => {
    const item: ProjectCostItem = {
      ...newItem,
      id: `inv-${Date.now()}`,
      projectId: project.id,
    };
    setInvoiceItems((prev) => [...prev, item]);
    showToast.success('Item invoice berhasil ditambahkan.');
  };

  const handleCreateInvoice = async () => {
    if (!canCreateInvoice || invoiceItems.length === 0) return;
    try {
      setIsUpdatingInvoice(true);
      const savedItems = await projectWorkflowService.createInvoice(project.id, invoiceItems, {
        dueDate: invoiceDueDate || undefined,
        downPayment: invoiceDownPayment,
        paymentTermLabel: invoicePaymentTermLabel.trim() || undefined,
        discountAmount: invoiceDiscountAmount,
        taxPercent: invoicePph,
        taxAmount: invoicePphAmount,
        termsOfCondition: invoiceTerms.map((t) => t.trim()).filter(Boolean),
      });
      setInvoiceItems(savedItems);
      setInvoicePersisted(true);
      saveTaxState(quotationDiscount, quotationPph, invoiceDiscount, invoicePph, invoiceDueDate);
      showToast.success(invoicePersisted ? 'Invoice berhasil diperbarui.' : 'Invoice berhasil dibuat.');
    } catch (err: unknown) {
      const apiMsg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
      const msg = Array.isArray(apiMsg) ? apiMsg.join(', ') : apiMsg;
      showToast.error(msg || 'Gagal menyimpan invoice.');
    } finally {
      setIsUpdatingInvoice(false);
    }
  };

  const handleUpdateInvoiceItem = (updated: Omit<ProjectCostItem, 'id' | 'projectId'>) => {
    if (!editingInvoiceItem) return;
    setInvoiceItems((prev) =>
      prev.map((item) => (item.id === editingInvoiceItem.id ? { ...item, ...updated } : item))
    );
    setEditingInvoiceItem(null);
    showToast.success('Item invoice berhasil diperbarui.');
  };

  const handleDeleteInvoiceItem = () => {
    if (!deleteInvoiceItemId) return;
    setInvoiceItems((prev) => prev.filter((item) => item.id !== deleteInvoiceItemId));
    setDeleteInvoiceItemId(null);
    showToast.success('Item invoice berhasil dihapus.');
  };

  const handleTriggerImportFromQuotation = () => {
    if (quotationItems.length === 0) {
      showToast.error('Belum ada item quotation untuk di-import.');
      return;
    }
    if (invoiceItems.length > 0) {
      setIsConfirmImportOpen(true);
    } else {
      executeImportFromQuotation();
    }
  };

  const executeImportFromQuotation = () => {
    const imported = quotationItems.map((q, idx) => ({
      ...q,
      id: `inv-imp-${Date.now()}-${idx}`,
      category: q.category || 'Quotation',
    }));
    setInvoiceItems(imported);
    setIsConfirmImportOpen(false);
    showToast.success(`${imported.length} item Quotation berhasil di-import ke Invoice!`);
  };

  const handleSavePayment = async (item: Omit<PaymentHistoryItem, 'id'>) => {
    if (!canRecordPayment) return;
    if (editingPayment) {
      showToast.error('Backend belum menyediakan edit pembayaran.');
      return;
    }
    try {
      const saved = await projectWorkflowService.createPayment(project.id, item);
      setPaymentHistory((prev) => [...prev, saved]);
      showToast.success('Pembayaran berhasil dicatat.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Gagal mencatat pembayaran.');
      throw error;
    }
  };

  const handleDeletePayment = () => {
    if (!deletePaymentId || !canRecordPayment) return;
    showToast.error('Backend belum menyediakan penghapusan pembayaran.');
  };

  const contractValue = project.budget || 0;
  const totalPaid = paymentHistory.reduce((acc, p) => acc + (p.amount || 0), 0);
  const restOfBill = Math.max(0, contractValue - totalPaid);
  const totalProjectCost = costItems.reduce((acc, c) => acc + (c.totalCost || 0), 0);
  const quotationTotalCost = quotationItems.reduce((acc, c) => acc + (c.totalCost || 0), 0);
  const quotationDiscountAmount =
    quotationDiscountType === 'PERCENT'
      ? Math.round((quotationTotalCost * quotationDiscount) / 100)
      : quotationDiscount;
  const quotationPphAmount = (Math.max(0, quotationTotalCost - quotationDiscountAmount) * quotationPph) / 100;
  const quotationGrandTotal = Math.max(0, quotationTotalCost - quotationDiscountAmount + quotationPphAmount);

  const invoiceTotalCost = invoiceItems.reduce((acc, c) => acc + (c.totalCost || 0), 0);
  const invoiceDiscountAmount =
    invoiceDiscountType === 'PERCENT'
      ? Math.round((invoiceTotalCost * invoiceDiscount) / 100)
      : invoiceDiscount;
  const invoiceBaseAmount = Math.max(0, invoiceTotalCost - invoiceDiscountAmount);
  const invoicePphAmount = (invoiceBaseAmount * invoicePph) / 100;
  const invoiceContractAmount = Math.max(0, invoiceBaseAmount + invoicePphAmount);
  const invoiceAmountForPeriod = Math.max(0, invoiceContractAmount - invoiceDownPayment);

  const totalPaidPercentVal = contractValue ? (totalPaid / contractValue) * 100 : 0;
  const totalPaidPercentFormatted = totalPaidPercentVal.toFixed(2).replace('.', ',');

  const completedTasksCount = tasks.filter((t) => t.status === 'DONE').length;
  const totalTasksCount = tasks.length;
  const taskProgressPercent = totalTasksCount ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;
  const isLoadingDetails =
    isLoadingAssignees ||
    isLoadingLinks ||
    isLoadingTasks ||
    isLoadingCosts ||
    isLoadingPayments ||
    isLoadingInvoiceSetting;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs overflow-hidden space-y-6">
      {isLoadingDetails && (
        <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 py-3 text-xs font-medium text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Memuat detail proyek...
        </div>
      )}

      {isProjectDone && (
        <div className="flex items-center gap-2.5 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-600 mb-6">
          <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-slate-200 text-slate-700 uppercase tracking-wider">
            DONE
          </span>
          <span>Proyek ini telah selesai. Seluruh data terkunci (read-only).</span>
        </div>
      )}

      <Tabs
        tabs={mainTabOptions}
        activeTab={activeMainTab}
        onChange={handleSelectMainTab}
        variant="pills"
        className={isProjectDone ? 'mt-4 -mx-6 mb-6' : undefined}
      />

      {activeMainTab === 'info' && (
        <div className="space-y-6">
          <div className="border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider border-b border-slate-100 pb-3">
              Internal Data
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
              <div>
                <span className="text-slate-400 font-medium block mb-1">Project Category</span>
                <div className="mt-1">
                  <Badge variant="primary" size="sm">{project.category || 'Event'}</Badge>
                </div>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Project Manager</span>
                <p className="text-sm font-bold text-slate-800">{project.projectManagerName || 'Belum ditugaskan'}</p>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider border-b border-slate-100 pb-3">
              Client Data
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
              <div>
                <span className="text-slate-400 font-medium block mb-1">Client Type</span>
                <p className="text-sm font-bold text-slate-800">{project.clientType || 'Corporate'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Partnership Model</span>
                <p className="text-sm font-bold text-slate-800">{project.partnershipModel || 'Direct'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Company Name</span>
                <p className="text-sm font-bold text-slate-800">{project.clientName || 'PT Client'}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">PIC Client</span>
                <p className="text-sm font-bold text-slate-800">{project.picClientName || '-'}</p>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-primary uppercase tracking-wider border-b border-slate-100 pb-3">
              Project Data
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-xs">
              <div>
                <span className="text-slate-400 font-medium block mb-1">Project Name</span>
                <p className="text-base font-bold text-slate-900">{project.name}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Event Date</span>
                <p className="text-sm font-bold text-slate-800">{formatEventDate(project.startDate, project.endDate)}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Project Date Start</span>
                <p className="text-sm font-bold text-slate-800">{formatDateID(project.projectStarts || project.startDate)}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Project Deadlines</span>
                <p className="text-sm font-bold text-slate-800">{formatDateID(project.deadline || project.endDate)}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium block mb-1">Venue / Location</span>
                <p className="text-sm font-bold text-slate-800">{project.venue || '-'}</p>
              </div>
              {isFinancialRole && (
                <div>
                  <span className="text-slate-400 font-medium block mb-1">Contract Value</span>
                  <p className="text-base font-bold text-slate-900">{formatRupiah(project.budget || 0)}</p>
                </div>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-primary uppercase tracking-wider">
                Progress Link
              </h3>
              {canManageLinks && (
                <button
                  type="button"
                  onClick={() => setIsAddLinkOpen((prev) => !prev)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isAddLinkOpen ? 'Batal' : 'Tambah Link'}
                </button>
              )}
            </div>

            {isAddLinkOpen && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
                <input
                  type="text"
                  placeholder="Label link (contoh: Google Drive Raw Footage)"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded bg-white text-xs focus:outline-none focus:border-blue-500"
                />
                <div>
                  <input
                    type="url"
                    placeholder="URL link (contoh: drive.google.com/... atau https://...)"
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    className={`w-full px-2.5 py-1.5 border rounded bg-white text-xs focus:outline-none transition-colors ${
                      newLinkUrl.trim() && !isValidUrl(newLinkUrl)
                        ? 'border-red-500 focus:border-red-500'
                        : 'border-slate-200 focus:border-blue-500'
                    }`}
                  />
                  {newLinkUrl.trim() && !isValidUrl(newLinkUrl) && (
                    <p className="text-[10px] text-red-500 mt-0.5 font-medium">
                      Format URL tidak valid. Contoh: drive.google.com/...
                    </p>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsAddLinkOpen(false)}
                    className="text-xs py-1 px-3"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={isSubmittingLink}
                    disabled={isSubmittingLink}
                    onClick={handleAddLink}
                    className="text-xs py-1 px-3 bg-blue-600"
                  >
                    {isSubmittingLink ? 'Menyimpan...' : 'Simpan Link'}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-400 font-medium">Deliverables Link</span>
                  {canManageLinks && !isEditingDeliverables && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeliverablesInput(deliverablesLinkState);
                        setIsEditingDeliverables(true);
                      }}
                      className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{deliverablesLinkState ? 'Edit' : 'Tambah'}</span>
                    </button>
                  )}
                </div>

                {isEditingDeliverables ? (
                  <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl my-2">
                    <input
                      type="url"
                      placeholder="drive.google.com/... atau https://..."
                      value={deliverablesInput}
                      onChange={(e) => setDeliverablesInput(e.target.value)}
                      className={`w-full px-3 py-1.5 border rounded-lg bg-white text-xs text-slate-800 focus:outline-none transition-colors ${
                        deliverablesInput.trim() && !isValidUrl(deliverablesInput)
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-slate-200 focus:border-blue-500'
                      }`}
                    />
                    {deliverablesInput.trim() && !isValidUrl(deliverablesInput) && (
                      <p className="text-[10px] text-red-500 mt-0.5 font-medium">
                        Format URL tidak valid. Contoh: drive.google.com/...
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditingDeliverables(false)}
                      >
                        Batal
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={isSavingDeliverables}
                        disabled={isSavingDeliverables}
                        onClick={handleSaveDeliverables}
                        className="bg-blue-600"
                      >
                        {isSavingDeliverables ? 'Menyimpan...' : 'Simpan'}
                      </Button>
                    </div>
                  </div>
                ) : deliverablesLinkState ? (
                  <a
                    href={normalizeUrl(deliverablesLinkState)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline text-sm font-bold underline flex items-center gap-1.5 break-all"
                  >
                    <span>{deliverablesLinkState}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : (
                  <p className="text-slate-400 text-sm italic">Belum ada link terlampir</p>
                )}
              </div>

              {projectLinks.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <span className="text-slate-400 font-medium block mb-1">Additional Links</span>
                  {projectLinks.map((link) => (
                    <div key={link.id} className="flex items-center justify-between gap-2 py-1">
                      <a
                        href={normalizeUrl(link.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent hover:underline text-sm font-bold flex items-center gap-1 break-all"
                      >
                        <span>{link.label || link.title || link.url}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      {canManageLinks && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLink(link.id)}
                          disabled={isDeletingLinkId === link.id}
                          className="text-slate-400 hover:text-red-500 p-1 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                          title="Hapus link"
                        >
                          {isDeletingLinkId === link.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-primary uppercase tracking-wider">
                  Lampiran Dokumen (PDF / Excel / Word)
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  File rundown, jadwal, atau dokumen pendukung proyek (maks. 10MB)
                </p>
              </div>
              {canManageAttachments && (
                <div>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    accept=".pdf,.xls,.xlsx,.doc,.docx,.csv,.txt"
                    onChange={handleUploadAttachment}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={isUploadingAttachment}
                    disabled={isUploadingAttachment}
                    leftIcon={<Upload className="w-3.5 h-3.5" />}
                    onClick={() => attachmentInputRef.current?.click()}
                  >
                    {isUploadingAttachment ? 'Mengunggah...' : 'Upload Dokumen'}
                  </Button>
                </div>
              )}
            </div>

            {isLoadingAttachments ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memuat lampiran dokumen...</span>
              </div>
            ) : attachments.length === 0 ? (
              <p className="text-slate-400 text-xs sm:text-sm italic">
                Belum ada dokumen terlampir.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs sm:text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{att.fileName}</p>
                        <p className="text-[11px] text-slate-400">
                          {formatFileSize(att.size)}
                          {att.uploadedBy?.name ? ` • Oleh ${att.uploadedBy.name}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadAttachment(att)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-semibold transition-colors cursor-pointer"
                        title="Unduh Dokumen"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                      {canManageAttachments && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(att.id)}
                          disabled={deletingAttachmentId === att.id}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                          title="Hapus Dokumen"
                        >
                          {deletingAttachmentId === att.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2 (ROLE DIREKTUR, SALES, FINANCE): PAYMENT STATUS */}
      {activeMainTab === 'payment' && isFinancialRole && (
        <div className="space-y-6">
          <div className="border border-slate-200 rounded-xl p-5 space-y-4 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-primary">
                  Payment History
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Payment from Client / Customer
                </p>
              </div>
              {canRecordPayment && (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setIsAddPaymentModalOpen(true)}
                >
                  Add
                </Button>
              )}
            </div>

            {paymentHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center select-none">
                <img src="/illustrations/empty-box.svg" alt="" className="w-40 h-40 mb-4 object-contain" />
                <p className="text-sm text-slate-500">
                  Masih belum ada riwayat pembayaran.
                </p>
                <p className="text-sm text-slate-500">
                  Untuk menambahkan silakan klik button{' '}
                  <span className="text-primary font-bold">&quot;+ Add&quot;</span>
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs sm:text-sm font-bold text-slate-700">
                        <th className="py-4 px-4 text-center font-bold text-slate-700">Date</th>
                        <th className="py-4 px-4 text-center font-bold text-slate-700">Nominal</th>
                        <th className="py-4 px-4 text-center font-bold text-slate-700">Payment Method</th>
                        <th className="py-4 px-4 text-center font-bold text-slate-700">Ke Rekening</th>
                        <th className="py-4 px-4 text-center font-bold text-slate-700">Dari Rekening</th>
                        <th className="py-4 px-4 text-center font-bold text-slate-700">Berita</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs sm:text-sm text-slate-700">
                      {paymentHistory.map((pay) => (
                        <tr key={pay.id} className="bg-white hover:bg-slate-50/60 transition-colors border-b border-slate-50">
                          <td className="py-4 px-4 text-slate-800 text-center font-normal">{formatDateID(pay.date)}</td>
                          <td className="py-4 px-4 text-center text-slate-800 font-normal">
                            {formatRupiahNoSpace(pay.amount)}
                          </td>
                          <td className="py-4 px-4 text-center font-normal">{pay.paymentMethod}</td>
                          <td className="py-4 px-4 text-slate-700 text-center font-normal">{pay.toAccount}</td>
                          <td className="py-4 px-4 text-slate-700 text-center font-normal">{pay.fromAccount}</td>
                          <td className="py-4 px-4 text-slate-700 text-center max-w-xs truncate font-normal">{pay.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="pt-4 space-y-2 text-sm">
                  <div className="flex items-center gap-6">
                    <span className="text-slate-500 font-semibold min-w-[140px]">
                      Total Pembayaran
                    </span>
                    <div className="flex items-center gap-1 font-bold text-primary">
                      <span>{formatRupiahNoSpace(totalPaid)}</span>
                      <span className="px-1 font-normal text-primary">|</span>
                      <span>{totalPaidPercentFormatted}%</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <span className="text-slate-500 font-semibold min-w-[140px]">
                      Sisa Pembayaran
                    </span>
                    <span className="font-bold text-primary">
                      {formatRupiahNoSpace(restOfBill)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl p-5 space-y-6 bg-white overflow-hidden">
            <Tabs
              tabs={paymentSubTabOptions}
              activeTab={activePaymentSubTab}
              onChange={(id) => handleSelectPaymentSubTab(id as 'cost' | 'quotation' | 'invoice')}
              variant="pills"
            />

            {activePaymentSubTab === 'cost' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-primary">
                      Production Cost
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {canManageProductionCost && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => setIsAddCostModalOpen(true)}
                      >
                        Add
                      </Button>
                    )}
                  </div>
                </div>

                {costItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center select-none">
                    <img src="/illustrations/empty-box.svg" alt="" className="w-40 h-40 mb-4 object-contain" />
                    <p className="text-sm text-slate-500">
                      Masih belum ada production cost.
                    </p>
                    <p className="text-sm text-slate-500">
                      Untuk menambahkan silakan klik button{' '}
                      <span className="text-primary font-bold">&quot;+ Add&quot;</span>
                    </p>
                  </div>
                ) : (
                  <>
                    <LineItemTable
                      items={costItems}
                      onEdit={(item) => setEditingCostItem(item)}
                      onDelete={(id) => setDeleteCostItemId(id)}
                      readOnly={!canManageProductionCost}
                    />

                    <div className="pt-4">
                      <div className="flex justify-between items-center py-2.5 border-b border-slate-100">
                        <span className="text-sm font-bold text-accent">Total Biaya Project:</span>
                        <span className="w-32 text-right text-sm font-bold text-accent">{formatRupiah(totalProjectCost)}</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activePaymentSubTab === 'quotation' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-primary">
                      Quotation
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Offering document to the client
                    </p>
                  </div>

                  {canManageProductionCost && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant={quotationPersisted ? 'outline' : 'primary'}
                        size="sm"
                        leftIcon={<Upload className="w-3.5 h-3.5" />}
                        onClick={handleCreateQuotation}
                        isLoading={isUpdatingQuotation}
                        disabled={quotationItems.length === 0 || isUpdatingQuotation}
                      >
                        {quotationPersisted ? 'Perbarui Quotation' : 'Buat Quotation'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => setIsAddQuotationModalOpen(true)}
                      >
                        Add
                      </Button>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-primary tracking-wider mb-4">
                    RINCIAN PEKERJAAN
                  </h4>

                  {quotationItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center select-none">
                      <img src="/illustrations/empty-box.svg" alt="" className="w-40 h-40 mb-4 object-contain" />
                      <p className="text-sm text-slate-500">
                        Masih belum ada rincian quotation.
                      </p>
                      <p className="text-sm text-slate-500">
                        Untuk menambahkan silakan klik button{' '}
                        <span className="text-primary font-bold">&quot;+ Add&quot;</span>
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-xs sm:text-sm font-semibold text-slate-600">
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Item</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Deskripsi</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Harga Satuan</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Jumlah</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Freq</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Periode</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Sub Total</th>
                            {canManageProductionCost && (
                              <th className="py-3 px-4 text-center font-medium text-slate-600">Action</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="text-xs sm:text-sm text-slate-700">
                          {quotationItems.map((item) => (
                            <tr key={item.id} className="bg-white hover:bg-slate-50/50 transition-colors border-b border-slate-50">
                              <td className="py-4 px-4 font-medium text-slate-800 whitespace-nowrap">{item.description}</td>
                              <td className="py-4 px-4 text-slate-600">{item.executor || '-'}</td>
                              <td className="py-4 px-4 text-center font-normal whitespace-nowrap">{formatRupiahWithSpace(item.unitCost)}</td>
                              <td className="py-4 px-4 text-center font-normal">{item.quantity}</td>
                              <td className="py-4 px-4 text-center font-normal">{item.freq || 1}</td>
                              <td className="py-4 px-4 text-center text-slate-600 font-normal">{item.period || 'hari'}</td>
                              <td className="py-4 px-4 text-center font-normal whitespace-nowrap">{formatRupiahWithSpace(item.totalCost)}</td>
                              {canManageProductionCost && (
                                <td className="py-4 px-4 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingQuotationItem(item)}
                                    className="p-1 rounded-lg text-amber-500 hover:bg-amber-50 transition-colors cursor-pointer"
                                    title="Edit Item"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteQuotationItemId(item.id)}
                                    className="p-1 rounded-lg text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                                    title="Hapus Item"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="pt-6 border-t border-slate-100 space-y-4 text-sm sm:text-base">
                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <span>Sub Total</span>
                      <span className="font-bold text-slate-800">{formatRupiahWithSpace(quotationTotalCost)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <div>
                        <span>Discount ({quotationDiscountType === 'PERCENT' ? '%' : 'Rp'})</span>
                        {quotationDiscountAmount > 0 && (
                          <span className="text-[11px] text-slate-400 font-normal block">
                            -{formatRupiahWithSpace(quotationDiscountAmount)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                          <button
                            type="button"
                            disabled={!canManageProductionCost}
                            onClick={() => {
                              setQuotationDiscountType('PERCENT');
                              setQuotationDiscount((prev) => (prev > 100 ? 0 : prev));
                            }}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              quotationDiscountType === 'PERCENT'
                                ? 'bg-primary text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            %
                          </button>
                          <button
                            type="button"
                            disabled={!canManageProductionCost}
                            onClick={() => setQuotationDiscountType('NOMINAL')}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              quotationDiscountType === 'NOMINAL'
                                ? 'bg-primary text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Rp
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {quotationDiscountType === 'NOMINAL' && (
                            <span className="text-xs font-semibold text-slate-500">- Rp</span>
                          )}
                          <Input
                            type="number"
                            min="0"
                            max={quotationDiscountType === 'PERCENT' ? '100' : undefined}
                            value={quotationDiscount}
                            disabled={!canManageProductionCost}
                            onChange={(e) => {
                              const raw = Math.max(0, Number(e.target.value) || 0);
                              const val = quotationDiscountType === 'PERCENT' ? Math.min(100, raw) : raw;
                              setQuotationDiscount(val);
                              saveTaxState(val, quotationPph, invoiceDiscount, invoicePph);
                            }}
                            className={`${quotationDiscountType === 'PERCENT' ? 'w-20' : 'w-32'} text-right h-8 text-xs font-semibold`}
                          />
                          {quotationDiscountType === 'PERCENT' && (
                            <span className="font-bold text-slate-800">%</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <div>
                        <span>PPH (%)</span>
                        {quotationPph > 0 && (
                          <span className="text-[11px] text-slate-400 font-normal block">
                            +{formatRupiahWithSpace(quotationPphAmount)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          value={quotationPph}
                          disabled={!canManageProductionCost}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                            setQuotationPph(val);
                            saveTaxState(quotationDiscount, val, invoiceDiscount, invoicePph);
                          }}
                          className="w-20 text-right h-8 text-xs font-semibold"
                        />
                        <span className="font-bold text-slate-800">%</span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 bg-orange-50/70 border border-orange-100/60 rounded-xl flex justify-between items-center mt-6">
                      <span className="text-sm sm:text-base font-extrabold text-accent">Grand Total</span>
                      <span className="text-sm sm:text-base font-extrabold text-accent">{formatRupiahWithSpace(quotationGrandTotal)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activePaymentSubTab === 'invoice' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-primary">
                      Invoice
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Billing document to the client
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canCreateInvoice && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                        onClick={handleTriggerImportFromQuotation}
                      >
                        Import From Quotation
                      </Button>
                    )}
                    {canCreateInvoice && (
                      <Button
                        variant={invoicePersisted ? 'outline' : 'primary'}
                        size="sm"
                        leftIcon={<Upload className="w-3.5 h-3.5" />}
                        onClick={handleCreateInvoice}
                        isLoading={isUpdatingInvoice}
                        disabled={invoiceItems.length === 0 || isUpdatingInvoice}
                      >
                        {invoicePersisted ? 'Perbarui Invoice' : 'Buat Invoice'}
                      </Button>
                    )}
                    {canCreateInvoice && (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => setIsAddInvoiceModalOpen(true)}
                      >
                        Add
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase text-primary tracking-wider mb-4">
                    RINCIAN PEKERJAAN
                  </h4>

                  {invoiceItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center select-none">
                      <img src="/illustrations/empty-box.svg" alt="" className="w-40 h-40 mb-4 object-contain" />
                      <p className="text-sm text-slate-500">
                        Masih belum ada rincian invoice.
                      </p>
                      <p className="text-sm text-slate-500">
                        Untuk menambahkan silakan klik button{' '}
                        <span className="text-primary font-bold">&quot;+ Add&quot;</span> atau{' '}
                        <span className="text-primary font-bold">&quot;Import From Quotation&quot;</span>
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-xs sm:text-sm font-semibold text-slate-600">
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Item</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Deskripsi</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Harga Satuan</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Jumlah</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Freq</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Periode</th>
                            <th className="py-3 px-4 text-center font-medium text-slate-600">Sub Total</th>
                            {canCreateInvoice && (
                              <th className="py-3 px-4 text-center font-medium text-slate-600">Action</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="text-xs sm:text-sm text-slate-700">
                          {invoiceItems.map((item) => (
                            <tr key={item.id} className="bg-white hover:bg-slate-50/50 transition-colors border-b border-slate-50">
                              <td className="py-4 px-4 font-medium text-slate-800 whitespace-nowrap">
                                <div>
                                  <p className="font-semibold text-slate-800">{item.description}</p>
                                  {item.category && item.category !== 'Quotation' && item.category !== 'Invoice' && (
                                    <p className="text-xs text-slate-400 font-normal">{item.category}</p>
                                  )}
                                </div>
                              </td>
                              <td className="py-4 px-4 text-slate-600">{item.executor || '-'}</td>
                              <td className="py-4 px-4 text-center font-normal whitespace-nowrap">{formatRupiahWithSpace(item.unitCost)}</td>
                              <td className="py-4 px-4 text-center font-normal">{item.quantity}</td>
                              <td className="py-4 px-4 text-center font-normal">{item.freq || 1}</td>
                              <td className="py-4 px-4 text-center text-slate-600 font-normal">{item.period || '1'}</td>
                              <td className="py-4 px-4 text-center font-normal whitespace-nowrap">{formatRupiahWithSpace(item.totalCost)}</td>
                              {canCreateInvoice && (
                                <td className="py-4 px-4 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingInvoiceItem(item)}
                                    className="p-1 rounded-lg text-amber-500 hover:bg-amber-50 transition-colors cursor-pointer"
                                    title="Edit Item"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteInvoiceItemId(item.id)}
                                    className="p-1 rounded-lg text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                                    title="Hapus Item"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="pt-6 border-t border-slate-100 space-y-4 text-sm sm:text-base">
                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <span>Sub Total</span>
                      <span className="font-bold text-slate-800">{formatRupiahWithSpace(invoiceTotalCost)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <div>
                        <span>Diskon ({invoiceDiscountType === 'PERCENT' ? '%' : 'Rp'})</span>
                        {invoiceDiscountAmount > 0 && (
                          <span className="text-[11px] text-slate-400 font-normal block">
                            -{formatRupiahWithSpace(invoiceDiscountAmount)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                          <button
                            type="button"
                            disabled={!canCreateInvoice}
                            onClick={() => {
                              setInvoiceDiscountType('PERCENT');
                              setInvoiceDiscount((prev) => (prev > 100 ? 0 : prev));
                            }}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              invoiceDiscountType === 'PERCENT'
                                ? 'bg-primary text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            %
                          </button>
                          <button
                            type="button"
                            disabled={!canCreateInvoice}
                            onClick={() => setInvoiceDiscountType('NOMINAL')}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              invoiceDiscountType === 'NOMINAL'
                                ? 'bg-primary text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Rp
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {invoiceDiscountType === 'NOMINAL' && (
                            <span className="text-xs font-semibold text-slate-500">- Rp</span>
                          )}
                          <Input
                            type="number"
                            min="0"
                            max={invoiceDiscountType === 'PERCENT' ? '100' : undefined}
                            value={invoiceDiscount}
                            disabled={!canCreateInvoice}
                            onChange={(e) => {
                              const raw = Math.max(0, Number(e.target.value) || 0);
                              const val = invoiceDiscountType === 'PERCENT' ? Math.min(100, raw) : raw;
                              setInvoiceDiscount(val);
                              saveTaxState(quotationDiscount, quotationPph, val, invoicePph, invoiceDueDate);
                            }}
                            className={`${invoiceDiscountType === 'PERCENT' ? 'w-20' : 'w-32'} text-right h-8 text-xs font-semibold`}
                          />
                          {invoiceDiscountType === 'PERCENT' && (
                            <span className="font-bold text-slate-800">%</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <div>
                        <span>PPH (%)</span>
                        {invoicePph > 0 && (
                          <span className="text-[11px] text-slate-400 font-normal block">
                            +{formatRupiahWithSpace(invoicePphAmount)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={invoicePph}
                          disabled={!canCreateInvoice}
                          onChange={(e) => {
                            const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                            setInvoicePph(val);
                            setInvoicePphCustomized(true);
                            saveTaxState(quotationDiscount, quotationPph, invoiceDiscount, val, invoiceDueDate);
                          }}
                          className="w-20 text-right h-8 text-xs font-semibold"
                        />
                        <span className="font-bold text-slate-800">%</span>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">
                          Terms &amp; Condition (per Invoice, 1 baris = 1 poin)
                        </span>
                        {invoiceTermsCustomized && canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => {
                              setInvoiceTerms(invoiceSetting.termsOfCondition || []);
                              setInvoiceTermsCustomized(false);
                            }}
                            className="text-[11px] text-primary hover:underline cursor-pointer"
                          >
                            Reset ke Default Setting
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={3}
                        disabled={!canCreateInvoice}
                        value={invoiceTerms.join('\n')}
                        onChange={(e) => {
                          setInvoiceTerms(e.target.value.split('\n'));
                          setInvoiceTermsCustomized(true);
                        }}
                        placeholder="Masukkan syarat & ketentuan invoice (1 baris per poin)..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-none focus:border-primary disabled:bg-slate-50"
                      />
                    </div>

                    <div className="flex justify-between items-center text-slate-600 font-medium">
                      <span>Jatuh Tempo (Opsional)</span>
                      <div className="flex items-center gap-2">
                        <div className="w-48 sm:w-56">
                          <DatePickerInput
                            value={invoiceDueDate}
                            onChange={(e) => {
                              const val = e.target.value;
                              setInvoiceDueDate(val);
                              saveTaxState(quotationDiscount, quotationPph, invoiceDiscount, invoicePph, val);
                            }}
                            placeholder="Kosongkan jika belum ada"
                            className="h-8.5 text-xs font-medium"
                            disabled={!canCreateInvoice}
                          />
                        </div>
                        {invoiceDueDate && canCreateInvoice && (
                          <button
                            type="button"
                            onClick={() => setInvoiceDueDate('')}
                            className="text-xs text-slate-400 hover:text-rose-500 px-1.5 py-1 rounded cursor-pointer"
                            title="Kosongkan jatuh tempo"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                      <span className="font-extrabold text-slate-900">Contract Amount</span>
                      <span className="font-extrabold text-slate-900">{formatRupiahWithSpace(invoiceContractAmount)}</span>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-slate-100">
                      <span className="text-xs font-semibold text-slate-600">Workflow DP / Pembayaran Bertahap</span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={!canCreateInvoice}
                          onClick={handlePrepareFirstDpInvoice}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            invoiceDpWorkflow === 'FIRST_DP'
                              ? 'border-primary bg-primary text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Invoice pertama / DP
                        </button>
                        <button
                          type="button"
                          disabled={!canCreateInvoice}
                          onClick={handlePrepareSecondRemainingInvoice}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            invoiceDpWorkflow === 'SECOND_REMAINING'
                              ? 'border-primary bg-primary text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Invoice kedua / sisa
                        </button>
                        <button
                          type="button"
                          disabled={!canCreateInvoice}
                          onClick={handleResetInvoiceDpWorkflow}
                          className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            invoiceDpWorkflow === 'SINGLE'
                              ? 'border-primary bg-primary text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Invoice biasa
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {invoiceDpWorkflow === 'FIRST_DP'
                          ? 'Siapkan rincian invoice pertama untuk DP. Sisa pembayaran dicatat pada invoice kedua.'
                          : invoiceDpWorkflow === 'SECOND_REMAINING'
                            ? 'Isi Previous Payment / DP sebesar pembayaran sebelumnya; Invoice Amount = Contract Amount - Previous Payment.'
                            : 'Pilih workflow ini jika invoice tidak dipisah menjadi DP dan pembayaran sisa.'}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 text-slate-600 font-medium">
                      <div>
                        <span>Previous Payment / DP</span>
                        <span className="text-[11px] text-slate-400 font-normal block">
                          Pembayaran sebelumnya yang mengurangi total tagihan
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <Input
                          type="text"
                          value={invoicePaymentTermLabel}
                          disabled={!canCreateInvoice}
                          onChange={(e) => setInvoicePaymentTermLabel(e.target.value)}
                          placeholder="Keterangan (mis. DP 50%)"
                          className="w-full sm:w-44 h-8 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">- Rp</span>
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={invoiceDownPayment === 0 ? '0' : formatNominal(invoiceDownPayment)}
                            disabled={!canCreateInvoice}
                            onChange={(e) => {
                              const val = Math.max(0, parseNominal(e.target.value));
                              setInvoiceDownPayment(val);
                            }}
                            className="w-36 text-right h-8 text-xs font-semibold"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Orange Banner Box */}
                    <div className="p-4 sm:p-5 bg-orange-50/70 border border-orange-100/60 rounded-xl flex justify-between items-center mt-6">
                      <div>
                        <p className="text-sm sm:text-base font-extrabold text-accent">Invoice Amount</p>
                        <p className="text-xs sm:text-sm font-semibold text-accent/90 mt-0.5">For This Period</p>
                      </div>
                      <span className="text-base sm:text-lg font-extrabold text-accent">{formatRupiahWithSpace(invoiceAmountForPeriod)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2 (ROLE PROJECT_MANAGER): PRODUCTION COST (STANDALONE TAB) */}
      {activeMainTab === 'production_cost' && isPM && (
        <div className="space-y-6">
          <div className="border border-slate-200 rounded-xl p-5 space-y-6 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-primary">
                  Production Cost
                </h3>
              </div>

              {canManageProductionCost && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setIsAddCostModalOpen(true)}
                  >
                    Add
                  </Button>
                </div>
              )}
            </div>

            {costItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center select-none">
                <img src="/illustrations/empty-box.svg" alt="" className="w-40 h-40 mb-4 object-contain" />
                <p className="text-sm text-slate-500">
                  Masih belum ada production cost.
                </p>
                <p className="text-sm text-slate-500">
                  Untuk menambahkan silakan klik button{' '}
                  <span className="text-primary font-bold">&quot;+ Add&quot;</span>
                </p>
              </div>
            ) : (
              <>
                <LineItemTable
                  items={costItems}
                  onEdit={(item) => setEditingCostItem(item)}
                  onDelete={(id) => setDeleteCostItemId(id)}
                  readOnly={!canManageProductionCost}
                />

                <div className="pt-4">
                  <div className="flex justify-between items-center py-3 px-4 rounded-xl bg-slate-50 border border-slate-200/80">
                    <span className="text-sm font-bold text-slate-700">Total Biaya Project:</span>
                    <span className="text-sm sm:text-base font-bold text-accent">{formatRupiah(totalProjectCost)}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {activeMainTab === 'task' && (
        <div className="space-y-6">
          <div className="border border-slate-200/80 rounded-xl p-5 bg-white space-y-3">
            <h3 className="text-base sm:text-lg font-bold text-primary">
              Task Progress
            </h3>
            <div>
              <h4 className="text-sm sm:text-base font-bold text-slate-800">
                Overall Completion
              </h4>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {completedTasksCount} / {totalTasksCount} tasks completed
              </p>
            </div>

            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden my-3">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${taskProgressPercent}%` }}
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-600 text-[10px] sm:text-xs font-bold border border-emerald-100">
                {completedTasksCount} DONE
              </span>
              <span className="px-3 py-1 rounded-full bg-orange-50 text-orange-500 text-[10px] sm:text-xs font-bold border border-orange-100">
                {tasks.filter((t) => t.status === 'IN_PROGRESS').length} IN PROGRESS
              </span>
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-[10px] sm:text-xs font-bold border border-slate-200">
                {tasks.filter((t) => t.status === 'TODO').length} TO DO
              </span>
            </div>
          </div>

          <div className="border border-slate-200/80 rounded-xl p-5 bg-white space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base sm:text-lg font-bold text-primary">
                Task Checklist
              </h3>
              {canManageTasks && (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setIsAddTaskModalOpen(true)}
                >
                  Add
                </Button>
              )}
            </div>

            {tasks.length === 0 ? (
              <EmptyState message="Belum ada task checklist yang ditambahkan untuk proyek ini." />
            ) : (
              <div className="space-y-3">
                {tasks.map((task, idx) => {
                  const isDone = task.status === 'DONE';
                  return (
                    <div
                      key={task.id}
                      className={`flex items-start justify-between p-4 sm:p-5 rounded-xl border transition-all ${
                        isDone
                          ? 'bg-white border-slate-200/80'
                          : 'bg-white border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <button
                          type="button"
                          onClick={() => handleToggleTaskStatus(task.id)}
                          disabled={!canUpdateTaskProgress || isTogglingTaskId === task.id}
                          className="mt-0.5 shrink-0 disabled:cursor-not-allowed"
                        >
                          {isTogglingTaskId === task.id ? (
                            <Loader2 className="w-5 h-5 animate-spin text-primary" />
                          ) : isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-100" />
                          ) : (
                            <div className="w-5 h-5 rounded-full border-2 border-slate-300 hover:border-primary transition-colors" />
                          )}
                        </button>

                        <div className="space-y-1">
                          <p
                            className={`text-sm sm:text-base font-bold ${
                              isDone ? 'line-through text-slate-300 font-normal' : 'text-slate-800'
                            }`}
                          >
                            {task.title}
                          </p>
                          {task.description && (
                            <p className={`text-xs sm:text-sm leading-relaxed ${isDone ? 'text-slate-300' : 'text-slate-500'}`}>
                              {task.description}
                            </p>
                          )}

                          <div className={`flex flex-wrap items-center gap-3 pt-1 text-xs ${isDone ? 'text-slate-300' : 'text-slate-400'}`}>
                            <span className="flex items-center gap-1.5 font-medium text-slate-600">
                              <CalendarIcon className={`w-3.5 h-3.5 ${isDone ? 'text-slate-300' : 'text-slate-400'}`} />
                              <span>{formatDateID(task.dueDate)}</span>
                            </span>

                            {isTaskOverdue(task.dueDate) && !isDone && (
                              <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                                <AlertTriangle className="w-3 h-3 text-rose-500 shrink-0" />
                                <span>Terlambat</span>
                              </span>
                            )}

                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                              isDone ? 'bg-slate-50 text-slate-400 border-slate-200/50' : 'bg-slate-100 text-slate-600 border-slate-200/60'
                            }`}>
                              {task.picName || '-'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {canManageTasks && (
                        <div className="flex items-center gap-1 shrink-0 ml-3">
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isDone ? 'text-amber-300 hover:bg-amber-50/50' : 'text-amber-500 hover:bg-amber-50'
                            }`}
                            title="Edit Task"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTaskId(task.id)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isDone ? 'text-red-300 hover:bg-red-50/50' : 'text-red-500 hover:bg-red-50'
                            }`}
                            title="Hapus Task"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border border-slate-200/80 rounded-xl p-5 bg-white space-y-4">
            <h3 className="text-base sm:text-lg font-bold text-primary">
              General Brief
            </h3>

            <RichTextEditor
              value={generalBrief}
              readOnly={isProjectDone || isProduksi || isSales}
              onSave={handleSaveBrief}
            />
          </div>
        </div>
      )}

      <AddCostItemModal
        isOpen={isAddCostModalOpen}
        onClose={() => setIsAddCostModalOpen(false)}
        onSave={handleAddCostItem}
      />

      <AddCostItemModal
        isOpen={!!editingCostItem}
        onClose={() => setEditingCostItem(null)}
        onSave={handleUpdateCostItem}
        editItem={editingCostItem || undefined}
      />

      <ConfirmModal
        isOpen={!!deleteCostItemId}
        onClose={() => setDeleteCostItemId(null)}
        onConfirm={handleDeleteCostItem}
        title="Hapus Item Production Cost"
        message="Apakah Anda yakin ingin menghapus item ini? Tindakan ini tidak dapat dibatalkan."
        isLoading={isDeletingCostItem}
      />

      <AddQuotationItemModal
        isOpen={isAddQuotationModalOpen}
        onClose={() => setIsAddQuotationModalOpen(false)}
        onSave={handleAddQuotationItem}
      />

      <AddQuotationItemModal
        isOpen={!!editingQuotationItem}
        onClose={() => setEditingQuotationItem(null)}
        onSave={handleUpdateQuotationItem}
        editItem={editingQuotationItem || undefined}
      />

      <ConfirmModal
        isOpen={!!deleteQuotationItemId}
        onClose={() => setDeleteQuotationItemId(null)}
        onConfirm={handleDeleteQuotationItem}
        title="Hapus Item Quotation"
        message="Apakah Anda yakin ingin menghapus item quotation ini?"
      />

      <AddInvoiceItemModal
        isOpen={isAddInvoiceModalOpen}
        onClose={() => setIsAddInvoiceModalOpen(false)}
        onSave={handleAddInvoiceItem}
      />

      <AddInvoiceItemModal
        isOpen={!!editingInvoiceItem}
        onClose={() => setEditingInvoiceItem(null)}
        onSave={handleUpdateInvoiceItem}
        editItem={editingInvoiceItem || undefined}
      />

      <ConfirmModal
        isOpen={!!deleteInvoiceItemId}
        onClose={() => setDeleteInvoiceItemId(null)}
        onConfirm={handleDeleteInvoiceItem}
        title="Hapus Item Invoice"
        message="Apakah Anda yakin ingin menghapus item invoice ini?"
      />

      <ConfirmModal
        isOpen={isConfirmImportOpen}
        onClose={() => setIsConfirmImportOpen(false)}
        onConfirm={executeImportFromQuotation}
        title="Import Data Quotation"
        message="Import akan memperbarui data Invoice dengan data rincian terbaru dari Quotation. Apakah Anda yakin?"
        confirmText="Ya, Import Data"
      />

      <AddTaskModal
        isOpen={isAddTaskModalOpen}
        onClose={() => setIsAddTaskModalOpen(false)}
        onSave={handleSaveTask}
        supportsPicName={true}
        projectStartDate={project.startDate || project.projectStarts}
        projectEndDate={project.deadline || project.endDate}
        assignees={assigneeOptions}
      />

      <AddTaskModal
        isOpen={!!editingTask}
        onClose={() => setEditingTask(null)}
        onSave={handleSaveTask}
        editTask={editingTask || undefined}
        supportsPicName={true}
        projectStartDate={project.startDate || project.projectStarts}
        projectEndDate={project.deadline || project.endDate}
        assignees={assigneeOptions}
      />

      <ConfirmModal
        isOpen={!!deleteTaskId}
        onClose={() => setDeleteTaskId(null)}
        onConfirm={handleDeleteTask}
        title="Hapus Task Production"
        message="Apakah Anda yakin ingin menghapus task ini dari checklist produksi?"
        isLoading={isDeletingTask}
      />

      <AddPaymentModal
        isOpen={isAddPaymentModalOpen || !!editingPayment}
        onClose={() => {
          setIsAddPaymentModalOpen(false);
          setEditingPayment(null);
        }}
        onSave={handleSavePayment}
        editItem={editingPayment || undefined}
      />

      <ConfirmModal
        isOpen={!!deletePaymentId}
        onClose={() => setDeletePaymentId(null)}
        onConfirm={handleDeletePayment}
        title="Hapus Pembayaran"
        message="Apakah Anda yakin ingin menghapus riwayat pembayaran ini?"
      />
    </div>
  );
};

export default DetailProjectTabs;
