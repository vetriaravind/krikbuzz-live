# 🏏 Krikbuzz Live – Real-Time Cricket Match Centre

Krikbuzz Live is a real-time cricket match centre that brings together live ball-by-ball updates, AI-powered commentary, match predictions, fan interaction, and match statistics in one platform.

The application provides an interactive cricket experience with a simulated live match, real-time score updates, and AI-powered features.

## 🚀 Features

### 1. Live Match Centre
- Real-time ball-by-ball updates.
- Live scoreboard with runs, wickets, and overs.
- Automatic cricket match simulation.
- Live match feed using Socket.IO.

### 2. User Authentication
- User registration and login.
- JWT-based authentication.
- Role-based access control for fans and administrators.

### 3. AI-Powered Commentary
- Generates short commentary for match deliveries.
- Uses match delivery information as context.
- Supports AI provider fallback.

### 4. Match Predictions
- Predict the number of runs in the next over.
- Prediction categories:
  - 0–5 runs
  - 6–10 runs
  - 11+ runs
- Points-based prediction scoring.
- Live leaderboard.

### 5. Fan Zone
- Real-time fan chat.
- Message rate limiting.
- AI-assisted message moderation.

### 6. Ask the Match
- Ask questions about the match.
- Answers based on available match information.
- Avoids inventing unavailable match statistics.

## 🛠️ Technology Stack

**Frontend**
- React.js
- Vite
- Axios
- Socket.IO Client
- CSS

**Backend**
- Node.js
- Express.js
- Socket.IO
- MongoDB
- Mongoose
- JWT Authentication

**AI Integration**
- Google Gemini
- Groq
- Hugging Face Transformers

## 📁 Project Structure

```text
krikbuzz-live/
│
├── backend/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── package.json
│   ├── package-lock.json
│   └── server.js
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── index.css
│   └── package.json
│
├── .gitignore
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites
- Node.js
- npm
- MongoDB Atlas account or MongoDB instance
- Gemini API key
- Groq API key

### 1. Clone the Repository

```bash
git clone https://github.com/vetriaravind/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
```

Start the backend:

```bash
node server.js
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed by Vite in your browser.

## 🔌 Main API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Backend health check |
| POST | `/api/auth/signup` | Register user |
| POST | `/api/auth/login` | Login user |
| GET | `/api/matches` | Get matches |
| GET | `/api/matches/:id/balls` | Get ball history |
| POST | `/api/matches/:id/predictions` | Submit prediction |
| GET | `/api/matches/:id/leaderboard` | Get leaderboard |
| POST | `/api/matches/:id/chat` | Send fan message |
| GET | `/api/matches/:id/chat` | Get chat messages |
| POST | `/api/matches/:id/ask` | Ask match question |

## 🔄 Real-Time Communication

Krikbuzz Live uses Socket.IO to deliver live match updates and fan chat messages.

The client connects to the match room and receives ball-by-ball events as the match progresses.

## 🔐 Security

- Password hashing.
- JWT-based authentication.
- Role-based authorization.
- Chat rate limiting.
- AI-assisted chat moderation.
- Environment variables for sensitive credentials.

Never commit your `.env` file or expose API keys and authentication secrets.

## 🌐 Deployment

The project is intended to be deployed using:

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** MongoDB Atlas

Live application: [Add your Vercel URL after deployment]

Backend API: [Add your Render URL after deployment]

## 👨‍💻 Developer

**Vetri Aravind**

GitHub: https://github.com/vetriaravind

---

*Built for the India AI Open Round 2 Hackathon.*