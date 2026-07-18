import os
import json
from flask import Flask, request, jsonify
from flask_cors import CORS
from chatbot import FAQChatbot

# Configure Flask to serve static files from the frontend directory
app = Flask(__name__, static_folder='../frontend', static_url_path='')
CORS(app)  # Enable Cross-Origin Resource Sharing

# Define paths
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FAQ_PATH = os.path.join(BASE_DIR, 'faq.json')

# Initialize NLP chatbot
chatbot = FAQChatbot(FAQ_PATH)

def save_faqs_to_file(faqs):
    """Write list of FAQs back to JSON file."""
    with open(FAQ_PATH, 'w', encoding='utf-8') as f:
        json.dump(faqs, f, indent=2)

@app.route('/chat', methods=['POST'])
def chat():
    """Receive a user message and return the most relevant FAQ answer."""
    try:
        data = request.get_json()
        if not data or 'message' not in data:
            return jsonify({"error": "Missing 'message' in request body"}), 400
            
        user_message = data['message']
        if not user_message.strip():
            return jsonify({"error": "Empty message is not allowed"}), 400
            
        # Get response from NLTK/ML chatbot
        response = chatbot.get_response(user_message)
        return jsonify(response)
        
    except Exception as e:
        return jsonify({"error": f"An error occurred: {str(e)}"}), 500

@app.route('/faqs', methods=['GET'])
def get_faqs():
    """Retrieve all FAQs."""
    try:
        # Direct load to ensure we get fresh data
        if os.path.exists(FAQ_PATH):
            with open(FAQ_PATH, 'r', encoding='utf-8') as f:
                faqs = json.load(f)
        else:
            faqs = []
        return jsonify(faqs)
    except Exception as e:
        return jsonify({"error": f"Failed to retrieve FAQs: {str(e)}"}), 500

@app.route('/faq/add', methods=['POST'])
def add_faq():
    """Add a new FAQ to the database."""
    try:
        data = request.get_json()
        if not data or not all(k in data for k in ('question', 'answer', 'category')):
            return jsonify({"error": "Missing required fields: 'question', 'answer', 'category'"}), 400
            
        question = data['question'].strip()
        answer = data['answer'].strip()
        category = data['category'].strip()
        
        if not question or not answer or not category:
            return jsonify({"error": "Question, answer, and category cannot be empty"}), 400
            
        # Load current list
        if os.path.exists(FAQ_PATH):
            with open(FAQ_PATH, 'r', encoding='utf-8') as f:
                faqs = json.load(f)
        else:
            faqs = []
            
        # Auto-increment ID
        new_id = max([faq['id'] for faq in faqs]) + 1 if faqs else 1
        
        new_faq = {
            "id": new_id,
            "category": category,
            "question": question,
            "answer": answer
        }
        
        faqs.append(new_faq)
        save_faqs_to_file(faqs)
        
        # Reload vectorizer
        chatbot.reload() if hasattr(chatbot, 'reload') else chatbot.load_and_train()
        
        return jsonify({"message": "FAQ added successfully", "faq": new_faq}), 201
        
    except Exception as e:
        return jsonify({"error": f"Failed to add FAQ: {str(e)}"}), 500

@app.route('/faq/update', methods=['PUT'])
def update_faq():
    """Update an existing FAQ."""
    try:
        data = request.get_json()
        if not data or 'id' not in data:
            return jsonify({"error": "Missing 'id' in request body"}), 400
            
        faq_id = data['id']
        question = data.get('question', '').strip()
        answer = data.get('answer', '').strip()
        category = data.get('category', '').strip()
        
        # Load current list
        if os.path.exists(FAQ_PATH):
            with open(FAQ_PATH, 'r', encoding='utf-8') as f:
                faqs = json.load(f)
        else:
            return jsonify({"error": "FAQ database is empty"}), 404
            
        # Find index
        target_idx = None
        for i, faq in enumerate(faqs):
            if faq['id'] == faq_id:
                target_idx = i
                break
                
        if target_idx is None:
            return jsonify({"error": f"FAQ with ID {faq_id} not found"}), 404
            
        # Update fields
        if question:
            faqs[target_idx]['question'] = question
        if answer:
            faqs[target_idx]['answer'] = answer
        if category:
            faqs[target_idx]['category'] = category
            
        save_faqs_to_file(faqs)
        
        # Reload vectorizer
        chatbot.reload() if hasattr(chatbot, 'reload') else chatbot.load_and_train()
        
        return jsonify({"message": "FAQ updated successfully", "faq": faqs[target_idx]}), 200
        
    except Exception as e:
        return jsonify({"error": f"Failed to update FAQ: {str(e)}"}), 500

@app.route('/faq/delete', methods=['DELETE'])
@app.route('/faq/delete/<int:url_faq_id>', methods=['DELETE'])
def delete_faq(url_faq_id=None):
    """Delete an FAQ by ID (accepts ID in URL or in JSON body)."""
    try:
        faq_id = url_faq_id
        
        # If not in URL, check JSON body
        if faq_id is None:
            data = request.get_json()
            if data and 'id' in data:
                faq_id = data['id']
                
        if faq_id is None:
            return jsonify({"error": "Missing FAQ 'id' in path or request body"}), 400
            
        # Load current list
        if os.path.exists(FAQ_PATH):
            with open(FAQ_PATH, 'r', encoding='utf-8') as f:
                faqs = json.load(f)
        else:
            return jsonify({"error": "FAQ database is empty"}), 404
            
        # Filter out target FAQ
        initial_length = len(faqs)
        faqs = [faq for faq in faqs if faq['id'] != faq_id]
        
        if len(faqs) == initial_length:
            return jsonify({"error": f"FAQ with ID {faq_id} not found"}), 404
            
        save_faqs_to_file(faqs)
        
        # Reload vectorizer
        chatbot.reload() if hasattr(chatbot, 'reload') else chatbot.load_and_train()
        
        return jsonify({"message": f"FAQ with ID {faq_id} deleted successfully", "id": faq_id}), 200
        
    except Exception as e:
        return jsonify({"error": f"Failed to delete FAQ: {str(e)}"}), 500

@app.route('/', methods=['GET'])
def home():
    """Serve the static frontend UI."""
    return app.send_static_file('index.html')

@app.route('/api/status', methods=['GET'])
def api_status():
    """Retrieve API status metrics."""
    return jsonify({
        "status": "online",
        "message": "AI FAQ Chatbot API is running",
        "faq_count": len(chatbot.faqs)
    })

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
