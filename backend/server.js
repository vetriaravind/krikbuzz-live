
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const matchRoutes = require("./routes/matchRoutes");
const chatRoutes = require("./routes/chatRoutes");

const startBallSimulator = require("./services/ballSimulator");
const classifyMessage = require("./services/toxicityService");

const Ball = require("./models/Ball");

const { verifyToken } = require("./middleware/authMiddleware");

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
    "https://krikbuzz-live-liart-three.vercel.app",
    "http://localhost:5173"
];

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
    optionsSuccessStatus: 204
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(express.json());

const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"],
        credentials: true
    },
    transports: ["websocket", "polling"]
});

app.set("io", io);

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", chatRoutes);

app.get("/api/health", (req, res) => {
    res.status(200).json({
        status: "ok"
    });
});

app.get("/api/protected", verifyToken, (req, res) => {
    res.json({
        message: "Access granted",
        user: req.user
    });
});

io.on("connection", async (socket) => {
    try {
        const matchId = String(
            socket.handshake.query.matchId || "demo"
        );

        const requestedSince = Number(
            socket.handshake.query.since || 0
        );

        const since =
            Number.isSafeInteger(requestedSince) &&
            requestedSince >= 0
                ? requestedSince
                : 0;

        const room = `match:${matchId}`;

        socket.data.replaying = true;
        socket.data.pendingBalls = [];
        socket.data.lastSeq = since;

        await socket.join(room);

        let lastSeq = since;

        while (true) {
            const missedBalls = await Ball.find({
                matchId,
                seq: {
                    $gt: lastSeq
                }
            })
                .sort({ seq: 1 })
                .limit(500)
                .lean();

            if (missedBalls.length === 0) {
                break;
            }

            for (const ball of missedBalls) {
                const seq = Number(ball.seq);

                if (seq <= lastSeq) {
                    continue;
                }

                socket.emit("ball", {
                    type: "ball",
                    ...ball
                });

                lastSeq = seq;
                socket.data.lastSeq = lastSeq;
            }

            if (missedBalls.length < 500) {
                break;
            }
        }

        socket.data.pendingBalls.sort(
            (a, b) => Number(a.seq) - Number(b.seq)
        );

        for (const ball of socket.data.pendingBalls) {
            const seq = Number(ball.seq);

            if (seq <= lastSeq) {
                continue;
            }

            socket.emit("ball", ball);

            lastSeq = seq;
            socket.data.lastSeq = lastSeq;
        }

        socket.data.pendingBalls = [];
        socket.data.replaying = false;

        console.log(
            `Fan connected to ${matchId}, replay completed at seq ${lastSeq}`
        );

    } catch (err) {
        console.error(
            "Socket connection error:",
            err.message
        );

        socket.disconnect(true);
    }

    socket.on("disconnect", () => {
        console.log("Fan disconnected:", socket.id);
    });
});

const startServer = async () => {
    try {
        await connectDB();

        await startBallSimulator(io);

        const PORT = process.env.PORT || 5000;

        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log("Socket.IO ready");

            // Load NLP independently of live match services.
            classifyMessage.initialize()
                .then(() => {
                    console.log("Fan Zone NLP is ready");
                })
                .catch((error) => {
                    console.error(
                        "Fan Zone NLP initialization failed:",
                        error.message
                    );

                    console.error(
                        "Fan Zone messages will be rejected until NLP is available."
                    );
                });
        });

    } catch (err) {
        console.error(
            "Server startup failed:",
            err.message
        );

        process.exit(1);
    }
};

startServer();
