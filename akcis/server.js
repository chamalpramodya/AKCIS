import express from 'express'
import cors from 'cors'
import fetch from 'node-fetch'
import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PrismaClient } from '@prisma/client'
import { PrismaLibSql } from '@prisma/adapter-libsql'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function resolveDatabaseUrl(rawUrl) {
  if (!rawUrl) {
    throw new Error('DATABASE_URL is not set')
  }

  if (rawUrl.startsWith('file:./')) {
    const relativePath = rawUrl.slice('file:./'.length)
    const absolutePath = path.resolve(__dirname, relativePath)
    return pathToFileURL(absolutePath).toString()
  }

  return rawUrl
}

const databaseUrl = resolveDatabaseUrl(process.env.DATABASE_URL)
const adapter = new PrismaLibSql({ url: databaseUrl })
const prisma = new PrismaClient({ adapter })

const app = express()
app.use(cors())
app.use(express.json())

app.post('/api/claude', async (req, res) => {
  const { system, messages, max_tokens } = req.body

  const openaiMessages = []
  if (system) openaiMessages.push({ role: 'system', content: system })
  openaiMessages.push(...messages)

  const response = await fetch(
    'https://router.huggingface.co/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.HF_API_KEY}`
      },
      body: JSON.stringify({
        model: 'Qwen/Qwen3-8B',
        messages: openaiMessages,
        max_tokens: max_tokens || 800,
        temperature: 0.3
      })
    }
  )

  const text_raw = await response.text()
  console.log('HF Raw Response:', text_raw.slice(0, 500))

  let data
  try {
    data = JSON.parse(text_raw)
  } catch {
    return res.status(500).json({ error: 'Invalid response: ' + text_raw.slice(0, 200) })
  }

  if (data.error) {
    return res.status(500).json({ error: data.error })
  }

  let text = data.choices?.[0]?.message?.content || ''
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  res.json({ content: [{ type: 'text', text }] })
})

// ─── Helpers ─────────────────────────────────────────────────────────────────
const serializeCase = (body) => ({
  id: body.uid,
  caseId: body.id,
  customer: body.customer || 'Unknown',
  contact: body.contact || null,
  method: body.method || null,
  issue: body.issue || '',
  severity: body.severity || 'Medium',
  status: body.status || 'Open',
  observations: JSON.stringify(body.observations || []),
  actions: JSON.stringify(body.troubleshootingActions || []),
  tacSupport: JSON.stringify(body.tacSupport || []),
  resolution: body.resolution || null,
  conclusion: body.conclusion || null,
  tags: JSON.stringify(body.tags || []),
  timeline: JSON.stringify(body.timeline || []),
  matchKeywords: JSON.stringify(body.matchKeywords || []),
})

const deserializeCase = (c) => ({
  uid: c.id,
  id: c.caseId,
  customer: c.customer,
  contact: c.contact,
  method: c.method,
  issue: c.issue,
  severity: c.severity,
  status: c.status,
  observations: JSON.parse(c.observations || '[]'),
  troubleshootingActions: JSON.parse(c.actions || '[]'),
  tacSupport: JSON.parse(c.tacSupport || '[]'),
  resolution: c.resolution,
  conclusion: c.conclusion,
  tags: JSON.parse(c.tags || '[]'),
  timeline: JSON.parse(c.timeline || '[]'),
  matchKeywords: JSON.parse(c.matchKeywords || '[]'),
  createdAt: new Date(c.createdAt).toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  updatedAt: new Date(c.updatedAt).toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
})

const serializeNote = (body) => ({
  id: body.uid,
  title: body.title,
  content: body.content,
  folder: body.folder || 'General',
  summary: body.summary || null,
  tags: JSON.stringify(body.tags || []),
  keywords: JSON.stringify(body.keywords || []),
  relatedTopics: JSON.stringify(body.relatedTopics || []),
  hasCode: body.hasCode || false,
  codeLanguage: body.codeLanguage || null,
})

const deserializeNote = (n) => ({
  uid: n.id,
  title: n.title,
  content: n.content,
  folder: n.folder,
  summary: n.summary,
  tags: JSON.parse(n.tags || '[]'),
  keywords: JSON.parse(n.keywords || '[]'),
  relatedTopics: JSON.parse(n.relatedTopics || '[]'),
  hasCode: n.hasCode,
  codeLanguage: n.codeLanguage,
  createdAt: new Date(n.createdAt).toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
})

// ─── Case Routes ──────────────────────────────────────────────────────────────
app.get('/api/cases', async (req, res) => {
  try {
    const cases = await prisma.case.findMany({ orderBy: { createdAt: 'desc' } })
    res.json(cases.map(deserializeCase))
  } catch (e) {
    console.error('Failed to fetch cases:', e)
    res.status(500).json({ error: 'Failed to fetch cases' })
  }
})

app.post('/api/cases', async (req, res) => {
  try {
    const created = await prisma.case.create({ data: serializeCase(req.body) })
    res.json(deserializeCase(created))
  } catch (e) {
    console.error('Failed to save case:', e)
    res.status(500).json({ error: 'Failed to save case' })
  }
})

app.put('/api/cases/:uid', async (req, res) => {
  try {
    const data = serializeCase(req.body)
    const { id: _id, ...updateData } = data  // remove PK from update payload
    const updated = await prisma.case.update({
      where: { id: req.params.uid },
      data: { ...updateData, updatedAt: new Date() },
    })
    res.json(deserializeCase(updated))
  } catch (e) {
    console.error('Failed to update case:', e)
    res.status(500).json({ error: 'Failed to update case' })
  }
})

app.delete('/api/cases/:uid', async (req, res) => {
  try {
    await prisma.case.delete({ where: { id: req.params.uid } })
    res.json({ success: true })
  } catch (e) {
    console.error('Failed to delete case:', e)
    res.status(500).json({ error: 'Failed to delete case' })
  }
})

// ─── Note Routes ──────────────────────────────────────────────────────────────
app.get('/api/notes', async (req, res) => {
  try {
    const notes = await prisma.note.findMany({ orderBy: { createdAt: 'desc' } })
    res.json(notes.map(deserializeNote))
  } catch (e) {
    console.error('Failed to fetch notes:', e)
    res.status(500).json({ error: 'Failed to fetch notes' })
  }
})

app.post('/api/notes', async (req, res) => {
  try {
    const created = await prisma.note.create({ data: serializeNote(req.body) })
    res.json(deserializeNote(created))
  } catch (e) {
    console.error('Failed to save note:', e)
    res.status(500).json({ error: 'Failed to save note' })
  }
})

app.delete('/api/notes/:uid', async (req, res) => {
  try {
    await prisma.note.delete({ where: { id: req.params.uid } })
    res.json({ success: true })
  } catch (e) {
    console.error('Failed to delete note:', e)
    res.status(500).json({ error: 'Failed to delete note' })
  }
})

app.listen(3001, () => console.log(`Proxy & DB running on http://localhost:3001 using ${databaseUrl}`))