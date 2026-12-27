
import { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import { io } from "socket.io-client";
import {
    Activity,
    MessageCircle,
    Send,
    Trophy,
    Brain,
    LogOut,
    RefreshCw,
    CircleHelp,
    Radio,
    User,
    Lock,
    Mail
} from "lucide-react";
import "./App.css";

const API_URL = `${import.meta.env.VITE_API_URL}/api`;
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL;

// const API_URL = "http://localhost:5000/api";
// const SOCKET_URL = "http://localhost:5000";

const api = axios.create({
    baseURL: API_URL,
    timeout: 30000
});

function App() {
    const [token, setToken] = useState(
        localStorage.getItem("krikbuzz_token") || ""
    );

    const [user, setUser] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem("krikbuzz_user")) || null;
        } catch {
            return null;
        }
    });

    const [authMode, setAuthMode] = useState("login");
    const [authForm, setAuthForm] = useState({
        name: "",
        email: "",
        password: ""
    });

    const [matches, setMatches] = useState([]);
    const [matchId, setMatchId] = useState("demo");
    const [match, setMatch] = useState(null);

    const [balls, setBalls] = useState([]);
    const [commentaries, setCommentaries] = useState([]);
    const [leaderboard, setLeaderboard] = useState([]);
    const [chatMessages, setChatMessages] = useState([]);

    const [chatText, setChatText] = useState("");
    const [question, setQuestion] = useState("");
    const [answerQuestion, setAnswerQuestion] = useState("");
    const [answer, setAnswer] = useState("");

    const [bucket, setBucket] = useState("6-10");
    const [myPrediction, setMyPrediction] = useState(null);
    const [predictionTracker, setPredictionTracker] = useState(null);
    const [predictionLoading, setPredictionLoading] = useState(false);

    const [loading, setLoading] = useState(false);
    const [authLoading, setAuthLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [activeTab, setActiveTab] = useState("live");
    const [socketStatus, setSocketStatus] = useState("Connecting");

    const socketRef = useRef(null);
    const lastSeqRef = useRef(0);
    const chatEndRef = useRef(null);

    const authHeaders = token
        ? { Authorization: `Bearer ${token}` }
        : {};

    const getMatchId = (item) =>
        String(item?.matchId || item?.id || item?._id || "demo");

    const getOvers = (legalBalls = 0) => {
        const count = Number(legalBalls) || 0;
        return `${Math.floor(count / 6)}.${count % 6}`;
    };

    const getScore = (item) => {
        if (!item) return "0/0";
        return `${item.totalRuns ?? 0}/${item.wickets ?? 0}`;
    };

    // LOAD MATCHES
    const loadMatches = useCallback(async () => {
        try {
            const res = await api.get("/matches");

            const data = Array.isArray(res.data)
                ? res.data
                : res.data.matches || [];

            setMatches(data);

            const demoMatch = data.find(
                (item) => getMatchId(item) === "demo"
            );

            if (demoMatch) {
                setMatchId("demo");
                setMatch(demoMatch);
            } else if (data.length > 0 && matchId === "demo") {
                setMatchId(getMatchId(data[0]));
                setMatch(data[0]);
            }
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not load matches."
            );
        }
    }, [matchId]);

    // LOAD MATCH DATA
    const loadMatchData = useCallback(async () => {
        if (!matchId) return;

        setLoading(true);

        try {
            const [matchRes, ballsRes, leaderboardRes] =
                await Promise.allSettled([
                    api.get("/matches"),
                    api.get(`/matches/${matchId}/balls?since=0`),
                    api.get(`/matches/${matchId}/leaderboard`)
                ]);

            if (matchRes.status === "fulfilled") {
                const data = Array.isArray(matchRes.value.data)
                    ? matchRes.value.data
                    : matchRes.value.data.matches || [];

                setMatches(data);

                const selected = data.find(
                    (item) => getMatchId(item) === String(matchId)
                );

                if (selected) {
                    setMatch(selected);
                }
            }

            if (ballsRes.status === "fulfilled") {
                const data = ballsRes.value.data.balls || [];

                setBalls(data);

                lastSeqRef.current = data.reduce(
                    (max, ball) =>
                        Math.max(max, Number(ball.seq) || 0),
                    0
                );
            }

            if (leaderboardRes.status === "fulfilled") {
                const data = leaderboardRes.value.data;

                setLeaderboard(
                    Array.isArray(data)
                        ? data
                        : data.leaderboard || []
                );
            }
        } catch (err) {
            setError("Unable to load match information.");
        } finally {
            setLoading(false);
        }
    }, [matchId]);

    // LOAD CHAT
    const loadChat = useCallback(async () => {
        if (!matchId) return;

        try {
            const res = await api.get(
                `/matches/${matchId}/chat`
            );

            const data = Array.isArray(res.data)
                ? res.data
                : res.data.chats || res.data.messages || [];

            setChatMessages(data);
        } catch {
            console.log("Chat history is not available.");
        }
    }, [matchId]);

    useEffect(() => {
        loadMatches();
    }, [loadMatches]);

    useEffect(() => {
        if (matchId) {
            loadMatchData();
            loadChat();
        }
    }, [matchId, loadMatchData, loadChat]);

    // LIVE SOCKET CONNECTION
    useEffect(() => {
        if (!matchId) return;

        setSocketStatus("Connecting");

        const socket = io(SOCKET_URL, {
            query: {
                matchId: String(matchId),
                since: lastSeqRef.current
            },
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000
        });

        socketRef.current = socket;

        socket.on("connect", () => {
            console.log("Socket connected:", socket.id);
            console.log("Listening to match:", matchId);
            setSocketStatus("Connected");
        });

        socket.on("connect_error", (err) => {
            console.error("Socket connection error:", err.message);
            setSocketStatus("Connection error");
        });

        socket.on("disconnect", (reason) => {
            console.log("Socket disconnected:", reason);
            setSocketStatus("Disconnected");
        });

        socket.on("ball", (data) => {
            console.log("LIVE BALL RECEIVED:", data);

            if (data.type !== "ball" || !data.seq) return;

            const seq = Number(data.seq);

            setBalls((previous) => {
                if (
                    previous.some(
                        (item) => Number(item.seq) === seq
                    )
                ) {
                    return previous;
                }

                return [...previous, data]
                    .sort((a, b) => Number(a.seq) - Number(b.seq))
                    .slice(-100);
            });

            lastSeqRef.current = Math.max(
                lastSeqRef.current,
                seq
            );

            setMatch((previous) => ({
                ...(previous || {}),
                matchId: data.matchId || matchId,
                totalRuns: data.totalRuns ?? previous?.totalRuns ?? 0,
                wickets: data.wickets ?? previous?.wickets ?? 0,
                legalBalls: data.legalBalls ?? previous?.legalBalls ?? 0,
                currentInnings:
                    data.currentInnings ??
                    data.innings ??
                    previous?.currentInnings ??
                    1,
                lastSeq: seq,
                currentOver:
                    data.currentOver ??
                    previous?.currentOver ??
                    0,
                team1: data.team1 ?? previous?.team1,
                team2: data.team2 ?? previous?.team2,
                battingTeam:
                    data.battingTeam ?? previous?.battingTeam
            }));
        });

        socket.on("commentary", (data) => {
            setCommentaries((previous) => [
                {
                    ...data,
                    id: `${data.seq}-${Date.now()}`
                },
                ...previous
            ].slice(0, 20));
        });

        socket.on("chat", (data) => {
            setChatMessages((previous) => {
                if (
                    data._id &&
                    previous.some((item) => item._id === data._id)
                ) {
                    return previous;
                }

                return [...previous, data].slice(-100);
            });
        });

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, [matchId]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({
            behavior: "smooth"
        });
    }, [chatMessages]);

    // AUTHENTICATION
    const handleAuth = async (event) => {
        event.preventDefault();
        setAuthLoading(true);
        setError("");

        try {
            const endpoint =
                authMode === "login"
                    ? "/auth/login"
                    : "/auth/signup";

            const payload =
                authMode === "login"
                    ? {
                        email: authForm.email,
                        password: authForm.password
                    }
                    : authForm;

            const res = await api.post(endpoint, payload);

            const newToken = res.data.token;
            const newUser = res.data.user;

            if (!newToken) {
                throw new Error("Authentication token was not returned.");
            }

            localStorage.setItem("krikbuzz_token", newToken);
            localStorage.setItem(
                "krikbuzz_user",
                JSON.stringify(newUser)
            );

            setToken(newToken);
            setUser(newUser);
            setNotice("Successfully signed in.");
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.message ||
                "Authentication failed."
            );
        } finally {
            setAuthLoading(false);
        }
    };

    // LOGOUT
    const logout = () => {
        localStorage.removeItem("krikbuzz_token");
        localStorage.removeItem("krikbuzz_user");

        setToken("");
        setUser(null);
        setMyPrediction(null);
        setPredictionTracker(null);
        setNotice("You have been logged out.");
    };

    // PREDICTION TRACKER
    const fetchMyPrediction = async () => {
        if (!token || !matchId) return;

        try {
            const res = await api.get(
                `/matches/${matchId}/predictions/me`,
                { headers: authHeaders }
            );

            if (res.data.prediction) {
                setMyPrediction(res.data.prediction);
                setPredictionTracker(res.data);
            } else {
                setMyPrediction(null);
                setPredictionTracker(null);
            }
        } catch (err) {
            console.error("Could not load prediction:", err.message);
        }
    };

    useEffect(() => {
        if (!token || !matchId) return;

        fetchMyPrediction();

        const interval = setInterval(fetchMyPrediction, 2500);

        return () => clearInterval(interval);
    }, [token, matchId]);

    // SUBMIT PREDICTION
    const submitPrediction = async () => {
        if (!token) {
            setError("Please log in to submit a prediction.");
            return;
        }

        setPredictionLoading(true);
        setError("");

        try {
            const res = await api.post(
                `/matches/${matchId}/predictions`,
                {
                    innings: match?.currentInnings || 1,
                    bucket
                },
                { headers: authHeaders }
            );

            setNotice(
                res.data.message ||
                "Your prediction has been submitted."
            );

            await fetchMyPrediction();

            const leaderboardRes = await api.get(
                `/matches/${matchId}/leaderboard`
            );

            setLeaderboard(
                leaderboardRes.data.leaderboard || []
            );
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not submit prediction. You may have already predicted this over."
            );
        } finally {
            setPredictionLoading(false);
        }
    };

    // FAN ZONE CHAT
    const submitChat = async (event) => {
        event.preventDefault();

        const text = chatText.trim();

        if (!text) return;

        if (!token) {
            setError("Please log in to send a message.");
            return;
        }

        try {
            const res = await api.post(
                `/matches/${matchId}/chat`,
                { text },
                { headers: authHeaders }
            );

            const newChat = res.data?.chat || res.data;

            if (newChat?._id) {
                setChatMessages((previous) => {
                    if (
                        previous.some(
                            (item) => item._id === newChat._id
                        )
                    ) {
                        return previous;
                    }

                    return [...previous, newChat].slice(-100);
                });
            }

            setChatText("");
            setNotice("Message sent.");
        } catch (err) {
            if (err.response?.status === 422) {
                setChatText("");
                setError("");
                setNotice("");
                window.alert(
                    "Abusive or inappropriate message detected!\n\nPlease keep the conversation respectful."
                );
                return;
            }

            setError(
                err.response?.data?.message ||
                "Could not send your message."
            );
        }
    };

    // ASK THE MATCH
    const askMatch = async (event) => {
        event.preventDefault();

        const askedQuestion = question.trim();

        if (!askedQuestion) return;

        setAnswer("");
        setAnswerQuestion("");
        setError("");

        try {
            const res = await api.post(
                `/matches/${matchId}/ask`,
                { question: askedQuestion }
            );

            setAnswerQuestion(askedQuestion);

            setAnswer(
                res.data.answer || "No answer was returned."
            );

            setQuestion("");
        } catch (err) {
            setAnswerQuestion(askedQuestion);

            setAnswer(
                err.response?.data?.message ||
                "I could not answer that question."
            );

            setQuestion("");
        }
    };

    const currentMatch =
        match ||
        matches.find(
            (item) => getMatchId(item) === String(matchId)
        );

    const currentInnings =
        currentMatch?.currentInnings || 1;

    const totalRuns = currentMatch?.totalRuns ?? 0;
    const wickets = currentMatch?.wickets ?? 0;
    const legalBalls = currentMatch?.legalBalls ?? 0;

    const runRate = legalBalls > 0
        ? (
            Number(totalRuns) /
            (Number(legalBalls) / 6)
        ).toFixed(2)
        : "0.00";

    const recentBalls = [...balls].reverse();

    // LOGIN / SIGNUP SCREEN
    if (!token || !user) {
        return (
            <main className="auth-page">
                <div className="auth-decoration decoration-one"></div>
                <div className="auth-decoration decoration-two"></div>

                <section className="auth-card">
                    <div className="brand auth-brand">
                        <div className="brand-icon">
                            <Activity size={25} />
                        </div>

                        <div>
                            <h1>KRIK<span>BUZZ</span></h1>
                            <p>LIVE CRICKET CENTRE</p>
                        </div>
                    </div>

                    <div className="auth-heading">
                        <span className="eyebrow">
                            WELCOME TO THE LIVE ARENA
                        </span>

                        <h2>
                            {authMode === "login"
                                ? "Welcome back."
                                : "Join the fans."}
                        </h2>

                        <p>
                            {authMode === "login"
                                ? "Sign in to follow every ball and join the conversation."
                                : "Create your fan account and experience cricket live."}
                        </p>
                    </div>

                    <form className="auth-form" onSubmit={handleAuth}>
                        {authMode === "signup" && (
                            <label className="field">
                                <span>Your name</span>

                                <div className="input-wrap">
                                    <User size={18} />

                                    <input
                                        value={authForm.name}
                                        onChange={(e) =>
                                            setAuthForm({
                                                ...authForm,
                                                name: e.target.value
                                            })
                                        }
                                        placeholder="Enter your name"
                                        required
                                    />
                                </div>
                            </label>
                        )}

                        <label className="field">
                            <span>Email address</span>

                            <div className="input-wrap">
                                <Mail size={18} />

                                <input
                                    type="email"
                                    value={authForm.email}
                                    onChange={(e) =>
                                        setAuthForm({
                                            ...authForm,
                                            email: e.target.value
                                        })
                                    }
                                    placeholder="you@example.com"
                                    required
                                />
                            </div>
                        </label>

                        <label className="field">
                            <span>Password</span>

                            <div className="input-wrap">
                                <Lock size={18} />

                                <input
                                    type="password"
                                    value={authForm.password}
                                    onChange={(e) =>
                                        setAuthForm({
                                            ...authForm,
                                            password: e.target.value
                                        })
                                    }
                                    placeholder="Enter your password"
                                    required
                                />
                            </div>
                        </label>

                        {error && (
                            <div className="alert error-alert">
                                {error}
                            </div>
                        )}

                        <button
                            className="primary-btn auth-submit"
                            disabled={authLoading}
                        >
                            {authLoading
                                ? "Please wait..."
                                : authMode === "login"
                                    ? "Sign in"
                                    : "Create account"}
                        </button>
                    </form>

                    <p className="auth-switch">
                        {authMode === "login"
                            ? "New to Krikbuzz?"
                            : "Already have an account?"}

                        <button
                            type="button"
                            onClick={() => {
                                setAuthMode(
                                    authMode === "login"
                                        ? "signup"
                                        : "login"
                                );
                                setError("");
                            }}
                        >
                            {authMode === "login"
                                ? "Create an account"
                                : "Sign in"}
                        </button>
                    </p>

                    <p className="auth-footnote">
                        Cricket. Community. Intelligence.
                    </p>
                </section>
            </main>
        );
    }

    // MAIN DASHBOARD
    return (
        <div className="app-shell">
            <header className="topbar">
                <div className="brand">
                    <div className="brand-icon">
                        <Activity size={23} />
                    </div>

                    <div>
                        <h1>KRIK<span>BUZZ</span></h1>
                        <p>LIVE CRICKET CENTRE</p>
                    </div>
                </div>

                <nav className="main-nav" aria-label="Main navigation">
                    {[
                        ["live", "Live match"],
                        ["predictions", "Predictions"],
                        ["chat", "Fan zone"],
                        ["ask", "Ask AI"]
                    ].map(([id, label]) => (
                        <button
                            key={id}
                            className={
                                activeTab === id
                                    ? "nav-link active"
                                    : "nav-link"
                            }
                            onClick={() => setActiveTab(id)}
                        >
                            {label}
                        </button>
                    ))}
                </nav>

                <div className="profile-area">
                    <div className="user-avatar">
                        {(user.name || user.email || "F")
                            .charAt(0)
                            .toUpperCase()}
                    </div>

                    <div className="profile-name">
                        <strong>{user.name || "Fan"}</strong>
                        <span>{user.role || "Fan"}</span>
                    </div>

                    <button
                        className="icon-btn logout-btn"
                        onClick={logout}
                        title="Log out"
                    >
                        <LogOut size={18} />
                    </button>
                </div>
            </header>

            <main className="dashboard">
                <div className="page-heading">
                    <div>
                        <span className="eyebrow">
                            THE GAME, AS IT HAPPENS
                        </span>

                        <h2>Match centre</h2>

                        <p>
                            Follow every delivery. Predict the next over.
                            Talk cricket.
                        </p>
                    </div>

                    <div className="match-select-wrap">
                        <label htmlFor="match-select">
                            Select match
                        </label>

                        <select
                            id="match-select"
                            value={matchId}
                            onChange={(e) => {
                                setMatchId(e.target.value);
                                setMatch(null);
                                setBalls([]);
                                setCommentaries([]);
                                setChatMessages([]);
                                setMyPrediction(null);
                                setPredictionTracker(null);
                                setAnswer("");
                                setAnswerQuestion("");
                                setQuestion("");
                                lastSeqRef.current = 0;
                            }}
                        >
                            {matches.length === 0 && (
                                <option value="demo">Demo match</option>
                            )}

                            {matches.map((item) => (
                                <option
                                    key={getMatchId(item)}
                                    value={getMatchId(item)}
                                >
                                    {item.team1 && item.team2
                                        ? `${item.team1} vs ${item.team2}`
                                        : item.name || getMatchId(item)}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {error && (
                    <div className="alert error-alert global-alert">
                        {error}

                        <button onClick={() => setError("")}>
                            Dismiss
                        </button>
                    </div>
                )}

                {notice && (
                    <div className="alert success-alert global-alert">
                        {notice}

                        <button onClick={() => setNotice("")}>
                            Dismiss
                        </button>
                    </div>
                )}

                <section className="score-hero">
                    <div className="score-hero-top">
                        <div className="live-indicator">
                            <span className="live-dot"></span>
                            LIVE DEMO MATCH
                        </div>

                        <span className="match-format">
                            T20 · SIMULATED FEED
                        </span>
                    </div>

                    <div className="score-main">
                        <div className="team-block">
                            <div className="team-emblem team-one">A</div>

                            <div>
                                <span className="team-label">BATTING</span>

                                <h3>
                                    {currentMatch?.battingTeam ||
                                        currentMatch?.team1 ||
                                        "Team A"}
                                </h3>
                            </div>
                        </div>

                        <div className="score-display">
                            <div className="score-number">
                                {getScore(currentMatch)}
                            </div>

                            <div className="overs-line">
                                {getOvers(legalBalls)}
                                <span>OVERS</span>
                            </div>
                        </div>

                        <div className="team-block team-block-right">
                            <div>
                                <span className="team-label">INNINGS</span>
                                <h3>{currentInnings}</h3>
                            </div>

                            <div className="team-emblem team-two">B</div>
                        </div>
                    </div>

                    <div className="score-stats">
                        <div>
                            <span>RUN RATE</span>
                            <strong>{runRate}</strong>
                        </div>

                        <div>
                            <span>WICKETS</span>
                            <strong>{wickets}</strong>
                        </div>

                        <div>
                            <span>LEGAL BALLS</span>
                            <strong>{legalBalls}</strong>
                        </div>

                        <div>
                            <span>LAST SEQUENCE</span>
                            <strong>{lastSeqRef.current}</strong>
                        </div>
                    </div>
                </section>

                <div className="content-grid">
                    <section className="main-column">

                        {/* LIVE MATCH */}
                        {activeTab === "live" && (
                            <>
                                <div className="panel">
                                    <div className="panel-heading">
                                        <div>
                                            <span className="eyebrow">
                                                BALL BY BALL
                                            </span>

                                            <h3>Live commentary</h3>
                                        </div>

                                        <div className="live-tag">
                                            <Radio size={14} /> LIVE
                                        </div>
                                    </div>

                                    {loading && balls.length === 0 ? (
                                        <div className="empty-state">
                                            Loading live feed...
                                        </div>
                                    ) : recentBalls.length === 0 ? (
                                        <div className="empty-state">
                                            Waiting for the first delivery...
                                        </div>
                                    ) : (
                                        <div className="ball-list">
                                            {recentBalls
                                                .slice(0, 30)
                                                .map((ball) => (
                                                    <div
                                                        className="ball-row"
                                                        key={ball.seq}
                                                    >
                                                        <div className="ball-seq">
                                                            #{ball.seq}
                                                        </div>

                                                        <div className="ball-detail">
                                                            <strong>
                                                                {ball.runs ?? 0} run
                                                                {Number(ball.runs) === 1
                                                                    ? ""
                                                                    : "s"}

                                                                {ball.isWicket
                                                                    ? " · WICKET"
                                                                    : ""}

                                                                {ball.extras
                                                                    ? ` · Extras ${ball.extras}`
                                                                    : ""}
                                                            </strong>

                                                            <span>
                                                                Innings {ball.innings}
                                                                {" · "}
                                                                Over {(Number(ball.over) || 0) + 1}.{ball.ball}
                                                            </span>
                                                        </div>

                                                        <div
                                                            className={
                                                                ball.isWicket
                                                                    ? "ball-result wicket"
                                                                    : "ball-result"
                                                            }
                                                        >
                                                            {ball.isWicket
                                                                ? "W"
                                                                : ball.runs ?? 0}
                                                        </div>
                                                    </div>
                                                ))}
                                        </div>
                                    )}
                                </div>

                                <div className="panel">
                                    <div className="panel-heading">
                                        <div>
                                            <span className="eyebrow">
                                                GENERATED FROM BALL DATA
                                            </span>

                                            <h3>AI commentary</h3>
                                        </div>

                                        <Brain
                                            size={20}
                                            className="panel-icon"
                                        />
                                    </div>

                                    {commentaries.length === 0 ? (
                                        <div className="empty-state">
                                            AI commentary will appear as
                                            the match progresses.
                                        </div>
                                    ) : (
                                        <div className="commentary-list">
                                            {commentaries.map((item) => (
                                                <article
                                                    className="commentary-item"
                                                    key={item.id}
                                                >
                                                    <span className="commentary-seq">
                                                        BALL #{item.seq}
                                                    </span>

                                                    <p>{item.commentary}</p>
                                                </article>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}

                        {/* PREDICTIONS */}
                        {activeTab === "predictions" && (
                            <div className="panel">
                                <div className="panel-heading">
                                    <div>
                                        <span className="eyebrow">
                                            PREDICT THE NEXT OVER
                                        </span>

                                        <h3>Over runs prediction</h3>
                                    </div>

                                    <Trophy
                                        size={22}
                                        className="panel-icon"
                                    />
                                </div>

                                <p className="panel-description">
                                    Choose how many runs you think the next
                                    over will produce. Your prediction is
                                    locked when the over begins.
                                </p>

                                <div className="bucket-options">
                                    {["0-5", "6-10", "11+"].map((item) => (
                                        <button
                                            key={item}
                                            className={
                                                bucket === item
                                                    ? "bucket-option selected"
                                                    : "bucket-option"
                                            }
                                            onClick={() => setBucket(item)}
                                        >
                                            <strong>{item}</strong>

                                            <span>
                                                {item === "0-5"
                                                    ? "Low scoring"
                                                    : item === "6-10"
                                                        ? "Steady over"
                                                        : "Big over"}
                                            </span>
                                        </button>
                                    ))}
                                </div>

                                <button
                                    className="primary-btn"
                                    onClick={submitPrediction}
                                    disabled={predictionLoading}
                                >
                                    {predictionLoading
                                        ? "Submitting..."
                                        : "Submit prediction"}
                                </button>

                                {myPrediction && predictionTracker && (
                                    <div
                                        style={{
                                            marginTop: 24,
                                            padding: 22,
                                            border: "1px solid #344456",
                                            borderRadius: 14,
                                            background: "#142131"
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                gap: 12,
                                                flexWrap: "wrap",
                                                marginBottom: 20
                                            }}
                                        >
                                            <div>
                                                <span className="eyebrow">
                                                    YOUR PREDICTION TRACKER
                                                </span>

                                                <h3 style={{ marginTop: 7 }}>
                                                    Innings {myPrediction.innings}
                                                    {" · "}
                                                    Over {myPrediction.over + 1}
                                                </h3>
                                            </div>

                                            <span
                                                style={{
                                                    color: predictionTracker.isComplete
                                                        ? "#8bd9ff"
                                                        : "#b5f36b",
                                                    fontSize: 12,
                                                    fontWeight: 700
                                                }}
                                            >
                                                {predictionTracker.isComplete
                                                    ? "OVER COMPLETED"
                                                    : "LIVE TRACKING"}
                                            </span>
                                        </div>

                                        <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                padding: 15,
                                                marginBottom: 18,
                                                border: "1px solid #344456",
                                                borderRadius: 10
                                            }}
                                        >
                                            <span>Your prediction</span>

                                            <strong
                                                style={{
                                                    color: "#b5f36b",
                                                    fontSize: 24
                                                }}
                                            >
                                                {myPrediction.bucket}
                                            </strong>
                                        </div>

                                        <span
                                            style={{
                                                display: "block",
                                                marginBottom: 12,
                                                color: "#a5b4c5",
                                                fontSize: 11,
                                                fontWeight: 700,
                                                letterSpacing: 1
                                            }}
                                        >
                                            RUNS IN EACH LEGAL BALL
                                        </span>

                                        <div
                                            style={{
                                                display: "grid",
                                                gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
                                                gap: 8,
                                                marginBottom: 18
                                            }}
                                        >
                                            {Array.from({ length: 6 }).map(
                                                (_, index) => {
                                                    const legalDeliveries =
                                                        (predictionTracker.balls || [])
                                                            .filter(ball => ball.isLegal);

                                                    const ball =
                                                        legalDeliveries[index];

                                                    const extrasOnLegalBall =
                                                        ball ? ball.extras : 0;

                                                    return (
                                                        <div
                                                            key={index}
                                                            style={{
                                                                display: "flex",
                                                                flexDirection: "column",
                                                                alignItems: "center",
                                                                gap: 6,
                                                                padding: "12px 4px",
                                                                background: "#1c2c3e",
                                                                border: "1px solid #344456",
                                                                borderRadius: 9
                                                            }}
                                                        >
                                                            <strong
                                                                style={{
                                                                    color: "#b5f36b",
                                                                    fontSize: 19
                                                                }}
                                                            >
                                                                {ball
                                                                    ? ball.total
                                                                    : "–"}
                                                            </strong>

                                                            <span
                                                                style={{
                                                                    color: "#94a3b8",
                                                                    fontSize: 11
                                                                }}
                                                            >
                                                                Ball {index + 1}
                                                            </span>

                                                            {ball &&
                                                                extrasOnLegalBall > 0 && (
                                                                    <span
                                                                        style={{
                                                                            color: "#94a3b8",
                                                                            fontSize: 9
                                                                        }}
                                                                    >
                                                                        incl. extras
                                                                    </span>
                                                                )}
                                                        </div>
                                                    );
                                                }
                                            )}
                                        </div>

                                        <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                padding: 15,
                                                border: "1px solid #344456",
                                                borderRadius: 10
                                            }}
                                        >
                                            <span>Total runs in this over</span>

                                            <strong style={{ fontSize: 24 }}>
                                                {predictionTracker.totalRuns ?? 0}
                                            </strong>
                                        </div>

                                        {/* CORRECTED PREDICTION RESULT */}
                                        {predictionTracker.isComplete && (
                                            <div
                                                style={{
                                                    marginTop: 18,
                                                    padding: 18,
                                                    borderRadius: 10,
                                                    background:
                                                        myPrediction.points === 10
                                                            ? "rgba(181,243,107,0.12)"
                                                            : myPrediction.points === 3
                                                                ? "rgba(139,217,255,0.12)"
                                                                : "rgba(255,115,115,0.10)",
                                                    border:
                                                        `1px solid ${
                                                            myPrediction.points === 10
                                                                ? "#8bbd4c"
                                                                : myPrediction.points === 3
                                                                    ? "#4b9ac2"
                                                                    : "#a95757"
                                                        }`
                                                }}
                                            >
                                                <strong style={{ fontSize: 17 }}>
                                                    {myPrediction.points === 10
                                                        ? "Perfect prediction!"
                                                        : myPrediction.points === 3
                                                            ? "Close prediction!"
                                                            : "Wrong prediction!"}
                                                </strong>

                                                <p
                                                    style={{
                                                        marginTop: 9,
                                                        color: "#c0ccda",
                                                        fontSize: 13
                                                    }}
                                                >
                                                    Your prediction: {myPrediction.bucket}
                                                </p>

                                                <p
                                                    style={{
                                                        marginTop: 7,
                                                        color: "#c0ccda",
                                                        fontSize: 13
                                                    }}
                                                >
                                                    Actual runs: {predictionTracker.totalRuns}
                                                    {" · "}
                                                    Actual bucket: {predictionTracker.actualBucket}
                                                </p>

                                                <h3
                                                    style={{
                                                        marginTop: 14,
                                                        color:
                                                            myPrediction.points === 0
                                                                ? "#ff7373"
                                                                : "#b5f36b"
                                                    }}
                                                >
                                                    +{myPrediction.points} points
                                                </h3>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="points-guide">
                                    <strong>Scoring system</strong>

                                    <p>
                                        10 points for an exact bucket ·
                                        3 points for an adjacent bucket.
                                    </p>
                                </div>

                                <div className="panel-heading leaderboard-heading">
                                    <h3>
                                        <Trophy size={18} /> Leaderboard
                                    </h3>

                                    <button
                                        className="text-btn"
                                        onClick={loadMatchData}
                                    >
                                        <RefreshCw size={14} /> Refresh
                                    </button>
                                </div>

                                {leaderboard.length === 0 ? (
                                    <div className="empty-state">
                                        No prediction scores yet.
                                    </div>
                                ) : (
                                    <div className="leaderboard-list">
                                        {leaderboard.map((item, index) => (
                                            <div
                                                className="leaderboard-row"
                                                key={
                                                    item.userId ||
                                                    item._id ||
                                                    index
                                                }
                                            >
                                                <span className="rank-number">
                                                    {item.rank || index + 1}
                                                </span>

                                                <strong>
                                                    {item.name ||
                                                        item.user?.name ||
                                                        "Fan"}
                                                </strong>

                                                <span className="points">
                                                    {item.points ?? item.score ?? 0} pts
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* FAN ZONE */}
                        {activeTab === "chat" && (
                            <div className="panel chat-panel">
                                <div className="panel-heading">
                                    <div>
                                        <span className="eyebrow">
                                            THE FAN ZONE
                                        </span>

                                        <h3>Match conversation</h3>
                                    </div>

                                    <MessageCircle
                                        size={22}
                                        className="panel-icon"
                                    />
                                </div>

                                <div className="chat-messages">
                                    {chatMessages.length === 0 ? (
                                        <div className="empty-state">
                                            No messages yet. Start the conversation!
                                        </div>
                                    ) : (
                                        chatMessages.map((item, index) => (
                                            <div
                                                className="chat-message"
                                                key={item._id || index}
                                            >
                                                <div className="chat-avatar">
                                                    {(item.name || "F")
                                                        .charAt(0)
                                                        .toUpperCase()}
                                                </div>

                                                <div className="chat-message-content">
                                                    <strong>
                                                        {item.name || "Fan"}
                                                    </strong>

                                                    <p>{item.text}</p>
                                                </div>
                                            </div>
                                        ))
                                    )}

                                    <div ref={chatEndRef}></div>
                                </div>

                                <form
                                    className="chat-form"
                                    onSubmit={submitChat}
                                >
                                    <input
                                        value={chatText}
                                        onChange={(e) =>
                                            setChatText(e.target.value)
                                        }
                                        placeholder="Share your thoughts..."
                                        maxLength={300}
                                        aria-label="Chat message"
                                    />

                                    <button
                                        className="send-btn"
                                        type="submit"
                                        aria-label="Send message"
                                    >
                                        <Send size={18} />
                                    </button>
                                </form>

                                <p className="chat-hint">
                                    Maximum 5 messages every 10 seconds.
                                    Messages are moderated.
                                </p>
                            </div>
                        )}

                        {/* ASK THE MATCH */}
                        {activeTab === "ask" && (
                            <div className="panel ask-panel">
                                <div className="ai-orb">
                                    <Brain size={30} />
                                </div>

                                <span className="eyebrow">
                                    MATCH DATA ASSISTANT
                                </span>

                                <h3>Ask the match</h3>

                                <p className="panel-description">
                                    Ask questions about the match. Answers
                                    are based on stored match data.
                                </p>

                                <form
                                    className="ask-form"
                                    onSubmit={askMatch}
                                >
                                    <input
                                        value={question}
                                        onChange={(e) =>
                                            setQuestion(e.target.value)
                                        }
                                        placeholder="Example: What is the current score?"
                                        maxLength={300}
                                        aria-label="Ask a question about the match"
                                    />

                                    <button
                                        className="primary-btn"
                                        type="submit"
                                        disabled={!question.trim()}
                                    >
                                        Ask <Send size={16} />
                                    </button>
                                </form>

                                <div className="suggested-questions">
                                    <span>TRY ASKING</span>

                                    {[
                                        "What is the current score?",
                                        "How many wickets have fallen?",
                                        "What is the current run rate?",
                                        "Who won the toss?"
                                    ].map((item) => (
                                        <button
                                            key={item}
                                            onClick={() => setQuestion(item)}
                                        >
                                            {item}
                                        </button>
                                    ))}
                                </div>

                                {answer && (
                                    <div className="answer-card">
                                        <div className="answer-title">
                                            <User size={17} />
                                            YOUR QUESTION
                                        </div>

                                        <p className="asked-question">
                                            {answerQuestion}
                                        </p>

                                        <div
                                            className="answer-title"
                                            style={{ marginTop: 20 }}
                                        >
                                            <CircleHelp size={17} />
                                            AI ANSWER
                                        </div>

                                        <p>{answer}</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>

                    {/* RIGHT SIDEBAR */}
                    <aside className="side-column">
                        <div className="panel side-panel">
                            <div className="panel-heading">
                                <div>
                                    <span className="eyebrow">
                                        MATCH STATUS
                                    </span>

                                    <h3>Live centre</h3>
                                </div>

                                <span className="status-pulse"></span>
                            </div>

                            <div className="status-row">
                                <span>Connection</span>

                                <strong
                                    className={
                                        socketStatus === "Connected"
                                            ? "status-online"
                                            : ""
                                    }
                                >
                                    {socketStatus}
                                </strong>
                            </div>

                            <div className="status-row">
                                <span>Match ID</span>

                                <strong className="match-id">
                                    {matchId}
                                </strong>
                            </div>

                            <div className="status-row">
                                <span>Innings</span>
                                <strong>{currentInnings}</strong>
                            </div>

                            <div className="status-row">
                                <span>Current overs</span>
                                <strong>{getOvers(legalBalls)}</strong>
                            </div>
                        </div>

                        <div className="panel side-panel">
                            <div className="panel-heading">
                                <div>
                                    <span className="eyebrow">
                                        HOW IT WORKS
                                    </span>

                                    <h3>Prediction points</h3>
                                </div>

                                <Trophy
                                    size={20}
                                    className="panel-icon"
                                />
                            </div>

                            <div className="points-item">
                                <span className="points-badge exact">
                                    +10
                                </span>

                                <div>
                                    <strong>Exact prediction</strong>
                                    <p>Predict the correct runs bucket.</p>
                                </div>
                            </div>

                            <div className="points-item">
                                <span className="points-badge close">
                                    +3
                                </span>

                                <div>
                                    <strong>Adjacent prediction</strong>
                                    <p>Predict a neighbouring bucket.</p>
                                </div>
                            </div>
                        </div>

                        <div className="panel side-panel info-panel">
                            <Brain size={21} />

                            <h3>AI-powered cricket</h3>

                            <p>
                                Live commentary, moderated fan chat and
                                match-data answers bring the game closer
                                to every fan.
                            </p>
                        </div>
                    </aside>
                </div>

                <footer className="footer">
                    <span>KRIKBUZZ LIVE</span>
                    <span>Demo match · Simulated live feed</span>
                </footer>
            </main>
        </div>
    );
}

export default App;
