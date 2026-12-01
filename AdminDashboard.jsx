import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Shield, Eye, EyeOff, Lock, RefreshCw, Trash2, Upload, Search, FileText, File } from 'lucide-react'
import useTheme from '../hooks/useTheme'
import toast from 'react-hot-toast'
import axios from 'axios'

const ADMIN_TOKEN_KEY = 'ssu_admin_token'

function FileIcon({ ext }) {
  const configs = {
    pdf:  { bg: '#ff4d4d22', border: '#ff4d4d55', color: '#ff6b6b', label: 'PDF' },
    docx: { bg: '#4d79ff22', border: '#4d79ff55', color: '#6b8fff', label: 'DOC' },
    pptx: { bg: '#ff9a3c22', border: '#ff9a3c55', color: '#ffb347', label: 'PPT' },
    txt:  { bg: '#a0a0a022', border: '#a0a0a055', color: '#c0c0c0', label: 'TXT' },
  }
  const c = configs[ext] || configs.txt
  return (
    <div style={{ width: 48, height: 56, borderRadius: 8, background: c.bg, border: `1.5px solid ${c.border}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0, gap: 2 }}>
      <File size={18} color={c.color} />
      <span style={{ fontSize: 8, fontWeight: 800, color: c.color, letterSpacing: '0.05em' }}>{c.label}</span>
    </div>
  )
}

function StatCard({ label, value, color }) {
  return (
    <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: '16px 20px' }}>
      <div style={{ fontSize: 26, fontWeight: 800, color: color || '#f0e6d3', fontFamily: "'Playfair Display', serif" }}>{value}</div>
      <div style={{ fontSize: 11, color: '#6b4a4a', marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</div>
    </div>
  )
}

export default function AdminDashboard() {
  const { theme } = useTheme()
  const [token, setToken] = useState(() => localStorage.getItem(ADMIN_TOKEN_KEY) || '')
  const [tokenInput, setTokenInput] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [documents, setDocuments] = useState([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef(null)

  useEffect(() => { if (token) verifyToken(token) }, [])

  const verifyToken = async (t) => {
    try {
      await axios.get('/api/verify_admin', { headers: { Authorization: `Bearer ${t}` } })
      setToken(t)
      setIsAuthenticated(true)
      localStorage.setItem(ADMIN_TOKEN_KEY, t)
      loadDocuments(t)
    } catch {
      setIsAuthenticated(false)
      localStorage.removeItem(ADMIN_TOKEN_KEY)
    }
  }

  const handleLogin = async () => {
    if (!tokenInput.trim()) return toast.error('Enter admin token')
    try {
      await axios.get('/api/verify_admin', { headers: { Authorization: `Bearer ${tokenInput.trim()}` } })
      setToken(tokenInput.trim())
      setIsAuthenticated(true)
      localStorage.setItem(ADMIN_TOKEN_KEY, tokenInput.trim())
      loadDocuments(tokenInput.trim())
    } catch {
      toast.error('Invalid token')
    }
  }

  const handleLogout = () => {
    setIsAuthenticated(false)
    setToken('')
    setTokenInput('')
    localStorage.removeItem(ADMIN_TOKEN_KEY)
    toast('Logged out')
  }

  const loadDocuments = async (t) => {
    setLoading(true)
    try {
      const { data } = await axios.get('/api/documents', { headers: { Authorization: `Bearer ${t || token}` } })
      setDocuments(data.documents || [])
    } catch { toast.error('Failed to load documents') }
    finally { setLoading(false) }
  }

  const handleUpload = async (file) => {
    if (!file) return
    const ext = file.name.split('.').pop().toLowerCase()
    if (!['pdf', 'docx', 'txt', 'pptx'].includes(ext)) return toast.error('Only PDF, DOCX, TXT, PPTX allowed')
    setUploading(true)
    setUploadProgress(0)
    const formData = new FormData()
    formData.append('file', file)
    try {
      const { data } = await axios.post('/api/upload_document', formData, {
        headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` },
        onUploadProgress: (e) => setUploadProgress(Math.round((e.loaded * 100) / e.total))
      })
      toast.success(`Indexed ${data.chunks_created} chunks from ${file.name}`)
      loadDocuments()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
      setUploadProgress(0)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDelete = async (docId, name) => {
    if (!confirm(`Delete "${name}"?`)) return
    try {
      await axios.delete(`/api/documents/${docId}`, { headers: { Authorization: `Bearer ${token}` } })
      toast.success('Deleted')
      loadDocuments()
    } catch { toast.error('Delete failed') }
  }

  const handleReindex = async () => {
    try {
      await axios.post('/api/reindex_documents', {}, { headers: { Authorization: `Bearer ${token}` } })
      toast.success('Reindex complete')
      loadDocuments()
    } catch { toast.error('Reindex failed') }
  }

  const filtered = documents.filter(d =>
    (d.doc_title || d.file_name || '').toLowerCase().includes(search.toLowerCase())
  )

  const totalChunks = documents.reduce((sum, d) => sum + (d.chunk_count || d.chunks || 0), 0)
  const typeSummary = Object.entries(
    documents.reduce((acc, d) => { const e = (d.file_name || '').split('.').pop().toUpperCase(); if (e) acc[e] = (acc[e] || 0) + 1; return acc }, {})
  ).map(([e, n]) => `${n} ${e}`).join(' · ')

  // ── LOGIN ──────────────────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#0d0608', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '16px 28px', borderBottom: '1px solid rgba(107,26,42,0.3)' }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#6b4a4a', textDecoration: 'none', fontSize: 13 }}>
            <ArrowLeft size={15} /> Back to chat
          </Link>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 380, background: 'rgba(20,8,12,0.9)', border: '1px solid rgba(107,26,42,0.4)', borderRadius: 20, padding: 40, textAlign: 'center' }}>
            <div style={{ width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg,#6b1a2a,#9b2335)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <Shield size={24} color='#f0e6d3' />
            </div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#f0e6d3', fontFamily: "'Playfair Display', serif", marginBottom: 6 }}>Admin Access</div>
            <div style={{ fontSize: 13, color: '#6b4a4a', marginBottom: 28 }}>Enter your token to manage documents</div>
            <div style={{ position: 'relative', marginBottom: 14 }}>
              <input
                type={showToken ? 'text' : 'password'}
                placeholder="Admin token..."
                value={tokenInput}
                onChange={e => setTokenInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                style={{ width: '100%', padding: '11px 42px 11px 16px', borderRadius: 10, border: '1px solid rgba(107,26,42,0.4)', background: 'rgba(30,10,15,0.8)', color: '#f0e6d3', fontSize: 14, outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }}
              />
              <button onClick={() => setShowToken(v => !v)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#6b4a4a', display: 'flex' }}>
                {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <button onClick={handleLogin} style={{ width: '100%', padding: '11px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#6b1a2a,#9b2335)', color: '#f0e6d3', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Lock size={14} /> Login
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ── DASHBOARD ──────────────────────────────────────────────────
  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#0d0608', color: '#f0e6d3', fontFamily: 'inherit' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 28px', borderBottom: '1px solid rgba(107,26,42,0.3)', background: 'rgba(13,6,8,0.9)', backdropFilter: 'blur(12px)', position: 'sticky', top: 0, zIndex: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#6b4a4a', textDecoration: 'none', fontSize: 13 }}>
            <ArrowLeft size={15} /> Chat
          </Link>
          <div style={{ width: 1, height: 16, background: 'rgba(107,26,42,0.4)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: 'linear-gradient(135deg,#6b1a2a,#9b2335)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Shield size={13} color='#f0e6d3' />
            </div>
            <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: '#f0e6d3' }}>Document Manager</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={handleReindex} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: '1px solid rgba(107,26,42,0.4)', background: 'transparent', color: '#b89a8a', fontSize: 12, cursor: 'pointer' }}>
            <RefreshCw size={13} /> Reindex All
          </button>
          <button onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', fontSize: 12, cursor: 'pointer' }}>
            Logout
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 960, margin: '0 auto', padding: '32px 24px' }}>
        {/* Stats */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 28 }}>
          <StatCard label="Documents" value={documents.length} color='#f0e6d3' />
          <StatCard label="Total Chunks" value={totalChunks || '—'} color='#c4873a' />
          <StatCard label="File Types" value={typeSummary || '—'} color='#b89a8a' />
        </div>

        {/* Upload zone */}
        <div
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files[0]) }}
          onClick={() => fileInputRef.current?.click()}
          style={{ border: `2px dashed ${dragOver ? '#9b2335' : 'rgba(107,26,42,0.4)'}`, borderRadius: 14, padding: '28px 20px', textAlign: 'center', cursor: 'pointer', marginBottom: 24, background: dragOver ? 'rgba(155,35,53,0.06)' : 'rgba(20,8,12,0.4)', transition: 'all 0.2s' }}
        >
          <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt,.pptx" onChange={e => handleUpload(e.target.files[0])} style={{ display: 'none' }} />
          <Upload size={26} color={dragOver ? '#9b2335' : '#4a2a2a'} style={{ margin: '0 auto 10px' }} />
          <div style={{ fontSize: 14, color: '#b89a8a', fontWeight: 600 }}>
            {uploading ? `Uploading... ${uploadProgress}%` : 'Drop a file here or click to upload'}
          </div>
          <div style={{ fontSize: 12, color: '#4a2a2a', marginTop: 4 }}>PDF · DOCX · TXT · PPTX</div>
          {uploading && (
            <div style={{ height: 3, background: 'rgba(107,26,42,0.3)', borderRadius: 2, marginTop: 14, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${uploadProgress}%`, background: 'linear-gradient(90deg,#6b1a2a,#9b2335)', borderRadius: 2, transition: 'width 0.3s' }} />
            </div>
          )}
        </div>

        {/* Documents list */}
        <div style={{ background: 'rgba(20,8,12,0.6)', border: '1px solid rgba(107,26,42,0.25)', borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid rgba(107,26,42,0.2)' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#f0e6d3', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Documents ({filtered.length})
            </span>
            <div style={{ position: 'relative' }}>
              <Search size={13} color='#4a2a2a' style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                placeholder="Search..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ padding: '6px 12px 6px 30px', borderRadius: 8, border: '1px solid rgba(107,26,42,0.3)', background: 'rgba(30,10,15,0.8)', color: '#f0e6d3', fontSize: 12, outline: 'none', width: 180, fontFamily: 'inherit' }}
              />
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#4a2a2a', fontSize: 13 }}>Loading documents...</div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <FileText size={32} color='#3a1a1a' style={{ margin: '0 auto 10px' }} />
              <div style={{ fontSize: 13, color: '#4a2a2a' }}>{search ? 'No results found' : 'No documents yet — upload one above'}</div>
            </div>
          ) : filtered.map((doc, i) => {
            const ext = (doc.file_name || '').split('.').pop().toLowerCase()
            const name = doc.doc_title || doc.title || doc.file_name || 'Untitled'
            const chunks = doc.chunk_count || doc.chunks
            const isLast = i === filtered.length - 1
            return (
              <div key={doc.id || i}
                style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 20px', borderBottom: isLast ? 'none' : '1px solid rgba(107,26,42,0.15)', transition: 'background 0.15s', cursor: 'default' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(107,26,42,0.08)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <FileIcon ext={ext} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: '#f0e6d3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
                  <div style={{ fontSize: 11, color: '#6b4a4a', marginTop: 3, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>{doc.file_name}</span>
                    {chunks ? <><span>·</span><span style={{ color: '#c4873a' }}>{chunks} chunks</span></> : null}
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(doc.id, doc.file_name)}
                  style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid rgba(239,68,68,0.2)', background: 'rgba(239,68,68,0.08)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, transition: 'all 0.2s' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.2)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.5)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.08)'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.2)' }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
