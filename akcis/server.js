import express from 'express'
import cors from 'cors'
import fetch from 'node-fetch'
import 'dotenv/config'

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

app.listen(3001, () => console.log('Proxy running on http://localhost:3001'))

// --- NEW DATABASE ROUTES ---

// 1. Save a new Note
app.post('/api/notes', async (req, res) => {
  try {
    const newNote = await prisma.note.create({
      data: req.body
    })
    res.json(newNote)
  } catch (error) {
    res.status(500).json({ error: "Failed to save note" })
  }
})

// 2. Get all Notes
app.get('/api/notes', async (req, res) => {
  try {
    const notes = await prisma.note.findMany({
      orderBy: { createdAt: 'desc' }
    })
    res.json(notes)
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch notes" })
  }
})

// (You will do the same for /api/cases later)

app.listen(3001, () => console.log('Proxy & DB running on http://localhost:3001'))