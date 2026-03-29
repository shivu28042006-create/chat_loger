# Chat Logger System

A full-stack chat logging platform built with **Python, Flask, SQLAlchemy, SQLite**, and a clean Vanilla JS frontend.

---

## Tech Stack

| Layer     | Technology                        |
|-----------|-----------------------------------|
| Backend   | Python 3, Flask                   |
| ORM       | Flask-SQLAlchemy                  |
| Database  | SQLite (via SQLAlchemy)           |
| API       | REST API (JSON)                   |
| Frontend  | HTML5, CSS3, Vanilla JavaScript   |
| Templates | Jinja2                            |

---

## Project Structure

```
chat_logger/
├── app.py                  ← Flask app + REST API + DB models
├── requirements.txt        ← Python dependencies
├── instance/
│   └── chat_logger.db      ← SQLite database (auto-created)
├── templates/
│   └── index.html          ← Jinja2 HTML template
└── static/
    ├── css/style.css       ← Stylesheet
    └── js/app.js           ← Frontend JS (fetch API calls)
```

---

## Setup & Run

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Run the Flask development server
python app.py

# 3. Open browser at
http://localhost:5000
```

---

## Database Models

### Session
| Column     | Type     | Description              |
|------------|----------|--------------------------|
| id         | Integer  | Primary key              |
| name       | String   | Session display name     |
| created_at | DateTime | Auto timestamp           |

### Message
| Column     | Type     | Description                        |
|------------|----------|------------------------------------|
| id         | Integer  | Primary key                        |
| session_id | Integer  | Foreign key → Session.id           |
| role       | String   | 'user' / 'assistant' / 'system'    |
| content    | Text     | Message body                       |
| timestamp  | DateTime | Auto timestamp                     |
| metadata   | Text     | Optional JSON metadata blob        |

---

## REST API Reference

### Sessions
| Method | Endpoint              | Description         |
|--------|-----------------------|---------------------|
| GET    | /api/sessions         | List all sessions   |
| POST   | /api/sessions         | Create session      |
| GET    | /api/sessions/:id     | Get session + msgs  |
| PUT    | /api/sessions/:id     | Rename session      |
| DELETE | /api/sessions/:id     | Delete session      |

### Messages
| Method | Endpoint                        | Description         |
|--------|---------------------------------|---------------------|
| GET    | /api/sessions/:id/messages      | List messages       |
| POST   | /api/sessions/:id/messages      | Add message         |
| DELETE | /api/messages/:id               | Delete message      |

### Utility
| Method | Endpoint     | Description                       |
|--------|--------------|-----------------------------------|
| GET    | /api/stats   | Global message/session counts     |
| GET    | /api/search?q=… | Full-text search across msgs   |

---

## Features

- **Session management** – Create, rename, delete chat sessions
- **Message logging** – Log user / assistant / system messages with timestamps
- **Full-text search** – Search across all sessions instantly
- **Live stats** – Total sessions and messages shown in sidebar
- **REST API** – Clean JSON API usable with any HTTP client
- **Cascade deletes** – Deleting a session removes all its messages
