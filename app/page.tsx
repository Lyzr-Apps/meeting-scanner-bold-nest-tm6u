'use client'

import { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  FiMail,
  FiFileText,
  FiSearch,
  FiPlay,
  FiTrash2,
  FiPlus,
  FiDownload,
  FiSend,
  FiClock,
  FiChevronLeft,
  FiCheck,
  FiAlertCircle,
  FiX,
  FiList,
  FiHome,
  FiActivity,
  FiClipboard,
} from 'react-icons/fi'

// ---- Constants ----
const EXTRACTION_COORDINATOR_ID = '699654ad7952db745690f19a'
const EMAIL_SUMMARY_AGENT_ID = '6996549857d2aa7a58533dcf'
const HISTORY_STORAGE_KEY = 'meeting-notes-history'

// ---- Types ----
interface ActionItem {
  action_item: string
  assignee_name: string
  assignee_email: string
  deadline: string
  status: string
}

interface ExtractionResult {
  action_items: ActionItem[]
  total_items: number
  sources_used: string[]
  status: string
  message: string
}

interface HistoryEntry {
  id: string
  date: string
  gmailQuery: string
  docUrl: string
  itemCount: number
  sources: string[]
  actionItems: ActionItem[]
}

// ---- Sample Data ----
const SAMPLE_ACTION_ITEMS: ActionItem[] = [
  {
    action_item: 'Prepare Q1 budget review presentation for the finance committee',
    assignee_name: 'Sarah Chen',
    assignee_email: 'sarah.chen@company.com',
    deadline: '2025-02-28',
    status: 'Pending',
  },
  {
    action_item: 'Review and update the product roadmap with latest customer feedback',
    assignee_name: 'Marcus Johnson',
    assignee_email: 'marcus.j@company.com',
    deadline: '2025-03-05',
    status: 'In Progress',
  },
  {
    action_item: 'Schedule one-on-one meetings with all team leads for performance reviews',
    assignee_name: 'Emily Rodriguez',
    assignee_email: 'emily.r@company.com',
    deadline: '2025-03-10',
    status: 'Pending',
  },
  {
    action_item: 'Draft the new remote work policy and circulate for internal review',
    assignee_name: 'David Kim',
    assignee_email: 'david.kim@company.com',
    deadline: '2025-03-15',
    status: 'Pending',
  },
  {
    action_item: 'Coordinate with design team on the new landing page wireframes',
    assignee_name: 'Aisha Patel',
    assignee_email: 'aisha.p@company.com',
    deadline: '2025-03-01',
    status: 'Completed',
  },
]

const SAMPLE_HISTORY: HistoryEntry[] = [
  {
    id: 'sample-1',
    date: '2025-02-17T10:30:00Z',
    gmailQuery: 'subject:weekly sync from:team@company.com',
    docUrl: '',
    itemCount: 5,
    sources: ['Gmail'],
    actionItems: SAMPLE_ACTION_ITEMS,
  },
  {
    id: 'sample-2',
    date: '2025-02-14T14:15:00Z',
    gmailQuery: '',
    docUrl: 'https://docs.google.com/document/d/1abc-meeting-notes',
    itemCount: 3,
    sources: ['Google Docs'],
    actionItems: SAMPLE_ACTION_ITEMS.slice(0, 3),
  },
  {
    id: 'sample-3',
    date: '2025-02-10T09:00:00Z',
    gmailQuery: 'subject:sprint planning',
    docUrl: 'https://docs.google.com/document/d/2xyz-sprint',
    itemCount: 4,
    sources: ['Gmail', 'Google Docs'],
    actionItems: SAMPLE_ACTION_ITEMS.slice(0, 4),
  },
]

// ---- Helpers ----
function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2)
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return dateStr
  }
}

function getStatusColor(status: string): string {
  const s = (status ?? '').toLowerCase()
  if (s === 'completed' || s === 'done') return 'bg-green-100 text-green-800 border-green-200'
  if (s === 'in progress' || s === 'in_progress') return 'bg-blue-100 text-blue-800 border-blue-200'
  if (s === 'blocked' || s === 'overdue') return 'bg-red-100 text-red-800 border-red-200'
  return 'bg-amber-100 text-amber-800 border-amber-200'
}

function generateCSV(items: ActionItem[]): string {
  const header = 'Action Item,Assignee Name,Email Address,Deadline,Status'
  const rows = items.map(
    (item) =>
      `"${(item.action_item ?? '').replace(/"/g, '""')}","${item.assignee_name ?? ''}","${item.assignee_email ?? ''}","${item.deadline ?? ''}","${item.status ?? ''}"`
  )
  return [header, ...rows].join('\n')
}

function downloadCSV(items: ActionItem[]) {
  const csv = generateCSV(items)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `action-items-${new Date().toISOString().split('T')[0]}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

// ---- Inline Components ----

function LoadingSkeleton() {
  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center gap-3 mb-6">
        <FiActivity className="h-5 w-5 text-primary animate-spin" />
        <span className="text-sm font-medium text-muted-foreground">Extracting action items...</span>
      </div>
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-4 p-4 rounded-lg bg-card border border-border">
          <Skeleton className="h-4 w-4 rounded" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <div className="flex gap-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6">
      <div className="w-20 h-20 rounded-full bg-secondary flex items-center justify-center mb-6">
        <FiClipboard className="h-10 w-10 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold font-serif text-foreground mb-2">No action items found</h3>
      <p className="text-sm text-muted-foreground text-center max-w-sm">
        Try a different search query or paste a Google Doc link to extract action items from your meeting notes.
      </p>
    </div>
  )
}

function AgentInfoFooter({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    {
      id: EXTRACTION_COORDINATOR_ID,
      name: 'Extraction Coordinator',
      purpose: 'Orchestrates fetching and parsing meeting notes, extracts structured action items',
    },
    {
      id: EMAIL_SUMMARY_AGENT_ID,
      name: 'Email Summary Agent',
      purpose: 'Sends formatted email summaries and generates CSV exports of action items',
    },
  ]

  return (
    <div className="border-t border-border bg-card/50 px-6 py-4">
      <div className="flex items-center gap-2 mb-3">
        <FiActivity className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Powered by AI Agents</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {agents.map((agent) => (
          <div
            key={agent.id}
            className={cn(
              'flex items-start gap-2 p-2.5 rounded-lg border text-xs',
              activeAgentId === agent.id
                ? 'border-primary/40 bg-primary/5'
                : 'border-border bg-background'
            )}
          >
            <div
              className={cn(
                'w-2 h-2 rounded-full mt-1 shrink-0',
                activeAgentId === agent.id ? 'bg-primary animate-pulse' : 'bg-muted-foreground/30'
              )}
            />
            <div>
              <span className="font-medium text-foreground">{agent.name}</span>
              <p className="text-muted-foreground mt-0.5 leading-relaxed">{agent.purpose}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---- Main Page ----
export default function Page() {
  // Navigation state
  const [currentView, setCurrentView] = useState<'dashboard' | 'results' | 'history'>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // Input state
  const [gmailQuery, setGmailQuery] = useState('')
  const [docUrl, setDocUrl] = useState('')

  // Results state
  const [actionItems, setActionItems] = useState<ActionItem[]>([])
  const [extractionResult, setExtractionResult] = useState<ExtractionResult | null>(null)
  const [editMode, setEditMode] = useState(false)

  // Email state
  const [recipientEmail, setRecipientEmail] = useState('')
  const [emailSending, setEmailSending] = useState(false)
  const [emailBanner, setEmailBanner] = useState<{ type: 'success' | 'error'; message: string; downloadUrl?: string } | null>(null)

  // Loading / error
  const [extracting, setExtracting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Session for agent activity
  const [sessionId, setSessionId] = useState<string | null>(null)

  // Agent activity monitoring
  const agentActivity = useLyzrAgentEvents(sessionId)

  // Sample data toggle
  const [showSampleData, setShowSampleData] = useState(false)

  // History
  const [history, setHistory] = useState<HistoryEntry[]>([])

  // Load history from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(HISTORY_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          setHistory(parsed)
        }
      }
    } catch {
      // ignore
    }
  }, [])

  // Save history to localStorage
  const saveHistory = useCallback((entries: HistoryEntry[]) => {
    setHistory(entries)
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries))
    } catch {
      // ignore
    }
  }, [])

  // ---- Extract Action Items ----
  const handleExtract = useCallback(async () => {
    if (!gmailQuery.trim() && !docUrl.trim()) {
      setError('Please enter a Gmail search query or a Google Doc URL to proceed.')
      return
    }

    setError(null)
    setExtracting(true)
    setEmailBanner(null)
    setActiveAgentId(EXTRACTION_COORDINATOR_ID)
    agentActivity.setProcessing(true)

    const messageParts: string[] = ['Extract action items from the following meeting notes:']
    if (gmailQuery.trim()) {
      messageParts.push(`\nGmail Search Query: ${gmailQuery.trim()}`)
    }
    if (docUrl.trim()) {
      messageParts.push(`\nGoogle Doc URL: ${docUrl.trim()}`)
    }
    messageParts.push('\nPlease identify all action items, assignee names, email addresses, deadlines, and set initial status as "Pending".')

    try {
      const result = await callAIAgent(messageParts.join('\n'), EXTRACTION_COORDINATOR_ID)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result.success) {
        const data = result?.response?.result ?? {}
        const items = Array.isArray(data?.action_items) ? data.action_items : []
        const sources = Array.isArray(data?.sources_used) ? data.sources_used : []

        setActionItems(items)
        setExtractionResult({
          action_items: items,
          total_items: typeof data?.total_items === 'number' ? data.total_items : items.length,
          sources_used: sources,
          status: data?.status ?? 'completed',
          message: data?.message ?? '',
        })

        // Save to history
        const entry: HistoryEntry = {
          id: generateId(),
          date: new Date().toISOString(),
          gmailQuery: gmailQuery.trim(),
          docUrl: docUrl.trim(),
          itemCount: items.length,
          sources,
          actionItems: items,
        }
        saveHistory([entry, ...history].slice(0, 20))

        setCurrentView('results')
      } else {
        setError(result?.error ?? result?.response?.message ?? 'Failed to extract action items. Please try again.')
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.')
    } finally {
      setExtracting(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }, [gmailQuery, docUrl, history, saveHistory, agentActivity])

  // ---- Send Email Summary ----
  const handleSendEmail = useCallback(async () => {
    if (!recipientEmail.trim()) {
      setEmailBanner({ type: 'error', message: 'Please enter a recipient email address.' })
      return
    }

    const items = actionItems
    if (items.length === 0) {
      setEmailBanner({ type: 'error', message: 'No action items to send.' })
      return
    }

    setEmailSending(true)
    setEmailBanner(null)
    setActiveAgentId(EMAIL_SUMMARY_AGENT_ID)
    agentActivity.setProcessing(true)

    const itemsStr = items
      .map(
        (item, i) =>
          `${i + 1}. Action: ${item.action_item ?? 'N/A'} | Assignee: ${item.assignee_name ?? 'N/A'} (${item.assignee_email ?? 'N/A'}) | Deadline: ${item.deadline ?? 'N/A'} | Status: ${item.status ?? 'Pending'}`
      )
      .join('\n')

    const message = `Send an email summary of the following action items to ${recipientEmail.trim()}:\n\nAction Items:\n${itemsStr}\n\nPlease send a well-formatted email and generate a CSV file with columns: Action Item, Assignee Name, Email Address, Deadline, Status.`

    try {
      const result = await callAIAgent(message, EMAIL_SUMMARY_AGENT_ID)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result.success) {
        const data = result?.response?.result ?? {}
        const artifactFiles = Array.isArray(result?.module_outputs?.artifact_files) ? result.module_outputs!.artifact_files : []
        const downloadUrl = artifactFiles.length > 0 ? artifactFiles[0]?.file_url : undefined

        setEmailBanner({
          type: 'success',
          message: data?.message ?? `Email summary sent successfully to ${recipientEmail.trim()}.`,
          downloadUrl,
        })
        setRecipientEmail('')
      } else {
        setEmailBanner({
          type: 'error',
          message: result?.error ?? result?.response?.message ?? 'Failed to send email. Please try again.',
        })
      }
    } catch {
      setEmailBanner({ type: 'error', message: 'An unexpected error occurred while sending the email.' })
    } finally {
      setEmailSending(false)
      setActiveAgentId(null)
      agentActivity.setProcessing(false)
    }
  }, [recipientEmail, actionItems, agentActivity])

  // ---- Row Editing ----
  const updateItem = useCallback((index: number, field: keyof ActionItem, value: string) => {
    setActionItems((prev) => {
      const copy = [...prev]
      if (copy[index]) {
        copy[index] = { ...copy[index], [field]: value }
      }
      return copy
    })
  }, [])

  const deleteItem = useCallback((index: number) => {
    setActionItems((prev) => prev.filter((_, i) => i !== index))
  }, [])

  const addItem = useCallback(() => {
    setActionItems((prev) => [
      ...prev,
      { action_item: '', assignee_name: '', assignee_email: '', deadline: '', status: 'Pending' },
    ])
  }, [])

  // ---- Load from history ----
  const loadFromHistory = useCallback((entry: HistoryEntry) => {
    setActionItems(Array.isArray(entry.actionItems) ? entry.actionItems : [])
    setExtractionResult({
      action_items: entry.actionItems,
      total_items: entry.itemCount,
      sources_used: entry.sources,
      status: 'loaded',
      message: 'Loaded from history',
    })
    setGmailQuery(entry.gmailQuery ?? '')
    setDocUrl(entry.docUrl ?? '')
    setEditMode(false)
    setEmailBanner(null)
    setCurrentView('results')
  }, [])

  // ---- Determine display data ----
  const displayItems = showSampleData && currentView === 'dashboard' ? SAMPLE_ACTION_ITEMS : actionItems
  const displayHistory = showSampleData ? SAMPLE_HISTORY : history

  // ---- Render ----
  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside
        className={cn(
          'flex flex-col border-r border-border bg-card/60 transition-all duration-300 shrink-0',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        {/* Sidebar Header */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-border">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center shrink-0">
            <FiFileText className="h-5 w-5 text-primary-foreground" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <h1 className="text-sm font-semibold font-serif text-foreground truncate">Meeting Notes</h1>
              <p className="text-xs text-muted-foreground truncate">Action Item Extractor</p>
            </div>
          )}
        </div>

        {/* Nav Items */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          <button
            onClick={() => setCurrentView('dashboard')}
            className={cn(
              'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
              currentView === 'dashboard'
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            <FiHome className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>Dashboard</span>}
          </button>
          <button
            onClick={() => setCurrentView('history')}
            className={cn(
              'flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
              currentView === 'history'
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            <FiClock className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>History</span>}
          </button>
        </nav>

        {/* Sidebar Toggle */}
        <div className="px-3 py-3 border-t border-border">
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="flex items-center justify-center w-full p-2 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            <FiChevronLeft
              className={cn('h-4 w-4 transition-transform', sidebarCollapsed && 'rotate-180')}
            />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Bar */}
        <header className="flex items-center justify-between px-6 py-4 border-b border-border bg-card/40 shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold font-serif text-foreground">
              {currentView === 'dashboard' && 'Dashboard'}
              {currentView === 'results' && 'Extraction Results'}
              {currentView === 'history' && 'Extraction History'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">
              Sample Data
            </Label>
            <Switch
              id="sample-toggle"
              checked={showSampleData}
              onCheckedChange={setShowSampleData}
            />
          </div>
        </header>

        {/* Content Area */}
        <ScrollArea className="flex-1">
          <div className="p-6 max-w-5xl mx-auto w-full">
            {/* ===================== DASHBOARD VIEW ===================== */}
            {currentView === 'dashboard' && (
              <div className="space-y-6">
                {/* Input Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Gmail Search Card */}
                  <Card className="shadow-md border-border">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                          <FiMail className="h-4.5 w-4.5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-sm font-semibold font-serif">Search Gmail for Meeting Notes</CardTitle>
                          <CardDescription className="text-xs">Enter a Gmail search query to find meeting emails</CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <Label htmlFor="gmail-query" className="text-xs font-medium">Gmail Search Query</Label>
                        <Input
                          id="gmail-query"
                          placeholder="e.g., subject:weekly sync from:team@co.com"
                          value={showSampleData && !gmailQuery ? 'subject:weekly sync from:team@company.com' : gmailQuery}
                          onChange={(e) => setGmailQuery(e.target.value)}
                          className="text-sm"
                        />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Google Doc Card */}
                  <Card className="shadow-md border-border">
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center">
                          <FiFileText className="h-4.5 w-4.5 text-accent" />
                        </div>
                        <div>
                          <CardTitle className="text-sm font-semibold font-serif">Google Doc Meeting Notes</CardTitle>
                          <CardDescription className="text-xs">Paste a link to a Google Doc with meeting notes</CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <Label htmlFor="doc-url" className="text-xs font-medium">Google Doc URL</Label>
                        <Input
                          id="doc-url"
                          placeholder="Paste Google Doc link"
                          value={showSampleData && !docUrl ? 'https://docs.google.com/document/d/1abc-meeting-notes' : docUrl}
                          onChange={(e) => setDocUrl(e.target.value)}
                          className="text-sm"
                        />
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Error Banner */}
                {error && (
                  <div className="flex items-center gap-3 p-4 rounded-lg bg-destructive/10 border border-destructive/20">
                    <FiAlertCircle className="h-5 w-5 text-destructive shrink-0" />
                    <p className="text-sm text-destructive flex-1">{error}</p>
                    <button onClick={() => setError(null)} className="text-destructive hover:text-destructive/80">
                      <FiX className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Extract Button */}
                <Button
                  onClick={handleExtract}
                  disabled={extracting}
                  className="w-full h-12 text-sm font-medium shadow-md"
                  size="lg"
                >
                  {extracting ? (
                    <>
                      <FiActivity className="mr-2 h-4 w-4 animate-spin" />
                      Extracting Action Items...
                    </>
                  ) : (
                    <>
                      <FiPlay className="mr-2 h-4 w-4" />
                      Extract Action Items
                    </>
                  )}
                </Button>

                {/* Loading State */}
                {extracting && <LoadingSkeleton />}

                {/* Agent Activity Panel */}
                {agentActivity.isProcessing && (
                  <AgentActivityPanel
                    isConnected={agentActivity.isConnected}
                    events={agentActivity.events}
                    thinkingEvents={agentActivity.thinkingEvents}
                    lastThinkingMessage={agentActivity.lastThinkingMessage}
                    activeAgentId={agentActivity.activeAgentId}
                    activeAgentName={agentActivity.activeAgentName}
                    isProcessing={agentActivity.isProcessing}
                    className="mt-4"
                  />
                )}

                {/* Recent Extractions */}
                <div className="mt-2">
                  <h3 className="text-sm font-semibold font-serif text-foreground mb-3 flex items-center gap-2">
                    <FiClock className="h-4 w-4 text-muted-foreground" />
                    Recent Extractions
                  </h3>
                  {displayHistory.length === 0 ? (
                    <Card className="shadow-sm border-border">
                      <CardContent className="py-8 text-center">
                        <p className="text-sm text-muted-foreground">
                          No extraction history yet. Start by searching Gmail or pasting a Google Doc link above.
                        </p>
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-2">
                      {displayHistory.slice(0, 5).map((entry) => (
                        <button
                          key={entry.id}
                          onClick={() => loadFromHistory(entry)}
                          className="w-full text-left p-4 rounded-lg bg-card border border-border shadow-sm hover:shadow-md hover:border-primary/30 transition-all duration-200"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <FiList className="h-4 w-4 text-muted-foreground shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">
                                  {entry.gmailQuery || entry.docUrl || 'Extraction'}
                                </p>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {formatDate(entry.date)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 ml-3">
                              {Array.isArray(entry.sources) &&
                                entry.sources.map((src) => (
                                  <Badge
                                    key={src}
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0.5"
                                  >
                                    {src}
                                  </Badge>
                                ))}
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0.5">
                                {entry.itemCount} items
                              </Badge>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ===================== RESULTS VIEW ===================== */}
            {currentView === 'results' && (
              <div className="space-y-6">
                {/* Results Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {Array.isArray(extractionResult?.sources_used) &&
                      extractionResult!.sources_used.map((src) => (
                        <Badge key={src} variant="secondary" className="text-xs gap-1.5">
                          {src.toLowerCase().includes('gmail') ? (
                            <FiMail className="h-3 w-3" />
                          ) : (
                            <FiFileText className="h-3 w-3" />
                          )}
                          {src}
                        </Badge>
                      ))}
                    <Badge variant="outline" className="text-xs">
                      {actionItems.length} action items
                    </Badge>
                    {extractionResult?.message && (
                      <span className="text-xs text-muted-foreground">{extractionResult.message}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="edit-mode-toggle" className="text-xs text-muted-foreground cursor-pointer">
                      Edit Mode
                    </Label>
                    <Switch
                      id="edit-mode-toggle"
                      checked={editMode}
                      onCheckedChange={setEditMode}
                    />
                  </div>
                </div>

                {/* Email Banner */}
                {emailBanner && (
                  <div
                    className={cn(
                      'flex items-center gap-3 p-4 rounded-lg border',
                      emailBanner.type === 'success'
                        ? 'bg-green-50 border-green-200 text-green-800'
                        : 'bg-destructive/10 border-destructive/20 text-destructive'
                    )}
                  >
                    {emailBanner.type === 'success' ? (
                      <FiCheck className="h-5 w-5 shrink-0" />
                    ) : (
                      <FiAlertCircle className="h-5 w-5 shrink-0" />
                    )}
                    <p className="text-sm flex-1">{emailBanner.message}</p>
                    {emailBanner.downloadUrl && (
                      <a
                        href={emailBanner.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium underline hover:no-underline"
                      >
                        Download CSV
                      </a>
                    )}
                    <button onClick={() => setEmailBanner(null)}>
                      <FiX className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Error Banner */}
                {error && (
                  <div className="flex items-center gap-3 p-4 rounded-lg bg-destructive/10 border border-destructive/20">
                    <FiAlertCircle className="h-5 w-5 text-destructive shrink-0" />
                    <p className="text-sm text-destructive flex-1">{error}</p>
                    <Button variant="outline" size="sm" onClick={handleExtract} className="text-xs shrink-0">
                      Retry
                    </Button>
                    <button onClick={() => setError(null)} className="text-destructive hover:text-destructive/80">
                      <FiX className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Action Items Table */}
                {actionItems.length === 0 && !extracting ? (
                  <EmptyState />
                ) : extracting ? (
                  <LoadingSkeleton />
                ) : (
                  <Card className="shadow-md border-border overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border bg-secondary/50">
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs uppercase tracking-wide w-[40%]">Action Item</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs uppercase tracking-wide">Assignee</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs uppercase tracking-wide">Email</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs uppercase tracking-wide">Deadline</th>
                            <th className="text-left px-4 py-3 font-medium text-muted-foreground text-xs uppercase tracking-wide">Status</th>
                            {editMode && (
                              <th className="text-center px-4 py-3 font-medium text-muted-foreground text-xs uppercase tracking-wide w-12"></th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {actionItems.map((item, idx) => (
                            <tr
                              key={idx}
                              className="border-b border-border last:border-b-0 hover:bg-secondary/30 transition-colors"
                            >
                              <td className="px-4 py-3">
                                {editMode ? (
                                  <Input
                                    value={item.action_item ?? ''}
                                    onChange={(e) => updateItem(idx, 'action_item', e.target.value)}
                                    className="text-sm h-8"
                                  />
                                ) : (
                                  <span className="text-foreground leading-relaxed">{item.action_item ?? ''}</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {editMode ? (
                                  <Input
                                    value={item.assignee_name ?? ''}
                                    onChange={(e) => updateItem(idx, 'assignee_name', e.target.value)}
                                    className="text-sm h-8"
                                  />
                                ) : (
                                  <span className="text-foreground font-medium">{item.assignee_name ?? ''}</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {editMode ? (
                                  <Input
                                    type="email"
                                    value={item.assignee_email ?? ''}
                                    onChange={(e) => updateItem(idx, 'assignee_email', e.target.value)}
                                    className="text-sm h-8"
                                  />
                                ) : (
                                  <span className="text-muted-foreground">{item.assignee_email ?? ''}</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {editMode ? (
                                  <Input
                                    value={item.deadline ?? ''}
                                    onChange={(e) => updateItem(idx, 'deadline', e.target.value)}
                                    className="text-sm h-8"
                                  />
                                ) : (
                                  <span className="text-muted-foreground">{item.deadline ?? ''}</span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {editMode ? (
                                  <Select
                                    value={item.status ?? 'Pending'}
                                    onValueChange={(val) => updateItem(idx, 'status', val)}
                                  >
                                    <SelectTrigger className="h-8 text-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="Pending">Pending</SelectItem>
                                      <SelectItem value="In Progress">In Progress</SelectItem>
                                      <SelectItem value="Completed">Completed</SelectItem>
                                      <SelectItem value="Blocked">Blocked</SelectItem>
                                    </SelectContent>
                                  </Select>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className={cn('text-xs border', getStatusColor(item.status ?? 'Pending'))}
                                  >
                                    {item.status ?? 'Pending'}
                                  </Badge>
                                )}
                              </td>
                              {editMode && (
                                <td className="px-4 py-3 text-center">
                                  <button
                                    onClick={() => deleteItem(idx)}
                                    className="text-muted-foreground hover:text-destructive transition-colors p-1"
                                    title="Delete row"
                                  >
                                    <FiTrash2 className="h-4 w-4" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Add Row Button */}
                    {editMode && (
                      <div className="px-4 py-3 border-t border-border bg-secondary/20">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={addItem}
                          className="text-xs gap-1.5 text-muted-foreground hover:text-foreground"
                        >
                          <FiPlus className="h-3.5 w-3.5" />
                          Add Row
                        </Button>
                      </div>
                    )}
                  </Card>
                )}

                {/* Action Bar */}
                {actionItems.length > 0 && (
                  <Card className="shadow-md border-border">
                    <CardContent className="p-6">
                      <div className="space-y-4">
                        {/* Send Email Section */}
                        <div>
                          <Label htmlFor="recipient-email" className="text-xs font-medium mb-2 block">
                            Send Email Summary
                          </Label>
                          <div className="flex gap-3">
                            <Input
                              id="recipient-email"
                              type="email"
                              placeholder="recipient@company.com"
                              value={recipientEmail}
                              onChange={(e) => setRecipientEmail(e.target.value)}
                              className="text-sm flex-1"
                            />
                            <Button
                              onClick={handleSendEmail}
                              disabled={emailSending || !recipientEmail.trim()}
                              className="gap-2 shrink-0"
                            >
                              {emailSending ? (
                                <>
                                  <FiActivity className="h-4 w-4 animate-spin" />
                                  Sending...
                                </>
                              ) : (
                                <>
                                  <FiSend className="h-4 w-4" />
                                  Send Email
                                </>
                              )}
                            </Button>
                          </div>
                        </div>

                        <Separator />

                        {/* Download & Back */}
                        <div className="flex items-center justify-between">
                          <Button
                            variant="outline"
                            onClick={() => downloadCSV(actionItems)}
                            className="gap-2 text-sm"
                          >
                            <FiDownload className="h-4 w-4" />
                            Download CSV
                          </Button>
                          <button
                            onClick={() => {
                              setCurrentView('dashboard')
                              setEditMode(false)
                              setEmailBanner(null)
                            }}
                            className="text-sm text-muted-foreground hover:text-primary transition-colors flex items-center gap-1.5"
                          >
                            <FiChevronLeft className="h-3.5 w-3.5" />
                            Back to Dashboard
                          </button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Agent Activity Panel */}
                {agentActivity.isProcessing && (
                  <AgentActivityPanel
                    isConnected={agentActivity.isConnected}
                    events={agentActivity.events}
                    thinkingEvents={agentActivity.thinkingEvents}
                    lastThinkingMessage={agentActivity.lastThinkingMessage}
                    activeAgentId={agentActivity.activeAgentId}
                    activeAgentName={agentActivity.activeAgentName}
                    isProcessing={agentActivity.isProcessing}
                    className="mt-4"
                  />
                )}
              </div>
            )}

            {/* ===================== HISTORY VIEW ===================== */}
            {currentView === 'history' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold font-serif text-foreground">
                    All Extractions ({displayHistory.length})
                  </h3>
                </div>

                {displayHistory.length === 0 ? (
                  <Card className="shadow-sm border-border">
                    <CardContent className="py-12 text-center">
                      <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto mb-4">
                        <FiClock className="h-8 w-8 text-muted-foreground" />
                      </div>
                      <h4 className="text-sm font-semibold text-foreground mb-1">No history yet</h4>
                      <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                        Your past extractions will appear here. Go to the Dashboard to get started.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4 text-xs"
                        onClick={() => setCurrentView('dashboard')}
                      >
                        Go to Dashboard
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {displayHistory.map((entry) => (
                      <Card
                        key={entry.id}
                        className="shadow-sm border-border hover:shadow-md hover:border-primary/30 transition-all duration-200 cursor-pointer"
                        onClick={() => loadFromHistory(entry)}
                      >
                        <CardContent className="p-5">
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 mb-1.5">
                                <FiClock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                <span className="text-xs text-muted-foreground">{formatDate(entry.date)}</span>
                              </div>
                              {entry.gmailQuery && (
                                <div className="flex items-center gap-2 mb-1">
                                  <FiSearch className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                  <p className="text-sm text-foreground truncate">{entry.gmailQuery}</p>
                                </div>
                              )}
                              {entry.docUrl && (
                                <div className="flex items-center gap-2 mb-1">
                                  <FiFileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                  <p className="text-sm text-foreground truncate">{entry.docUrl}</p>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {Array.isArray(entry.sources) &&
                                entry.sources.map((src) => (
                                  <Badge key={src} variant="secondary" className="text-[10px]">
                                    {src}
                                  </Badge>
                                ))}
                              <Badge variant="outline" className="text-[10px]">
                                {entry.itemCount} items
                              </Badge>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Footer */}
        <AgentInfoFooter activeAgentId={activeAgentId} />
      </main>
    </div>
  )
}
