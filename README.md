# AI FAQ Chatbot

A production-ready, full-stack AI-powered FAQ Chatbot featuring a state-of-the-art Glassmorphism frontend and a Python Flask NLP backend. The chatbot processes user input dynamically using Text Preprocessing (Tokenization, Stopword Removal, Lemmatization) and retrieves answers from a live database using TF-IDF Vectorization and Cosine Similarity.

---

## 🌟 Features

### 1. Modern Glassmorphic Interface
* **Premium Aesthetics**: Radiant, moving backgrounds with a blurred glass container layout.
* **Dual Themes**: Complete light and dark modes controlled via CSS variables and cached inside browser local storage.
* **Micro-Animations**: Bouncing loading indicators, pulsing record indicators, rotating gears, and sliding transitions.

### 2. Conversational Capabilities
* **Chat Stream**: Clean, scrollable speech bubbles with exact message timestamps.
* **Fuzzy Autocomplete Search**: Quickly find questions from the FAQ corpus with an instant drop-down query matcher.
* **Intelligent NLP matching**: Lemmatizes inputs and filters noise using NLTK and Scikit-learn. Falls back when confidence is low.
* **Intent Classifier**: Catches greetings, thanks, and farewells naturally to deliver friendly responses.

### 3. Voice & Copy Utilities
* **Voice input**: Integrates Google Speech Recognition API to convert spoken words into inputs.
* **Text-To-Speech**: Audio engine reads bot answers out loud dynamically (toggled on/off).
* **Copy & Export**: Single-click copy utility for response bubbles, and download features to export entire chat histories in text format.

### 4. Admin Control Center
* **Database Management**: Complete CRUD UI to search, create, update, and delete FAQs directly.
* **Bulk Upload**: Parse and import lists of FAQs instantly using JSON uploads.
* **Auto-Retrain**: Saving database modifications triggers vectorizer fitting instantly in the backend.

---

## 📂 Folder Structure

```
AI-FAQ-Chatbot/
├── frontend/
│   ├── index.html       # Single Page Application layout
│   ├── style.css        # Responsive Glassmorphic styles & animations
│   └── script.js        # Event loops, storage, Web Speech API & Fetch calls
├── backend/
│   ├── app.py           # Flask server API endpoints
│   ├── chatbot.py       # NLTK Tokenizer, Lemmatizer & Cosine similarity models
│   ├── faq.json         # FAQ database corpus (50+ items)
│   └── requirements.txt # Python package requirements
├── README.md            # Project documentation
├── LICENSE              # License info (MIT)
└── .gitignore           # Ignored source paths
```

---

## 🛠️ Technologies Used

* **Frontend**: Vanilla HTML5, Vanilla CSS3, Javascript (ES6), Font Awesome Icons, Google Fonts.
* **Backend**: Python Flask, Flask-CORS.
* **Machine Learning & NLP**: NLTK (Tokenization, WordNet Lemmatization), Scikit-Learn (TF-IDF Vectorizer, Cosine Similarity), NumPy.
* **Database**: JSON Storage.

---

## 🚀 Installation & Launch Guide

### 1. Prerequisites
Ensure you have the following installed:
* [Python 3.8+](https://www.python.org/downloads/)
* [Node.js](https://nodejs.org/) (optional, for web server hosting)

### 2. Backend Setup
1. Open terminal and navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the API server:
   ```bash
   python app.py
   ```
   *The backend server will launch on `http://localhost:5000` and automatically download required NLTK corpus files.*

### 3. Frontend Setup
1. Open another terminal and navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Serve the frontend using a local server to enable Web Speech APIs properly:
   ```bash
   # Option A (using python):
   python -m http.server 8000
   
   # Option B (using npm):
   npx serve -l 8000
   ```
3. Open your browser and navigate to `http://localhost:8000`.

---

## 🛠️ Verification & Test Scenarios

### Automated API Validation
* `GET http://localhost:5000/` verifies connection and checks FAQ size.
* `GET http://localhost:5000/faqs` lists full corpus.
* `POST http://localhost:5000/chat` returns similar answers with matching weights.

### UI Flows to Check
1. Try sending conversational greetings like `"hello"` or `"thank you"`.
2. Enter `"What is Artificial Intelligence?"` and check the confidence rating badge.
3. Test dark/light toggle and speech toggle.
4. Try voice dictation (microphone icon) and listen to TTS responses.
5. Click **Admin FAQ Control** to edit, add, or delete FAQ entries.

---

## 🔮 Future Enhancements

* **Database Upgrade**: Shift from `faq.json` storage to a SQLite database.
* **Advanced NLP**: Leverage transformer-based models (like BERT or OpenAI embeddings) for semantic understanding.
* **Analytics Panel**: Chart total interactions and categorize search terms.
