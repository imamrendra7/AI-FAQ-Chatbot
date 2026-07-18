import os
import json
import nltk
from nltk.corpus import stopwords
from nltk.tokenize import word_tokenize
from nltk.stem import WordNetLemmatizer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np

# Download required NLTK resources automatically
def download_nltk_resources():
    resources = ['punkt', 'stopwords', 'wordnet', 'omw-1.4']
    for r in resources:
        try:
            # Check if directory exists
            if r == 'punkt':
                nltk.data.find('tokenizers/punkt')
            else:
                nltk.data.find(f'corpora/{r}')
        except LookupError:
            nltk.download(r, quiet=True)

# Run download
download_nltk_resources()

class FAQChatbot:
    def __init__(self, faq_path):
        self.faq_path = faq_path
        self.lemmatizer = WordNetLemmatizer()
        
        # Load stopwords and ensure they are downloaded
        try:
            self.stop_words = set(stopwords.words('english'))
        except Exception:
            nltk.download('stopwords', quiet=True)
            self.stop_words = set(stopwords.words('english'))
            
        self.vectorizer = TfidfVectorizer(tokenizer=self.nltk_tokenizer, token_pattern=None)
        self.faqs = []
        self.questions = []
        self.tfidf_matrix = None
        self.load_and_train()

    def nltk_tokenizer(self, text):
        """Tokenize, lowercase, filter alphanumeric, and lemmatize."""
        try:
            tokens = word_tokenize(text.lower())
        except Exception:
            # Fallback if tokenizer issues
            tokens = text.lower().split()
            
        lemmatized_tokens = [
            self.lemmatizer.lemmatize(token)
            for token in tokens
            if token.isalnum() and token not in self.stop_words
        ]
        return lemmatized_tokens

    def load_and_train(self):
        """Load FAQ questions and build the TF-IDF index."""
        if not os.path.exists(self.faq_path):
            self.faqs = []
            self.questions = []
            self.tfidf_matrix = None
            return
            
        try:
            with open(self.faq_path, 'r', encoding='utf-8') as f:
                self.faqs = json.load(f)
        except Exception as e:
            print(f"Error loading FAQ JSON: {e}")
            self.faqs = []
            
        self.questions = [faq['question'] for faq in self.faqs]
        
        if self.questions:
            self.tfidf_matrix = self.vectorizer.fit_transform(self.questions)
        else:
            self.tfidf_matrix = None

    def detect_intent(self, text):
        """Detect conversational intents like greetings, thanks, farewells."""
        tokens = [t.lower() for t in text.split()]
        cleaned_text = " ".join(tokens).strip(".?!, ")
        
        greetings = {"hello", "hi", "hey", "good morning", "good afternoon", "greetings", "yo", "hola"}
        thanks = {"thanks", "thank you", "thank", "appreciate", "helpful"}
        farewells = {"bye", "goodbye", "see you", "exit", "quit", "cya"}
        help_queries = {"help", "what can you do", "menu", "how to use", "options"}
        
        if cleaned_text in greetings or any(g in cleaned_text for g in ["hello ", "hi bot", "hey there"]):
            return {
                "reply": "Hello! I am your AI FAQ Assistant. How can I help you today? You can ask me questions about AI, Machine Learning, Python, Data Science, Web Development, or our Internships!",
                "confidence": 1.0,
                "question": "Greeting",
                "category": "Chitchat"
            }
        elif cleaned_text in thanks or any(t in cleaned_text for t in ["thank you", "thanks"]):
            return {
                "reply": "You're very welcome! I'm happy to help. Feel free to ask more questions if you need anything else.",
                "confidence": 1.0,
                "question": "Thanking",
                "category": "Chitchat"
            }
        elif cleaned_text in farewells or "bye" in tokens:
            return {
                "reply": "Goodbye! Have a great day! Don't hesitate to reach out if you have more questions in the future.",
                "confidence": 1.0,
                "question": "Farewell",
                "category": "Chitchat"
            }
        elif cleaned_text in help_queries or "help" in tokens:
            return {
                "reply": "I am designed to answer FAQs about Artificial Intelligence, Machine Learning, Python, Web Development, Data Science, and Internship Information. Just type your question or select one of the suggested topics!",
                "confidence": 1.0,
                "question": "Help Request",
                "category": "Support"
            }
            
        return None

    def get_response(self, user_query, threshold=0.30):
        """Match user query against FAQs using TF-IDF and Cosine Similarity."""
        # Clean input
        user_query = user_query.strip()
        if not user_query:
            return {
                "reply": "Please enter a valid message.",
                "confidence": 0.0,
                "question": None,
                "category": None
            }
            
        # 1. Check conversational intents first (Greetings/Thanks/Farewells)
        intent_response = self.detect_intent(user_query)
        if intent_response:
            return intent_response
            
        # 2. Match against FAQs
        if not self.faqs or self.tfidf_matrix is None:
            return {
                "reply": "Sorry, my FAQ database is empty at the moment.",
                "confidence": 0.0,
                "question": None,
                "category": None
            }
            
        # Transform and calculate similarity
        query_vector = self.vectorizer.transform([user_query])
        similarities = cosine_similarity(query_vector, self.tfidf_matrix).flatten()
        
        # Get index of best match
        best_idx = np.argmax(similarities)
        best_score = similarities[best_idx]
        
        if best_score >= threshold:
            matched_faq = self.faqs[best_idx]
            return {
                "reply": matched_faq["answer"],
                "confidence": float(best_score),
                "question": matched_faq["question"],
                "category": matched_faq["category"]
            }
        else:
            return {
                "reply": "Sorry, I couldn't find a relevant answer.",
                "confidence": float(best_score),
                "question": None,
                "category": None
            }
