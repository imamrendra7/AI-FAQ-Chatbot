// ==========================================================================
// CONFIGURATION & GLOBAL STATE
// ==========================================================================

// Use localhost:5000 if served on local webserver (port 8000), otherwise use same origin (production/local Flask port)
const API_URL = window.location.port === '8000' ? 'http://localhost:5000' : window.location.origin;
let faqList = [];             // In-memory FAQ corpus
let chatHistory = [];         // In-memory chat transcripts
let isSpeechEnabled = false;  // TTS flag
let recognition = null;       // SpeechRecognition object
let activeCategory = 'all';   // Active explore category

// DOM Elements
const bodyEl = document.documentElement;
const themeToggleBtn = document.getElementById('theme-toggle');
const ttsToggleBtn = document.getElementById('tts-toggle');
const clearChatBtn = document.getElementById('clear-chat-btn');
const exportChatBtn = document.getElementById('export-chat-btn');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const chatMessagesContainer = document.getElementById('chat-messages-container');
const typingIndicator = document.getElementById('typing-indicator');
const voiceInputBtn = document.getElementById('voice-input-btn');
const listeningIndicator = document.getElementById('listening-indicator');
const categoryChips = document.querySelectorAll('.category-chips .chip');
const suggestedQuestionsContainer = document.getElementById('suggested-questions-container');

// Search Elements
const quickFaqSearch = document.getElementById('quick-faq-search');
const quickSearchResults = document.getElementById('quick-search-results');

// Admin Modal Elements
const adminPanelToggle = document.getElementById('admin-panel-toggle');
const adminModal = document.getElementById('admin-modal');
const adminCloseBtn = document.getElementById('admin-close-btn');
const adminFaqTableBody = document.getElementById('admin-faq-table-body');
const faqAdminForm = document.getElementById('faq-admin-form');
const faqEditId = document.getElementById('faq-edit-id');
const faqQuestionInput = document.getElementById('faq-question');
const faqCategorySelect = document.getElementById('faq-category');
const faqAnswerInput = document.getElementById('faq-answer');
const faqFormSubmit = document.getElementById('faq-form-submit');
const submitBtnText = document.getElementById('submit-btn-text');
const faqFormReset = document.getElementById('faq-form-reset');
const formActionTitle = document.getElementById('form-action-title');
const adminFaqSearch = document.getElementById('admin-faq-search');
const faqFileUpload = document.getElementById('faq-file-upload');

// Stat Elements
const statTotalFaqs = document.getElementById('stat-total-faqs');
const statQueriesServed = document.getElementById('stat-queries-served');

// Toast Notification
const toastEl = document.getElementById('toast');

// ==========================================================================
// INITIALIZATION
// ==========================================================================

window.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initVoiceRecognition();
  loadChatHistory();
  fetchFAQs();
  setupEventListeners();
});

// ==========================================================================
// CORE FAQ API INTERACTIONS & SIDEBAR SUGGESTIONS
// ==========================================================================

async function fetchFAQs() {
  try {
    const res = await fetch(`${API_URL}/faqs`);
    if (!res.ok) throw new Error('Failed to fetch FAQs');
    faqList = await res.json();
    
    // Update stats
    statTotalFaqs.textContent = faqList.length;
    
    // Populate administrative table
    renderAdminTable(faqList);
    
    // Populate suggested questions in sidebar
    generateSuggestedQuestions();
  } catch (err) {
    console.error('Error fetching FAQs:', err);
    showToast('Failed to connect to backend API.', 'error');
  }
}

// Generate random question suggestions from the corpus based on the selected category
function generateSuggestedQuestions() {
  suggestedQuestionsContainer.innerHTML = '';
  
  // Filter by category if not 'all'
  let filtered = faqList;
  if (activeCategory !== 'all') {
    filtered = faqList.filter(faq => faq.category.toLowerCase() === activeCategory.toLowerCase());
  }
  
  if (filtered.length === 0) {
    suggestedQuestionsContainer.innerHTML = '<p class="text-muted" style="font-size: 0.7rem; padding: 4px 8px;">No questions found for this topic.</p>';
    return;
  }
  
  // Pick up to 5 random questions
  const shuffled = [...filtered].sort(() => 0.5 - Math.random());
  const selected = shuffled.slice(0, 5);
  
  selected.forEach(faq => {
    const btn = document.createElement('button');
    btn.className = 'suggested-item';
    btn.textContent = faq.question;
    btn.addEventListener('click', () => {
      chatInput.value = faq.question;
      handleSendMessage();
    });
    suggestedQuestionsContainer.appendChild(btn);
  });
}

// ==========================================================================
// CHAT FUNCTIONALITY & FLOW
// ==========================================================================

async function handleSendMessage() {
  const query = chatInput.value.trim();
  if (!query) return;
  
  // Clear input
  chatInput.value = '';
  
  // Append user bubble
  appendMessage('user', query);
  
  // Show typing indicator
  showTyping(true);
  
  // Update query counter
  let served = parseInt(localStorage.getItem('queries_served') || '0') + 1;
  localStorage.setItem('queries_served', served);
  statQueriesServed.textContent = served;
  
  try {
    const res = await fetch(`${API_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: query })
    });
    
    showTyping(false);
    
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || 'Server error');
    }
    
    const botResponse = await res.json();
    appendMessage('bot', botResponse.reply, {
      confidence: botResponse.confidence,
      category: botResponse.category,
      question: botResponse.question
    });
    
    // TTS if speech enabled
    if (isSpeechEnabled && botResponse.reply) {
      speak(botResponse.reply);
    }
    
  } catch (err) {
    showTyping(false);
    console.error('Chat error:', err);
    appendMessage('bot', `Oops! Something went wrong: ${err.message}. Please make sure the Flask backend is running on port 5000.`);
  }
}

function appendMessage(sender, text, meta = null) {
  const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const msgId = 'msg-' + Date.now() + Math.random().toString(36).substr(2, 5);
  
  const msgEl = document.createElement('div');
  msgEl.className = `message ${sender}-message`;
  msgEl.id = msgId;
  
  let metaHTML = '';
  let actionsHTML = '';
  
  if (sender === 'bot') {
    actionsHTML = `
      <div class="bubble-actions">
        <span class="bubble-action-btn copy-btn" title="Copy Response"><i class="fa-regular fa-copy"></i></span>
        <span class="bubble-action-btn read-btn" title="Speak Response"><i class="fa-solid fa-volume-high"></i></span>
      </div>
    `;
    
    if (meta && meta.confidence !== undefined && meta.confidence > 0) {
      const percentage = Math.round(meta.confidence * 100);
      metaHTML = `
        <div class="message-meta">
          <span class="meta-badge meta-badge-confidence">Match: ${percentage}%</span>
          ${meta.category ? `<span class="meta-badge meta-badge-category">${meta.category}</span>` : ''}
        </div>
      `;
    }
  }
  
  msgEl.innerHTML = `
    <div class="message-avatar">
      <i class="${sender === 'user' ? 'fa-solid fa-user' : 'fa-solid fa-robot'}"></i>
    </div>
    <div class="message-content-wrapper">
      <div class="message-bubble">
        <p>${escapeHTML(text)}</p>
        ${metaHTML}
        ${actionsHTML}
      </div>
      <span class="message-time">${timestamp}</span>
    </div>
  `;
  
  chatMessagesContainer.appendChild(msgEl);
  scrollToBottom();
  
  // Attach action triggers to bubble buttons
  if (sender === 'bot') {
    const copyBtn = msgEl.querySelector('.copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(text);
        showToast('Response copied to clipboard!', 'success');
      });
    }
    const readBtn = msgEl.querySelector('.read-btn');
    if (readBtn) {
      readBtn.addEventListener('click', () => speak(text));
    }
  }
  
  // Save into state & LocalStorage
  chatHistory.push({ id: msgId, sender, text, timestamp, meta });
  saveChatHistory();
}

function showTyping(visible) {
  if (visible) {
    typingIndicator.classList.remove('hidden');
  } else {
    typingIndicator.classList.add('hidden');
  }
  scrollToBottom();
}

function scrollToBottom() {
  chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
}

// Save chat history to localStorage
function saveChatHistory() {
  localStorage.setItem('faq_chat_history', JSON.stringify(chatHistory));
}

// Load chat history from localStorage
function loadChatHistory() {
  const cached = localStorage.getItem('faq_chat_history');
  const served = localStorage.getItem('queries_served') || '0';
  statQueriesServed.textContent = served;
  
  if (cached) {
    chatHistory = JSON.parse(cached);
    // Clear initial greeting to avoid duplication
    chatMessagesContainer.innerHTML = '';
    
    chatHistory.forEach(msg => {
      const msgEl = document.createElement('div');
      msgEl.className = `message ${msg.sender}-message`;
      msgEl.id = msg.id;
      
      let metaHTML = '';
      let actionsHTML = '';
      
      if (msg.sender === 'bot') {
        actionsHTML = `
          <div class="bubble-actions">
            <span class="bubble-action-btn copy-btn" title="Copy Response"><i class="fa-regular fa-copy"></i></span>
            <span class="bubble-action-btn read-btn" title="Speak Response"><i class="fa-solid fa-volume-high"></i></span>
          </div>
        `;
        
        if (msg.meta && msg.meta.confidence !== undefined && msg.meta.confidence > 0) {
          const percentage = Math.round(msg.meta.confidence * 100);
          metaHTML = `
            <div class="message-meta">
              <span class="meta-badge meta-badge-confidence">Match: ${percentage}%</span>
              ${msg.meta.category ? `<span class="meta-badge meta-badge-category">${msg.meta.category}</span>` : ''}
            </div>
          `;
        }
      }
      
      msgEl.innerHTML = `
        <div class="message-avatar">
          <i class="${msg.sender === 'user' ? 'fa-solid fa-user' : 'fa-solid fa-robot'}"></i>
        </div>
        <div class="message-content-wrapper">
          <div class="message-bubble">
            <p>${escapeHTML(msg.text)}</p>
            ${metaHTML}
            ${actionsHTML}
          </div>
          <span class="message-time">${msg.timestamp}</span>
        </div>
      `;
      
      chatMessagesContainer.appendChild(msgEl);
      
      // Hook up buttons
      if (msg.sender === 'bot') {
        const copyBtn = msgEl.querySelector('.copy-btn');
        if (copyBtn) {
          copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(msg.text);
            showToast('Response copied to clipboard!', 'success');
          });
        }
        const readBtn = msgEl.querySelector('.read-btn');
        if (readBtn) {
          readBtn.addEventListener('click', () => speak(msg.text));
        }
      }
    });
    scrollToBottom();
  }
}

// ==========================================================================
// VOICE APIS: SPEECH TO TEXT & TEXT TO SPEECH
// ==========================================================================

function initVoiceRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    console.warn('Speech Recognition not supported in this browser.');
    voiceInputBtn.style.display = 'none';
    return;
  }
  
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  
  recognition.onstart = () => {
    voiceInputBtn.classList.add('listening');
    listeningIndicator.style.display = 'flex';
    chatInput.placeholder = 'Listening... Speak now.';
    chatInput.disabled = true;
  };
  
  recognition.onresult = (event) => {
    const speechResult = event.results[0][0].transcript;
    chatInput.value = speechResult;
  };
  
  recognition.onerror = (event) => {
    console.error('Speech recognition error', event.error);
    showToast(`Voice input error: ${event.error}`, 'error');
    stopListening();
  };
  
  recognition.onend = () => {
    stopListening();
    if (chatInput.value.trim()) {
      handleSendMessage();
    }
  };
}

function stopListening() {
  if (!recognition) return;
  voiceInputBtn.classList.remove('listening');
  listeningIndicator.style.display = 'none';
  chatInput.placeholder = 'Type a message or question here...';
  chatInput.disabled = false;
  chatInput.focus();
}

function speak(text) {
  if (!('speechSynthesis' in window)) {
    showToast('Text-to-speech not supported in this browser.', 'error');
    return;
  }
  
  // Cancel current speakings
  window.speechSynthesis.cancel();
  
  // Remove markdown tags if any
  const cleanedText = text.replace(/[*_`]/g, '');
  const utterance = new SpeechSynthesisUtterance(cleanedText);
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  
  // Optional: Select a modern neural/natural voice if available
  const voices = window.speechSynthesis.getVoices();
  const naturalVoice = voices.find(voice => voice.name.includes('Google') || voice.name.includes('Natural'));
  if (naturalVoice) utterance.voice = naturalVoice;
  
  window.speechSynthesis.speak(utterance);
}

// ==========================================================================
// SEARCH & AUTOCOMPLETE OPERATIONS
// ==========================================================================

quickFaqSearch.addEventListener('input', () => {
  const query = quickFaqSearch.value.trim().toLowerCase();
  
  if (!query) {
    quickSearchResults.innerHTML = '';
    quickSearchResults.classList.add('hidden');
    return;
  }
  
  // Fuzzy filter questions matching search query
  const matches = faqList.filter(faq => 
    faq.question.toLowerCase().includes(query) || 
    faq.answer.toLowerCase().includes(query) ||
    faq.category.toLowerCase().includes(query)
  );
  
  if (matches.length === 0) {
    quickSearchResults.innerHTML = '<div class="search-res-item text-muted">No matches found.</div>';
    quickSearchResults.classList.remove('hidden');
    return;
  }
  
  quickSearchResults.innerHTML = '';
  // Show top 5 matches
  matches.slice(0, 5).forEach(faq => {
    const item = document.createElement('button');
    item.className = 'search-res-item';
    item.innerHTML = `
      <div style="font-weight:600; font-family:var(--font-heading); margin-bottom:2px;">${escapeHTML(faq.question)}</div>
      <div style="color:var(--text-muted); font-size:0.7rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(faq.answer)}</div>
    `;
    item.addEventListener('click', () => {
      // Simulate sending this question to the chatbot
      chatInput.value = faq.question;
      handleSendMessage();
      // Reset search bar
      quickFaqSearch.value = '';
      quickSearchResults.innerHTML = '';
      quickSearchResults.classList.add('hidden');
    });
    quickSearchResults.appendChild(item);
  });
  quickSearchResults.classList.remove('hidden');
});

// Close search dropdown on click outside
document.addEventListener('click', (e) => {
  if (!quickFaqSearch.contains(e.target) && !quickSearchResults.contains(e.target)) {
    quickSearchResults.innerHTML = '';
    quickSearchResults.classList.add('hidden');
  }
});

// ==========================================================================
// ADMIN DASHBOARD & CRUD CONTROLS
// ==========================================================================

function renderAdminTable(faqs) {
  adminFaqTableBody.innerHTML = '';
  
  if (faqs.length === 0) {
    adminFaqTableBody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: var(--text-muted);">No FAQs in database.</td>
      </tr>
    `;
    return;
  }
  
  faqs.forEach(faq => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${faq.id}</td>
      <td><span class="meta-badge meta-badge-category">${escapeHTML(faq.category)}</span></td>
      <td style="font-weight:600;">${escapeHTML(faq.question)}</td>
      <td style="max-height: 80px; overflow-y:auto; font-size:0.75rem;">${escapeHTML(faq.answer)}</td>
      <td>
        <div class="action-row-btns">
          <button class="table-action-btn btn-edit-row" title="Edit FAQ"><i class="fa-solid fa-pen"></i></button>
          <button class="table-action-btn btn-delete-row" title="Delete FAQ"><i class="fa-solid fa-trash"></i></button>
        </div>
      </td>
    `;
    
    // Setup listeners for row operations
    tr.querySelector('.btn-edit-row').addEventListener('click', () => populateEditForm(faq));
    tr.querySelector('.btn-delete-row').addEventListener('click', () => deleteFAQ(faq.id));
    
    adminFaqTableBody.appendChild(tr);
  });
}

function populateEditForm(faq) {
  faqEditId.value = faq.id;
  faqQuestionInput.value = faq.question;
  faqCategorySelect.value = faq.category;
  faqAnswerInput.value = faq.answer;
  
  formActionTitle.textContent = `Edit FAQ (ID: ${faq.id})`;
  submitBtnText.textContent = 'Save Changes';
  faqFormSubmit.querySelector('i').className = 'fa-solid fa-floppy-disk';
  faqFormReset.style.display = 'inline-flex';
  
  // Scroll to form
  document.querySelector('.admin-form-section').scrollIntoView({ behavior: 'smooth' });
}

function resetAdminForm() {
  faqAdminForm.reset();
  faqEditId.value = '';
  formActionTitle.textContent = 'Create New FAQ';
  submitBtnText.textContent = 'Add FAQ';
  faqFormSubmit.querySelector('i').className = 'fa-solid fa-plus';
  faqFormReset.style.display = 'none';
}

// Add/Edit Form submit handler
faqAdminForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const idVal = faqEditId.value;
  const question = faqQuestionInput.value.trim();
  const category = faqCategorySelect.value;
  const answer = faqAnswerInput.value.trim();
  
  if (!question || !category || !answer) {
    showToast('Please fill out all fields.', 'error');
    return;
  }
  
  const payload = { question, category, answer };
  const isEditing = idVal !== '';
  
  let endpoint = `${API_URL}/faq/add`;
  let method = 'POST';
  
  if (isEditing) {
    endpoint = `${API_URL}/faq/update`;
    method = 'PUT';
    payload.id = parseInt(idVal);
  }
  
  try {
    const res = await fetch(endpoint, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || 'Server operation failed');
    }
    
    showToast(isEditing ? 'FAQ updated successfully!' : 'New FAQ added successfully!', 'success');
    resetAdminForm();
    
    // Refresh corpus
    await fetchFAQs();
  } catch (err) {
    console.error('Submit FAQ error:', err);
    showToast(err.message, 'error');
  }
});

async function deleteFAQ(id) {
  if (!confirm(`Are you sure you want to delete FAQ with ID ${id}?`)) return;
  
  try {
    const res = await fetch(`${API_URL}/faq/delete`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || 'Delete failed');
    }
    
    showToast('FAQ deleted successfully!', 'success');
    
    // If deleted row is the one currently editing, reset form
    if (faqEditId.value == id) {
      resetAdminForm();
    }
    
    await fetchFAQs();
  } catch (err) {
    console.error('Delete FAQ error:', err);
    showToast(err.message, 'error');
  }
}

// Client-side quick filter on admin table
adminFaqSearch.addEventListener('input', () => {
  const query = adminFaqSearch.value.trim().toLowerCase();
  
  if (!query) {
    renderAdminTable(faqList);
    return;
  }
  
  const filtered = faqList.filter(faq => 
    faq.id.toString().includes(query) ||
    faq.question.toLowerCase().includes(query) ||
    faq.answer.toLowerCase().includes(query) ||
    faq.category.toLowerCase().includes(query)
  );
  
  renderAdminTable(filtered);
});

// JSON file upload validation & bulk processing
faqFileUpload.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const data = JSON.parse(event.target.result);
      
      // Validation: expect an array of FAQs or a single FAQ
      const items = Array.isArray(data) ? data : [data];
      
      if (items.length === 0) {
        throw new Error('JSON file is empty');
      }
      
      // Basic fields validation
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.question || !item.answer || !item.category) {
          throw new Error(`Item at index ${i} is missing required fields (question, answer, category)`);
        }
      }
      
      // Upload one by one to use the standard API path
      showToast(`Uploading ${items.length} FAQs in background...`, 'success');
      
      let successCount = 0;
      for (const item of items) {
        try {
          const res = await fetch(`${API_URL}/faq/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: item.question,
              category: item.category,
              answer: item.answer
            })
          });
          if (res.ok) successCount++;
        } catch (subErr) {
          console.error('Bulk sub-upload failed:', subErr);
        }
      }
      
      showToast(`Successfully uploaded ${successCount} out of ${items.length} FAQs!`, 'success');
      faqFileUpload.value = ''; // clear input
      await fetchFAQs();
      
    } catch (err) {
      console.error('File parsing error:', err);
      showToast(`Invalid JSON file: ${err.message}`, 'error');
      faqFileUpload.value = ''; // clear input
    }
  };
  reader.readAsText(file);
});

// Reset button listener
faqFormReset.addEventListener('click', resetAdminForm);

// ==========================================================================
// CONFIGURATION & SETUP DECK
// ==========================================================================

function setupEventListeners() {
  // Toggle theme button
  themeToggleBtn.addEventListener('click', toggleTheme);
  
  // Speech toggle
  ttsToggleBtn.addEventListener('click', toggleTTS);
  
  // Clear chat history
  clearChatBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear your chat conversation?')) {
      chatHistory = [];
      localStorage.removeItem('faq_chat_history');
      
      chatMessagesContainer.innerHTML = `
        <div class="message bot-message">
          <div class="message-avatar">
            <i class="fa-solid fa-robot"></i>
          </div>
          <div class="message-content-wrapper">
            <div class="message-bubble">
              <p>Hi! I'm your AI FAQ Assistant. Ask me anything about AI, Machine Learning, Python Programming, Web Development, Data Science, or Internships. You can click on the suggested chips or type a question below!</p>
            </div>
            <span class="message-time">Just Now</span>
          </div>
        </div>
      `;
      showToast('Chat history cleared.', 'success');
    }
  });
  
  // Export chat transcript to text file
  exportChatBtn.addEventListener('click', () => {
    if (chatHistory.length === 0) {
      showToast('No chat history to export.', 'error');
      return;
    }
    
    let text = '=== AI FAQ Chatbot Transcript ===\r\n';
    text += `Export Date: ${new Date().toLocaleString()}\r\n\r\n`;
    
    chatHistory.forEach(msg => {
      const name = msg.sender === 'user' ? 'USER' : 'BOT';
      text += `[${msg.timestamp}] ${name}: ${msg.text}\r\n`;
      if (msg.meta && msg.meta.confidence) {
        text += `(Similarity Confidence: ${Math.round(msg.meta.confidence * 100)}% | Category: ${msg.meta.category})\r\n`;
      }
      text += '\r\n';
    });
    
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `chat_history_${Date.now()}.txt`;
    link.click();
    showToast('Chat transcript exported!', 'success');
  });
  
  // Chat submit form
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSendMessage();
  });
  
  // Voice input click
  voiceInputBtn.addEventListener('click', () => {
    if (voiceInputBtn.classList.contains('listening')) {
      recognition.stop();
    } else {
      if (recognition) recognition.start();
    }
  });
  
  // Category chips filtering
  categoryChips.forEach(chip => {
    chip.addEventListener('click', () => {
      categoryChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeCategory = chip.dataset.category;
      generateSuggestedQuestions();
    });
  });
  
  // Admin panel open/close
  adminPanelToggle.addEventListener('click', () => {
    adminModal.classList.remove('hidden');
    resetAdminForm();
    // Render current table
    renderAdminTable(faqList);
  });
  
  adminCloseBtn.addEventListener('click', () => {
    adminModal.classList.add('hidden');
  });
  
  // Close admin panel clicking outside content
  adminModal.addEventListener('click', (e) => {
    if (e.target === adminModal) {
      adminModal.classList.add('hidden');
    }
  });
}

// Theme Handlers
function initTheme() {
  const cachedTheme = localStorage.getItem('faq_theme') || 'dark';
  bodyEl.setAttribute('data-theme', cachedTheme);
  
  const icon = themeToggleBtn.querySelector('i');
  if (cachedTheme === 'light') {
    icon.className = 'fa-solid fa-sun';
  } else {
    icon.className = 'fa-solid fa-moon';
  }
}

function toggleTheme() {
  const currentTheme = bodyEl.getAttribute('data-theme');
  const targetTheme = currentTheme === 'dark' ? 'light' : 'dark';
  bodyEl.setAttribute('data-theme', targetTheme);
  localStorage.setItem('faq_theme', targetTheme);
  
  const icon = themeToggleBtn.querySelector('i');
  icon.className = targetTheme === 'light' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  
  showToast(`Switched to ${targetTheme} theme.`, 'success');
}

// Text-to-Speech Settings
function toggleTTS() {
  isSpeechEnabled = !isSpeechEnabled;
  const icon = ttsToggleBtn.querySelector('i');
  
  if (isSpeechEnabled) {
    icon.className = 'fa-solid fa-volume-high';
    ttsToggleBtn.classList.add('active');
    showToast('Text-to-speech enabled.', 'success');
    speak("Text to speech enabled. I will read response answers aloud.");
  } else {
    icon.className = 'fa-solid fa-volume-xmark';
    ttsToggleBtn.classList.remove('active');
    window.speechSynthesis.cancel();
    showToast('Text-to-speech disabled.', 'success');
  }
}

// Helper to escape HTML and prevent injections
function escapeHTML(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Trigger standard modal toast alerts
function showToast(message, type = 'success') {
  const iconEl = toastEl.querySelector('.toast-icon i');
  toastEl.querySelector('.toast-message').textContent = message;
  
  if (type === 'success') {
    iconEl.className = 'fa-solid fa-circle-check';
    toastEl.style.borderLeft = '4px solid #10b981';
  } else {
    iconEl.className = 'fa-solid fa-triangle-exclamation';
    toastEl.style.borderLeft = '4px solid #ef4444';
  }
  
  toastEl.classList.add('show');
  
  setTimeout(() => {
    toastEl.classList.remove('show');
  }, 3500);
}
