require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors({
  origin: 'https://jokitugas.bananaunion.web.id',
  methods: ['POST', 'GET', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Inisialisasi SDK Gemini API
// Pastikan Anda menaruh GEMINI_API_KEY di dalam file .env
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "TARUH_API_KEY_ANDA_DISINI");

app.get('/', (req, res) => {
  res.json({ 
    status: "success", 
    message: "Essay Writer Agent API is running",
    endpoints: {
      "POST /api/generate-essay": "Menghasilkan esai (butuh parameter di body)"
    }
  });
});

app.post('/api/generate-essay', async (req, res) => {
  try {
    const { 
      task_id = "unknown",
      language = "id", 
      word_count = 500, 
      tone = "akademis", 
      context_data = "", 
      references_needed = false,
      payload
    } = req.body;

    const topic = req.body.topic || (payload && payload.raw_text) || (payload && payload.keyword);

    if (!topic) {
      return res.status(400).json({ 
        status: "error",
        task_id: task_id,
        data: null,
        message: "Parameter 'topic' atau payload.raw_text wajib diisi" 
      });
    }

    // Menyusun Prompt yang sangat spesifik (System Prompting untuk Esai)
    let prompt = `Anda adalah AI Essay Writer Agent yang sangat ahli. Tugas Anda adalah menulis esai lengkap.\n`;
    prompt += `Topik: "${topic}".\n`;
    prompt += `Bahasa: ${language === 'id' ? 'Indonesia' : language}.\n`;
    prompt += `Target jumlah kata: ${word_count} kata.\n`;
    prompt += `Gaya bahasa (Tone): ${tone}.\n`;
    
    if (context_data) {
      prompt += `\nKonteks Tambahan (Wajib gunakan ini sebagai referensi utama):\n${context_data}\n`;
    }

    if (references_needed) {
      prompt += `\nSertakan penanda kutipan seperti [Nama Penulis, Tahun] secara natural di dalam teks untuk mempermudah pekerjaan Citation Agent.\n`;
    }

    // Memaksa Gemini untuk mengembalikan format JSON yang rapi
    prompt += `
Struktur Esai:
- Pendahuluan
- Isi (beberapa paragraf sesuai kebutuhan kata)
- Kesimpulan

PENTING: Output Anda HANYA boleh dalam format JSON yang valid, tanpa teks awalan/akhiran apapun dan tanpa blok kode (markdown \`\`\`json). Gunakan struktur JSON berikut:
{
  "title": "Judul Esai Anda (buatkan judul yang menarik dan relevan)",
  "essay": "Teks lengkap esai Anda. Gunakan \\n\\n untuk pemisahan paragraf.",
  "word_count": 500
}`;

    // Menggunakan model gemini-1.5-flash untuk respon yang cepat dan cerdas
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    // Membersihkan teks jika AI menyelipkan tag markdown
    const cleanJsonText = responseText.replace(/```json\n?|```/g, '').trim();
    
    let essayData;
    try {
      essayData = JSON.parse(cleanJsonText);
    } catch (parseError) {
      // Fallback: Jika gagal di-parse, kita buat struktur JSON manual dari text mentahnya
      essayData = {
        title: topic,
        essay: cleanJsonText,
        word_count: cleanJsonText.split(/\s+/).length
      };
    }

    // Mengembalikan response (termasuk meta-data) ke Orchestrator/User
    res.json({
      status: "success",
      task_id: task_id,
      data: {
        result: JSON.stringify(essayData),
        file_url: null
      },
      message: "Pemrosesan berhasil"
    });

  } catch (error) {
    console.error("Error saat menghasilkan esai:", error);
    res.status(500).json({ 
      status: "error", 
      task_id: req.body && req.body.task_id ? req.body.task_id : "unknown",
      data: null,
      message: "Gagal menghasilkan esai: " + error.message 
    });
  }
});

app.listen(port, () => {
  console.log(`Essay Writer Agent sedang berjalan di http://localhost:${port}`);
});

module.exports = app; // Diperlukan untuk Vercel Serverless Function
