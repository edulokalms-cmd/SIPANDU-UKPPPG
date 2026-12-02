import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileEdit,
  MailCheck,
  Send,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type {
  EligibilityStatus,
  EventStatus,
  InvitationStatus,
  RegistrationSource,
} from '../types';
import {
  ELIGIBILITY_LABELS,
  EVENT_STATUS_LABELS,
  INVITATION_STATUS_LABELS,
  REGISTRATION_SOURCE_LABELS,
} from '../utils/formatters';

export const EligibilityBadge: React.FC<{ status: EligibilityStatus }> = ({ status }) => {
  const config: Record<
    EligibilityStatus,
    { classes: string; icon: React.ReactNode }
  > = {
    memenuhi_syarat: {
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
    },
    menunggu_verifikasi: {
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
    },
    dalam_pemeriksaan: {
      classes: 'bg-[#F4E7B5]/60 text-[#064A45] border-[#D6A928]/40',
      icon: <Clock className="w-3.5 h-3.5 text-[#087F75] shrink-0" />,
    },
    perlu_perbaikan: {
      classes: 'bg-amber-50 text-amber-900 border-amber-300',
      icon: <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
    },
    tidak_memenuhi_syarat: {
      classes: 'bg-red-50 text-red-800 border-red-200',
      icon: <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />,
    },
    draft: {
      classes: 'bg-[#F4F8F7] text-[#71817E] border-[#E3ECE9]',
      icon: <FileEdit className="w-3.5 h-3.5 text-[#71817E] shrink-0" />,
    },
  };

  const c = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${c.classes}`}
    >
      {c.icon}
      {ELIGIBILITY_LABELS[status]}
    </span>
  );
};

export const EventStatusBadge: React.FC<{ status: EventStatus }> = ({ status }) => {
  const styles: Record<EventStatus, string> = {
    sedang_berlangsung: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    akan_datang: 'bg-[#F4E7B5]/70 text-[#064A45] border-[#D6A928]/40',
    selesai: 'bg-[#F4F8F7] text-[#075B55] border-[#E3ECE9]',
    ditutup: 'bg-amber-50 text-amber-800 border-amber-200',
    dibatalkan: 'bg-red-50 text-red-800 border-red-200',
    draft: 'bg-slate-50 text-[#71817E] border-[#E3ECE9]',
  };

  return (
    <span
      className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${styles[status]}`}
    >
      {EVENT_STATUS_LABELS[status]}
    </span>
  );
};

export const RegistrationSourceBadge: React.FC<{ source?: RegistrationSource }> = ({
  source = 'admin',
}) => {
  const config: Record<RegistrationSource, { classes: string; icon: React.ReactNode }> = {
    mandiri: {
      classes: 'bg-[#F4F8F7] text-[#075B55] border-[#087F75]/30',
      icon: <UserPlus className="w-3 h-3 text-[#087F75] shrink-0" />,
    },
    undangan: {
      classes: 'bg-[#F4E7B5]/55 text-[#064A45] border-[#D6A928]/45',
      icon: <MailCheck className="w-3 h-3 text-[#075B55] shrink-0" />,
    },
    admin: {
      classes: 'bg-slate-50 text-[#71817E] border-[#E3ECE9]',
      icon: <ShieldCheck className="w-3 h-3 text-[#71817E] shrink-0" />,
    },
  };
  const item = config[source] || config.admin;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${item.classes}`}
    >
      {item.icon}
      {REGISTRATION_SOURCE_LABELS[source] || 'Input Admin'}
    </span>
  );
};

export const InvitationStatusBadge: React.FC<{ status: InvitationStatus }> = ({ status }) => {
  const config: Record<InvitationStatus, { classes: string; icon: React.ReactNode }> = {
    pending: {
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Send className="w-3 h-3 text-amber-600 shrink-0" />,
    },
    claimed: {
      classes: 'bg-[#F4E7B5]/60 text-[#064A45] border-[#D6A928]/45',
      icon: <Clock className="w-3 h-3 text-[#075B55] shrink-0" />,
    },
    completed: {
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      icon: <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />,
    },
    revoked: {
      classes: 'bg-red-50 text-red-800 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600 shrink-0" />,
    },
  };
  const c = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${c.classes}`}
    >
      {c.icon}
      {INVITATION_STATUS_LABELS[status]}
    </span>
  );
};
