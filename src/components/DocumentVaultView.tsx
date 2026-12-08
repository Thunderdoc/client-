import React, { useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, FileText, X } from 'lucide-react';
import { EmptyStateCard, SegmentedPill } from './FigmaChrome';

const VAULT_PAGE_SIZE = 8;
import type {
  NoticeItem,
  RegionName,
  UserProfile,
  VaultDocument,
} from '../types/fieldForce';

interface DocumentVaultViewProps {
  user: UserProfile;
  visibleUsers: UserProfile[];
  documents: VaultDocument[];
  notices: NoticeItem[];
  onAddDocument: (payload: {
    title: string;
    category: VaultDocument['category'];
    version: string;
    summary: string;
    contentPreview: string;
    region: RegionName;
  }) => void;
  onToggleOfflineCache: (doc: VaultDocument) => void;
  onPostNotice: (payload: {
    title: string;
    body: string;
    priority: 'NORMAL' | 'URGENT';
    region: RegionName;
  }) => void;
  onMarkNoticeRead: (notice: NoticeItem) => void;
  initialTab?: 'notices' | 'vault';
}

export function DocumentVaultView({
  user,
  visibleUsers,
  documents,
  notices,
  onAddDocument,
  onToggleOfflineCache,
  onPostNotice,
  onMarkNoticeRead,
  initialTab = 'notices',
}: DocumentVaultViewProps) {
  const [tab, setTab] = useState<'notices' | 'vault'>(initialTab);
  const [catFilter, setCatFilter] = useState<'ALL' | 'VISUAL_AID' | 'POLICY'>('ALL');
  const [search, setSearch] = useState('');
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);

  const [docFormOpen, setDocFormOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<VaultDocument['category']>('POLICY');
  const [docVersion, setDocVersion] = useState('v1.0');
  const [docRegion, setDocRegion] = useState<RegionName>('All');
  const [docSummary, setDocSummary] = useState('');
  const [docPreviewText, setDocPreviewText] = useState('');

  const [noticeFormOpen, setNoticeFormOpen] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticePriority, setNoticePriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');
  const [noticeRegion, setNoticeRegion] = useState<RegionName>('All');
  const [noticesPage, setNoticesPage] = useState(1);
  const [docsPage, setDocsPage] = useState(1);

  const sortedNotices = useMemo(
    () => [...notices].filter((n) => n.isActive).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notices]
  );

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (!d.isActive) return false;
      if (catFilter === 'VISUAL_AID' && d.category !== 'VISUAL_AID' && d.category !== 'BROCHURE') {
        return false;
      }
      if (catFilter === 'POLICY' && d.category !== 'POLICY' && d.category !== 'PRICE_LIST') {
        return false;
      }
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.summary.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q)
      );
    });
  }, [documents, catFilter, search]);

  const activeTeamCount = useMemo(
    () => Math.max(1, visibleUsers.filter((u) => u.isActive && !u.blocked).length),
    [visibleUsers]
  );

  const handleSaveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (docTitle.trim().length < 2 || docSummary.trim().length < 3) return;
    onAddDocument({
      title: docTitle.trim(),
      category: docCategory,
      version: docVersion.trim() || 'v1.0',
      summary: docSummary.trim(),
      contentPreview: docPreviewText.trim() || docSummary.trim(),
      region: docRegion,
    });
    setDocTitle('');
    setDocSummary('');
    setDocPreviewText('');
    setDocFormOpen(false);
  };

  const handleSaveNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (noticeTitle.trim().length < 2 || noticeBody.trim().length < 3) return;
    onPostNotice({
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      priority: noticePriority,
      region: noticeRegion,
    });
    setNoticeTitle('');
    setNoticeBody('');
    setNoticeFormOpen(false);
  };

  return (
    <div className="space-y-4">
      <SegmentedPill
        value={tab}
        onChange={setTab}
        options={[
          { id: 'notices', label: 'Notice board' },
          { id: 'vault', label: 'Documents' },
        ]}
      />

      {tab === 'notices' ? (
        <div className="space-y-3.5">
          {/* Mint Pill Header */}
          <div className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] dark:bg-teal-950/60 px-5 flex items-center justify-center">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
              COMPANY UPDATES
            </span>
          </div>

          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setNoticeFormOpen((v) => !v)}
              className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
            >
              {noticeFormOpen ? 'Close notice form' : 'Post company notice'}
            </button>
          )}

          {noticeFormOpen && user.role === 'ADMIN' && (
            <form onSubmit={handleSaveNotice} className="figma-card p-4 space-y-3">
              <input
                type="text"
                aria-label="Notice title"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="Notice headline..."
                className="w-full min-h-[44px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Notice priority"
                  value={noticePriority}
                  onChange={(e) => setNoticePriority(e.target.value as 'NORMAL' | 'URGENT')}
                  className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
                >
                  <option value="NORMAL">Policy / Product Update</option>
                  <option value="URGENT">Pinned / Urgent</option>
                </select>
                <select
                  aria-label="Notice region"
                  value={noticeRegion}
                  onChange={(e) => setNoticeRegion(e.target.value as RegionName)}
                  className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
                >
                  <option value="All">All Regions</option>
                  <option value="Bihar">Bihar Only</option>
                  <option value="West Bengal">West Bengal Only</option>
                </select>
              </div>
              <textarea
                rows={3}
                aria-label="Notice body"
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Write instructions for the field team..."
                className="w-full rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent p-3 text-[13px]"
                required
              />
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
              >
                Broadcast notice
              </button>
            </form>
          )}

          {sortedNotices.length === 0 ? (
            <EmptyStateCard
              title="No active circulars"
              subtitle="Company notices and regional updates for your territory appear here."
            />
          ) : (
            <div className="space-y-3">
              {sortedNotices.slice(0, noticesPage * VAULT_PAGE_SIZE).map((notice) => {
                const isRead = notice.readBy.includes(user.uid);
                const dateLabel = new Date(notice.createdAt)
                  .toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
                  .toUpperCase();
                return (
                  <article key={notice.id} className="figma-card p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                        {notice.priority === 'URGENT' ? 'PINNED' : 'UPDATE'} · {dateLabel}
                      </p>
                      {user.role !== 'MR' && (
                        <span className="text-[11px] font-semibold text-[#5F706F] dark:text-slate-400 tabular-nums">
                          {notice.readBy.length}/{activeTeamCount} read
                        </span>
                      )}
                    </div>
                    <h3 className="text-[18px] font-bold text-[#0D2626] dark:text-white leading-snug">
                      {notice.title}
                    </h3>
                    <p className="text-[13px] text-[#5F706F] dark:text-slate-400 leading-relaxed">
                      {notice.body}
                    </p>
                    <div className="pt-1 flex items-center justify-between">
                      {isRead ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#2E7D32]">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Read confirmed</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onMarkNoticeRead(notice)}
                          className="min-h-[38px] px-4 rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[12px] font-semibold"
                        >
                          Mark as read
                        </button>
                      )}
                      <span className="text-[11px] text-[#5F706F] dark:text-slate-400">
                        {notice.region}
                      </span>
                    </div>
                  </article>
                );
              })}
              {sortedNotices.length > noticesPage * VAULT_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setNoticesPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                >
                  Load more ({sortedNotices.length - noticesPage * VAULT_PAGE_SIZE} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Search Input Card */}
          <div className="figma-card p-4 space-y-1">
            <label
              htmlFor="vault-search"
              className="text-[12px] font-medium text-[#5F706F] dark:text-slate-400 block"
            >
              Find a document
            </label>
            <input
              id="vault-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setDocsPage(1);
              }}
              placeholder="Search price list, policy, visual aid..."
              className="w-full bg-transparent text-[15px] font-medium text-[#0D2626] dark:text-white focus:outline-none"
            />
          </div>

          <SegmentedPill
            value={catFilter}
            onChange={(next) => {
              setCatFilter(next);
              setDocsPage(1);
            }}
            options={[
              { id: 'ALL', label: 'All' },
              { id: 'VISUAL_AID', label: 'Visual aids' },
              { id: 'POLICY', label: 'Policies' },
            ]}
          />

          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setDocFormOpen((v) => !v)}
              className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
            >
              {docFormOpen ? 'Close document form' : '+ Add document to vault'}
            </button>
          )}

          {docFormOpen && user.role === 'ADMIN' && (
            <form onSubmit={handleSaveDoc} className="figma-card p-4 space-y-3">
              <input
                type="text"
                aria-label="Document title"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title..."
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Document category"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as VaultDocument['category'])}
                  className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
                >
                  <option value="POLICY">Policy</option>
                  <option value="PRICE_LIST">Price List</option>
                  <option value="VISUAL_AID">Visual Aid</option>
                  <option value="BROCHURE">Brochure</option>
                </select>
                <select
                  aria-label="Document region"
                  value={docRegion}
                  onChange={(e) => setDocRegion(e.target.value as RegionName)}
                  className="min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[12px]"
                >
                  <option value="All">All Regions</option>
                  <option value="Bihar">Bihar</option>
                  <option value="West Bengal">West Bengal</option>
                </select>
              </div>
              <input
                type="text"
                aria-label="Document summary"
                value={docSummary}
                onChange={(e) => setDocSummary(e.target.value)}
                placeholder="Short summary..."
                className="w-full min-h-[42px] rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent px-3 text-[13px]"
                required
              />
              <textarea
                rows={3}
                aria-label="Document content"
                value={docPreviewText}
                onChange={(e) => setDocPreviewText(e.target.value)}
                placeholder="Offline reader text..."
                className="w-full rounded-xl border border-[#E5ECEA] dark:border-slate-700 bg-transparent p-3 text-[13px]"
              />
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-full bg-[#0B5D5E] text-white text-[13px] font-semibold"
              >
                Publish document
              </button>
            </form>
          )}

          {filteredDocs.length === 0 ? (
            <EmptyStateCard
              title="No matching documents"
              subtitle="Try clearing your search or switching document categories."
            />
          ) : (
            <div className="space-y-3">
              {filteredDocs.slice(0, docsPage * VAULT_PAGE_SIZE).map((docItem, idx) => (
                <div
                  key={docItem.id}
                  className={`figma-card ${
                    idx === 0 ? 'border-[1.5px] border-[#0B5D5E]' : ''
                  } p-4 space-y-2.5`}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(docItem)}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                        {docItem.category.replace('_', ' ')} · PDF
                      </p>
                      <p className="text-[16px] font-bold text-[#0D2626] dark:text-white truncate">
                        {docItem.title}
                      </p>
                      <p className="text-[12px] text-[#5F706F] dark:text-slate-400 tabular-nums">
                        {docItem.sizeKb} KB · {docItem.offlineCached ? 'Available offline' : 'Tap to preview'}
                      </p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[#0B5D5E] dark:text-teal-300 shrink-0" />
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5ECEA] dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onToggleOfflineCache(docItem)}
                      className={`min-h-[36px] px-3.5 rounded-full text-[12px] font-semibold ${
                        docItem.offlineCached
                          ? 'bg-[#E8F1F0] text-[#0B5D5E]'
                          : 'border border-[#E5ECEA] text-[#5F706F]'
                      }`}
                    >
                      {docItem.offlineCached ? 'Offline ready' : 'Cache offline'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(docItem)}
                      className="min-h-[36px] px-3.5 rounded-full bg-[#0B5D5E] text-white text-[12px] font-semibold inline-flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open</span>
                    </button>
                  </div>
                </div>
              ))}
              {filteredDocs.length > docsPage * VAULT_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setDocsPage((p) => p + 1)}
                  className="w-full min-h-[46px] rounded-full bg-[#E8F1F0] text-[#0B5D5E] text-[13px] font-semibold"
                >
                  Load more ({filteredDocs.length - docsPage * VAULT_PAGE_SIZE} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Document Reader Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#0D2626]/30 backdrop-blur-[2px] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vault-reader-title"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] rounded-t-[28px] bg-[#FAF8F5] dark:bg-[#111A1C] p-5 space-y-4 max-h-[82vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D5E] dark:text-teal-300">
                  {previewDoc.category.replace('_', ' ')} · {previewDoc.version} · {previewDoc.sizeKb} KB
                </p>
                <h3
                  id="vault-reader-title"
                  className="text-[19px] font-bold text-[#0D2626] dark:text-white mt-0.5"
                >
                  {previewDoc.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close document reader"
                onClick={() => setPreviewDoc(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5F706F] hover:bg-[#E8F1F0]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="figma-card p-4 text-[13px] text-[#0D2626] dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
              {previewDoc.contentPreview}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
